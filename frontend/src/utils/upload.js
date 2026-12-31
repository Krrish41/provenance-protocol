import { imageType, MAX_UPLOAD_BYTES, NOT_AN_IMAGE } from './uploadRules';

const MAX_SOURCE_BYTES = 60 * 1024 * 1024;
const MEMORY_KEY = 'uploaded-images';
const REMEMBER_FOR = 24 * 60 * 60 * 1000;

const megabytes = (bytes) => `${Math.round(bytes / 1024 / 102.4) / 10} MB`;

/* ---------- Preparing ---------- */

async function shrink(bitmap, name) {
  let scale = Math.min(1, 2560 / Math.max(bitmap.width, bitmap.height));
  for (let attempt = 0; attempt < 6; attempt++, scale *= 0.75) {
    const canvas = document.createElement('canvas');
    canvas.width = Math.max(1, Math.round(bitmap.width * scale));
    canvas.height = Math.max(1, Math.round(bitmap.height * scale));
    canvas.getContext('2d').drawImage(bitmap, 0, 0, canvas.width, canvas.height);
    for (const type of ['image/webp', 'image/jpeg']) {
      const blob = await new Promise((resolve) => { canvas.toBlob(resolve, type, 0.9); });
      // Safari cannot write WebP. It returns a PNG instead.
      if (blob?.type === type && blob.size <= MAX_UPLOAD_BYTES) return new File([blob], name, { type });
    }
  }
  throw new Error('This image is too large. Please choose a smaller one.');
}

/** Checks a chosen file and makes it smaller if it is too large. Returns the file to upload and a notice, if any. */
export async function prepareImage(file) {
  if (file.size > MAX_SOURCE_BYTES) throw new Error(`The image is larger than ${megabytes(MAX_SOURCE_BYTES)}.`);
  const type = imageType(new Uint8Array(await file.slice(0, 32).arrayBuffer()));
  if (!type) throw new Error(NOT_AN_IMAGE);

  const bitmap = await createImageBitmap(file).catch(() => null);
  if (!bitmap) throw new Error('This image is damaged, or your browser cannot read it.');
  try {
    if (file.size <= MAX_UPLOAD_BYTES) return { file };
    if (type === 'image/gif') throw new Error(`A GIF can have up to ${megabytes(MAX_UPLOAD_BYTES)}.`);
    const smaller = await shrink(bitmap, file.name);
    return { file: smaller, notice: `The image was made smaller for the upload: ${megabytes(file.size)} to ${megabytes(smaller.size)}.` };
  } finally {
    bitmap.close();
  }
}

/* ---------- Uploading ---------- */

// What was uploaded in the last 24 hours, so that a repeated mint does not upload it again, not even after a reload.
function readMemory() {
  try {
    const entries = Object.entries(JSON.parse(localStorage.getItem(MEMORY_KEY)) ?? {});
    return Object.fromEntries(entries.filter(([, { time }]) => Date.now() - time < REMEMBER_FOR));
  } catch {
    return {};
  }
}

function remember(hash, uri) {
  try {
    localStorage.setItem(MEMORY_KEY, JSON.stringify({ ...readMemory(), [hash]: { uri, time: Date.now() } }));
  } catch {
    // The storage is full or blocked. Then a retry uploads the image again, which does no harm.
  }
}

async function fingerprint(file) {
  const hash = await crypto.subtle.digest('SHA-256', await file.arrayBuffer());
  return Array.from(new Uint8Array(hash), (byte) => byte.toString(16).padStart(2, '0')).join('');
}

/** Stores an image on public IPFS through our own server and returns its ipfs:// address. */
export async function uploadImage(file) {
  const hash = await fingerprint(file);
  const known = readMemory()[hash];
  if (known) return known.uri;

  const response = await fetch('/api/upload', {
    method: 'POST',
    headers: { 'Content-Type': file.type },
    body: file,
    signal: AbortSignal.timeout(120_000),
  }).catch((cause) => {
    throw new Error('The upload did not go through. Please check your internet connection and try again.', { cause });
  });
  const body = await response.json().catch(() => null);
  if (!response.ok || typeof body?.cid !== 'string') throw new Error(body?.error || `Upload failed (${response.status})`);

  const uri = `ipfs://${body.cid}`;
  remember(hash, uri);
  return uri;
}
