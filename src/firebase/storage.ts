import { getDownloadURL, ref, uploadBytes, type StorageError } from 'firebase/storage';
import { auth, firebaseConfig, storage } from './config';
import { ensureValidId } from '../utils/validation';

export const ALLOWED_IMAGE_MIME_TYPES = ['image/jpeg', 'image/jpg', 'image/png', 'image/webp'] as const;
const ALLOWED_EXTENSIONS = ['jpg', 'jpeg', 'png', 'webp'] as const;
const MAX_ORIGINAL_BYTES = 12 * 1024 * 1024; // 12 MB raw before compression
const MAX_UPLOAD_BYTES = 5 * 1024 * 1024; // 5 MB storage rule limit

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
    throw new Error('Image file must be under 12 MB before compression.');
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

function buildStorageErrorMessage(diag: StorageDiagnosticInfo): string {
  const responseText = (diag.serverResponse || '').toLowerCase();
  const bucket = diag.bucket || '(not configured)';
  const consoleUrl = firebaseConfig.projectId
    ? `https://console.firebase.google.com/project/${firebaseConfig.projectId}/storage`
    : 'https://console.firebase.google.com/';

  if (
    diag.code === 'storage/bucket-not-found' ||
    diag.httpStatus === 404 ||
    responseText.includes('not found') ||
    responseText.includes('does not exist')
  ) {
    return (
      `Firebase Storage bucket "${bucket}" was not found on the server (HTTP 404). ` +
      `Open Firebase Console (${consoleUrl}), click "Get started" to enable Storage, ` +
      `and deploy storage.rules. In the meantime, paste a direct image URL below.`
    );
  }

  if (diag.code === 'storage/unauthorized' || diag.httpStatus === 403) {
    return (
      `Upload denied by Firebase Storage Security Rules (HTTP 403). ` +
      `Verify you are signed in with a verified admin account (${auth.currentUser?.email || 'unknown'}) ` +
      `and that storage.rules are deployed to bucket "${bucket}".`
    );
  }

  if (diag.code === 'storage/unauthenticated' || diag.httpStatus === 401) {
    return 'You must be signed in as an authorized administrator to upload images. Please sign in again.';
  }

  if (diag.code === 'storage/quota-exceeded') {
    return 'Firebase Storage quota has been exceeded. Use a direct image URL or upgrade your Firebase Storage plan.';
  }

  if (diag.code === 'storage/canceled') {
    return 'Image upload was canceled.';
  }

  if (diag.code === 'storage/retry-limit-exceeded') {
    return (
      `Upload timed out communicating with "${bucket}". ` +
      `Check your internet connection, CORS settings on the bucket, and confirm Storage is enabled in Firebase Console.`
    );
  }

  const serverDetail = diag.serverResponse ? ` | Server response: ${diag.serverResponse}` : '';
  return `Firebase Storage upload failed (${diag.code || 'storage/unknown'})${serverDetail}. You can paste a direct image URL instead.`;
}

/**
 * Uploads a validated & compressed JPG/JPEG/PNG/WEBP image to Firebase Storage
 * with detailed error payload logging for diagnostics.
 */
export async function uploadPersonImage(
  personId: string,
  file: File,
  folder: 'portrait' | 'gallery'
): Promise<string> {
  const currentUser = auth.currentUser;
  if (!currentUser) {
    throw new Error('Please sign in to the admin panel before uploading images.');
  }
  if (!currentUser.emailVerified) {
    throw new Error('Your email address must be verified before uploading images.');
  }

  if (!firebaseConfig.storageBucket) {
    throw new Error('Firebase storageBucket is missing in configuration. Paste a direct image URL instead.');
  }

  const resolvedType = validateImageFile(file);
  const { blob, contentType, ext } = await compressImageFile(
    file,
    resolvedType,
    folder === 'portrait' ? 1200 : 1600,
    0.84
  );

  if (blob.size === 0 || blob.size > MAX_UPLOAD_BYTES) {
    throw new Error('Image exceeds the 5 MB upload limit after compression.');
  }

  // Ensure a fresh auth token is available for the Storage upload request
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
    return await getDownloadURL(snapshot.ref);
  } catch (rawError) {
    const err = rawError as StorageError & {
      customData?: { serverResponse?: string } & Record<string, unknown>;
    };
    const serverResponse =
      typeof err?.customData?.serverResponse === 'string'
        ? err.customData.serverResponse
        : undefined;
    const diagnostic: StorageDiagnosticInfo = {
      code: err?.code || 'storage/unknown',
      message: err?.message || String(rawError),
      serverResponse,
      httpStatus: extractHttpStatus(serverResponse),
      bucket: firebaseConfig.storageBucket,
      path: objectPath,
      contentType,
      sizeBytes: blob.size,
      authenticated: Boolean(auth.currentUser),
      emailVerified: Boolean(auth.currentUser?.emailVerified),
      userId: auth.currentUser?.uid || null,
      customData: err?.customData,
    };

    console.error('[FAMOUSVERSE Storage Upload Error]', JSON.stringify(diagnostic, null, 2));
    const friendly = new Error(buildStorageErrorMessage(diagnostic));
    (friendly as Error & { diagnostic?: StorageDiagnosticInfo }).diagnostic = diagnostic;
    throw friendly;
  }
}

export interface StorageBucketHealth {
  ok: boolean;
  status: number | null;
  bucket: string;
  message: string;
}

/**
 * Lightweight probe checking whether the configured Firebase Storage bucket exists and responds.
 * Does not upload or modify any files.
 */
export async function checkStorageBucketHealth(): Promise<StorageBucketHealth> {
  const bucket = firebaseConfig.storageBucket;
  if (!bucket) {
    return {
      ok: false,
      status: null,
      bucket: '',
      message: 'storageBucket is not configured.',
    };
  }

  try {
    const res = await fetch(
      `https://firebasestorage.googleapis.com/v0/b/${encodeURIComponent(bucket)}/o?maxResults=1`,
      { method: 'GET' }
    );
    if (res.status === 404) {
      return {
        ok: false,
        status: 404,
        bucket,
        message: `Bucket "${bucket}" returned 404 Not Found. Firebase Storage needs to be enabled in the Firebase Console (or use direct image URLs below).`,
      };
    }
    // 200 (public list) or 401/403 (bucket exists and is protected by security rules) both confirm the bucket is live!
    return {
      ok: true,
      status: res.status,
      bucket,
      message: `Bucket "${bucket}" is reachable (HTTP ${res.status}).`,
    };
  } catch (err) {
    console.warn('[FAMOUSVERSE Storage Bucket Check]', err);
    return {
      ok: false,
      status: null,
      bucket,
      message: `Could not reach bucket "${bucket}". Check network or CORS configuration.`,
    };
  }
}
