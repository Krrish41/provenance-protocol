const ASK_EVERY = 1000; // SCAI makes a block every 2 seconds
const GIVE_UP_AFTER = 5 * 60_000;
const LATE_TRIES = 5; // a phone may have slept until after that time, and its first requests often fail
const MAX_BLOCKS = 200; // more than SCAI makes in that time

const isSame = (a, b) => a?.toLowerCase() === b?.toLowerCase();

/**
 * Waits up to five minutes until a transaction is in a block and returns its receipt. A node that fails in the
 * meantime is asked again.
 *
 * "Speed up" in the wallet sends the same call again under a new hash. `onNewHash` gets that hash, and the wait goes on
 * with it. "Cancel" sends an empty transaction with the same nonce instead. Then the result is null.
 *
 * `ask(method, params)` sends one request to a node. `count` and `block` come from right before the transaction: how
 * many the wallet had made, and the newest block.
 */
export async function waitForReceipt(ask, { hash, from, to, data, value, count, block }, onNewHash) {
  const isSameCall = (other) => isSame(other.to, to) && isSame(other.input, data) && BigInt(other.value) === value;
  const isCancel = (other) => isSame(other.to, from) && BigInt(other.value) === 0n;
  const giveUpAt = Date.now() + GIVE_UP_AFTER;
  let triesLeft = LATE_TRIES;
  let nonce = null; // unknown until a node has seen the transaction

  for (;;) {
    try {
      const [receipt, transaction, made, latest] = await Promise.all([
        ask('eth_getTransactionReceipt', [hash]),
        ask('eth_getTransactionByHash', [hash]),
        ask('eth_getTransactionCount', [from, 'latest']),
        ask('eth_blockNumber', []),
      ]);
      if (receipt) return receipt;
      if (transaction) nonce = Number(transaction.nonce);

      if (Number(made) > (nonce ?? count)) {
        // The wallet has made another transaction. The new blocks tell if it took the place of this one.
        const first = Math.max(block + 1, Number(latest) - MAX_BLOCKS);
        const numbers = Array.from({ length: Math.max(Number(latest) - first + 1, 0) }, (_, index) => `0x${(first + index).toString(16)}`);
        const blocks = await Promise.all(numbers.map((number) => ask('eth_getBlockByNumber', [number, true])));
        const other = blocks.flatMap(({ transactions }) => transactions).find((candidate) => isSame(candidate.from, from) && !isSame(candidate.hash, hash)
          && (nonce === null ? isSameCall(candidate) || isCancel(candidate) : Number(candidate.nonce) === nonce));
        block = Number(latest);
        if (other && !isSameCall(other)) return null;
        if (other) {
          hash = other.hash;
          onNewHash?.(hash);
          continue;
        }
      }
    } catch {
      // The node has failed, or does not have the newest block yet. It is asked again.
    }
    if (Date.now() > giveUpAt && --triesLeft === 0) {
      throw new Error('The network is slow. Your transaction was sent and may still go through: check the explorer before you retry.');
    }
    await new Promise((resolve) => { setTimeout(resolve, ASK_EVERY); });
  }
}
