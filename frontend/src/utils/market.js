import { encodeFunctionData, formatEther, parseEther, zeroAddress } from 'viem';
import {
  getBalance, getClient, getConnection, readContract, simulateContract, switchChain, writeContract,
} from 'wagmi/actions';
import { ensureSCAINetwork, SCAI_CHAIN_ID } from './chain';
import { MARKETPLACE_ADDRESS, marketplace } from './contract';
import { isRevert, NETWORK_PROBLEM, NOT_ENOUGH_FUNDS } from './errors';
import { readTokenUri } from './metadata';
import { waitForReceipt } from './waitForReceipt';
import { within } from './within';

const onSCAI = { ...marketplace, chainId: SCAI_CHAIN_ID };
const read = (config, functionName, args = []) => readContract(config, { ...onSCAI, functionName, args });
const askNode = (config) => (method, params) => getClient(config, { chainId: SCAI_CHAIN_ID }).request({ method, params });

/* ---------- Reading ---------- */

export const PAGE_SIZE = 24;

function toItem({ tokenId, seller, holder, price, uri }) {
  const isListed = seller !== zeroAddress;
  return {
    tokenId: Number(tokenId),
    // While an asset is listed, the contract holds it for the seller.
    owner: (isListed ? seller : holder).toLowerCase(),
    isListed,
    price: formatEther(price),
    uri,
    details: readTokenUri(uri, Number(tokenId)),
  };
}

/** One page of a list, newest first. `before` is the last token of the previous page, or 0 for the first page. */
async function fetchPage(config, functionName, args, before) {
  return (await read(config, functionName, [...args, BigInt(before), BigInt(PAGE_SIZE)])).map(toItem);
}

export const fetchMarketPage = (config, before) => fetchPage(config, 'fetchMarketItems', [], before);
export const fetchListedPage = (config, account, before) => fetchPage(config, 'fetchItemsListedBy', [account], before);
export const fetchHeldPage = (config, account, before) => fetchPage(config, 'fetchItemsHeldBy', [account], before);

/** One token by its number, or null if there is none. */
export async function fetchItem(config, tokenId) {
  const id = BigInt(tokenId);
  try {
    const [[seller, price], holder, uri] = await Promise.all([
      read(config, 'listings', [id]), read(config, 'ownerOf', [id]), read(config, 'tokenURI', [id]),
    ]);
    return toItem({ tokenId, seller, holder, price, uri });
  } catch (error) {
    if (isRevert(error)) return null;
    throw error;
  }
}

export const fetchMarketCount = async (config) => Number(await read(config, 'balanceOf', [MARKETPLACE_ADDRESS]));
export const fetchListedCount = async (config, account) => Number(await read(config, 'listedCount', [account]));
export const fetchHeldCount = async (config, account) => Number(await read(config, 'balanceOf', [account]));
export const fetchListingFee = (config) => read(config, 'listingPrice');

/* ---------- Writing ---------- */

/** The longest that a visitor waits before a transaction: for the listing fee and for the trial run. */
export const CHECK_TIME = 30_000;
const inTime = (promise) => within(CHECK_TIME / 2, promise, NETWORK_PROBLEM);

export const askListingFee = (config) => inTime(fetchListingFee(config));

/** Asks the wallet to change to SCAI if it is on another network. */
export const switchToSCAI = (config) => ensureSCAINetwork(getConnection(config).chainId, (chain) => switchChain(config, chain));

/** Turns the text of a price field into wei, or null if it is not a price above zero. */
export function parsePrice(input) {
  const value = String(input).trim();
  if (!/^(\d{1,20}(\.\d*)?|\.\d+)$/.test(value) || (value.split('.')[1]?.length ?? 0) > 18) return null;
  const wei = parseEther(value);
  return wei > 0n ? wei : null;
}

/** Runs a marketplace call without sending it. Throws the reason if it would fail. Returns what waitForReceipt() starts from. */
export async function checkCall(config, call) {
  await switchToSCAI(config);
  const { address: from } = getConnection(config);
  const ask = askNode(config);
  const [balance, count, block] = await inTime(Promise.all([
    // Checked here as well, because not every node looks at the balance during a trial run.
    getBalance(config, { address: from, chainId: SCAI_CHAIN_ID }),
    ask('eth_getTransactionCount', [from, 'latest']),
    ask('eth_blockNumber', []),
    simulateContract(config, { ...onSCAI, ...call, account: from }),
  ]));
  if (balance.value < (call.value ?? 0n)) throw new Error(NOT_ENOUGH_FUNDS);
  return { from, count: Number(count), block: Number(block) };
}

/**
 * Sends a marketplace call and waits until it is confirmed. Throws if it is rejected, reverted or cancelled. Returns the
 * token that it was about.
 */
export async function sendCall(config, { onChecked, onSent, ...call }) {
  const before = await checkCall(config, call);
  onChecked?.();
  const hash = await writeContract(config, { ...onSCAI, ...call });
  onSent?.(hash);

  const content = { to: MARKETPLACE_ADDRESS, data: encodeFunctionData({ ...marketplace, ...call }), value: call.value ?? 0n };
  const receipt = await waitForReceipt(askNode(config), { hash, ...before, ...content }, onSent);
  if (!receipt) throw new Error('The transaction was cancelled in the wallet.');
  if (Number(receipt.status) === 0) {
    await checkCall(config, call); // a trial run of the same call tells the reason
    throw new Error('The network refused the transaction. You only paid the network fee. Please try again.');
  }
  // A Transfer event has the token in its fourth place.
  return { tokenId: Number(receipt.logs.find(({ topics }) => topics.length === 4)?.topics[3] ?? 0) };
}
