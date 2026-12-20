import { getDownloadURL, ref, uploadBytes } from 'firebase/storage';
import { storage } from './config';
import { ensureValidId } from '../utils/validation';

const ALLOWED_IMAGE_TYPES = ['image/jpeg', 'image/jpg', 'image/png', 'image/webp', 'image/avif'];
const MAX_ORIGINAL_BYTES = 12 * 1024 * 1024; // 12 MB raw before compression
const MAX_UPLOAD_BYTES = 5 * 1024 * 1024; // 5 MB rule cap

export function validateImageFile(file: File): void {
  if (!ALLOWED_IMAGE_TYPES.includes(file.type)) {
    throw new Error('Please choose a JPEG, PNG, WebP, or AVIF image file.');
  }
  if (file.size === 0 || file.size > MAX_ORIGINAL_BYTES) {
    throw new Error('Image file must be under 12 MB.');
  }
}

/**
 * Compresses and resizes an image on the client before uploading to Firebase Storage.
 */
export async function compressImageFile(
  file: File,
  maxDimension = 1400,
  quality = 0.84
): Promise<Blob> {
  if (file.type === 'image/avif' || file.size <= 350 * 1024) {
    return file;
  }

  return new Promise<Blob>((resolve, reject) => {
    const objectUrl = URL.createObjectURL(file);
    const img = new Image();
    img.onload = () => {
      URL.revokeObjectURL(objectUrl);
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
        resolve(file);
        return;
      }
      ctx.drawImage(img, 0, 0, width, height);
      canvas.toBlob(
        (blob) => {
          if (blob) {
            resolve(blob.size < file.size ? blob : file);
          } else {
            resolve(file);
          }
        },
        'image/webp',
        quality
      );
    };
    img.onerror = () => {
      URL.revokeObjectURL(objectUrl);
      reject(new Error('Could not process this image file.'));
    };
    img.src = objectUrl;
  });
}

export async function uploadPersonImage(
  personId: string,
  file: File,
  folder: 'portrait' | 'gallery'
): Promise<string> {
  validateImageFile(file);
  const compressed = await compressImageFile(file, folder === 'portrait' ? 1200 : 1600, 0.84);
  if (compressed.size > MAX_UPLOAD_BYTES) {
    throw new Error('Compressed image still exceeds the 5 MB upload limit.');
  }

  const safePersonId = ensureValidId(personId || 'draft');
  const ext = compressed.type === 'image/webp' ? 'webp' : file.name.split('.').pop()?.toLowerCase() || 'jpg';
  const safeExt = ['jpg', 'jpeg', 'png', 'webp', 'avif'].includes(ext) ? ext : 'webp';
  const filename = `${Date.now()}-${Math.random().toString(36).slice(2, 8)}.${safeExt}`;
  const storageRef = ref(storage, `people/${safePersonId}/${folder}/${filename}`);

  const snapshot = await uploadBytes(storageRef, compressed, {
    contentType: compressed.type || file.type,
    cacheControl: 'public, max-age=31536000',
  });
  return getDownloadURL(snapshot.ref);
}
