// A picture that a visitor tries out on the start page. Nothing of it leaves the browser.

/** The SHA-256 of a file, written like the hash of a transaction. Both have 64 characters. */
export async function hashOf(file) {
  const bytes = new Uint8Array(await crypto.subtle.digest('SHA-256', await file.arrayBuffer()));
  return `0x${[...bytes].map((byte) => byte.toString(16).padStart(2, '0')).join('')}`;
}

let carried = null;

/** Takes the picture along to the mint page. It is only kept in the memory of this tab. */
export const carryPicture = (file) => { carried = file; };

export function takeCarriedPicture() {
  const file = carried;
  carried = null;
  return file;
}
