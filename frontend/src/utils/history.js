import { formatEther, parseEventLogs, zeroAddress } from 'viem';
import { EXPLORER_URL } from './chain';
import { MARKETPLACE_ADDRESS, NFTMarketplaceABI } from './contract';
import { within } from './within';

const isSame = (a, b) => a.toLowerCase() === b.toLowerCase();
// The explorer writes the number 0 as "0x".
const toNumber = (hex) => parseInt(hex, 16) || 0;

/**
 * Turns the events of one token into its story, oldest first. `kind` is minted, listed, sold, unlisted or sent (from
 * wallet to wallet, without the marketplace), `who` the wallet that did it or got the token.
 */
export function readHistory(records, market = MARKETPLACE_ADDRESS) {
  const logs = records.map((record) => ({
    address: record.address,
    data: record.data,
    topics: record.topics.filter(Boolean),
    transactionHash: record.transactionHash,
    time: toNumber(record.timeStamp) * 1000,
    block: toNumber(record.blockNumber),
    index: toNumber(record.logIndex),
  }));
  const events = parseEventLogs({ abi: NFTMarketplaceABI, logs }).sort((a, b) => a.block - b.block || a.index - b.index);

  return events.flatMap(({ eventName, args, time, transactionHash: hash }) => {
    switch (eventName) {
      case 'ItemListed': return [{ kind: 'listed', who: args.seller, price: formatEther(args.price), time, hash }];
      case 'ItemSold': return [{ kind: 'sold', who: args.buyer, price: formatEther(args.price), time, hash }];
      case 'ListingCanceled': return [{ kind: 'unlisted', who: args.seller, time, hash }];
      case 'Transfer':
        if (args.from === zeroAddress) return [{ kind: 'minted', who: args.to, time, hash }];
        // Into the marketplace and out of it: the events above tell why.
        return isSame(args.from, market) || isSame(args.to, market) ? [] : [{ kind: 'sent', who: args.to, time, hash }];
      default: return [];
    }
  });
}

/**
 * The story of one token from the explorer of SCAI. The nodes of the network cannot tell it, because they only search
 * a few thousand blocks at a time.
 */
export async function fetchHistory(tokenId) {
  const topic = `0x${tokenId.toString(16).padStart(64, '0')}`;
  const find = async (position) => {
    const query = new URLSearchParams({ module: 'logs', action: 'getLogs', fromBlock: '0', toBlock: 'latest', address: MARKETPLACE_ADDRESS, [position]: topic });
    const response = await fetch(`${EXPLORER_URL}/api?${query}`);
    if (!response.ok) throw new Error(`The explorer answered with ${response.status}`);
    const { result } = await response.json();
    if (!Array.isArray(result)) throw new Error('The explorer gave no list');
    return result;
  };
  // The events of the marketplace have the token in the first place, transfers have it in the third.
  const records = await within(15_000, Promise.all([find('topic1'), find('topic3')]));
  const history = readHistory(records.flat());
  if (history[0]?.kind !== 'minted') throw new Error('The explorer does not know this token yet');
  return history;
}
