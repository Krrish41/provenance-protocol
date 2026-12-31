import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { encodeAbiParameters, encodeEventTopics, parseEther, zeroAddress } from 'viem';
import { edgePath, fingerprint, toothLengths } from '../../src/seal/shape';
import { MARKETPLACE_ADDRESS as MARKET, NFTMarketplaceABI as abi } from '../../src/utils/contract';
import { fetchHistory, readHistory } from '../../src/utils/history';
import { within } from '../../src/utils/within';

const HASH = '0xefb9c9ebf0e3f6dea166453b7078f9134cf88f9520bb8e8ca34486c985bc3a4a';
const [ANNA, BEN] = ['0x1111111111111111111111111111111111111111', '0x2222222222222222222222222222222222222222'];

describe('the edge of the seal', () => {
  it('has one tooth for each character, the shortest for 0 and the longest for f', () => {
    const lengths = toothLengths(`0x0f8${'0'.repeat(61)}`);
    expect(lengths).toHaveLength(64);
    expect(lengths[0]).toBe(Math.min(...lengths));
    expect(lengths[1]).toBe(Math.max(...lengths));
    expect(lengths[2]).toBeGreaterThan(lengths[0]);
    expect(lengths[2]).toBeLessThan(lengths[1]);
  });

  it('is the same for the same hash and another one for another hash', () => {
    expect(edgePath(HASH)).toBe(edgePath(HASH.toUpperCase().replace('0X', '0x')));
    expect(edgePath(HASH)).not.toBe(edgePath(HASH.replace(/a$/, 'b')));
  });

  it.each([null, undefined, '', '0x12', `${HASH}0`, HASH.replace('e', 'x')])('is smooth without a real hash: %s', (hash) => {
    expect(toothLengths(hash)).toBeNull();
    expect(edgePath(hash)).not.toMatch(/NaN|undefined/);
  });
});

it('the fingerprint of an address has a ring for each of its 20 bytes and shows their bits', () => {
  const segments = fingerprint(`0x${'00'.repeat(18)}ff80`);
  expect(segments).toHaveLength(20 * 8);
  const isOn = (ring) => segments.slice(ring * 8, ring * 8 + 8).map((segment) => Number(segment.isOn)).join('');
  expect([isOn(0), isOn(18), isOn(19)]).toEqual(['00000000', '11111111', '10000000']);
});

/* ---------- The history of a token ---------- */

const record = (eventName, args, data, { block = 1, index = 0 } = {}) => ({
  address: MARKET,
  topics: [...encodeEventTopics({ abi, eventName, args }), null, null].slice(0, 4),
  data: data === undefined ? '0x' : encodeAbiParameters([{ type: 'uint256' }], [data]),
  blockNumber: `0x${block.toString(16)}`,
  logIndex: index ? `0x${index.toString(16)}` : '0x',
  timeStamp: `0x${(1_800_000_000 + block).toString(16)}`,
  transactionHash: HASH,
});
const tokenId = 7n;
const MINT = [
  record('Transfer', { from: zeroAddress, to: ANNA, tokenId }),
  record('Transfer', { from: ANNA, to: MARKET, tokenId }, undefined, { index: 1 }),
  record('ItemListed', { tokenId, seller: ANNA }, parseEther('1.5'), { index: 2 }),
];
const SALE = [
  record('Transfer', { from: MARKET, to: BEN, tokenId }, undefined, { block: 2 }),
  record('ItemSold', { tokenId, seller: ANNA, buyer: BEN }, parseEther('1.5'), { block: 2, index: 1 }),
];

describe('the history of a token', () => {
  it('is told in the right order, without the steps inside the marketplace', () => {
    const gift = record('Transfer', { from: BEN, to: ANNA, tokenId }, undefined, { block: 3 });
    expect(readHistory([gift, ...SALE, ...MINT].reverse())).toEqual([
      { kind: 'minted', who: ANNA, time: 1_800_000_001_000, hash: HASH },
      { kind: 'listed', who: ANNA, price: '1.5', time: 1_800_000_001_000, hash: HASH },
      { kind: 'sold', who: BEN, price: '1.5', time: 1_800_000_002_000, hash: HASH },
      { kind: 'sent', who: ANNA, time: 1_800_000_003_000, hash: HASH },
    ]);
  });

  it('knows a listing that was taken back, and ignores unknown events', () => {
    const cancel = [
      record('Transfer', { from: MARKET, to: ANNA, tokenId }, undefined, { block: 2 }),
      record('ListingCanceled', { tokenId, seller: ANNA }, undefined, { block: 2, index: 1 }),
      { ...record('ListingCanceled', { tokenId, seller: ANNA }), topics: [`0x${'9'.repeat(64)}`, null, null, null] },
    ];
    expect(readHistory([...MINT, ...cancel]).map(({ kind }) => kind)).toEqual(['minted', 'listed', 'unlisted']);
  });

  describe('from the explorer', () => {
    let answers;
    beforeEach(() => vi.stubGlobal('fetch', vi.fn(async (url) => answers(new URL(url).searchParams))));
    afterEach(() => vi.unstubAllGlobals());
    const json = (body, status = 200) => new Response(JSON.stringify(body), { status });

    it('asks for the events and the transfers of this token', async () => {
      const topic = `0x${'7'.padStart(64, '0')}`;
      answers = (query) => json({ result: query.get('topic1') === topic ? [MINT[2]] : query.get('topic3') === topic ? MINT.slice(0, 2) : [] });
      expect((await fetchHistory(7)).map(({ kind }) => kind)).toEqual(['minted', 'listed']);
    });

    it.each([
      ['fails', () => json({}, 500)],
      ['sends an error instead of a list', () => json({ result: null, message: 'NOTOK' })],
      ['does not know the token yet', () => json({ result: [] })],
    ])('is an error if the explorer %s', async (_, answer) => {
      answers = answer;
      await expect(fetchHistory(7)).rejects.toThrow();
    });
  });
});

it('nothing is waited for without an end', async () => {
  vi.useFakeTimers();
  try {
    const never = expect(within(5000, new Promise(() => {}), 'Too slow')).rejects.toThrow('Too slow');
    await vi.advanceTimersByTimeAsync(5000);
    await never;
    await expect(within(5000, Promise.resolve('fast'))).resolves.toBe('fast');
    expect(vi.getTimerCount()).toBe(0);
  } finally {
    vi.useRealTimers();
  }
});
