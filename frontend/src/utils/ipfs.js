const PINATA_GATEWAY = 'https://salmon-blank-leopon-846.mypinata.cloud/ipfs/';
// Not ipfs.io and dweb.link: they refuse these files with 403.
const PUBLIC_GATEWAYS = ['https://ipfs.filebase.io/ipfs/', 'https://gateway.pinata.cloud/ipfs/'];

const CID_PATH = /(?:^|\/)((?:Qm[1-9A-HJ-NP-Za-km-z]{44}|b[a-z2-7]{58,})(?:\/[^?#]*)?)(?:[?#]|$)/;

/** Returns "<cid>/<path>" for ipfs:// links, gateway links and bare CIDs, or null for anything else. */
export function ipfsPath(uri) {
  if (typeof uri !== 'string') return null;
  const value = uri.trim();
  const isIpfs = value.startsWith('ipfs://') || value.includes('/ipfs/') || !value.includes(':');
  return (isIpfs && value.match(CID_PATH)?.[1]) || null;
}

/** Every address where the content may be found, best one first. Unsafe or unknown links give []. */
export function contentUrls(uri) {
  const path = ipfsPath(uri);
  if (path) return [PINATA_GATEWAY, ...PUBLIC_GATEWAYS].map((gateway) => gateway + path);
  return typeof uri === 'string' && /^(https:|data:)/i.test(uri.trim()) ? [uri.trim()] : [];
}

/**
 * Like contentUrls, but starts with small copies, because the originals can be several MB.
 * The width must be one of the sizes in vercel.json.
 */
export function imageUrls(uri, width) {
  const [first, ...rest] = contentUrls(uri);
  if (!first) return [];
  if (!first.startsWith(PINATA_GATEWAY)) return [first];
  return [
    `/_vercel/image?url=${encodeURIComponent(first)}&w=${width}&q=75`,
    `${first}?img-width=${width}&img-format=webp&img-quality=80`,
    ...rest,
    // The original on the first gateway comes last: if that gateway hangs, it hangs for both.
    first,
  ];
}
