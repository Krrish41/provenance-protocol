import { parseEther } from 'viem';
import { LEAK_CANARY, RPC } from './constants.js';
import { addWallet, connect, expect, image, test } from './helpers.js';

const IPHONE = {
  userAgent: 'Mozilla/5.0 (iPhone; CPU iPhone OS 19_0 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) Mobile/15E148',
  viewport: { width: 360, height: 740 },
  hasTouch: true,
  isMobile: true,
};

test('the Pinata key is in no file that visitors download', async ({ request }) => {
  const seen = new Set();
  const queue = ['/'];
  while (queue.length) {
    const path = queue.pop();
    if (seen.has(path)) continue;
    seen.add(path);
    const body = await (await request.get(path)).text();
    expect(body, path).not.toContain(LEAK_CANARY);
    queue.push(...[...body.matchAll(/assets\/[\w.-]+\.js/g)].map(([file]) => `/${file}`));
  }
  expect(seen.size).toBeGreaterThan(8);
});

test('every page opens, also an unknown one', async ({ page, market, ipfs }) => {
  await market.mint(market.seller, ipfs.addNft('Visible'));
  const pages = {
    '/': 'True Digital Provenance.',
    '/explore': 'Gallery',
    '/protocol-docs': 'Architecture',
    '/contact': 'Contact',
    '/privacy': 'Privacy Policy',
    '/terms': 'Terms of Service',
    '/no-such-page': 'Page not found',
  };
  for (const [path, title] of Object.entries(pages)) {
    await page.goto(path);
    await expect(page.getByRole('heading', { level: 1, name: title })).toBeVisible();
  }
  for (const path of ['/mint', '/my-provenance']) {
    await page.goto(path);
    await expect(page.getByRole('heading', { name: 'Connect your wallet' })).toBeVisible();
  }
});

test('the page of a token tells its story from the mint to the owner', async ({ page, market, ipfs }) => {
  await market.mint(market.seller, ipfs.addNft('Well travelled'));
  await market.send(market.buyer, 'createMarketSale', [1n], parseEther('1'));
  await market.send(market.buyer, 'resellToken', [1n, parseEther('3')], parseEther('0.025'));
  await market.send(market.buyer, 'cancelListing', [1n]);
  await market.send(market.buyer, 'transferFrom', [market.buyer, market.other, 1n]);

  await page.goto('/explore');
  await expect(page.getByText('No pieces for sale')).toBeVisible();
  await page.goto('/token/1');
  await expect(page.getByRole('heading', { level: 1, name: 'Well travelled' })).toBeVisible();
  await expect(page.getByText('Not for sale', { exact: true })).toBeVisible();
  await expect(page.getByRole('list').getByRole('listitem').getByRole('paragraph').filter({ hasText: /^(Minted|Put|Sold|Taken|Sent|Not)/ })).toHaveText([
    'Minted', 'Put up for sale at 1 SCAI', 'Sold for 1 SCAI', 'Put up for sale at 3 SCAI', 'Taken off the market', 'Sent to another wallet', 'Not for sale now',
  ]);
  await expect(page.getByText(`owned by ${market.other.slice(0, 6)}`)).toBeVisible();

  // The edge of the seal is the hash of the mint.
  const hash = await page.locator('code').getAttribute('title');
  expect(hash).toMatch(/^0x[0-9a-f]{64}$/);
  expect(await page.getByRole('img', { name: 'The seal of Well travelled' }).locator('svg text').allTextContents()).toEqual([...hash.slice(2)]);
});

test('a token can be bought on its page while the explorer is down', async ({ page, market, ipfs, explorer }) => {
  await market.mint(market.seller, ipfs.addNft('Without a story'));
  explorer.isDown = true;
  await addWallet(page, market.buyer);
  await page.goto('/token/1');
  await connect(page);
  await expect(page.getByText(/The explorer of SCAI did not answer/)).toBeVisible();
  explorer.isDown = false;
  await page.getByRole('button', { name: 'Ask again' }).click();
  await expect(page.getByText('Put up for sale at 1 SCAI')).toBeVisible();

  explorer.isDown = true;
  await page.reload();
  await expect(page.getByText(/The explorer of SCAI did not answer/)).toBeVisible();
  await page.getByRole('button', { name: 'Buy', exact: true }).click();
  await expect(page.getByText('Purchase successful!')).toBeVisible();
  await expect(page.getByText('That is you')).toBeVisible();
  await expect(page.getByText('Not for sale', { exact: true })).toBeVisible();
});

test('a token that does not exist is not mixed up with a network failure', async ({ page, market, ipfs }) => {
  await market.mint(market.seller, ipfs.addNft('The only one'));
  for (const id of ['2', '0', 'abc', '99999999999999999999']) {
    await page.goto(`/token/${id}`);
    await expect(page.getByRole('heading', { name: 'There is no such piece' })).toBeVisible();
  }
  await page.route(`${RPC}/**`, (route) => route.abort());
  await page.goto('/token/1');
  await expect(page.getByText('Could not reach the SCAI network')).toBeVisible({ timeout: 15_000 });
  await page.unroute(`${RPC}/**`);
  await page.getByRole('button', { name: 'Try again' }).click();
  await expect(page.getByRole('heading', { level: 1, name: 'The only one' })).toBeVisible();
});

test('the start page says what a seller gets', async ({ page, market }) => {
  expect(await market.read('listingPrice')).toBe(parseEther('0.025'));
  await page.goto('/');
  const price = page.getByLabel('Your price in SCAI');
  await price.fill('12.5');
  await expect(page.getByText('The buyer pays 12.5 SCAI. You get 12.5 SCAI.')).toBeVisible();
  await expect(page.getByText('Listing costs a fixed fee of 0.025 SCAI')).toBeVisible();
  await price.fill('0.000000001');
  await expect(page.getByText('You get 0.000000001 SCAI.')).toBeVisible();
  await price.fill('x');
  await expect(page.getByText('A price is a number above 0.')).toBeVisible();
});

test('the texts of the start page never pass over the seal on a phone', async ({ page }) => {
  await page.setViewportSize({ width: 390, height: 844 });
  await page.goto('/');
  const sealBox = () => page.locator('main svg > g').first().boundingBox();
  const title = page.getByRole('heading', { name: 'The picture lies under glass' });
  const [{ y: sealTop, height: sealHeight }, headline] = [await sealBox(), await page.getByRole('heading', { level: 1 }).boundingBox()];
  expect(sealTop).toBeGreaterThan(headline.y + headline.height * 0.8);
  expect(sealTop + sealHeight).toBeLessThan((await page.getByText('Mint an image as an NFT, sell it').boundingBox()).y + 1);

  let restingPlace;
  for (const place of [2, 1.8, 2.2, 2.38]) {
    await page.evaluate((y) => window.scrollTo(0, y), place * 844);
    await expect.poll(async () => {
      const seal = await sealBox();
      return (await title.boundingBox()).y - seal.y - seal.height;
    }, { message: `at ${place}` }).toBeGreaterThan(0);
    const { y } = await title.boundingBox();
    restingPlace ??= y;
    expect(Math.abs(y - restingPlace), `at ${place}`).toBeLessThan(2);
  }
  await page.evaluate(() => window.scrollTo(0, 2.45 * 844));
  await expect(title.locator('..')).toHaveCSS('opacity', '0');
});

test('a network failure is shown as a failure, not as an empty market', async ({ page, market, ipfs }) => {
  await market.mint(market.seller, ipfs.addNft('Back again'));
  await page.route(`${RPC}/**`, (route) => route.abort());
  await page.goto('/explore');
  await expect(page.getByText('Could not reach the SCAI network')).toBeVisible({ timeout: 15_000 });
  await expect(page.getByText('No pieces for sale')).toHaveCount(0);

  await page.unroute(`${RPC}/**`);
  await page.getByRole('button', { name: 'Try again' }).click();
  await expect(page.getByRole('heading', { name: 'Back again' })).toBeVisible();
});

test('a node that hangs is not waited for', async ({ page, market, ipfs }) => {
  await market.mint(market.seller, ipfs.addNft('From the second node'));
  await page.route(`${RPC}/`, () => {}); // the first node never answers
  await page.goto('/explore');
  await expect(page.getByRole('heading', { name: 'From the second node' })).toBeVisible();
});

test('a slow network is announced, and the list still arrives', async ({ page, market, ipfs }) => {
  await market.mint(market.seller, ipfs.addNft('Worth the wait'));
  await page.route(`${RPC}/**`, async (route) => {
    await new Promise((resolve) => setTimeout(resolve, 7500));
    await route.fallback();
  });
  await page.goto('/explore');
  await expect(page.getByText('The SCAI network is slow at the moment. Still loading...')).toBeVisible({ timeout: 8000 });
  await expect(page.getByText('No pieces for sale')).toHaveCount(0);
  await expect(page.getByRole('heading', { name: 'Worth the wait' })).toBeVisible({ timeout: 10_000 });
});

test('strange or missing metadata does not break the page', async ({ page, market, ipfs }) => {
  await market.mint(market.seller, ipfs.add({ name: { a: 1 }, description: ['x'], image: { b: 2 } }));
  await market.mint(market.seller, 'ipfs://bafybeizzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzz');
  await market.mint(market.seller, 'javascript:alert(1)');
  await market.mint(market.seller, 'data:application/json;base64,%%%');
  await market.mint(market.seller, `data:application/json,${encodeURIComponent('{"name":"<img src=x onerror=alert(1)>","image":"javascript:alert(1)"}')}`);
  await market.mint(market.seller, ipfs.addNft('Healthy'));

  await page.goto('/explore');
  await expect(page.getByRole('heading', { name: 'Healthy' })).toBeVisible();
  await expect(page.getByRole('heading', { name: 'Piece #1' })).toBeVisible();
  await expect(page.getByText('The details of this piece could not be loaded.')).toHaveCount(3);
  await expect(page.getByRole('heading', { name: '<img src=x onerror=alert(1)>' })).toBeVisible();
  await expect(page.getByText('Image not available')).toHaveCount(5);
});

test('pictures and details come from another gateway when the first one fails', async ({ page, market, ipfs }) => {
  ipfs.brokenGateways.push('_vercel', 'mypinata.cloud');
  await market.mint(market.seller, ipfs.addNft('Rescued'));
  await page.goto('/explore');
  const picture = page.getByRole('img', { name: 'Rescued' });
  await expect(picture).toBeVisible();
  await expect(picture).toHaveAttribute('src', /^https:\/\/ipfs\.filebase\.io\//);
  await expect.poll(() => picture.evaluate((img) => img.naturalWidth)).toBeGreaterThan(0);
});

test('a dead picture can be loaded again', async ({ page, market, ipfs }) => {
  ipfs.brokenGateways.push('_vercel', 'mypinata.cloud', 'filebase.io', 'pinata.cloud');
  await market.mint(market.seller, `data:application/json,${encodeURIComponent(JSON.stringify({ name: 'Comes back', image: ipfs.add(image.buffer, 'image/png') }))}`);
  await page.goto('/explore');
  await expect(page.getByText('Image not available')).toBeVisible();

  ipfs.brokenGateways.length = 0;
  await page.getByRole('button', { name: 'Load again' }).click();
  await expect(page.getByRole('img', { name: 'Comes back' })).toBeVisible();
  await expect(page).toHaveURL(/\/explore$/); // the button lies on a picture that is a link
});

test('a gateway that does not answer is not waited for', async ({ page, context, market, ipfs }) => {
  await market.mint(market.seller, ipfs.addNft('Impatient'));
  await context.route(/_vercel|mypinata/, () => {}); // never answers
  await page.goto('/explore');
  await expect(page.getByText('Loading image...')).toBeVisible();
  await expect(page.getByRole('heading', { name: 'Impatient' })).toBeVisible();
  await expect(page.getByRole('img', { name: 'Impatient' })).toBeVisible({ timeout: 10_000 });
});

test('a wallet on another network is offered to switch', async ({ page, market, ipfs }) => {
  await market.mint(market.seller, ipfs.addNft('Across chains'));
  await addWallet(page, market.buyer, { chainId: 1 });
  await page.goto('/explore');
  await connect(page);

  const buttons = page.getByRole('button', { name: 'Switch to SCAI' });
  await expect(buttons).toHaveCount(2); // in the navigation bar and on the card

  await page.evaluate(() => { window.testWallet.rejectNext = true; });
  await buttons.first().click();
  await expect(page.getByText('Network switch was rejected in wallet')).toBeVisible();

  await buttons.last().click();
  await expect(page.getByText('Switched to SCAI Mainnet!')).toBeVisible();
  await page.getByRole('button', { name: 'Buy', exact: true }).click();
  await expect(page.getByText('Purchase successful!')).toBeVisible();
});

test('a wallet that does not know SCAI gets the network added', async ({ page, market, ipfs }) => {
  await market.mint(market.seller, ipfs.addNft('First visit'));
  await addWallet(page, market.buyer, { chainId: 1, knowsSCAI: false });
  await page.goto('/explore');
  await connect(page);
  await page.getByRole('button', { name: 'Switch to SCAI' }).last().click();
  await expect(page.getByText('Switched to SCAI Mainnet!')).toBeVisible();
  await expect(page.getByRole('button', { name: 'Buy', exact: true })).toBeEnabled();
  expect(await page.evaluate(() => window.testWallet.addedChain)).toMatchObject({
    chainId: '0x22',
    chainName: 'SCAI Mainnet',
    nativeCurrency: { name: 'SCAI', symbol: 'SCAI', decimals: 18 },
    rpcUrls: [RPC],
    blockExplorerUrls: ['https://explorer.securechain.ai'],
  });
});

test('MetaMask is found when another wallet has taken window.ethereum', async ({ page, market }) => {
  await addWallet(page, market.buyer, { rdns: 'io.metamask', otherWalletInFront: true });
  await page.goto('/my-provenance');
  await connect(page);
  await expect(page.getByText('CONNECTED AS')).toBeVisible();
});

test('a wallet that does not announce itself can be used as well', async ({ page, market }) => {
  await addWallet(page, market.buyer);
  await page.goto('/my-provenance');
  await page.getByRole('button', { name: 'Connect wallet' }).first().click();
  await page.getByRole('dialog').getByRole('button', { name: 'Browser Wallet' }).click();
  await expect(page.getByText('CONNECTED AS')).toBeVisible();
});

test('the page follows the wallet when the account changes', async ({ page, market, ipfs }) => {
  await market.mint(market.seller, ipfs.addNft('Of the seller'));
  await addWallet(page, market.buyer, { rdns: 'io.metamask' });
  await page.goto('/my-provenance');
  await connect(page);
  await expect(page.getByText('0 pieces')).toBeVisible();
  await page.evaluate((account) => window.testWallet.changeAccount(account), market.seller);
  await expect(page.getByRole('heading', { name: 'Of the seller' })).toBeVisible();
  await expect(page.getByText('1 piece', { exact: true })).toBeVisible();

  await page.getByRole('button', { name: 'Wallet', exact: true }).click();
  await expect(page.getByText(/^\d+\.\d\d SCAI$/)).toBeVisible();
  await page.getByRole('button', { name: 'Disconnect' }).click();
  await expect(page.getByRole('heading', { name: 'Connect your wallet' })).toBeVisible();
});

for (const rdns of ['io.metamask', undefined]) {
  // Unlike MetaMask, the test wallet keeps its approval of the site. The site must not use it by itself.
  test(`${rdns ? 'a wallet that announces itself' : 'an older wallet'} stays connected after a reload, and disconnected after disconnecting`, async ({ page, market }) => {
    await addWallet(page, market.buyer, { rdns });
    await page.goto('/my-provenance');
    await connect(page);
    for (let i = 0; i < 2; i++) {
      await page.reload();
      await expect(page.getByText('CONNECTED AS')).toBeVisible();
      await page.getByRole('button', { name: 'Wallet', exact: true }).click();
      await page.getByRole('button', { name: 'Disconnect' }).click();
      await page.reload();
      await page.waitForTimeout(700);
      await expect(page.getByRole('heading', { name: 'Connect your wallet' })).toBeVisible();
      await connect(page);
    }
  });
}

test('a rejected connection shows the reason, and the next try works', async ({ page, market }) => {
  await addWallet(page, market.buyer);
  await page.goto('/my-provenance');
  await page.evaluate(() => { window.testWallet.rejectNext = true; });
  await page.getByRole('button', { name: 'Connect wallet' }).first().click();
  const dialog = page.getByRole('dialog');
  await dialog.getByRole('button', { name: 'MetaMask', exact: true }).click();
  await expect(dialog.getByText('You rejected the request in your wallet.')).toBeVisible();
  await dialog.getByRole('button', { name: 'MetaMask', exact: true }).click();
  await expect(page.getByText('CONNECTED AS')).toBeVisible();
});

test('without a wallet, the dialog offers to install one and closes with Escape', async ({ page }) => {
  await page.goto('/');
  await page.getByRole('button', { name: 'Connect wallet' }).click();
  const dialog = page.getByRole('dialog');
  await dialog.getByRole('button', { name: 'Rainbow' }).click();
  await expect(dialog.getByRole('link', { name: 'Install Rainbow' })).toHaveAttribute('href', 'https://rainbow.me/download');
  await page.keyboard.press('Escape');
  await expect(dialog).toBeHidden();
});

test('connecting, buying and listing work with the keyboard alone', async ({ page, market, ipfs }) => {
  /** Presses Tab until the button has the focus, then Enter. */
  const press = async (name) => {
    for (let i = 0; i < 40; i++) {
      await page.keyboard.press('Tab');
      if (await page.evaluate(() => document.activeElement.textContent.trim()) === name) return page.keyboard.press('Enter');
    }
    throw new Error(`"${name}" cannot be reached with the keyboard`);
  };
  await market.mint(market.seller, ipfs.addNft('Without a mouse'));
  await addWallet(page, market.buyer);
  await page.goto('/explore');
  await expect(page.getByRole('heading', { name: 'Without a mouse' })).toBeVisible();

  await press('Connect wallet');
  await press('MetaMask');
  await expect(page.getByRole('dialog')).toBeHidden();
  await page.getByRole('link', { name: 'Without a mouse' }).focus(); // not with Tab, because Safari skips links
  await page.keyboard.press('Enter');
  await expect(page.getByRole('heading', { level: 1, name: 'Without a mouse' })).toBeVisible();
  await press('Buy');
  await expect(page.getByText('Purchase successful!')).toBeVisible();

  await page.getByRole('link', { name: 'Dashboard' }).first().focus();
  await page.keyboard.press('Enter');
  await expect(page.getByText('In wallet')).toBeVisible();
  await press('Manage');
  // The panel opens above the button.
  while (await page.evaluate(() => document.activeElement.tagName !== 'INPUT')) await page.keyboard.press('Shift+Tab');
  await page.keyboard.type('2.5');
  await page.keyboard.press('Enter');
  await expect(page.getByText('Your piece is for sale.')).toBeVisible();
  expect(await market.read('listings', [1n])).toEqual([market.buyer, parseEther('2.5')]);
});

test.describe('on a phone', () => {
  test.use(IPHONE);

  test('a piece is minted and bought by touch', async ({ page, context, market, ipfs }) => {
    await addWallet(page, market.seller);
    await page.goto('/mint');
    await page.getByLabel('Name', { exact: true }).fill('From my phone');
    await page.getByLabel('Description').fill('Taken today');
    await page.getByLabel('Price (SCAI)').fill('0.5');
    await page.getByLabel('Image', { exact: true }).setInputFiles(image);
    await page.getByRole('button', { name: 'Mint and put up for sale' }).tap();
    await expect(page.getByText('Your piece is for sale')).toBeVisible();
    expect(ipfs.uploads).toBe(1);

    const buyerPage = await context.newPage();
    await addWallet(buyerPage, market.buyer);
    await buyerPage.goto('/explore');
    await buyerPage.getByRole('link', { name: 'From my phone' }).tap();
    await expect(buyerPage).toHaveURL(/\/token\/1$/);
    await expect(buyerPage.getByRole('button', { name: 'Buy', exact: true })).toBeInViewport({ ratio: 1 });
    await buyerPage.getByRole('button', { name: 'Buy', exact: true }).tap();
    await expect(buyerPage.getByText('Purchase successful!')).toBeVisible();
    await expect(buyerPage.getByText('That is you')).toBeVisible();
    expect(await market.read('ownerOf', [1n])).toBe(market.buyer);
  });

  test('a wallet app connects by itself, but not again after disconnecting', async ({ page, market }) => {
    await addWallet(page, market.buyer);
    await page.goto('/my-provenance');
    await expect(page.getByText('CONNECTED AS')).toBeVisible();

    await page.getByRole('button', { name: 'Toggle Menu' }).tap();
    await page.getByRole('button', { name: 'Disconnect' }).tap();
    await expect(page.getByRole('heading', { name: 'Connect your wallet' })).toBeVisible();
    await page.waitForTimeout(700);
    await expect(page.getByRole('heading', { name: 'Connect your wallet' })).toBeVisible();
  });

  test('an ordinary browser gets a link that opens the wallet app', async ({ page }) => {
    await page.goto('/mint');
    await page.getByRole('button', { name: 'Connect wallet' }).tap();
    await page.getByRole('dialog').getByRole('button', { name: 'MetaMask', exact: true }).tap();
    await expect(page.getByRole('link', { name: 'Open the MetaMask app' }))
      .toHaveAttribute('href', 'https://metamask.app.link/dapp/127.0.0.1:5202/mint');
  });

  test('pieces can be managed by touch', async ({ page, market, ipfs }) => {
    await market.mint(market.seller, ipfs.addNft('Pocket art'));
    await addWallet(page, market.seller);
    await page.goto('/my-provenance');
    await page.getByRole('button', { name: 'Manage' }).tap();
    await page.getByRole('button', { name: 'Hide' }).tap();
    await expect(page.getByRole('button', { name: 'Take off the market' })).toBeHidden();
    await expect(page.getByRole('dialog')).toHaveCount(0);

    await page.getByRole('button', { name: 'Manage' }).tap();
    await page.getByRole('button', { name: 'Take off the market' }).tap();
    await expect(page.getByText('Your piece is off the market.')).toBeVisible();
    await expect(page.getByText('In wallet')).toBeVisible();
  });

  test('no page is wider than the screen', async ({ page, market, ipfs }) => {
    await market.mint(market.seller, ipfs.addNft('A-very-long-name-without-any-space-in-it-'.repeat(3)), '123456789.123456789');
    await addWallet(page, market.seller); // connects by itself on a phone
    for (const path of ['/', '/explore', '/token/1', '/mint', '/my-provenance', '/protocol-docs', '/terms', '/contact']) {
      await page.goto(path);
      await page.waitForLoadState('networkidle');
      if (path === '/') await expect(page.getByRole('heading', { name: 'Newest in the gallery' })).toBeAttached();
      const wider = await page.evaluate(() => [...document.querySelectorAll('main *')].filter((e) => !e.closest('svg') && e.getBoundingClientRect().right > innerWidth + 1)
        .map((e) => `<${e.localName} class="${e.className}"> ${Math.round(e.getBoundingClientRect().right)} px`));
      expect(wider, path).toEqual([]);
    }
  });
});
