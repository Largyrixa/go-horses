import { uploadPhoto } from "@/lib/api";

// قواعد الصور المشتركة بين الإعلان والتعديل وإعادة الإدراج.
export const ALLOWED_TYPES = ["image/jpeg", "image/png", "image/webp"];
export const MIN_PHOTOS = Number(import.meta.env.VITE_MIN_PHOTOS || 3);
export const MAX_PHOTOS = Number(import.meta.env.VITE_MAX_PHOTOS || 10);
export const MAX_MB = Number(import.meta.env.VITE_MAX_PHOTO_MB || 5);
export const MAX_BYTES = MAX_MB * 1048576;

// يتحقق من الملفات ويعيد المقبولة (مع معاينة) ورسائل الخطأ.
// `remaining` يحد العدد بالمساحة المتبقية في المزاد.
export function pickPhotos(list, remaining = MAX_PHOTOS) {
  const accepted = [];
  const errors = [];
  for (const file of Array.from(list || [])) {
    if (!ALLOWED_TYPES.includes(file.type)) {
      errors.push(`${file.name}: use JPG, PNG ou WebP.`);
      continue;
    }
    if (file.size === 0) {
      errors.push(`${file.name}: arquivo vazio.`);
      continue;
    }
    if (file.size > MAX_BYTES) {
      errors.push(`${file.name}: passa de ${MAX_MB} MB.`);
      continue;
    }
    if (accepted.length >= remaining) {
      errors.push(`الحد الأقصى ${MAX_PHOTOS} صور.`);
      break;
    }
    accepted.push({ file, url: URL.createObjectURL(file) });
  }
  return { accepted, errors };
}

// يرفع بالتوازي ويعيد الروابط العامة بالترتيب نفسه.
export async function uploadPhotos(items, onProgress) {
  let done = 0;
  return Promise.all(
    items.map(async ({ file }) => {
      const url = await uploadPhoto(file);
      onProgress?.(++done, items.length);
      return url;
    })
  );
}
