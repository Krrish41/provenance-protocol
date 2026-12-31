import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { waitForReceipt } from '../../src/utils/waitForReceipt';

const WALLET = '0xAaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaa';
const MARKET = '0xBbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbb';
const buy = { from: WALLET.toLowerCase(), to: MARKET.toLowerCase(), input: '0x1234', value: '0xa' };
const cancel = { from: WALLET.toLowerCase(), to: WALLET.toLowerCase(), input: '0x', value: '0x0' };
const hex = (number) => `0x${number.toString(16)}`;

/** A chain with one node. The wallet has made three transactions before, and 100 blocks exist. */
function createChain() {
  const blocks = new Map();
  const chain = { latest: 100, made: 3, pending: [], isDown: false, asked: [] };
  const mined = () => [...blocks.values()].flat();
  /** Makes one block with these transactions. */
  chain.mine = (...transactions) => {
    blocks.set(++chain.latest, transactions.map((transaction) => ({ status: '0x1', ...transaction })));
    chain.made += transactions.filter(({ from }) => from === buy.from).length;
    chain.pending = chain.pending.filter(({ nonce }) => !transactions.some((transaction) => transaction.nonce === nonce));
  };
  chain.ask = async (method, [first]) => {
    chain.asked.push(method);
    if (chain.isDown) throw new Error('no answer');
    switch (method) {
      case 'eth_getTransactionReceipt': return mined().find(({ hash }) => hash === first) ?? null;
      case 'eth_getTransactionByHash': return [...mined(), ...chain.pending].find(({ hash }) => hash === first) ?? null;
      case 'eth_getTransactionCount': return hex(chain.made);
      case 'eth_blockNumber': return hex(chain.latest);
      case 'eth_getBlockByNumber': return chain.missingBlock === Number(first) ? null : { transactions: blocks.get(Number(first)) ?? [] };
      default: throw new Error(method);
    }
  };
  return chain;
}

describe('waitForReceipt', () => {
  let chain;
  let result; // 'waiting', a receipt, null or an error message
  let newHashes;
  const pass = (seconds) => vi.advanceTimersByTimeAsync(seconds * 1000);
  const send = () => {
    result = 'waiting';
    newHashes = [];
    waitForReceipt(chain.ask, { hash: '0xours', from: WALLET, to: MARKET, data: '0x1234', value: 10n, count: 3, block: 100 }, (hash) => newHashes.push(hash))
      .then((receipt) => { result = receipt; }, (error) => { result = error.message; });
  };

  beforeEach(() => {
    vi.useFakeTimers();
    chain = createChain();
    chain.pending = [{ ...buy, hash: '0xours', nonce: '0x3' }];
  });
  afterEach(() => vi.useRealTimers());

  it('returns the receipt once the transaction is in a block, without loading any block', async () => {
    send();
    await pass(4);
    expect(result).toBe('waiting');
    chain.mine({ ...buy, hash: '0xours', nonce: '0x3' });
    await pass(1);
    expect(result).toMatchObject({ hash: '0xours', status: '0x1' });
    expect(chain.asked).not.toContain('eth_getBlockByNumber');
  });

  it('keeps asking while the node does not answer', async () => {
    chain.isDown = true;
    send();
    chain.mine({ ...buy, hash: '0xours', nonce: '0x3', status: '0x0' });
    await pass(60);
    expect(result).toBe('waiting');
    chain.isDown = false;
    await pass(1);
    expect(result).toMatchObject({ hash: '0xours', status: '0x0' });
  });

  describe.each([
    ['after it was seen', async () => { send(); await pass(3); }],
    ['before any node has seen it', async () => { chain.pending = []; send(); }],
    ['while the node did not answer', async () => { chain.isDown = true; send(); await pass(10); }],
  ])('when the wallet replaces the transaction %s', (_, start) => {
    const afterwards = async () => { chain.isDown = false; await pass(2); };

    it('follows "Speed up" to the new transaction', async () => {
      await start();
      chain.mine();
      chain.mine({ ...buy, hash: '0xfaster', nonce: '0x3' });
      chain.mine();
      await afterwards();
      expect(result).toMatchObject({ hash: '0xfaster' });
      expect(newHashes).toEqual(['0xfaster']);
    });

    it('notices "Cancel"', async () => {
      await start();
      chain.mine();
      chain.mine({ ...cancel, hash: '0xcancel', nonce: '0x3' });
      chain.mine();
      await afterwards();
      expect(result).toBeNull();
    });
  });

  it('does not take other transactions of the wallet for a replacement', async () => {
    // Two were still waiting before ours: another app's, and the very same call from another tab.
    chain.pending = [{ ...buy, hash: '0xours', nonce: '0x5' }];
    send();
    await pass(2);
    chain.mine({ ...cancel, hash: '0xother', nonce: '0x3' });
    chain.mine({ ...buy, hash: '0xtwin', nonce: '0x4' }, { ...buy, from: '0xstranger', hash: '0xstranger', nonce: '0x5' });
    await pass(5);
    expect(result).toBe('waiting');
    chain.mine({ ...buy, hash: '0xours', nonce: '0x5' });
    await pass(1);
    expect(result).toMatchObject({ hash: '0xours' });
    expect(newHashes).toEqual([]);
  });

  it('looks at every block, also when the node does not have one of them yet', async () => {
    send();
    await pass(2);
    chain.mine({ ...buy, hash: '0xfaster', nonce: '0x3' });
    chain.missingBlock = 101;
    for (let i = 0; i < 8; i++) chain.mine();
    await pass(3);
    expect(result).toBe('waiting');
    chain.missingBlock = null;
    await pass(1);
    expect(result).toMatchObject({ hash: '0xfaster' });
  });

  it('gives up after five minutes and says what to do', async () => {
    send();
    await pass(5 * 60 - 1);
    expect(result).toBe('waiting');
    await pass(10);
    expect(result).toMatch(/may still go through: check the explorer/);
  });

  it('still finds the result when the phone has slept for an hour', async () => {
    send();
    await pass(2);
    chain.mine({ ...buy, hash: '0xours', nonce: '0x3' });
    vi.setSystemTime(Date.now() + 60 * 60_000);
    chain.isDown = true; // not online again at once
    await pass(2);
    expect(result).toBe('waiting');
    chain.isDown = false;
    await pass(1);
    expect(result).toMatchObject({ hash: '0xours' });
  });
});
