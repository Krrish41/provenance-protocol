import { describe, expect, it, vi } from 'vitest';
import { BaseError, ContractFunctionRevertedError, encodeErrorResult, HttpRequestError, parseEther, UserRejectedRequestError } from 'viem';
import { describeError } from '../../src/utils/errors';
import { firstAnswer } from '../../src/utils/firstAnswer';
import { formatPrice } from '../../src/utils/format';
import { contentUrls, imageUrls, ipfsPath } from '../../src/utils/ipfs';
import { parsePrice } from '../../src/utils/market';
import { createTokenUri, readMetadata, readTokenUri } from '../../src/utils/metadata';
import { NFTMarketplaceABI } from '../../src/utils/contract';
import vercel from '../../vercel.json';

const V0 = 'QmYwAPJzv5CZsnA625s3Xf2nemtYgPpHdWEz79ojWnPbdG';
const V1 = 'bafybeigdyrzt5sfp7udm7hu76uh7y26nf3efuylqabf3oclgtqy55fbzdi';

describe('prices on the page', () => {
  it.each([['0.01', '0.01'], ['999', '999'], ['1000', '1,000'], ['10000', '10,000'], ['1234567.0001234', '1,234,567.0001234']])(
    'shows %s as %s', (price, shown) => expect(formatPrice(price)).toBe(shown));
});

describe('ipfs addresses', () => {
  it.each([
    [V0, V0],
    [V1, V1],
    [`ipfs://${V1}`, V1],
    [`ipfs://ipfs/${V0}`, V0],
    [`/ipfs/${V1}/image.png`, `${V1}/image.png`],
    [`https://salmon-blank-leopon-846.mypinata.cloud/ipfs/${V0}`, V0],
    [`https://ipfs.io/ipfs/${V1}/1.json?filename=x`, `${V1}/1.json`],
  ])('finds the content in %s', (uri, path) => expect(ipfsPath(uri)).toBe(path));

  it.each(['', 'banana', 'https://example.com/image.png', 'data:application/json,{}', null, undefined, 42, {}])(
    'does not take %s for IPFS content', (uri) => expect(ipfsPath(uri)).toBeNull());

  it('offers other gateways after the first one', () => {
    const urls = contentUrls(`ipfs://${V1}`);
    expect(urls.length).toBeGreaterThan(1);
    expect(urls.every((url) => url.startsWith('https://') && url.endsWith(V1))).toBe(true);
  });

  it('asks for small pictures first and for the original after that', () => {
    const [optimized, small, ...originals] = imageUrls(`ipfs://${V1}`, 640);
    const { searchParams } = new URL(optimized, 'https://site.test');
    expect(searchParams.get('url')).toBe(contentUrls(V1)[0]);
    expect(small).toContain('img-width=640');
    expect(originals).toHaveLength(3);
    expect(originals.every((url) => url.endsWith(V1))).toBe(true);
    expect(new URL(originals[0]).host).not.toBe(new URL(small).host);
  });

  it('asks Vercel only for pictures that vercel.json allows', () => {
    const { sizes, qualities, remotePatterns: [{ hostname, pathname }] } = vercel.images;
    for (const width of [640, 1200]) {
      const { searchParams } = new URL(imageUrls(V1, width)[0], 'https://site.test');
      const source = new URL(searchParams.get('url'));
      expect(sizes).toContain(Number(searchParams.get('w')));
      expect(qualities).toContain(Number(searchParams.get('q')));
      expect(source.hostname).toBe(hostname);
      expect(source.pathname).toMatch(new RegExp(pathname));
    }
  });

  it('keeps ordinary web addresses and drops unsafe ones', () => {
    expect(imageUrls('https://example.com/a.png', 640)).toEqual(['https://example.com/a.png']);
    for (const uri of ['javascript:alert(1)', 'http://example.com/a.png', 'file:///c:/a.png', '']) {
      expect(contentUrls(uri)).toEqual([]);
    }
  });
});

describe('firstAnswer', () => {
  const after = (ms, result) => new Promise((resolve, reject) => {
    setTimeout(() => (result instanceof Error ? reject(result) : resolve(result)), ms);
  });

  it('uses only the first address when it answers in time', async () => {
    const load = vi.fn(() => after(5, 'one'));
    expect(await firstAnswer(['a', 'b'], load, 50)).toBe('one');
    await after(70);
    expect(load).toHaveBeenCalledTimes(1);
  });

  it('goes on at once after a failure', async () => {
    const load = vi.fn((url) => (url === 'a' ? after(1, new Error('403')) : after(1, url)));
    expect(await firstAnswer(['a', 'b', 'c'], load, 10_000)).toBe('b');
    expect(load).toHaveBeenCalledTimes(2);
  });

  it('starts the next address when one is slow, and stops the loser', async () => {
    const signals = {};
    const load = (url, signal) => {
      signals[url] = signal;
      return after(url === 'a' ? 200 : 5, url);
    };
    expect(await firstAnswer(['a', 'b'], load, 20)).toBe('b');
    expect(signals.a.aborted).toBe(true);
  });

  it('still accepts the slow address when the faster ones fail', async () => {
    const load = (url) => (url === 'a' ? after(60, 'slow but good') : after(1, new Error('403')));
    expect(await firstAnswer(['a', 'b', 'c'], load, 10)).toBe('slow but good');
  });

  it('takes a final error as the answer', async () => {
    const load = vi.fn((url) => after(1, new Error(url === 'a' ? 'reverted' : 'never asked')));
    await expect(firstAnswer(['a', 'b'], load, 50, (error) => error.message === 'reverted')).rejects.toThrow('reverted');
    await after(70);
    expect(load).toHaveBeenCalledTimes(1);
  });

  it('fails when every address fails or there is none', async () => {
    await expect(firstAnswer(['a', 'b'], (url) => after(1, new Error(url)), 50)).rejects.toThrow('b');
    await expect(firstAnswer([], vi.fn(), 50)).rejects.toThrow('No address');
  });

  it('gives up and stops everything when no address ever answers', async () => {
    vi.useFakeTimers();
    const signals = [];
    const result = firstAnswer(['a', 'b'], (_, signal) => { signals.push(signal); return new Promise(() => {}); }, 2500).catch((error) => error.message);
    await vi.advanceTimersByTimeAsync(60_000);
    expect(signals.map(({ aborted }) => aborted)).toEqual([false, false]);
    await vi.advanceTimersByTimeAsync(10_000);
    vi.useRealTimers();
    expect(await result).toMatch('No address');
    expect(signals.map(({ aborted }) => aborted)).toEqual([true, true]);
  });
});

describe('prices', () => {
  it.each([['1', '1'], ['0.05', '0.05'], [' 2.50 ', '2.5'], ['.5', '0.5'], ['3.', '3'], ['0.000000000000000001', '0.000000000000000001']])(
    'accepts %s', (input, scai) => expect(parsePrice(input)).toBe(parseEther(scai)));

  it.each(['', '0', '0.0', '-1', '1e5', '1,5', 'abc', '.', '1.2.3', '0x10', '0.0000000000000000001', '9'.repeat(60)])(
    'refuses "%s"', (input) => expect(parsePrice(input)).toBeNull());
});

describe('metadata of unknown origin', () => {
  it('replaces fields that are missing or not text', () => {
    expect(readMetadata({ name: { evil: true }, description: ['x'], image: 5 }, 7)).toEqual({
      name: 'Asset #7', description: 'No description provided.', image: '',
    });
  });

  it('understands the older imageURL field', () => {
    expect(readMetadata({ name: 'A', imageURL: `ipfs://${V0}` }, 1).image).toBe(`ipfs://${V0}`);
  });

  it.each([null, 'text', 12])('refuses %s', (json) => expect(() => readMetadata(json, 1)).toThrow());
});

describe('details that are stored in the token', () => {
  const details = { name: 'Größe "1" 🚀', description: 'Line 1\nLine 2, with a comma', image: `ipfs://${V1}` };

  it('come back exactly as they were written', () => {
    expect(readTokenUri(createTokenUri(details), 1)).toEqual(details);
  });

  it('can also be written without base64', () => {
    expect(readTokenUri(`data:application/json;utf8,${encodeURIComponent(JSON.stringify(details))}`, 1)).toEqual(details);
    expect(readTokenUri('data:application/json,{"name":"A, B"}', 1).name).toBe('A, B');
  });

  it.each(['data:', 'data:application/json;base64,%%%', 'data:application/json,{', 'data:application/json,5', 'data:,%E0%A4%A'])(
    'are marked as broken in %s', (uri) => expect(readTokenUri(uri, 1)).toEqual({ isFailed: true }));

  it('are not expected in other addresses', () => expect(readTokenUri(`ipfs://${V1}`, 1)).toBeNull());

  it('are refused before the mint when the contract would refuse them', () => {
    expect(createTokenUri({ ...details, description: 'x'.repeat(1000) }).length).toBeLessThanOrEqual(4096);
    expect(() => createTokenUri({ ...details, description: '🚀'.repeat(1000) })).toThrow('too long');
  });
});

describe('error messages', () => {
  const reverted = (data) => new BaseError('call failed', {
    cause: new ContractFunctionRevertedError({ abi: NFTMarketplaceABI, functionName: 'createMarketSale', data }),
  });

  it('explains a rejected request', () => {
    const error = new BaseError('failed', { cause: new UserRejectedRequestError(new Error('User denied')) });
    expect(describeError(error)).toMatch(/rejected/);
    expect(describeError({ code: 4001 })).toMatch(/rejected/);
  });

  it('has a sentence for every error that the site can cause in the contract', () => {
    const outsideTheSite = ['NothingToWithdraw', 'InvalidRecipient', 'OwnershipCannotBeRenounced', 'UseResellTokenToList'];
    const names = NFTMarketplaceABI.filter(({ type }) => type === 'error').map(({ name }) => name);
    expect(names).toHaveLength(11);
    for (const errorName of names.filter((name) => !outsideTheSite.includes(name))) {
      const text = describeError(reverted(encodeErrorResult({ abi: NFTMarketplaceABI, errorName })));
      expect(text, errorName).toMatch(/^[A-Z][^()]+\.$/);
    }
    expect(describeError(reverted(`0x${'00'.repeat(4)}`))).toEqual(expect.any(String));
  });

  it('explains a network that does not answer', () => {
    const error = new BaseError('failed', { cause: new HttpRequestError({ url: 'https://node.test' }) });
    expect(describeError(error)).toMatch(/network did not answer/);
  });

  it('explains missing funds', () => {
    expect(describeError(new BaseError('failed', { details: 'insufficient funds for gas * price + value' }))).toMatch(/Not enough SCAI/);
  });

  it('falls back to the message', () => {
    expect(describeError(new Error('The image is too large.'))).toBe('The image is too large.');
    expect(describeError(undefined, 'Minting failed')).toBe('Minting failed');
  });
});
