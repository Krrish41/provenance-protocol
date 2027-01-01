// Every page and state has to be easy to read and to tap. With PICTURES=<folder> the test also saves a picture of each.
import { addWallet, chain, connect, expect, image, test } from './helpers.js';
import { RPC } from './constants.js';

const SIZES = [14, 16, 18, 24, 32, 48]; // the text sizes of src/index.css, only titles are larger
const TARGET = 44; // the smallest area that is easy to hit with a finger
const TEXT = 'A longer description, so that a card has to shorten it. It names 0x67c7Dcb2A1eD86a11aDCE6058a0B38C43bc091d2, which cannot be broken at a space.';

/** Runs in the page and returns everything that is hard to read or to hit. */
function findFlaws({ sizes, target }) {
  const flaws = new Set();
  const isSeen = (el) => { const { width, height } = el.getBoundingClientRect(); return width > 1 && height > 1; };
  const canvas = document.createElement('canvas').getContext('2d', { willReadFrequently: true });
  const toRgba = (color) => {
    canvas.clearRect(0, 0, 1, 1);
    canvas.fillStyle = color;
    canvas.fillRect(0, 0, 1, 1);
    const [r, g, b, a] = canvas.getImageData(0, 0, 1, 1).data;
    return [r, g, b, a / 255];
  };
  const blend = ([r, g, b, a], back) => [r, g, b].map((value, i) => value * a + back[i] * (1 - a));
  const luminance = (color) => {
    const [r, g, b] = color.map((v) => (v / 255 <= 0.04045 ? v / 255 / 12.92 : ((v / 255 + 0.055) / 1.055) ** 2.4));
    return 0.2126 * r + 0.7152 * g + 0.0722 * b;
  };

  const opacityOf = (el) => (el ? Number(getComputedStyle(el).opacity) * opacityOf(el.parentElement) : 1);
  const texts = document.createTreeWalker(document.body, NodeFilter.SHOW_TEXT);
  while (texts.nextNode()) {
    const text = texts.currentNode.textContent.trim().slice(0, 40);
    const el = texts.currentNode.parentElement;
    if (!text || ['STYLE', 'SCRIPT', 'NOSCRIPT'].includes(el.tagName) || !isSeen(el)) continue;
    if (el.closest('svg') || opacityOf(el) < 0.05) continue; // the lettering of the seal, and texts that are not shown yet
    const { fontSize, fontWeight, color, overflow } = getComputedStyle(el);
    const px = parseFloat(fontSize);
    if (!sizes.includes(px) && px < Math.max(...sizes)) flaws.add(`"${text}" has ${px} px`);
    if (overflow === 'hidden' && el.scrollWidth > el.clientWidth + 1) flaws.add(`"${text}" is cut off`);

    // Contrast, WCAG 2.2: 4.5 to 1, large text 3 to 1. Text that cannot be used at the moment is left out.
    if (el.closest(':disabled') || el.closest('label')?.querySelector(':disabled')) continue;
    const opacity = opacityOf(el);
    const backgrounds = [];
    for (let node = el; node; node = node.parentElement) {
      const style = getComputedStyle(node);
      backgrounds.unshift(toRgba(style.backgroundColor));
    }
    const back = backgrounds.reduce((below, layer) => blend(layer, below), [11, 12, 16]);
    const [r, g, b, a] = toRgba(color);
    const [light, dark] = [luminance(blend([r, g, b, a * opacity], back)), luminance(back)].sort((x, y) => y - x);
    const ratio = (light + 0.05) / (dark + 0.05);
    if (ratio < (px >= 24 || (px >= 18.66 && fontWeight >= 700) ? 3 : 4.5)) flaws.add(`"${text}" has a contrast of only ${ratio.toFixed(1)}`);
  }

  for (const el of document.querySelectorAll('a, button, input:not(.sr-only), textarea, label:has(input)')) {
    // A link inside a sentence is as high as its line.
    if (!isSeen(el) || getComputedStyle(el).display === 'inline') continue;
    const { width, height } = el.getBoundingClientRect();
    const name = (el.getAttribute('aria-label') || el.innerText || el.placeholder || el.tagName).trim().slice(0, 40);
    if (width < target - 0.5 || height < target - 0.5) flaws.add(`"${name}" is only ${Math.round(width)} x ${Math.round(height)} px`);
  }
  if (document.documentElement.scrollWidth > innerWidth) flaws.add('the page is wider than the screen');
  return [...flaws];
}

for (const [device, viewport] of [['computer', { width: 1280, height: 860 }], ['phone', { width: 360, height: 740 }]]) {
  test.describe(`on a ${device}`, () => {
    const isPhone = device === 'phone';
    test.use({ viewport, hasTouch: isPhone, contextOptions: { reducedMotion: 'reduce' } });

    async function check(page, name, { fullPage = true } = {}) {
      await page.waitForTimeout(400); // colors and positions change with a short transition
      if (process.env.PICTURES) await page.screenshot({ path: `${process.env.PICTURES}/${device}/${name}.png`, fullPage });
      expect.soft(await page.evaluate(findFlaws, { sizes: SIZES, target: TARGET }), name).toEqual([]);
    }
    const menu = async (page) => { if (isPhone) await page.getByLabel('Toggle Menu').click(); };
    const connectHere = async (page) => { await menu(page); await connect(page); };
    const nft = (name, cid) => `data:application/json,${encodeURIComponent(JSON.stringify({ name, description: TEXT, image: cid }))}`;

    test('pages without a wallet are easy to read and to tap', async ({ page, market, ipfs }) => {
      expect(market && ipfs).toBeTruthy(); // the fixtures start the chain and the pictures
      for (const [path, name] of [['/', 'home'], ['/protocol-docs', 'docs'], ['/contact', 'contact'], ['/privacy', 'privacy'], ['/terms', 'terms'], ['/nothing', 'not-found'], ['/mint', 'mint-no-wallet'], ['/explore', 'explore-empty']]) {
        await page.goto(path);
        await expect(path === '/explore' ? page.getByText('No pieces for sale') : page.getByRole('heading').first()).toBeVisible();
        await check(page, name);
      }
      await page.goto('/');
      for (const part of [1, 2, 3, 4, 5]) {
        await page.evaluate((screens) => window.scrollTo(0, screens * window.innerHeight), part);
        await check(page, `home-part-${part}`, { fullPage: false });
      }
      await page.evaluate(() => window.scrollTo(0, 0));
      await menu(page);
      await check(page, 'menu-no-wallet', { fullPage: false });
      await page.getByRole('button', { name: 'Connect wallet' }).first().click();
      await check(page, 'wallet-dialog', { fullPage: false });
      await page.getByRole('dialog').getByRole('button', { name: 'MetaMask', exact: true }).click();
      await check(page, 'wallet-dialog-install', { fullPage: false });

      await page.route(`${RPC}/**`, (route) => route.abort());
      await page.goto('/explore');
      await expect(page.getByText('Could not reach the SCAI network')).toBeVisible({ timeout: 20_000 });
      await check(page, 'explore-error');
    });

    test('market and dashboard are easy to read and to tap', async ({ page, market, ipfs }) => {
      const picture = ipfs.add(image.buffer, image.mimeType);
      await market.mint(market.seller, nft('For sale', picture), '0.01');
      await market.mint(market.other, nft('A rather long name that needs more than a single line on a card', picture), '123456.789');
      await market.mint(market.seller, nft('Kept for myself', picture));
      await market.send(market.seller, 'cancelListing', [3n]);
      await market.mint(market.other, nft('Lost picture', `ipfs://bafybei${'z'.repeat(52)}`), '2.5');
      await addWallet(page, market.seller);
      await page.goto('/explore');
      await connectHere(page);
      await expect(page.getByRole('button', { name: 'Load again' })).toBeVisible({ timeout: 15_000 });
      await check(page, 'explore');
      await page.getByRole('link', { name: 'A rather long name' }).click();
      await expect(page.getByRole('heading', { name: 'From the mint to the owner' })).toBeVisible();
      await check(page, 'token');
      if (isPhone) await menu(page); else await page.getByRole('button', { name: 'Wallet', exact: true }).click();
      await check(page, 'wallet-menu', { fullPage: false });

      await page.goto('/my-provenance');
      await expect(page.getByRole('heading', { name: 'Kept for myself' })).toBeVisible();
      await check(page, 'dashboard');
      for (const [index, name] of ['panel-listed', 'panel-held'].entries()) {
        await page.getByRole('button', { name: 'Manage' }).nth(index).scrollIntoViewIfNeeded();
        if (isPhone) await page.getByRole('button', { name: 'Manage' }).nth(index).tap();
        else await page.getByRole('heading', { level: 3 }).nth(index).hover();
        await expect(page.getByText('Manage piece')).toBeVisible();
        await check(page, name, { fullPage: false });
        if (isPhone) await page.getByRole('button', { name: 'Hide' }).tap(); else await page.mouse.move(0, 0);
      }
      await page.evaluate((account) => window.testWallet.changeAccount(account), market.buyer);
      await expect(page.getByText('0 pieces')).toBeVisible();
      await check(page, 'dashboard-empty');
    });

    test('every step of a mint is easy to read and to tap', async ({ page, market, ipfs }) => {
      await addWallet(page, market.seller);
      await page.goto('/mint');
      await connectHere(page);
      await expect(page.getByText('Listing fee:')).toBeVisible();
      await check(page, 'mint-empty');
      await page.getByLabel('Name', { exact: true }).fill('A new piece');
      await page.getByLabel('Description').fill(TEXT);
      await page.getByLabel('Price (SCAI)').fill('0.01');
      await page.getByLabel('Image', { exact: true }).setInputFiles(image);
      await expect(page.getByRole('img', { name: 'Preview' })).toBeVisible();
      await check(page, 'mint-filled');

      let finishUpload;
      await page.route('**/api/upload', async (route) => {
        await new Promise((resolve) => { finishUpload = resolve; });
        await route.fallback();
      });
      await page.evaluate(() => {
        const { request } = window.ethereum;
        window.ethereum.request = async (call) => {
          if (call.method === 'eth_sendTransaction') await new Promise((resolve) => { window.confirmNow = resolve; });
          return request(call);
        };
      });
      await chain.setAutomine(false);
      await page.getByRole('button', { name: 'Mint and put up for sale' }).click();
      await expect(page.getByText('Uploading the image to IPFS.')).toBeVisible();
      await check(page, 'mint-uploading');
      await expect.poll(() => !!finishUpload).toBe(true);
      finishUpload();
      await page.waitForFunction(() => window.confirmNow);
      await check(page, 'mint-in-wallet');
      await page.evaluate(() => window.confirmNow());
      await expect(page.getByText('Waiting for the network to confirm.')).toBeVisible();
      await check(page, 'mint-confirming');
      await chain.mine({ blocks: 1 });
      await expect(page.getByText('Your piece is for sale')).toBeVisible();
      await check(page, 'mint-success');
      expect(ipfs.uploads).toBe(1);

      // The hash stands in one line.
      const { height } = await page.locator('code').first().boundingBox();
      expect(height).toBeLessThan(40);
    });

    test('the wrong network is easy to read and to tap', async ({ page, market, ipfs }) => {
      await market.mint(market.other, nft('For sale', ipfs.add(image.buffer, image.mimeType)), '0.01');
      await addWallet(page, market.buyer, { chainId: 1 });
      await page.goto('/explore');
      await connectHere(page);
      await expect(page.getByRole('button', { name: 'Switch to SCAI' }).first()).toBeVisible();
      await check(page, 'wrong-network');
    });
  });
}
