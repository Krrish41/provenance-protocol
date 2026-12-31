import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { imageType, MAX_UPLOAD_BYTES } from '../../src/utils/uploadRules';

const KEY = 'test-key-that-must-stay-on-the-server';
const PNG = Buffer.from('iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mNk+M9QDwADhgGAWjR9awAAAABJRU5ErkJggg==', 'base64');
const pngOf = (size) => Buffer.concat([PNG, Buffer.alloc(size - PNG.length)]);

describe('imageType', () => {
  it.each([
    ['image/png', PNG],
    ['image/jpeg', Buffer.from([0xff, 0xd8, 0xff, 0xe0, 0, 16])],
    ['image/gif', Buffer.from('GIF89a....')],
    ['image/webp', Buffer.from('RIFF1234WEBPVP8 ')],
    ['image/avif', Buffer.from('\0\0\0\x20ftypavif')],
  ])('recognizes %s', (type, bytes) => expect(imageType(new Uint8Array(bytes))).toBe(type));

  it.each(['', 'text', '<svg xmlns="http://www.w3.org/2000/svg"/>', '%PDF-1.7', 'PK\x03\x04', '\0\0\0\x20ftypmp42', 'RIFF1234WAVE', '{"name":"x"}'])(
    'refuses %j', (content) => expect(imageType(new Uint8Array(Buffer.from(content)))).toBeNull());
});

describe('api/upload', () => {
  let POST;
  let pinata;
  let shared; // Vercel's cache, which all server processes use together

  const startServer = async () => {
    vi.resetModules();
    ({ POST } = await import('../../api/upload'));
  };

  const send = (body = PNG, { ip = '1.2.3.4', ...headers } = {}) => POST(new Request('https://site.test/api/upload', {
    method: 'POST',
    headers: { host: 'site.test', origin: 'https://site.test', 'x-real-ip': ip, ...headers },
    body,
  }));
  const statuses = async (requests) => (await Promise.all(requests)).map(({ status }) => status);

  beforeEach(async () => {
    vi.useFakeTimers({ toFake: ['Date'], now: new Date('2027-01-05T10:00:00Z') });
    vi.stubEnv('PINATA_JWT', KEY);
    vi.spyOn(console, 'error').mockImplementation(() => {});
    pinata = vi.fn(async () => Response.json({ data: { cid: 'bafy-new' } }));
    vi.stubGlobal('fetch', pinata);

    shared = new Map();
    vi.doMock('@vercel/functions', () => ({
      getCache: () => ({
        get: async (key) => shared.get(key),
        set: async (key, value) => { shared.set(key, value); },
      }),
    }));
    await startServer();
  });

  afterEach(() => {
    vi.useRealTimers();
    vi.doUnmock('@vercel/functions');
    vi.unstubAllEnvs();
    vi.unstubAllGlobals();
    vi.restoreAllMocks();
  });

  it('stores an image on public IPFS and returns its address', async () => {
    const response = await send();
    expect(response.status).toBe(200);
    expect(await response.json()).toEqual({ cid: 'bafy-new' });

    const [url, { headers, body }] = pinata.mock.calls[0];
    expect(url).toBe('https://uploads.pinata.cloud/v3/files');
    expect(headers.Authorization).toBe(`Bearer ${KEY}`);
    expect(body.get('network')).toBe('public');
    expect(Buffer.from(await body.get('file').arrayBuffer())).toEqual(PNG);
    expect(body.get('file').type).toBe('image/png');
  });

  it('refuses other websites, other files and files that are too large, without calling Pinata', async () => {
    expect((await send(PNG, { origin: 'https://evil.test' })).status).toBe(403);
    expect((await send(PNG, { origin: 'https://site.test.evil.test' })).status).toBe(403);
    expect((await send(PNG, { origin: 'null' })).status).toBe(403);
    expect((await send(PNG, { origin: '' })).status).toBe(403);
    expect((await send('<svg/>', { 'content-type': 'image/png' })).status).toBe(415);
    expect((await send('')).status).toBe(415);
    expect((await send(pngOf(MAX_UPLOAD_BYTES + 1))).status).toBe(413);
    expect((await send(PNG, { 'content-length': '999999999' })).status).toBe(413);
    expect(pinata).not.toHaveBeenCalled();
    expect((await send(pngOf(MAX_UPLOAD_BYTES))).status).toBe(200);
  });

  it('allows ten uploads in ten minutes, also when they arrive at the same moment', async () => {
    const results = await statuses(Array.from({ length: 25 }, () => send()));
    expect(results.filter((status) => status === 200)).toHaveLength(10);
    expect(results.filter((status) => status === 429)).toHaveLength(15);
    expect(pinata).toHaveBeenCalledTimes(10);

    const refused = await send();
    expect(Number(refused.headers.get('retry-after'))).toBeGreaterThan(0);
    expect((await refused.json()).error).toMatch(/try again in \d+ min/);
    expect((await send(PNG, { ip: '5.6.7.8' })).status).toBe(200);

    vi.setSystemTime(Date.now() + 10 * 60_000);
    expect((await send()).status).toBe(200);
  });

  it('keeps counting in other server processes', async () => {
    await statuses(Array.from({ length: 10 }, () => send()));
    await startServer();
    expect((await send()).status).toBe(429);
  });

  it('counts all addresses of one IPv6 network together', async () => {
    const results = await statuses(Array.from({ length: 12 }, (_, i) => send(PNG, { ip: `2001:db8:1:2:${i}::1` })));
    expect(results.filter((status) => status === 200)).toHaveLength(10);
    expect((await send(PNG, { ip: '2001:db8:1:3::1' })).status).toBe(200);
  });

  it('stops at thirty uploads a day for one visitor', async () => {
    let allowed = 0;
    for (let i = 0; i < 60; i++) {
      allowed += (await send()).status === 200;
      vi.setSystemTime(Date.now() + 5 * 60_000);
    }
    expect(allowed).toBe(30);
  });

  it('stops at a number of files and at an amount of data for the whole site', async () => {
    const files = await statuses(Array.from({ length: 130 }, (_, i) => send(PNG, { ip: `10.0.0.${i}` })));
    expect(files.filter((status) => status === 200)).toHaveLength(100);

    shared.clear();
    await startServer();
    const large = pngOf(MAX_UPLOAD_BYTES);
    const bytes = await statuses(Array.from({ length: 60 }, (_, i) => send(large, { ip: `10.0.1.${i}` })));
    expect(bytes.filter((status) => status === 200)).toHaveLength(50);
  });

  it('still counts by itself when the shared cache fails', async () => {
    vi.doMock('@vercel/functions', () => ({
      getCache: () => ({ get: async () => { throw new Error('down'); }, set: async () => { throw new Error('down'); } }),
    }));
    await startServer();
    const results = await statuses(Array.from({ length: 12 }, () => send()));
    expect(results.filter((status) => status === 200)).toHaveLength(10);
  });

  it('says so when the key is missing', async () => {
    vi.stubEnv('PINATA_JWT', '');
    expect((await send()).status).toBe(503);
  });

  it.each([
    ['refuses the key', async () => Response.json({ error: `bad key ${KEY}` }, { status: 401 })],
    ['sends a web page', async () => new Response(`<html>${KEY}`)],
    ['sends no address', async () => Response.json({ data: null })],
    ['does not answer', async () => { throw new Error(`timeout ${KEY.slice(0, 0)}`); }],
  ])('never repeats the key when Pinata %s', async (_, answer) => {
    pinata.mockImplementation(answer);
    const response = await send();
    expect(response.status).toBe(502);
    expect(await response.text()).not.toContain(KEY);
    expect(JSON.stringify(console.error.mock.calls)).not.toContain(KEY);
  });
});

describe('uploadImage', () => {
  let storage;
  let uploadImage;
  const image = new File(['pixels'], 'art.png', { type: 'image/png' });

  beforeEach(async () => {
    storage = new Map();
    vi.stubGlobal('localStorage', { getItem: (key) => storage.get(key) ?? null, setItem: (key, value) => storage.set(key, value) });
    ({ uploadImage } = await import('../../src/utils/upload'));
  });
  afterEach(() => {
    vi.useRealTimers();
    vi.unstubAllGlobals();
  });

  it('uploads the same picture only once a day', async () => {
    const server = vi.fn(async () => Response.json({ cid: `cid-${server.mock.calls.length}` }));
    vi.stubGlobal('fetch', server);
    expect(await uploadImage(image)).toBe('ipfs://cid-1');
    expect(await uploadImage(new File(['pixels'], 'copy.png', { type: 'image/png' }))).toBe('ipfs://cid-1');
    expect(await uploadImage(new File(['other'], 'art.png', { type: 'image/png' }))).toBe('ipfs://cid-2');
    expect(server).toHaveBeenCalledTimes(2);

    vi.useFakeTimers({ toFake: ['Date'], now: Date.now() + 25 * 60 * 60 * 1000 });
    expect(await uploadImage(image)).toBe('ipfs://cid-3');
  });

  it('works when the browser storage is broken or blocked', async () => {
    vi.stubGlobal('fetch', async () => Response.json({ cid: 'cid' }));
    storage.set('uploaded-images', '{broken');
    expect(await uploadImage(image)).toBe('ipfs://cid');
    vi.stubGlobal('localStorage', undefined);
    expect(await uploadImage(image)).toBe('ipfs://cid');
  });

  it('passes on the reason of a refusal and does not remember it', async () => {
    vi.stubGlobal('fetch', async () => Response.json({ error: 'Too many uploads.' }, { status: 429 }));
    await expect(uploadImage(image)).rejects.toThrow('Too many uploads.');
    vi.stubGlobal('fetch', async () => new Response('<html>', { status: 404 }));
    await expect(uploadImage(image)).rejects.toThrow('Upload failed (404)');
    vi.stubGlobal('fetch', async () => { throw new TypeError('Failed to fetch'); });
    await expect(uploadImage(image)).rejects.toThrow('check your internet connection');
    expect(storage.size).toBe(0);
  });
});
