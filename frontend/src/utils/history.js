import { formatEther, parseEventLogs, zeroAddress } from 'viem';
import { EXPLORER_URL } from './chain';
import { MARKETPLACE_ADDRESS, NFTMarketplaceABI } from './contract';
import { within } from './within';

const isSame = (a, b) => a.toLowerCase() === b.toLowerCase();
// The explorer writes the number 0 as "0x".
const toNumber = (hex) => parseInt(hex, 16) || 0;

/**
 * Turns events of the marketplace into what has happened, oldest first. `kind` is minted, listed, sold, unlisted or sent
 * (from wallet to wallet, without the marketplace), `who` the wallet that did it or got the token.
 */
function readEvents(records, market) {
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

  const tell = ({ eventName, args, time, transactionHash: hash }) => {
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
  };
  return events.flatMap((event) => tell(event).map((step) => ({ tokenId: Number(event.args.tokenId), step })));
}

/** The story of one token, oldest first. */
export const readHistory = (records, market = MARKETPLACE_ADDRESS) => readEvents(records, market).map(({ step }) => step);

/** The stories of all tokens: a list of { tokenId, history }. */
export function readStories(records, market = MARKETPLACE_ADDRESS) {
  const stories = new Map();
  for (const { tokenId, step } of readEvents(records, market)) {
    if (!stories.has(tokenId)) stories.set(tokenId, []);
    stories.get(tokenId).push(step);
  }
  return [...stories].map(([tokenId, history]) => ({ tokenId, history }));
}

/**
 * What has happened last on the marketplace, newest first. A mint puts the piece up for sale in the same transaction, so
 * that is one entry with a price.
 */
export function latestOf(stories, amount) {
  return stories
    .flatMap(({ tokenId, history }) => history
      .filter(({ kind, hash }) => !(kind === 'listed' && history[0].kind === 'minted' && history[0].hash === hash))
      .map((step) => ({ tokenId, ...step, ...(step.kind === 'minted' && { price: history.find(({ kind, hash }) => kind === 'listed' && hash === step.hash)?.price }) })))
    .sort((a, b) => b.time - a.time || b.tokenId - a.tokenId)
    .slice(0, amount);
}

/** The explorer gives all events of a contract, or only those with a certain token in one place (`topic1`, `topic3`). */
async function findEvents(topics = {}) {
  const query = new URLSearchParams({ module: 'logs', action: 'getLogs', fromBlock: '0', toBlock: 'latest', address: MARKETPLACE_ADDRESS, ...topics });
  const response = await fetch(`${EXPLORER_URL}/api?${query}`);
  if (!response.ok) throw new Error(`The explorer answered with ${response.status}`);
  const { result } = await response.json();
  if (!Array.isArray(result)) throw new Error('The explorer gave no list');
  return result;
}

/**
 * The story of one token from the explorer of SCAI. The nodes of the network cannot tell it, because they only search
 * a few thousand blocks at a time.
 */
export async function fetchHistory(tokenId) {
  const topic = `0x${tokenId.toString(16).padStart(64, '0')}`;
  // The events of the marketplace have the token in the first place, transfers have it in the third.
  const records = await within(15_000, Promise.all([findEvents({ topic1: topic }), findEvents({ topic3: topic })]));
  const history = readHistory(records.flat());
  if (history[0]?.kind !== 'minted') throw new Error('The explorer does not know this piece yet');
  return history;
}

/** The stories of all tokens with one request. */
export const fetchStories = async () => readStories(await within(15_000, findEvents()));
