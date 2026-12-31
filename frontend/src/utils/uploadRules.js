// Used by the mint form and by the server function api/upload.js, so both enforce the same limits.
export const IMAGE_TYPES = ['image/png', 'image/jpeg', 'image/gif', 'image/webp', 'image/avif'];
export const MAX_UPLOAD_BYTES = 4 * 1024 * 1024; // Vercel refuses requests above 4.5 MB
export const NOT_AN_IMAGE = 'Only PNG, JPEG, GIF, WebP and AVIF images can be uploaded.';

/** The type of an image according to its content, or null. A file name or a browser can claim anything. */
export function imageType(bytes) {
  const at = (start, end) => String.fromCharCode(...bytes.subarray(start, end));
  if (at(0, 8) === '\x89PNG\r\n\x1a\n' && at(12, 16) === 'IHDR') return 'image/png';
  if (at(0, 3) === '\xff\xd8\xff') return 'image/jpeg';
  if (at(0, 6) === 'GIF87a' || at(0, 6) === 'GIF89a') return 'image/gif';
  if (at(0, 4) === 'RIFF' && at(8, 12) === 'WEBP') return 'image/webp';
  if (at(4, 12) === 'ftypavif' || at(4, 12) === 'ftypavis') return 'image/avif';
  return null;
}
