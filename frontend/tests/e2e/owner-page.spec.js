import { spawn } from 'node:child_process';
import { mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { request as httpRequest } from 'node:http';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { parseEther, parseGwei } from 'viem';
import { addWallet, chain, expect, FEE, test as base, workerRpc } from './helpers.js';

const SERVER = fileURLToPath(new URL('../../../contracts/owner-page/server.js', import.meta.url));

/** Starts the owner page like "npm run owner-page", but for the local chain and with its own address file. */
const test = base.extend({
  ownerPage: async ({}, use) => { // eslint-disable-line no-empty-pattern
    const folder = mkdtempSync(join(tmpdir(), 'owner-page-'));
    const file = join(folder, 'deployment.json');
    writeFileSync(file, '{ "address": null }');
    const port = 5210 + Number(process.env.TEST_PARALLEL_INDEX);
    const server = spawn(process.execPath, [SERVER], { env: { ...process.env, OWNER_PAGE_PORT: port, OWNER_PAGE_RPC: workerRpc, OWNER_PAGE_DEPLOYMENT: file } });
    let errors = '';
    server.stderr.on('data', (text) => { errors += text; });
    const closed = new Promise((resolve) => { server.once('close', resolve); });
    await Promise.race([
      new Promise((resolve) => { server.stdout.once('data', resolve); }),
      closed.then(() => { throw new Error(`The owner page did not start: ${errors}`); }),
    ]);
    const snapshot = await chain.snapshot();
    const [owner, other] = await chain.getAddresses();
    await use({ url: `http://127.0.0.1:${port}`, port, owner, other, savedAddress: () => JSON.parse(readFileSync(file, 'utf8')).address });
    await chain.setAutomine(true);
    await chain.revert({ id: snapshot });
    server.kill();
    await closed; // the next test uses the same port
    rmSync(folder, { recursive: true });
  },
});

const artifact = JSON.parse(readFileSync(new URL('../../../contracts/artifacts/contracts/NFTMarketplace.sol/NFTMarketplace.json', import.meta.url), 'utf8'));

const open = async (page, { url }, account, options) => {
  await addWallet(page, account, { rpc: workerRpc, blockMemory: 20_000, ...options });
  await page.goto(url);
  await page.getByRole('button', { name: 'Connect wallet' }).click();
};

test('deploys the contract, points the website to it and manages it', async ({ page, ownerPage }) => {
  await open(page, ownerPage, ownerPage.owner, { chainId: 1, knowsSCAI: false }); // starts on another network
  await page.evaluate(() => { window.testWallet.rejectNext = true; });
  await page.getByRole('button', { name: 'Deploy contract' }).click();
  await expect(page.getByText('You rejected the request in your wallet. Nothing was sent.')).toBeVisible();
  expect(ownerPage.savedAddress()).toBeNull();

  await page.getByRole('button', { name: 'Deploy contract' }).click();
  await expect(page.getByText('Done.')).toBeVisible();
  const address = ownerPage.savedAddress();
  await expect(page.getByText(`The marketplace is at ${address}`)).toBeVisible();
  await expect(page.getByRole('button', { name: 'Deploy contract' })).toBeHidden();

  const read = (functionName) => chain.readContract({ address, abi: artifact.abi, functionName });
  expect(await read('owner')).toBe(ownerPage.owner);

  // Fees
  await expect(page.getByRole('button', { name: 'Withdraw to my wallet' })).toBeDisabled();
  const mint = (value) => chain.writeContract({ address, abi: artifact.abi, functionName: 'createToken', args: ['ipfs://x', 1n], value, account: ownerPage.other });
  await mint(FEE);
  await mint(FEE);
  await page.reload();
  await page.getByRole('button', { name: 'Connect wallet' }).click();
  await expect(page.locator('#fees')).toHaveText('0.05 SCAI');
  await page.getByRole('button', { name: 'Withdraw to my wallet' }).click();
  await expect(page.locator('#fees')).toHaveText('0.0 SCAI');
  expect(await chain.getBalance({ address })).toBe(0n);

  // Fee of zero, and texts that are no fee
  for (const wrong of ['', '-1', '1,5', 'abc', '0.0000000000000000001']) {
    await page.getByLabel(/New fee in SCAI/).fill(wrong);
    await page.getByRole('button', { name: 'Change listing fee' }).click();
    await expect(page.getByText('Enter a fee such as 0.025.')).toBeVisible();
  }
  await page.getByLabel(/New fee in SCAI/).fill('0');
  await page.getByRole('button', { name: 'Change listing fee' }).click();
  await expect(page.locator('#fee')).toHaveText('0.0 SCAI');
  expect(await read('listingPrice')).toBe(0n);

  // A new owner has to accept first, and the offer can be taken back.
  await page.getByLabel(/Hand over to this wallet/).fill('0x123');
  await page.getByRole('button', { name: 'Offer ownership' }).click();
  await expect(page.getByText("Enter the address of the new owner's wallet.")).toBeVisible();
  await page.getByLabel(/Hand over to this wallet/).fill(ownerPage.other);
  await page.getByRole('button', { name: 'Offer ownership' }).click();
  await expect(page.locator('#pending')).toHaveText(ownerPage.other);
  await page.getByRole('button', { name: 'Take the offer back' }).click();
  await expect(page.locator('#pending')).toBeHidden();
  expect(await read('owner')).toBe(ownerPage.owner);
});

test('a new owner accepts, and strangers can change nothing', async ({ page, context, ownerPage }) => {
  await open(page, ownerPage, ownerPage.owner);
  await page.getByRole('button', { name: 'Deploy contract' }).click();
  await expect(page.getByText('Done.')).toBeVisible();

  const second = await context.newPage();
  await open(second, ownerPage, ownerPage.other);
  await expect(second.getByText(/This wallet is not the owner/)).toBeVisible();
  for (const name of ['Withdraw to my wallet', 'Change listing fee', 'Offer ownership']) {
    await expect(second.getByRole('button', { name })).toBeDisabled();
  }
  await page.getByLabel(/Hand over to this wallet/).fill(ownerPage.other);
  await page.getByRole('button', { name: 'Offer ownership' }).click();
  await expect(page.locator('#pending')).toBeVisible();
  await second.reload();
  await second.getByRole('button', { name: 'Connect wallet' }).click();
  await second.getByRole('button', { name: 'Accept ownership' }).click();
  await expect(second.locator('#owner')).toHaveText(ownerPage.other);
  await expect(second.getByRole('button', { name: 'Change listing fee' })).toBeEnabled();
});

test('a reload during a slow deployment does not lead to a second contract', async ({ page, ownerPage }) => {
  await open(page, ownerPage, ownerPage.owner);
  await chain.setAutomine(false);
  await page.getByRole('button', { name: 'Deploy contract' }).click();
  await expect(page.getByText('The deployment was sent. Waiting for the network...')).toBeVisible();

  await page.reload();
  await page.getByRole('button', { name: 'Connect wallet' }).click();
  await expect(page.getByText(/A deployment was already sent/)).toBeVisible();
  await expect(page.getByText('The deployment was sent. Waiting for the network...')).toBeVisible();
  await expect(page.getByRole('button', { name: 'Deploy contract' })).toBeDisabled();
  expect(ownerPage.savedAddress()).toBeNull();

  await chain.mine({ blocks: 1 });
  await expect(page.getByText('Done.')).toBeVisible();
  expect(await chain.getCode({ address: ownerPage.savedAddress() })).toBe(artifact.deployedBytecode);
  expect(await page.evaluate(() => window.testWallet.requests)).not.toContain('eth_sendTransaction');
});

test('node errors, "Speed up" and "Cancel" in the wallet do not confuse the page', async ({ page, ownerPage }) => {
  const { owner } = ownerPage;
  const sent = page.getByText(/^(Sent\.|The deployment was sent\.) Waiting for the network/);
  /** A wallet replaces a waiting transaction by sending another one with the same number and a higher gas price. */
  const replace = async (transaction) => {
    await expect(sent).toBeVisible();
    const nonce = await chain.getTransactionCount({ address: owner });
    await chain.sendTransaction({ account: owner, value: 0n, ...transaction, nonce, gasPrice: parseGwei('50'), type: 'legacy' });
    await chain.mine({ blocks: 1 });
  };

  // Reading fails at first, and the next try works.
  await page.route(`${ownerPage.url}/deployment.json`, (route) => route.abort(), { times: 1 });
  await open(page, ownerPage, owner, { blockMemory: 2_000 });
  await expect(page.locator('#message.bad')).toBeVisible();
  await expect(page.getByRole('button', { name: 'Deploy contract' })).toBeHidden();
  await page.getByRole('button', { name: 'Connect wallet' }).click();

  await chain.setAutomine(false);
  await page.getByRole('button', { name: 'Deploy contract' }).click();
  await replace({ to: owner }); // "Cancel"
  await expect(page.getByText('The deployment has failed or was cancelled. You can deploy again.')).toBeVisible({ timeout: 15_000 });
  expect(ownerPage.savedAddress()).toBeNull();

  await page.getByRole('button', { name: 'Deploy contract' }).click();
  await replace({ data: artifact.bytecode }); // "Speed up"
  await expect(page.getByText('Done.')).toBeVisible({ timeout: 15_000 });
  expect(await chain.getCode({ address: ownerPage.savedAddress() })).toBe(artifact.deployedBytecode);

  const changeFee = async (fee) => {
    await page.getByLabel(/New fee in SCAI/).fill(fee);
    await page.getByRole('button', { name: 'Change listing fee' }).click();
  };
  await changeFee('0.7');
  await replace({ to: owner });
  await expect(page.getByText(/Your wallet has replaced this transaction/)).toBeVisible({ timeout: 15_000 });
  await expect(page.locator('#fee')).toHaveText('0.025 SCAI');

  let failures = 0;
  await page.route(`${workerRpc}/**`, (route) => {
    const isAboutReceipt = route.request().postData()?.includes('eth_getTransactionReceipt');
    return isAboutReceipt && ++failures <= 3 ? route.fulfill({ json: { jsonrpc: '2.0', id: 1, error: { code: -32000, message: 'overloaded' } } }) : route.fallback();
  });
  await changeFee('0.5');
  await expect(sent).toBeVisible();
  await chain.mine({ blocks: 1 });
  await expect(page.locator('#fee')).toHaveText('0.5 SCAI', { timeout: 15_000 });
  await expect(page.getByText('Done.')).toBeVisible();
  expect(failures).toBeGreaterThan(3);
});

test('the server refuses other websites and wrong contracts', async ({ ownerPage }) => {
  const ask = (method, path, headers = {}, body) => new Promise((resolve, reject) => {
    const request = httpRequest({ host: '127.0.0.1', port: ownerPage.port, method, path, headers }, (response) => {
      response.resume();
      resolve(response.statusCode);
    });
    request.on('error', reject);
    request.end(body);
  });
  const origin = ownerPage.url;
  const save = (address, headers) => ask('POST', '/deployment', { origin, ...headers }, JSON.stringify({ address }));

  const hash = await chain.deployContract({ abi: artifact.abi, bytecode: artifact.bytecode, account: ownerPage.owner });
  const { contractAddress } = await chain.waitForTransactionReceipt({ hash });

  expect(await save(contractAddress, { origin: 'https://evil.test' })).toBe(403);
  expect(await save(contractAddress, { host: 'evil.test' })).toBe(403);
  expect(await ask('GET', '/', { host: 'evil.test' })).toBe(403);
  expect(await save(ownerPage.owner)).toBe(409); // a wallet, not a contract
  expect(await save('0x123')).toBe(400);
  expect(await save({ toString: 1 })).toBe(400);
  expect(await ask('POST', '/deployment', { origin }, 'no json')).toBe(500);
  for (const path of ['/../package.json', '/server.js', '/.env', '/%2e%2e/hardhat.config.js', '/no-such-page.html', '/..%2findex.html']) {
    expect(await ask('GET', path), path).toBe(404);
  }
  expect(ownerPage.savedAddress()).toBeNull();
  expect(await save(contractAddress)).toBe(200);
  expect(ownerPage.savedAddress()).toBe(contractAddress);
  expect(await chain.readContract({ address: contractAddress, abi: artifact.abi, functionName: 'listingPrice' })).toBe(parseEther('0.025'));
});
