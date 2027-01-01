import { deflateSync } from 'node:zlib';
import { parseEther, parseGwei } from 'viem';
import { RPC } from './constants.js';
import { addWallet, chain, connect, expect, FEE, image, test } from './helpers.js';

const readDetails = (uri) => JSON.parse(Buffer.from(uri.split(',')[1], 'base64').toString('utf8'));

async function fillMintForm(page, { name = 'First Light', description = 'A test picture', price = '1.5', file = image } = {}) {
  await page.getByLabel('Name', { exact: true }).fill(name);
  await page.getByLabel('Description').fill(description);
  await page.getByLabel('Price (SCAI)').fill(price);
  await page.getByLabel('Image', { exact: true }).setInputFiles(file);
  await expect(page.getByRole('img', { name: 'Preview' })).toBeVisible();
}

async function openMintForm(page, account) {
  await addWallet(page, account);
  await page.goto('/mint');
  await connect(page);
}

/** Moves the mouse onto a card and waits until its panel stands still. Before that, Playwright scrolls to reach a button, and the card slides away. */
async function openPanel(page, name) {
  const heading = page.getByRole('heading', { name });
  await heading.evaluate((element) => element.scrollIntoView({ block: 'center', behavior: 'instant' })); // clear of the fixed menu bar
  await heading.hover();
  await page.getByText('Manage piece').evaluate((title) => Promise.all(title.closest('.animate-slide').getAnimations().map(({ finished }) => finished)));
}

const submit = (page) => page.getByRole('button', { name: 'Mint and put up for sale' }).click();

test('the form suggests names from the colours of the picture', async ({ page, market }) => {
  await openMintForm(page, market.seller);
  const name = page.getByLabel('Name', { exact: true });
  const example = await name.getAttribute('placeholder');
  await expect(name).not.toHaveAttribute('placeholder', example); // it changes by itself
  await page.getByLabel('Image', { exact: true }).setInputFiles(image);
  const ideas = page.getByRole('group', { name: 'Names that fit the colours of your image' });
  const first = await ideas.getByRole('button').first().textContent();
  await ideas.getByRole('button', { name: 'Other names' }).click();
  await expect(ideas.getByRole('button', { name: first, exact: true })).toHaveCount(0);
  const chosen = await ideas.getByRole('button').nth(1).textContent();
  await ideas.getByRole('button').nth(1).click();
  await expect(name).toHaveValue(chosen);
  await name.fill('My own name');
  await expect(ideas).toHaveCount(0);

  await page.goto('/my-provenance');
  await expect(page.getByRole('img', { name: 'The pattern of your address' }).locator('path').first()).toBeVisible();
});

test('mint, buy, list again and cancel', async ({ page, context, market, ipfs, browserName }) => {
  await openMintForm(page, market.seller);
  await expect(page.getByText('Listing fee: 0.025 SCAI')).toBeVisible();
  await fillMintForm(page, { name: 'First Light 🌅' });
  await submit(page);
  await expect(page.getByText('Your piece is for sale')).toBeVisible();

  // The hash can be copied. The clipboard is replaced, because not every test browser allows it.
  await page.evaluate(() => Object.defineProperty(navigator, 'clipboard', { value: { writeText: async (text) => { window.copied = text; } } }));
  await page.getByRole('button', { name: 'Copy transaction hash' }).click();
  await expect(page.getByText('Transaction hash copied')).toBeVisible();
  const hash = await page.evaluate(() => window.copied);
  expect((await chain.getTransactionReceipt({ hash })).status).toBe('success');
  await expect(page.getByTitle(hash)).toHaveText(`0x${hash.slice(2, 10)}...${hash.slice(-8)}`);

  // Only the picture is on IPFS. Name and description are in the token.
  const details = readDetails(await market.read('tokenURI', [1n]));
  expect(details).toEqual({ name: 'First Light 🌅', description: 'A test picture', image: expect.stringMatching(/^ipfs:\/\/bafy/) });
  // Playwright cannot see uploaded files in WebKit.
  if (browserName !== 'webkit') expect(ipfs.files.get(details.image.slice(7)).body).toEqual(image.buffer);
  expect(ipfs.uploads).toBe(1);

  // The new piece shows up without a reload, and its own seller cannot buy it.
  await page.getByRole('link', { name: 'Gallery' }).first().click();
  await expect(page.getByRole('heading', { name: 'First Light 🌅' })).toBeVisible();
  await expect(page.getByText('1 piece for sale')).toBeVisible();
  await expect(page.getByRole('button', { name: 'Owned by you' })).toBeDisabled();

  const buyerPage = await context.newPage();
  await addWallet(buyerPage, market.buyer);
  await buyerPage.goto('/explore'); // same browser profile: this tab reconnects by itself, now as the buyer
  const before = await chain.getBalance({ address: market.seller });
  await buyerPage.getByRole('button', { name: 'Buy', exact: true }).click();
  await expect(buyerPage.getByText('Purchase successful!')).toBeVisible();
  await expect(buyerPage.getByText('No pieces for sale')).toBeVisible();
  expect(await chain.getBalance({ address: market.seller }) - before).toBe(parseEther('1.5'));
  expect(await market.read('ownerOf', [1n])).toBe(market.buyer);

  await buyerPage.getByRole('link', { name: 'Dashboard' }).first().click();
  await expect(buyerPage.getByText('In wallet')).toBeVisible();
  await expect(buyerPage.getByText('Not for sale', { exact: true })).toBeVisible();
  await expect(buyerPage.getByText('1 piece', { exact: true })).toBeVisible();
  await openPanel(buyerPage, 'First Light 🌅');
  await buyerPage.getByLabel('New price in SCAI').fill('0');
  await buyerPage.getByRole('button', { name: 'Put up for sale' }).click();
  await expect(buyerPage.getByText('Enter a valid price')).toBeVisible();
  await buyerPage.getByLabel('New price in SCAI').fill('3');
  await buyerPage.getByRole('button', { name: 'Put up for sale' }).click();
  await expect(buyerPage.getByText('Your piece is for sale.')).toBeVisible();
  await expect(buyerPage.getByRole('article').getByText('For sale', { exact: true })).toBeVisible();
  expect(await market.read('listings', [1n])).toEqual([market.buyer, parseEther('3')]);

  await buyerPage.mouse.move(0, 0);
  await openPanel(buyerPage, 'First Light 🌅');
  await buyerPage.getByRole('button', { name: 'Take off the market' }).click();
  await expect(buyerPage.getByText('Your piece is off the market.')).toBeVisible();
  await expect(buyerPage.getByText('In wallet')).toBeVisible();
  expect(await market.read('ownerOf', [1n])).toBe(market.buyer);
});

test('a price with a comma is paid to the last digit', async ({ page, market, ipfs }) => {
  await market.mint(market.seller, ipfs.addNft('Costly'), '1234.5');
  await addWallet(page, market.buyer);
  await page.goto('/explore');
  await connect(page);
  await expect(page.getByText('1,234.5 SCAI')).toBeVisible();
  const before = await chain.getBalance({ address: market.seller });
  await page.getByRole('button', { name: 'Buy', exact: true }).click();
  await expect(page.getByText('Purchase successful!')).toBeVisible();
  expect(await chain.getBalance({ address: market.seller }) - before).toBe(parseEther('1234.5'));
});

test('explains when somebody else was faster', async ({ page, market, ipfs }) => {
  await market.mint(market.seller, ipfs.addNft('Popular'));
  await addWallet(page, market.buyer);
  await page.goto('/explore');
  await connect(page);
  await expect(page.getByRole('button', { name: 'Buy', exact: true })).toBeVisible();

  await market.send(market.other, 'createMarketSale', [1n], parseEther('1'));
  await page.getByRole('button', { name: 'Buy', exact: true }).click();
  await expect(page.getByText('This piece is no longer for sale.')).toBeVisible();
  await expect(page.getByText('No pieces for sale')).toBeVisible();
  expect(await page.evaluate(() => window.testWallet.requests)).not.toContain('eth_sendTransaction');
});

test('shows a token to the wallet that received it, not to the one that sent it', async ({ page, market, ipfs }) => {
  await market.mint(market.seller, ipfs.addNft('Kept'));
  await market.mint(market.seller, ipfs.addNft('Given away'));
  await market.send(market.seller, 'cancelListing', [1n]);
  await market.send(market.seller, 'cancelListing', [2n]);
  await market.send(market.seller, 'transferFrom', [market.seller, market.other, 2n]);

  await addWallet(page, market.seller);
  await page.goto('/my-provenance');
  await connect(page);
  await expect(page.getByRole('heading', { name: 'Kept' })).toBeVisible();
  await expect(page.getByRole('heading', { name: 'Given away' })).toHaveCount(0);
  await expect(page.getByText('1 piece', { exact: true })).toBeVisible();
});

test('a failed mint uploads nothing twice, not even after a reload', async ({ page, market, ipfs }) => {
  await openMintForm(page, market.seller);
  await fillMintForm(page, { name: 'Second try' });
  await page.evaluate(() => { window.testWallet.rejectNext = true; });
  await submit(page);
  await expect(page.getByText('You rejected the request in your wallet.')).toBeVisible();
  expect(ipfs.uploads).toBe(1);
  await expect(page.getByLabel('Name', { exact: true })).toHaveValue('Second try');

  await page.reload();
  await fillMintForm(page, { name: 'Second try, better text' });
  await submit(page);
  await expect(page.getByText('Your piece is for sale')).toBeVisible();
  expect(ipfs.uploads).toBe(1);
  expect(readDetails(await market.read('tokenURI', [1n])).name).toBe('Second try, better text');
});

test('a double click, leaving the page and the back button do not mint twice', async ({ page, market, ipfs }) => {
  await openMintForm(page, market.seller);
  await fillMintForm(page, { name: 'Only once' });
  await chain.setAutomine(false);
  await page.getByRole('button', { name: 'Mint and put up for sale' }).dblclick();
  await expect(page.getByText('Waiting for the network to confirm.')).toBeVisible();
  await page.getByRole('link', { name: 'Gallery' }).first().click();
  await expect(page.getByText('No pieces for sale')).toBeVisible();
  await chain.mine({ blocks: 1 });
  await expect(page.getByRole('heading', { name: 'Only once' })).toBeVisible();
  await page.goBack();
  await expect(page.getByLabel('Name', { exact: true })).toHaveValue('');
  expect(await market.read('totalSupply')).toBe(1n);
  expect(ipfs.uploads).toBe(1);
  expect((await page.evaluate(() => window.testWallet.requests)).filter((method) => method === 'eth_sendTransaction')).toHaveLength(1);
});

test('a refused upload shows the reason, and nothing is minted', async ({ page, market, ipfs }) => {
  await openMintForm(page, market.seller);
  await fillMintForm(page);
  ipfs.uploadError = { status: 429, json: { error: 'Too many uploads. Please try again in 9 min.' } };
  await submit(page);
  await expect(page.getByText('Too many uploads. Please try again in 9 min.')).toBeVisible();
  expect(await market.read('totalSupply')).toBe(0n);

  ipfs.uploadError = null;
  await submit(page);
  await expect(page.getByText('Your piece is for sale')).toBeVisible();
});

test('missing funds and texts that are too long are noticed before the upload', async ({ page, market, ipfs }) => {
  await openMintForm(page, market.seller);
  await fillMintForm(page, { description: '漢'.repeat(1000) });
  await submit(page);
  await expect(page.getByText(/too long/)).toBeVisible();

  await chain.setBalance({ address: market.seller, value: 1000n });
  await page.getByLabel('Description').fill('Short');
  await submit(page);
  await expect(page.getByText(/Not enough SCAI/)).toBeVisible();
  expect(ipfs.uploads).toBe(0);
});

test('a mint that gets no answer from the network ends with one', async ({ page, market, ipfs }) => {
  await openMintForm(page, market.seller);
  await fillMintForm(page);
  await expect(page.getByText('Listing fee: 0.025 SCAI')).toBeVisible();
  let isHanging = true;
  await page.route(`${RPC}/**`, (route) => { if (!isHanging) return route.fallback(); });
  await submit(page);
  await expect(page.getByText('Trying the transaction out on SCAI. Nothing is sent yet.')).toBeVisible();
  await expect(page.getByText('This stops after 30 seconds at the latest.')).toBeVisible({ timeout: 10_000 });
  await expect(page.getByText('The SCAI network did not answer. Please try again in a moment.')).toBeVisible({ timeout: 25_000 });
  expect(ipfs.uploads).toBe(0);

  isHanging = false;
  await submit(page);
  await expect(page.getByText('Your piece is for sale')).toBeVisible({ timeout: 15_000 });
});

test('a mint says when it waits for the wallet to switch the network', async ({ page, market, ipfs }) => {
  await addWallet(page, market.seller, { chainId: 1 });
  await page.goto('/mint');
  await connect(page);
  await fillMintForm(page);
  await page.evaluate(() => {
    const { request } = window.ethereum;
    window.ethereum.request = async (call) => {
      if (call.method === 'wallet_switchEthereumChain') await new Promise((resolve) => { window.switchNow = resolve; });
      return request(call);
    };
  });
  await page.getByRole('button', { name: 'Switch to SCAI and mint' }).click();
  await expect(page.getByText('Please switch to SCAI Mainnet in your wallet.')).toBeVisible();
  await page.evaluate(() => window.switchNow());
  await expect(page.getByText('Your piece is for sale')).toBeVisible();
  expect(ipfs.uploads).toBe(1);
});

test('the fee can change at any time, also to zero', async ({ page, market, ipfs }) => {
  await market.mint(market.other, ipfs.addNft('Listed at the old fee'));
  await openMintForm(page, market.seller);
  await fillMintForm(page, { name: 'Free listing' });
  await expect(page.getByText('Listing fee: 0.025 SCAI')).toBeVisible();

  await market.send(market.owner, 'updateListingPrice', [0n]); // the open page still shows the old fee
  await submit(page);
  await expect(page.getByText('Your piece is for sale')).toBeVisible();
  expect(await market.read('collectedFees')).toBe(FEE);

  await market.send(market.owner, 'updateListingPrice', [parseEther('5')]);
  await page.getByRole('button', { name: 'Mint another piece' }).click();
  await expect(page.getByText('Listing fee: 5 SCAI')).toBeVisible();
  await market.send(market.buyer, 'createMarketSale', [1n], parseEther('1'));
  await market.send(market.owner, 'withdrawFees', []);
  expect(await market.read('collectedFees')).toBe(0n);
});

test('shows the live status of a transaction, and notices when it is cancelled in the wallet', async ({ page, market, ipfs }) => {
  await market.mint(market.seller, ipfs.addNft('Slow sale'));
  await addWallet(page, market.buyer);
  await page.goto('/explore');
  await connect(page);
  await chain.setAutomine(false);

  await page.getByRole('button', { name: 'Buy', exact: true }).click();
  await expect(page.getByText('Transaction sent. Waiting for confirmation...')).toBeVisible();
  await expect(page.getByRole('link', { name: 'View' })).toHaveAttribute('href', /^https:\/\/explorer\.securechain\.ai\/tx\/0x[0-9a-f]{64}$/);
  await expect(page.getByRole('button', { name: 'Buying...' })).toBeDisabled();

  // "Cancel" in a wallet sends an empty transaction with the same nonce and a higher gas price.
  const nonce = await chain.getTransactionCount({ address: market.buyer });
  await chain.sendTransaction({ account: market.buyer, to: market.buyer, value: 0n, nonce, gasPrice: parseGwei('50'), type: 'legacy' });
  await chain.mine({ blocks: 1 });
  await expect(page.getByText('The transaction was cancelled in the wallet.')).toBeVisible();
  await expect(page.getByRole('button', { name: 'Buy', exact: true })).toBeEnabled();
  expect(await market.read('ownerOf', [1n])).not.toBe(market.buyer);
});

test('follows a purchase that is sped up in the wallet', async ({ page, market, ipfs }) => {
  await market.mint(market.seller, ipfs.addNft('Impatience'));
  await addWallet(page, market.buyer);
  await page.goto('/explore');
  await connect(page);
  await chain.setAutomine(false);
  await page.getByRole('button', { name: 'Buy', exact: true }).click();
  await expect(page.getByText('Transaction sent. Waiting for confirmation...')).toBeVisible();

  // "Speed up" sends the same call again with the same nonce and a higher gas price.
  const nonce = await chain.getTransactionCount({ address: market.buyer });
  await market.start(market.buyer, 'createMarketSale', [1n], parseEther('1'), { nonce, gasPrice: parseGwei('50') });
  await chain.mine({ blocks: 1 });
  await expect(page.getByText('Purchase successful!')).toBeVisible();
  await expect(page.getByText('No pieces for sale')).toBeVisible();
  expect(await market.read('ownerOf', [1n])).toBe(market.buyer);
});

test('gives the reason when another purchase gets into the block first', async ({ page, market, ipfs }) => {
  await market.mint(market.seller, ipfs.addNft('Wanted by two'));
  await addWallet(page, market.buyer);
  await page.goto('/explore');
  await connect(page);
  await chain.setAutomine(false);
  await page.getByRole('button', { name: 'Buy', exact: true }).click();
  await expect(page.getByText('Transaction sent. Waiting for confirmation...')).toBeVisible();

  await market.start(market.other, 'createMarketSale', [1n], parseEther('1'), { gasPrice: parseGwei('50') });
  await chain.mine({ blocks: 1 });
  await expect(page.getByText('This piece is no longer for sale.')).toBeVisible();
  await expect(page.getByRole('link', { name: 'View' })).toBeVisible();
  await expect(page.getByText('No pieces for sale')).toBeVisible();
  expect(await market.read('ownerOf', [1n])).toBe(market.other);
});

test('a node that fails after sending does not end the waiting', async ({ page, market, ipfs }) => {
  await market.mint(market.seller, ipfs.addNft('Patience'));
  await addWallet(page, market.buyer);
  await page.goto('/explore');
  await connect(page);
  await chain.setAutomine(false);
  let failures = 0;
  await page.route(`${RPC}/**`, (route) => {
    const isAboutReceipt = route.request().postData()?.includes('eth_getTransactionReceipt');
    return isAboutReceipt && ++failures <= 10 ? route.abort() : route.fallback();
  });

  await page.getByRole('button', { name: 'Buy', exact: true }).click();
  await expect(page.getByText('Transaction sent. Waiting for confirmation...')).toBeVisible();
  await expect.poll(() => failures, { timeout: 15_000 }).toBeGreaterThan(10);
  await expect(page.getByText('Transaction sent. Waiting for confirmation...')).toBeVisible();
  await chain.mine({ blocks: 1 });
  await expect(page.getByText('Purchase successful!')).toBeVisible();
});

test('a large market is loaded in parts', async ({ page, market }) => {
  const uri = (id) => `data:application/json,${encodeURIComponent(JSON.stringify({ name: `Piece ${id}`, description: 'One of many' }))}`;
  for (let id = 1; id <= 60; id++) await market.mint(market.seller, uri(id));
  await page.goto('/explore');
  await expect(page.getByText('60 pieces for sale')).toBeVisible();

  const cards = page.getByRole('heading', { name: /^Piece/ });
  await expect(cards).toHaveCount(24);
  await expect(cards.first()).toHaveText('Piece 60');
  await page.getByRole('button', { name: 'Load more' }).click();
  await expect(cards).toHaveCount(48);
  await page.getByRole('button', { name: 'Load more' }).click();
  await expect(cards).toHaveCount(60);
  await expect(page.getByRole('button', { name: 'Load more' })).toHaveCount(0);
  expect(new Set(await cards.allTextContents()).size).toBe(60);

  // A failure while loading more keeps what is already there.
  await page.reload();
  await expect(cards).toHaveCount(24);
  await page.route(`${RPC}/**`, (route) => route.abort());
  await page.getByRole('button', { name: 'Load more' }).click();
  await expect(page.getByText('Could not load more. Please try again.')).toBeInViewport({ timeout: 10_000 });
  await expect(cards).toHaveCount(24);
  await page.unroute(`${RPC}/**`);
  await page.getByRole('button', { name: 'Load more' }).click();
  await expect(cards).toHaveCount(48);
  await expect(page.getByText('Could not load more. Please try again.')).toHaveCount(0);
});

test.describe('choosing a picture', () => {
  /** A valid PNG full of noise, which cannot be compressed. */
  function noisePng(width, height) {
    const chunk = (type, data) => {
      const body = Buffer.concat([Buffer.from(type), data]);
      const size = Buffer.alloc(4);
      size.writeUInt32BE(data.length);
      const check = Buffer.alloc(4);
      check.writeUInt32BE(crc32(body));
      return Buffer.concat([size, body, check]);
    };
    const header = Buffer.alloc(13);
    header.writeUInt32BE(width, 0);
    header.writeUInt32BE(height, 4);
    header.set([8, 2], 8);
    const pixels = Buffer.alloc(height * (width * 3 + 1));
    let state = 1;
    for (let i = 0; i < pixels.length; i++) {
      state = (state * 1103515245 + 12345) & 0x7fffffff;
      pixels[i] = i % (width * 3 + 1) === 0 ? 0 : state >> 16;
    }
    return Buffer.concat([Buffer.from('\x89PNG\r\n\x1a\n', 'latin1'), chunk('IHDR', header), chunk('IDAT', deflateSync(pixels, { level: 0 })), chunk('IEND', Buffer.alloc(0))]);
  }
  function crc32(data) {
    let crc = -1;
    for (const byte of data) {
      crc ^= byte;
      for (let bit = 0; bit < 8; bit++) crc = (crc >>> 1) ^ (crc & 1 ? 0xedb88320 : 0);
    }
    return ~crc >>> 0;
  }

  test('a large picture is made smaller, and nothing can be minted until it is ready', async ({ page, market, ipfs }) => {
    await page.addInitScript(() => {
      const read = window.createImageBitmap;
      window.createImageBitmap = async (file) => {
        if (file.name === 'huge.png') await new Promise((resolve) => { window.continueReading = resolve; });
        return read(file);
      };
    });
    await openMintForm(page, market.seller);
    await fillMintForm(page); // a small picture first, which must not be minted by mistake
    const buffer = noisePng(1700, 1200);
    expect(buffer.length).toBeGreaterThan(5 * 1024 * 1024);
    await page.getByLabel('Image', { exact: true }).setInputFiles({ name: 'huge.png', mimeType: 'image/png', buffer });
    await expect(page.getByText('Preparing the image...')).toBeVisible();
    await expect(page.getByRole('button', { name: 'Mint and put up for sale' })).toBeDisabled();

    await page.waitForFunction(() => window.continueReading);
    await page.evaluate(() => window.continueReading());
    // Browsers without a graphics card need several seconds for this.
    await expect(page.getByText(/The image was made smaller for the upload: 5\.8 MB to/)).toBeVisible({ timeout: 25_000 });
    await expect(page.getByText('huge.png')).toBeVisible();
    await submit(page);
    await expect(page.getByText('Your piece is for sale')).toBeVisible();
    const [{ body, contentType }] = ipfs.files.values();
    expect(body.length).toBeLessThanOrEqual(4 * 1024 * 1024);
    expect(contentType).toMatch(/webp|jpeg/);
  });

  test('files that are no usable picture are refused', async ({ page, market }) => {
    await openMintForm(page, market.seller);
    const choose = (name, mimeType, content) => page.getByLabel('Image', { exact: true }).setInputFiles({ name, mimeType, buffer: Buffer.from(content) });
    await choose('clip.mp4', 'video/mp4', 'x');
    await expect(page.getByText(/Only PNG, JPEG/)).toBeVisible();
    await choose('page.png', 'image/png', '<script>alert(1)</script>');
    await expect(page.getByText(/Only PNG, JPEG/)).toHaveCount(2);
    await choose('cut.png', 'image/png', image.buffer.subarray(0, 40));
    await expect(page.getByText(/damaged/)).toBeVisible();
    const gif = Buffer.from('R0lGODlhAQABAIAAAAAAAP///yH5BAEAAAAALAAAAAABAAEAAAIBRAA7', 'base64');
    await choose('long.gif', 'image/gif', Buffer.concat([gif, Buffer.alloc(4 * 1024 * 1024)]));
    await expect(page.getByText('A GIF can have up to 4 MB.')).toBeVisible();
    await expect(page.getByRole('img', { name: 'Preview' })).toHaveCount(0);
    await expect(page.getByText('Choose an image')).toBeVisible();
  });
});
