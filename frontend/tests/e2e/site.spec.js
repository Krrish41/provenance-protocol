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
    '/explore': 'Explore Market',
    '/protocol-docs': 'Protocol Architecture',
    '/contact': 'Contact & Support',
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
    await expect(page.getByRole('heading', { name: 'Connect Your Wallet' })).toBeVisible();
  }
});

test('the ring follows the mouse from the first move on', async ({ page }) => {
  await page.goto('/');
  const ring = page.locator('.mix-blend-screen');
  await expect(ring).toHaveCSS('opacity', '0');
  // A real mouse sends many moves. The first of them can come before the page listens.
  await expect(async () => {
    await page.mouse.move(400, 300, { steps: 5 });
    await expect(ring).toHaveAttribute('data-visible', '', { timeout: 250 });
  }).toPass();
  await expect(ring).toHaveCSS('opacity', '1');
  await expect.poll(async () => Math.round((await ring.boundingBox()).x)).toBeGreaterThan(370);
});

test('a network failure is shown as a failure, not as an empty market', async ({ page, market, ipfs }) => {
  await market.mint(market.seller, ipfs.addNft('Back again'));
  await page.route(`${RPC}/**`, (route) => route.abort());
  await page.goto('/explore');
  await expect(page.getByText('Could not reach the SCAI network')).toBeVisible({ timeout: 15_000 });
  await expect(page.getByText('No items in marketplace')).toHaveCount(0);

  await page.unroute(`${RPC}/**`);
  await page.getByRole('button', { name: 'Try Again' }).click();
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
  await expect(page.getByText('No items in marketplace')).toHaveCount(0);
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
  await expect(page.getByRole('heading', { name: 'Asset #1' })).toBeVisible();
  await expect(page.getByText('The details of this asset could not be loaded.')).toHaveCount(3);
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
  await expect(page.getByRole('dialog')).toHaveCount(0);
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
  await page.getByRole('button', { name: 'Buy Asset' }).click();
  await expect(page.getByText('Purchase successful!')).toBeVisible();
});

test('a wallet that does not know SCAI gets the network added', async ({ page, market, ipfs }) => {
  await market.mint(market.seller, ipfs.addNft('First visit'));
  await addWallet(page, market.buyer, { chainId: 1, knowsSCAI: false });
  await page.goto('/explore');
  await connect(page);
  await page.getByRole('button', { name: 'Switch to SCAI' }).last().click();
  await expect(page.getByText('Switched to SCAI Mainnet!')).toBeVisible();
  await expect(page.getByRole('button', { name: 'Buy Asset' })).toBeEnabled();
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
  await page.getByRole('button', { name: 'Connect Wallet' }).first().click();
  await page.getByRole('dialog').getByRole('button', { name: 'Browser Wallet' }).click();
  await expect(page.getByText('CONNECTED AS')).toBeVisible();
});

test('the page follows the wallet when the account changes', async ({ page, market, ipfs }) => {
  await market.mint(market.seller, ipfs.addNft('Of the seller'));
  await addWallet(page, market.buyer, { rdns: 'io.metamask' });
  await page.goto('/my-provenance');
  await connect(page);
  await expect(page.getByText('0 Items')).toBeVisible();
  await page.evaluate((account) => window.testWallet.changeAccount(account), market.seller);
  await expect(page.getByRole('heading', { name: 'Of the seller' })).toBeVisible();
  await expect(page.getByText('1 Item', { exact: true })).toBeVisible();

  await page.getByRole('button', { name: 'Wallet', exact: true }).click();
  await expect(page.getByText(/^\d+\.\d\d SCAI$/)).toBeVisible();
  await page.getByRole('button', { name: 'Disconnect' }).click();
  await expect(page.getByRole('heading', { name: 'Connect Your Wallet' })).toBeVisible();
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
      await expect(page.getByRole('heading', { name: 'Connect Your Wallet' })).toBeVisible();
      await connect(page);
    }
  });
}

test('a rejected connection shows the reason, and the next try works', async ({ page, market }) => {
  await addWallet(page, market.buyer);
  await page.goto('/my-provenance');
  await page.evaluate(() => { window.testWallet.rejectNext = true; });
  await page.getByRole('button', { name: 'Connect Wallet' }).first().click();
  const dialog = page.getByRole('dialog');
  await dialog.getByRole('button', { name: 'MetaMask', exact: true }).click();
  await expect(dialog.getByText('You rejected the request in your wallet.')).toBeVisible();
  await dialog.getByRole('button', { name: 'MetaMask', exact: true }).click();
  await expect(page.getByText('CONNECTED AS')).toBeVisible();
});

test('without a wallet, the dialog offers to install one and closes with Escape', async ({ page }) => {
  await page.goto('/');
  await page.getByRole('button', { name: 'Connect Wallet' }).click();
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

  await press('Connect Wallet');
  await press('MetaMask');
  await expect(page.getByRole('dialog')).toBeHidden();
  await press('Without a mouse');
  await expect(page.getByRole('dialog', { name: 'Without a mouse' })).toBeVisible();
  await press('Buy Asset');
  await expect(page.getByText('Purchase successful!')).toBeVisible();
  await expect(page.getByRole('dialog')).toBeHidden(); // it gives the focus back when it closes

  await page.getByRole('link', { name: 'Dashboard' }).first().focus(); // not with Tab, because Safari skips links
  await page.keyboard.press('Enter');
  await expect(page.getByText('In Wallet')).toBeVisible();
  await press('Manage');
  await page.keyboard.press('Shift+Tab'); // the panel opens above the button: Hide, LIST & SELL, price
  await page.keyboard.press('Shift+Tab');
  await page.keyboard.press('Shift+Tab');
  await page.keyboard.type('2.5');
  await page.keyboard.press('Enter');
  await expect(page.getByText('Asset listed!')).toBeVisible();
  expect(await market.read('listings', [1n])).toEqual([market.buyer, parseEther('2.5')]);
});

test.describe('on a phone', () => {
  test.use(IPHONE);

  test('an asset is minted and bought by touch', async ({ page, context, market, ipfs }) => {
    await addWallet(page, market.seller);
    await page.goto('/mint');
    await page.getByLabel('Asset Name').fill('From my phone');
    await page.getByLabel('Description').fill('Taken today');
    await page.getByLabel('Price (SCAI)').fill('0.5');
    await page.getByLabel('Image', { exact: true }).setInputFiles(image);
    await page.getByRole('button', { name: 'Mint & List Asset' }).tap();
    await expect(page.getByText('Your NFT Is for Sale')).toBeVisible();
    expect(ipfs.uploads).toBe(1);

    const buyerPage = await context.newPage();
    await addWallet(buyerPage, market.buyer);
    await buyerPage.goto('/explore');
    await buyerPage.getByRole('button', { name: 'From my phone' }).tap();
    const dialog = buyerPage.getByRole('dialog');
    await expect(dialog.getByRole('button', { name: 'Buy Asset' })).toBeInViewport({ ratio: 1 });
    await dialog.getByRole('button', { name: 'Buy Asset' }).tap();
    await expect(buyerPage.getByText('Purchase successful!')).toBeVisible();
    await expect(dialog).toBeHidden();
    expect(await market.read('ownerOf', [1n])).toBe(market.buyer);
  });

  test('a wallet app connects by itself, but not again after disconnecting', async ({ page, market }) => {
    await addWallet(page, market.buyer);
    await page.goto('/my-provenance');
    await expect(page.getByText('CONNECTED AS')).toBeVisible();

    await page.getByRole('button', { name: 'Toggle Menu' }).tap();
    await page.getByRole('button', { name: 'Disconnect' }).tap();
    await expect(page.getByRole('heading', { name: 'Connect Your Wallet' })).toBeVisible();
    await page.waitForTimeout(700);
    await expect(page.getByRole('heading', { name: 'Connect Your Wallet' })).toBeVisible();
  });

  test('an ordinary browser gets a link that opens the wallet app', async ({ page }) => {
    await page.goto('/mint');
    await page.getByRole('button', { name: 'Connect Wallet' }).tap();
    await page.getByRole('dialog').getByRole('button', { name: 'MetaMask', exact: true }).tap();
    await expect(page.getByRole('link', { name: 'Open MetaMask App' }))
      .toHaveAttribute('href', 'https://metamask.app.link/dapp/127.0.0.1:5202/mint');
  });

  test('assets can be managed by touch', async ({ page, market, ipfs }) => {
    await market.mint(market.seller, ipfs.addNft('Pocket art'));
    await addWallet(page, market.seller);
    await page.goto('/my-provenance');
    await page.getByRole('button', { name: 'Manage' }).tap();
    await page.getByRole('button', { name: 'Hide' }).tap();
    await expect(page.getByRole('button', { name: 'Delist Asset' })).toBeHidden();
    await expect(page.getByRole('dialog')).toHaveCount(0);

    await page.getByRole('button', { name: 'Manage' }).tap();
    await page.getByRole('button', { name: 'Delist Asset' }).tap();
    await expect(page.getByText('Listing removed!')).toBeVisible();
    await expect(page.getByText('In Wallet')).toBeVisible();
  });

  test('no page is wider than the screen', async ({ page, market, ipfs }) => {
    await market.mint(market.seller, ipfs.addNft('A-very-long-name-without-any-space-in-it-'.repeat(3)), '123456789.123456789');
    await addWallet(page, market.seller); // connects by itself on a phone
    for (const path of ['/', '/explore', '/mint', '/my-provenance', '/protocol-docs', '/terms', '/contact']) {
      await page.goto(path);
      await page.waitForLoadState('networkidle');
      const wider = await page.evaluate(() => [...document.querySelectorAll('main *')].filter((e) => e.getBoundingClientRect().right > innerWidth + 1).length);
      expect(wider, path).toBe(0);
    }
  });
});
