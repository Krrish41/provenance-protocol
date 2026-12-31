/* global process */
import { getCache } from '@vercel/functions';
import { imageType, MAX_UPLOAD_BYTES, NOT_AN_IMAGE } from '../src/utils/uploadRules.js';

const PINATA_URL = 'https://uploads.pinata.cloud/v3/files';
const TEN_MINUTES = 10 * 60;
const DAY = 24 * 60 * 60;

// Raise these numbers if real users ever reach them.
const limitsOf = (visitor, bytes) => [
  { name: `visitor-short:${visitor}`, add: 1, max: 10, seconds: TEN_MINUTES },
  { name: `visitor-day:${visitor}`, add: 1, max: 30, seconds: DAY },
  { name: 'site-files', add: 1, max: 100, seconds: DAY },
  { name: 'site-bytes', add: bytes, max: 200 * 1024 * 1024, seconds: DAY },
];

const reply = (status, body, headers) => Response.json(body, { status, headers: { 'Cache-Control': 'no-store', ...headers } });

/** Browsers always name the page that sends a POST request. Other websites are refused. */
function isFromThisSite(request) {
  const origin = request.headers.get('origin');
  return !!origin && URL.canParse(origin) && new URL(origin).host === request.headers.get('host');
}

/** Vercel sets this header itself, so a visitor cannot fake it. An IPv6 user owns a whole /64 block. */
function visitorOf(request) {
  const ip = request.headers.get('x-real-ip') ?? 'unknown';
  return ip.includes('.') ? ip : ip.split(':').slice(0, 4).join(':');
}

// Counted in this server process and in Vercel's cache, which all processes share. The higher number counts.
const counters = new Map();

/** Returns how many seconds to wait, or 0 if the upload is allowed. Only allowed uploads are counted. */
async function countUpload(visitor, bytes) {
  const now = Math.floor(Date.now() / 1000);
  for (const [key, { until }] of counters) if (until <= now) counters.delete(key);

  const cache = getCache({ namespace: 'uploads' });
  const limits = await Promise.all(limitsOf(visitor, bytes).map(async (limit) => {
    const period = Math.floor(now / limit.seconds);
    const key = `${limit.name}:${period}`;
    const shared = Number(await cache.get(key).catch(() => 0)) || 0;
    return { ...limit, key, shared, until: (period + 1) * limit.seconds };
  }));

  // Nothing waits between this check and the counting, so uploads at the same moment cannot all slip through.
  const used = ({ key, shared }) => Math.max(shared, counters.get(key)?.count ?? 0);
  const full = limits.filter((limit) => used(limit) + limit.add > limit.max);
  if (full.length) return Math.max(...full.map(({ until }) => until - now));
  for (const limit of limits) counters.set(limit.key, { count: used(limit) + limit.add, until: limit.until });

  await Promise.all(limits.map(({ key, until }) => cache.set(key, counters.get(key).count, { ttl: until - now }).catch(() => {})));
  return 0;
}

/**
 * Vercel function. Takes one image from the mint page and stores it on public IPFS with Pinata.
 * The Pinata key is used only here, so it never reaches a browser.
 */
export async function POST(request) {
  if (!isFromThisSite(request)) return reply(403, { error: 'Uploads are only possible from this website.' });

  const isTooLarge = Number(request.headers.get('content-length')) > MAX_UPLOAD_BYTES;
  const bytes = isTooLarge ? null : new Uint8Array(await request.arrayBuffer());
  if (!bytes || bytes.length > MAX_UPLOAD_BYTES) return reply(413, { error: 'The image is too large.' });
  const type = imageType(bytes);
  if (!type) return reply(415, { error: NOT_AN_IMAGE });

  const key = process.env.PINATA_JWT;
  if (!key) {
    console.error('PINATA_JWT is not set for this deployment.');
    return reply(503, { error: 'Uploads are not set up on this site yet.' });
  }

  const wait = await countUpload(visitorOf(request), bytes.length);
  if (wait) {
    const when = wait > 90 * 60 ? `${Math.ceil(wait / 3600)} hours` : `${Math.ceil(wait / 60)} min`;
    return reply(429, { error: `Too many uploads. Please try again in ${when}.` }, { 'Retry-After': String(wait) });
  }

  try {
    const form = new FormData();
    form.append('network', 'public');
    form.append('file', new File([bytes], `nft-image.${type.split('/')[1]}`, { type }));
    const response = await fetch(PINATA_URL, {
      method: 'POST',
      headers: { Authorization: `Bearer ${key}` },
      body: form,
      signal: AbortSignal.timeout(45_000), // less than maxDuration in vercel.json, so that the visitor still gets an answer
    });
    const cid = response.ok ? (await response.json())?.data?.cid : null;
    if (typeof cid !== 'string') throw new Error(`Pinata answered ${response.status}`);
    return reply(200, { cid });
  } catch (error) {
    console.error('Could not store the image:', error.message);
    return reply(502, { error: 'The storage service did not answer. Please try again.' });
  }
}
