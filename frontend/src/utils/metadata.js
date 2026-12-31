import { contentUrls } from './ipfs';
import { firstAnswer } from './firstAnswer';

const MAX_TOKEN_URI_LENGTH = 4096; // MAX_URI_LENGTH in the contract

// Anyone can mint with any metadata, so its fields may be missing or have any type.
const text = (value, fallback) => (typeof value === 'string' && value.trim()) || fallback;

export function readMetadata(json, tokenId) {
  if (!json || typeof json !== 'object') throw new Error('The metadata is not a JSON object');
  return {
    name: text(json.name, `Asset #${tokenId}`),
    description: text(json.description, 'No description provided.'),
    image: text(json.image, '') || text(json.imageURL, ''),
  };
}

/** Puts name, description and image address into the token itself. Then they load with the token and can never get lost. */
export function createTokenUri({ name, description, image }) {
  const bytes = new TextEncoder().encode(JSON.stringify({ name, description, image }));
  const uri = `data:application/json;base64,${btoa(String.fromCharCode(...bytes))}`;
  if (uri.length > MAX_TOKEN_URI_LENGTH) throw new Error('Name and description are too long. Please shorten them.');
  return uri;
}

/** Details that are stored in the token itself. Returns null if they are stored somewhere else. */
export function readTokenUri(uri, tokenId) {
  if (!/^data:/i.test(uri)) return null;
  try {
    const [head] = uri.split(',', 1);
    const body = uri.slice(head.length + 1);
    const json = /;base64$/i.test(head)
      ? new TextDecoder().decode(Uint8Array.from(atob(body), (character) => character.charCodeAt(0)))
      : decodeURIComponent(body);
    return readMetadata(JSON.parse(json), tokenId);
  } catch {
    return { isFailed: true };
  }
}

/** Loads details that are stored in a file, usually on IPFS. */
export function fetchMetadata({ uri, tokenId }) {
  return firstAnswer(contentUrls(uri), async (url, signal) => {
    const response = await fetch(url, { signal });
    if (!response.ok) throw new Error(`Metadata request failed (${response.status})`);
    return readMetadata(await response.json(), tokenId);
  }, 3000);
}
