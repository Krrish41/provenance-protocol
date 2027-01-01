import { readFileSync } from 'node:fs';
import { test as base, expect } from '@playwright/test';
import { createTestClient, http, parseEther, publicActions, walletActions } from 'viem';
import { hardhat } from 'viem/chains';
import { MARKET, RPC, rpcOfWorker } from './constants.js';

const artifact = JSON.parse(readFileSync(new URL('../../../contracts/artifacts/contracts/NFTMarketplace.sol/NFTMarketplace.json', import.meta.url), 'utf8'));
const PIXEL = Buffer.from('iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mNk+M9QDwADhgGAWjR9awAAAABJRU5ErkJggg==', 'base64');

export const FEE = parseEther('0.025');
export const image = { name: 'art.png', mimeType: 'image/png', buffer: PIXEL };

export const workerRpc = rpcOfWorker(Number(process.env.TEST_PARALLEL_INDEX ?? 0));
export const chain = createTestClient({ chain: { ...hardhat, id: 34 }, mode: 'hardhat', transport: http(workerRpc), pollingInterval: 50 })
  .extend(publicActions).extend(walletActions);

const cidOf = (number) => `bafybei${number.toString(2).padStart(52, '0').replaceAll('0', 'a').replaceAll('1', 'b')}`;

/** A wallet extension for the page: it forwards to the local chain and can refuse or be on another network. */
function installWallet({ rpc, account, chainId, rdns, otherWalletInFront, knowsSCAI = true, blockMemory = 0 }) {
  const listeners = {};
  const emit = (event, value) => (listeners[event] ?? []).forEach((listener) => listener(value));
  const fail = (code, message) => Object.assign(new Error(message), { code });
  const state = { chainId, rejectNext: false, requests: [] };
  window.testWallet = state;
  state.changeAccount = (next) => { account = next; emit('accountsChanged', [next]); };

  const askNode = async (method, params = []) => {
    const response = await fetch(rpc, { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify({ jsonrpc: '2.0', id: 1, method, params }) });
    const { result, error } = await response.json();
    if (error) throw fail(error.code, error.message);
    return result;
  };
  // MetaMask answers from the newest block that it knows. It looks for a newer one every 20 seconds, or when it sees a receipt from one.
  let knownBlock = null;
  if (blockMemory) setInterval(() => { knownBlock = null; }, blockMemory);

  const wallet = {
    isMetaMask: true,
    on: (event, listener) => { (listeners[event] ??= []).push(listener); },
    removeListener: (event, listener) => { listeners[event] = (listeners[event] ?? []).filter((l) => l !== listener); },
    request: async ({ method, params }) => {
      state.requests.push(method);
      if (['eth_sendTransaction', 'eth_requestAccounts', 'wallet_switchEthereumChain'].includes(method) && state.rejectNext) {
        state.rejectNext = false;
        throw fail(4001, 'User rejected the request.');
      }
      switch (method) {
        // Like a real wallet: no account is visible until the user has approved this site once.
        case 'eth_accounts': return localStorage.getItem('test-wallet-approved') ? [account] : [];
        case 'eth_requestAccounts':
          localStorage.setItem('test-wallet-approved', 'yes');
          return [account];
        case 'eth_chainId': return `0x${state.chainId.toString(16)}`;
        case 'wallet_requestPermissions': throw fail(-32601, 'Method not found');
        case 'wallet_addEthereumChain':
          state.addedChain = params[0];
          knowsSCAI = true;
          return wallet.request({ method: 'wallet_switchEthereumChain', params });
        case 'wallet_switchEthereumChain':
          if (!knowsSCAI) throw fail(4902, 'Unrecognized chain ID.');
          state.chainId = Number(params[0].chainId);
          emit('chainChanged', params[0].chainId);
          return null;
        default: {
          const isRead = blockMemory && params?.at(-1) === 'latest';
          if (isRead) knownBlock ??= await askNode('eth_blockNumber');
          const result = await askNode(method, isRead ? [...params.slice(0, -1), knownBlock] : params);
          if (method === 'eth_getTransactionReceipt' && Number(result?.blockNumber) > Number(knownBlock)) knownBlock = result.blockNumber;
          return result;
        }
      }
    },
  };

  window.ethereum = otherWalletInFront ? { on() {}, removeListener() {}, request: async () => { throw fail(4001, 'wrong wallet was asked'); } } : wallet;
  if (rdns) {
    const detail = Object.freeze({ info: { uuid: '1', name: 'MetaMask', icon: 'data:image/svg+xml,<svg xmlns="http://www.w3.org/2000/svg"/>', rdns }, provider: wallet });
    const announce = () => window.dispatchEvent(new CustomEvent('eip6963:announceProvider', { detail }));
    window.addEventListener('eip6963:requestProvider', announce);
    announce();
  }
}

export const test = base.extend({
  // Accounts, a fresh contract and direct contract calls that go around the site.
  market: async ({ context }, use) => {
    await context.route(`${RPC}/**`, (route) => route.continue({ url: `${workerRpc}/` }));
    const snapshot = await chain.snapshot();
    const [deployer, seller, buyer, other] = await chain.getAddresses();
    const hash = await chain.deployContract({ abi: artifact.abi, bytecode: artifact.bytecode, account: deployer });
    expect((await chain.waitForTransactionReceipt({ hash })).contractAddress.toLowerCase()).toBe(MARKET.toLowerCase());

    const contract = { address: MARKET, abi: artifact.abi };
    const start = (account, functionName, args, value, options) => chain.writeContract({ ...contract, functionName, args, value, account, ...options });
    const send = async (...call) => {
      const { status } = await chain.waitForTransactionReceipt({ hash: await start(...call) });
      expect(status).toBe('success');
    };
    await use({
      owner: deployer, seller, buyer, other, start, send,
      read: (functionName, args) => chain.readContract({ ...contract, functionName, args }),
      mint: (account, uri, price = '1') => send(account, 'createToken', [uri, parseEther(price)], FEE),
    });
    await chain.setAutomine(true);
    await chain.revert({ id: snapshot });
  },

  // Stands in for the explorer of SCAI, with the events of the local chain. It is there in every test.
  explorer: [async ({ context }, use) => {
    const explorer = { isDown: false };
    await context.route('https://explorer.securechain.ai/api?**', async (route) => {
      if (explorer.isDown) return route.fulfill({ status: 503, body: 'down' });
      const query = new URL(route.request().url()).searchParams;
      const topics = [null, query.get('topic1'), null, query.get('topic3')];
      while (topics.at(-1) === null) topics.pop();
      const logs = await chain.request({ method: 'eth_getLogs', params: [{ address: query.get('address'), fromBlock: '0x0', toBlock: 'latest', topics }] });
      const result = await Promise.all(logs.map(async ({ topics: own, ...log }) => ({
        ...log,
        logIndex: log.logIndex === '0x0' ? '0x' : log.logIndex, // as the real one does it
        timeStamp: (await chain.request({ method: 'eth_getBlockByNumber', params: [log.blockNumber, false] })).timestamp,
        topics: [...own, null, null, null].slice(0, 4),
      })));
      return route.fulfill({ json: { message: 'OK', result, status: '1' }, headers: { 'access-control-allow-origin': '*' } });
    });
    await use(explorer);
  }, { auto: true }],

  // Stands in for the upload function, Vercel's picture service and all IPFS gateways.
  ipfs: async ({ context }, use) => {
    const files = new Map();
    const ipfs = {
      files,
      uploads: 0,
      uploadError: null,
      brokenGateways: [],
      add: (content, type = 'application/json') => {
        const cid = cidOf(files.size);
        files.set(cid, { body: typeof content === 'object' && !Buffer.isBuffer(content) ? JSON.stringify(content) : content, contentType: type });
        return `ipfs://${cid}`;
      },
    };
    ipfs.addNft = (name) => ipfs.add({ name, description: `About ${name}`, image: ipfs.add(PIXEL, 'image/png') });

    const isBroken = (address) => ipfs.brokenGateways.some((part) => address.includes(part));
    const answerWith = (route, url) => {
      const file = files.get(url.pathname.split('/')[2]);
      if (!file || isBroken(url.host)) return route.fulfill({ status: 404, body: 'not found' });
      return route.fulfill({ ...file, headers: { 'access-control-allow-origin': '*' } });
    };

    await context.route('**/api/upload', async (route) => {
      ipfs.uploads++;
      if (ipfs.uploadError) return route.fulfill(ipfs.uploadError);
      const uri = ipfs.add(route.request().postDataBuffer(), route.request().headers()['content-type']);
      return route.fulfill({ json: { cid: uri.slice(7) } });
    });
    await context.route('**/_vercel/image?**', (route) => {
      const source = new URL(new URL(route.request().url()).searchParams.get('url'));
      return isBroken('_vercel') ? route.fulfill({ status: 402, body: 'quota' }) : answerWith(route, source);
    });
    await context.route(/^https:\/\/[^/]+\/ipfs\//, (route) => answerWith(route, new URL(route.request().url())));
    await use(ipfs);
  },

  // Fails the test on any uncaught error and on any error in the console, except files that a test makes unavailable and
  // three remarks: Firefox comments on how three.js fills its textures, WebKit takes the font twice.
  // The third, "juggler", is Playwright's own part of Firefox.
  // Firefox also reports the fonts of the seal's worker. If a test leaves the page while they load, it names a cancelled
  // request (status 2152398850 is NS_BINDING_ABORTED). "Invalid font descriptor" came only in such tests.
  // The same happens to "ccip", a part of viem that is loaded after a failed call.
  page: async ({ page, context }, use) => {
    const allowed = /downloadable font: download failed.*status=2152398850|Invalid font descriptor|Loading failed for the module with source .*\/ccip-|Failed to load resource|ERR_FAILED|CORS request did not succeed|incurring lazy initialization|no further warnings will be reported for this WebGL context|WebGL context was lost|preloaded using link preload|chrome:\/\/juggler/;
    const errors = [];
    page.on('pageerror', (error) => errors.push(error.message));
    page.on('console', (message) => {
      if (['error', 'warning'].includes(message.type()) && !allowed.test(message.text())) errors.push(message.text());
    });
    // The gallery opens as a list everywhere, also in a browser that finds a graphics processor.
    await context.addInitScript(() => { if (location.protocol === 'http:') sessionStorage.setItem('gallery-view', sessionStorage.getItem('gallery-view') ?? 'list'); });
    await use(page);
    expect(errors).toEqual([]);
  },
});

export const addWallet = (page, account, options = {}) =>
  page.addInitScript(installWallet, { rpc: RPC, account, chainId: 34, ...options });

export async function connect(page) {
  await page.getByRole('button', { name: 'Connect wallet' }).first().click();
  await page.getByRole('dialog').getByRole('button', { name: 'MetaMask', exact: true }).click();
  await expect(page.getByRole('dialog')).toBeHidden();
}

export { expect };
