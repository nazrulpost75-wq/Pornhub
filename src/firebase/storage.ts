import { getDownloadURL, ref, uploadBytes, type StorageError } from 'firebase/storage';
import { auth, firebaseConfig, storage } from './config';
import { ensureValidId } from '../utils/validation';

export const ALLOWED_IMAGE_MIME_TYPES = ['image/jpeg', 'image/jpg', 'image/png', 'image/webp'] as const;
const ALLOWED_EXTENSIONS = ['jpg', 'jpeg', 'png', 'webp'] as const;
const MAX_ORIGINAL_BYTES = 15 * 1024 * 1024; // 15 MB raw before client compression
const MAX_UPLOAD_BYTES = 5 * 1024 * 1024; // 5 MB Firebase Storage rule limit
const MAX_EMBEDDED_PORTRAIT_CHARS = 180000; // Safe inside Firestore 1 MiB doc limit
const MAX_EMBEDDED_GALLERY_CHARS = 110000; // Keeps multiple gallery photos well under 1 MiB

export interface UploadPersonImageResult {
  url: string;
  mode: 'storage' | 'embedded';
  sizeBytes: number;
}

export interface StorageDiagnosticInfo {
  code: string;
  message: string;
  serverResponse?: string;
  httpStatus?: number | null;
  bucket: string;
  path: string;
  contentType: string;
  sizeBytes: number;
  authenticated: boolean;
  emailVerified: boolean;
  userId: string | null;
  customData?: Record<string, unknown>;
}

/**
 * Resolves a normalized MIME type from file.type or filename extension fallback.
 * Normalizes non-standard "image/jpg" to "image/jpeg".
 */
export function resolveImageContentType(file: File): string | null {
  const rawType = (file.type || '').toLowerCase().trim();
  if (rawType === 'image/jpg' || rawType === 'image/jpeg') return 'image/jpeg';
  if (rawType === 'image/png') return 'image/png';
  if (rawType === 'image/webp') return 'image/webp';

  const ext = file.name.split('.').pop()?.toLowerCase().trim() || '';
  if (ext === 'jpg' || ext === 'jpeg') return 'image/jpeg';
  if (ext === 'png') return 'image/png';
  if (ext === 'webp') return 'image/webp';
  return null;
}

export function validateImageFile(file: File): string {
  const contentType = resolveImageContentType(file);
  if (!contentType) {
    throw new Error('Unsupported image format. Please choose a JPG, JPEG, PNG, or WEBP file.');
  }
  if (file.size === 0) {
    throw new Error('Selected image file is empty.');
  }
  if (file.size > MAX_ORIGINAL_BYTES) {
    throw new Error('Image file must be under 15 MB before compression.');
  }
  return contentType;
}

/**
 * Compresses and resizes an image on the client before uploading to Firebase Storage.
 * Falls back safely to the original file if canvas compression fails or enlarges the image.
 */
export async function compressImageFile(
  file: File,
  resolvedType: string,
  maxDimension = 1400,
  quality = 0.84
): Promise<{ blob: Blob; contentType: string; ext: string }> {
  const defaultExt =
    resolvedType === 'image/png' ? 'png' : resolvedType === 'image/webp' ? 'webp' : 'jpg';

  if (file.size <= 350 * 1024 || resolvedType === 'image/webp') {
    return { blob: file, contentType: resolvedType, ext: defaultExt };
  }

  return new Promise((resolve) => {
    const objectUrl = URL.createObjectURL(file);
    const img = new Image();
    img.onload = () => {
      URL.revokeObjectURL(objectUrl);
      try {
        let { width, height } = img;
        if (width > maxDimension || height > maxDimension) {
          if (width >= height) {
            height = Math.round((height * maxDimension) / width);
            width = maxDimension;
          } else {
            width = Math.round((width * maxDimension) / height);
            height = maxDimension;
          }
        }
        const canvas = document.createElement('canvas');
        canvas.width = width;
        canvas.height = height;
        const ctx = canvas.getContext('2d');
        if (!ctx) {
          resolve({ blob: file, contentType: resolvedType, ext: defaultExt });
          return;
        }
        ctx.drawImage(img, 0, 0, width, height);
        canvas.toBlob(
          (blob) => {
            if (blob && blob.size > 0 && blob.size < file.size) {
              const outType = blob.type || 'image/webp';
              const outExt =
                outType === 'image/png' ? 'png' : outType === 'image/jpeg' ? 'jpg' : 'webp';
              resolve({ blob, contentType: outType, ext: outExt });
            } else {
              resolve({ blob: file, contentType: resolvedType, ext: defaultExt });
            }
          },
          'image/webp',
          quality
        );
      } catch {
        resolve({ blob: file, contentType: resolvedType, ext: defaultExt });
      }
    };
    img.onerror = () => {
      URL.revokeObjectURL(objectUrl);
      resolve({ blob: file, contentType: resolvedType, ext: defaultExt });
    };
    img.src = objectUrl;
  });
}

function approximateDataUrlBytes(dataUrl: string): number {
  const commaIdx = dataUrl.indexOf(',');
  const b64 = commaIdx >= 0 ? dataUrl.slice(commaIdx + 1) : dataUrl;
  return Math.floor((b64.length * 3) / 4);
}

/**
 * Resizes and compresses a JPG/JPEG/PNG/WEBP image into a compact raster data URL
 * (WebP with JPEG fallback) guaranteed to stay within Firestore document budgets.
 */
export async function encodeCompressedImageAsDataUrl(
  file: File,
  folder: 'portrait' | 'gallery'
): Promise<{ dataUrl: string; sizeBytes: number }> {
  const maxChars =
    folder === 'portrait' ? MAX_EMBEDDED_PORTRAIT_CHARS : MAX_EMBEDDED_GALLERY_CHARS;
  const attempts: Array<{ maxDim: number; quality: number }> =
    folder === 'portrait'
      ? [
          { maxDim: 760, quality: 0.8 },
          { maxDim: 680, quality: 0.72 },
          { maxDim: 560, quality: 0.65 },
          { maxDim: 480, quality: 0.58 },
          { maxDim: 400, quality: 0.5 },
        ]
      : [
          { maxDim: 680, quality: 0.74 },
          { maxDim: 560, quality: 0.65 },
          { maxDim: 480, quality: 0.56 },
          { maxDim: 400, quality: 0.48 },
        ];

  return new Promise((resolve, reject) => {
    const objectUrl = URL.createObjectURL(file);
    const img = new Image();

    img.onload = () => {
      URL.revokeObjectURL(objectUrl);
      try {
        const canvas = document.createElement('canvas');
        const ctx = canvas.getContext('2d');
        if (!ctx) {
          reject(new Error('Browser canvas is unavailable for image compression.'));
          return;
        }

        let best = '';
        for (const step of attempts) {
          let { width, height } = img;
          if (width > step.maxDim || height > step.maxDim) {
            if (width >= height) {
              height = Math.max(1, Math.round((height * step.maxDim) / width));
              width = step.maxDim;
            } else {
              width = Math.max(1, Math.round((width * step.maxDim) / height));
              height = step.maxDim;
            }
          }
          canvas.width = width;
          canvas.height = height;
          ctx.clearRect(0, 0, width, height);
          ctx.drawImage(img, 0, 0, width, height);

          let encoded = canvas.toDataURL('image/webp', step.quality);
          if (!encoded.startsWith('data:image/webp;base64,')) {
            encoded = canvas.toDataURL('image/jpeg', step.quality);
          }

          best = encoded;
          if (encoded.length <= maxChars) {
            resolve({
              dataUrl: encoded,
              sizeBytes: approximateDataUrlBytes(encoded),
            });
            return;
          }
        }

        if (best && best.length <= 220000 && folder === 'portrait') {
          resolve({ dataUrl: best, sizeBytes: approximateDataUrlBytes(best) });
          return;
        }

        reject(
          new Error(
            'Image could not be compressed small enough for direct embed. Try a smaller photo or paste an image URL.'
          )
        );
      } catch (err) {
        reject(
          err instanceof Error
            ? err
            : new Error('Failed to process image for direct upload.')
        );
      }
    };

    img.onerror = () => {
      URL.revokeObjectURL(objectUrl);
      reject(new Error('Could not read the selected image file. Please try another JPG, PNG, or WEBP file.'));
    };

    img.src = objectUrl;
  });
}

function extractHttpStatus(serverResponse?: string): number | null {
  if (!serverResponse) return null;
  try {
    const parsed = JSON.parse(serverResponse) as { error?: { code?: number } };
    if (typeof parsed?.error?.code === 'number') {
      return parsed.error.code;
    }
  } catch {
    const match = serverResponse.match(/\b(400|401|403|404|412|413|429|500|503)\b/);
    if (match) return Number(match[1]);
  }
  return null;
}

export interface StorageBucketHealth {
  ok: boolean;
  status: number | null;
  bucket: string;
  message: string;
}

let cachedBucketHealth: StorageBucketHealth | null = null;
let bucketCheckPromise: Promise<StorageBucketHealth> | null = null;

/**
 * Lightweight cached probe checking whether the configured Firebase Storage bucket exists and responds.
 * Does not upload or modify any files.
 */
export async function checkStorageBucketHealth(): Promise<StorageBucketHealth> {
  if (cachedBucketHealth) return cachedBucketHealth;
  if (bucketCheckPromise) return bucketCheckPromise;

  const bucket = firebaseConfig.storageBucket;
  if (!bucket) {
    cachedBucketHealth = {
      ok: false,
      status: null,
      bucket: '',
      message: 'Direct upload uses compressed WebP saved right in your database.',
    };
    return cachedBucketHealth;
  }

  bucketCheckPromise = (async () => {
    try {
      const res = await fetch(
        `https://firebasestorage.googleapis.com/v0/b/${encodeURIComponent(bucket)}/o?maxResults=1`,
        { method: 'GET' }
      );
      if (res.status === 404) {
        cachedBucketHealth = {
          ok: false,
          status: 404,
          bucket,
          message:
            'Firebase Storage bucket is not enabled yet — direct photo uploads will automatically compress & save as WebP right in your database so uploading works immediately.',
        };
        return cachedBucketHealth;
      }
      cachedBucketHealth = {
        ok: true,
        status: res.status,
        bucket,
        message: `Firebase Storage bucket "${bucket}" is ready (HTTP ${res.status}).`,
      };
      return cachedBucketHealth;
    } catch (err) {
      console.warn('[FAMOUSVERSE Storage Bucket Check]', err);
      cachedBucketHealth = {
        ok: false,
        status: null,
        bucket,
        message:
          'Cloud Storage is unreachable — direct photo uploads will automatically compress & save directly in your database.',
      };
      return cachedBucketHealth;
    } finally {
      bucketCheckPromise = null;
    }
  })();

  return bucketCheckPromise;
}

/**
 * Uploads a validated JPG/JPEG/PNG/WEBP image.
 * - Uses Firebase Storage when the bucket is provisioned and reachable.
 * - Automatically falls back to compact compressed WebP embedded data URL when
 *   Storage is not enabled (HTTP 404) so direct device uploads always work immediately.
 */
export async function uploadPersonImage(
  personId: string,
  file: File,
  folder: 'portrait' | 'gallery'
): Promise<UploadPersonImageResult> {
  const currentUser = auth.currentUser;
  if (!currentUser) {
    throw new Error('Please sign in to the admin panel before uploading images.');
  }
  if (!currentUser.emailVerified) {
    throw new Error('Your email address must be verified before uploading images.');
  }

  const resolvedType = validateImageFile(file);
  const health = await checkStorageBucketHealth();

  // If Storage bucket is not enabled (e.g. HTTP 404 on Spark plan), save compact WebP directly
  if (!health.ok) {
    const encoded = await encodeCompressedImageAsDataUrl(file, folder);
    return {
      url: encoded.dataUrl,
      mode: 'embedded',
      sizeBytes: encoded.sizeBytes,
    };
  }

  const { blob, contentType, ext } = await compressImageFile(
    file,
    resolvedType,
    folder === 'portrait' ? 1200 : 1600,
    0.84
  );

  if (blob.size === 0 || blob.size > MAX_UPLOAD_BYTES) {
    throw new Error('Image exceeds the 5 MB upload limit after compression.');
  }

  try {
    await currentUser.getIdToken();
  } catch (tokenErr) {
    console.warn('Could not refresh Firebase Auth ID token before Storage upload:', tokenErr);
  }

  const safePersonId = ensureValidId(personId || 'draft');
  const safeExt = (ALLOWED_EXTENSIONS as readonly string[]).includes(ext) ? ext : 'jpg';
  const filename = `${Date.now()}-${Math.random().toString(36).slice(2, 8)}.${safeExt}`;
  const objectPath = `people/${safePersonId}/${folder}/${filename}`;
  const storageRef = ref(storage, objectPath);

  try {
    const snapshot = await uploadBytes(storageRef, blob, {
      contentType,
      cacheControl: 'public, max-age=31536000',
    });
    const downloadUrl = await getDownloadURL(snapshot.ref);
    return {
      url: downloadUrl,
      mode: 'storage',
      sizeBytes: blob.size,
    };
  } catch (rawError) {
    const err = rawError as StorageError & {
      customData?: { serverResponse?: string } & Record<string, unknown>;
    };
    const serverResponse =
      typeof err?.customData?.serverResponse === 'string'
        ? err.customData.serverResponse
        : undefined;
    const httpStatus = extractHttpStatus(serverResponse);
    const diagnostic: StorageDiagnosticInfo = {
      code: err?.code || 'storage/unknown',
      message: err?.message || String(rawError),
      serverResponse,
      httpStatus,
      bucket: firebaseConfig.storageBucket,
      path: objectPath,
      contentType,
      sizeBytes: blob.size,
      authenticated: Boolean(auth.currentUser),
      emailVerified: Boolean(auth.currentUser?.emailVerified),
      userId: auth.currentUser?.uid || null,
      customData: err?.customData,
    };

    console.warn('[FAMOUSVERSE Storage Upload Fallback]', JSON.stringify(diagnostic, null, 2));

    // Fall back smoothly to embedded compressed WebP on bucket-not-found / unknown / CORS failure
    const encoded = await encodeCompressedImageAsDataUrl(file, folder);
    return {
      url: encoded.dataUrl,
      mode: 'embedded',
      sizeBytes: encoded.sizeBytes,
    };
  }
}
