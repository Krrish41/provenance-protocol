import { createHash } from 'node:crypto';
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

test('the photo of a seal shows up at once, not line by line while it loads', async ({ page }) => {
  let arrive;
  const arrival = new Promise((resolve) => { arrive = resolve; });
  await page.route(/assets\/worker-/, () => {}); // the scene never gets ready, so the photos stay
  await page.route(/assets\/1-[\w-]+\.webp/, async (route) => { await arrival; await route.continue(); });
  await page.goto('/', { waitUntil: 'commit' });
  const photo = page.locator('main svg image[href*="/1-"]').first();
  await expect(photo).toHaveCSS('opacity', '0');
  arrive();
  await expect(photo).toHaveCSS('opacity', '1');
});

test('a seal of the start page shows its name only while somebody points at it', async ({ page }) => {
  await page.goto('/');
  const names = page.locator('main section').first().locator('a[href^="/token/"] > span');
  const first = page.locator('main section').first().locator('a[href="/token/1"]');
  const { x, y, width, height } = await page.getByRole('heading', { level: 1 }).boundingBox();
  const pointAtTitle = () => page.mouse.move(x + width / 2, y + height / 2);
  const expectNone = async () => {
    for (const name of await names.all()) await expect(name).toHaveCSS('opacity', '0');
  };

  await expectNone();
  await pointAtTitle();
  await page.waitForTimeout(400); // a name needs 300 ms to appear
  await expectNone();
  await first.hover();
  await expect(first.locator('> span')).toHaveCSS('opacity', '1');
  await pointAtTitle();
  await expectNone();
});

test('on a narrow screen, the texts of the start page stand below the large seal of their part', async ({ page }) => {
  await page.setViewportSize({ width: 390, height: 844 });
  await page.goto('/');
  const titles = ['True Digital', 'Make one from your picture', 'The edge is the transaction', 'The picture lies under glass', 'The name is on the back', 'The contract holds it until it is paid'];
  for (const [part, name] of titles.entries()) {
    await page.evaluate((y) => window.scrollTo(0, y), part * 844);
    await expect.poll(async () => {
      const circles = await page.locator('main section').first().locator('.rounded-full.absolute').evaluateAll((all) => all.map((one) => one.getBoundingClientRect()).map(({ x, y, height }) => ({ x, y, height })));
      // The seal of the visitor waits outside the picture, and it is large.
      const seal = circles.filter(({ x }) => x < 390).reduce((a, b) => (b.height > a.height ? b : a));
      return (await page.getByRole('heading', { name }).boundingBox()).y - seal.y - seal.height;
    }, { message: name }).toBeGreaterThan(-20);
  }
});

test('the start page stays where it is left, goes on from nearly half the way, and never rests without a text', async ({ page }) => {
  await page.goto('/');
  const part = (index) => page.locator('.part').nth(index);
  const at = () => page.evaluate(() => window.scrollY / window.innerHeight);
  const scrollTo = (place) => page.evaluate((y) => window.scrollTo(0, y * window.innerHeight), place);
  const staysAt = async (place, index) => {
    await scrollTo(place);
    await expect(part(index)).toHaveCSS('opacity', '1');
    await page.waitForTimeout(1000);
    expect(await at()).toBeCloseTo(place, 2);
    await expect(part(index)).toHaveCSS('opacity', '1');
  };
  const goesOn = async (from, to) => {
    await scrollTo(from);
    await expect.poll(at).toBeCloseTo(to, 2);
    await expect(part(to)).toHaveCSS('opacity', '1');
  };
  await expect(part(0)).toHaveCSS('opacity', '1');

  await staysAt(0.11, 0); // one notch of the wheel
  await staysAt(0.4, 0);
  await goesOn(0.45, 1);
  await staysAt(2.4, 2);
  await goesOn(2.5, 3);
  await staysAt(2.7, 3); // back
  await goesOn(2.55, 2);

  // The wheel takes over while the page is on its way, and the page does not pull against it.
  await page.mouse.move(300, 300);
  await scrollTo(2.5);
  await expect.poll(at).toBeGreaterThan(2.55);
  await page.evaluate(() => window.dispatchEvent(new WheelEvent('wheel', { deltaY: -100 })));
  await scrollTo(2.3);
  await page.waitForTimeout(1000);
  expect(await at()).toBeCloseTo(2.3, 2);

  // The Tab key can reach the button of a part that is not there. Then the page goes to it.
  await scrollTo(0);
  await expect(part(0)).toHaveCSS('opacity', '1');
  await part(0).getByRole('link', { name: 'Go to the gallery' }).focus();
  await page.keyboard.press('Tab');
  await expect(part(1)).toHaveCSS('opacity', '1');

  // Without movement, the nearest text is there at once and the page does not go on by itself.
  await page.emulateMedia({ reducedMotion: 'reduce' });
  await scrollTo(3.4);
  await expect(part(3)).toHaveCSS('opacity', '1');
  await page.waitForTimeout(1200);
  expect(await at()).toBeCloseTo(3.4, 2);
});

test('no text of the start page lies over a seal', async ({ page }) => {
  await page.emulateMedia({ reducedMotion: 'reduce' }); // everything is in its place at once
  // Also in the very first picture, which a slow computer shows for most of a second.
  await page.addInitScript(() => {
    window.misplaced = 0;
    const look = () => {
      for (const seal of document.querySelectorAll('main section .rounded-full.absolute')) {
        const { x, y, width } = seal.getBoundingClientRect();
        if (width && !x && !y) window.misplaced++;
      }
      requestAnimationFrame(look);
    };
    look();
  });
  for (const [width, height] of [[1920, 935], [1024, 768], [390, 844]]) {
    await page.setViewportSize({ width, height });
    await page.goto('/');
    for (const index of [0, 1, 2, 3, 4, 5]) {
      await page.evaluate((y) => window.scrollTo(0, y * window.innerHeight), index);
      await expect(page.locator('.part').nth(index)).toHaveCSS('opacity', '1');
      const hits = await page.evaluate((part) => {
        const found = [];
        for (const element of document.querySelectorAll('.part')[part].querySelectorAll('h1, h2, p, a, button, label')) {
          const size = parseFloat(getComputedStyle(element).fontSize);
          const range = document.createRange();
          range.selectNodeContents(element);
          for (const { left, right, top, bottom } of range.getClientRects()) {
            const [high, low] = [(top + bottom) / 2 - size * 0.38, (top + bottom) / 2 + size * 0.5]; // the letters are lower than their line
            for (const seal of document.querySelectorAll('main section .rounded-full.absolute')) {
              if (seal.hidden || Number(seal.style.getPropertyValue('--clear')) < 0.05) continue;
              const circle = seal.getBoundingClientRect();
              const [x, y] = [circle.x + circle.width / 2, circle.y + circle.height / 2];
              const far = Math.hypot(Math.max(left - x, 0, x - right), Math.max(high - y, 0, y - low));
              if (far < circle.width / 2) found.push(`${element.textContent} | ${seal.getAttribute('aria-label')}`);
            }
          }
        }
        return found;
      }, index);
      expect(hits, `part ${index} at ${width} x ${height}`).toEqual([]);
    }
    expect(await page.evaluate(() => window.misplaced)).toBe(0);
  }
});

test('a visitor makes a seal from a picture without a wallet, and takes the picture along to the mint', async ({ page, market, ipfs }) => {
  await addWallet(page, market.seller);
  await page.goto('/');
  const choose = page.locator('input[type=file]').first();
  await choose.setInputFiles({ name: 'notes.txt', mimeType: 'text/plain', buffer: Buffer.from('not a picture') });
  await expect(page.getByText('Please choose a PNG, JPG, GIF, WebP or AVIF image.')).toBeVisible();
  await expect(page.getByRole('button', { name: 'Mint this picture' })).toHaveCount(0);

  await choose.setInputFiles(image);
  await expect(page.getByRole('heading', { name: 'This one is yours' })).toBeInViewport();
  await expect(page.locator('.part').nth(1)).toHaveCSS('opacity', '1'); // nobody can press a button that is not there yet
  await expect(page.getByText(createHash('sha256').update(image.buffer).digest('hex'))).toBeVisible();
  expect(ipfs.uploads).toBe(0);

  await page.getByRole('button', { name: 'Mint this picture' }).click();
  await expect(page).toHaveURL(/\/mint$/);
  await connect(page);
  await expect(page.getByText(image.name)).toBeVisible();
  expect(ipfs.uploads).toBe(0);
  await page.getByLabel('Name', { exact: true }).fill('From the start page');
  await page.getByLabel('Description').fill('Tried out first');
  await page.getByLabel('Price (SCAI)').fill('0.5');
  await page.getByRole('button', { name: 'Mint and put up for sale' }).click();
  await expect(page.getByText('Your piece is for sale')).toBeVisible();
  expect(ipfs.uploads).toBe(1);

  await page.getByRole('button', { name: 'Mint another piece' }).click();
  await expect(page.getByText('Choose an image')).toBeVisible(); // the picture is carried once
});

test('the start page tells what has happened last, from the explorer', async ({ page, market, ipfs }) => {
  await market.mint(market.seller, ipfs.addNft('Just arrived'));
  await market.mint(market.seller, ipfs.addNft('Already sold'), '2');
  await market.send(market.buyer, 'createMarketSale', [2n], parseEther('2'));
  await page.goto('/');
  await expect(page.getByText(/^Read from the explorer of SCAI/)).toBeAttached();
  const entries = page.locator('section', { has: page.getByRole('heading', { name: 'Latest on the contract' }) }).getByRole('listitem');
  await expect(entries).toHaveCount(3);
  await expect(entries.nth(0)).toContainText('Already sold'); // it is in no list any more
  await expect(entries.nth(0)).toContainText('Sold for 2 SCAI');
  await expect(entries.nth(1)).toContainText('Minted, for sale at 2 SCAI');
  await expect(entries.nth(2)).toContainText('Just arrived');
  await entries.nth(2).getByRole('link').click();
  await expect(page.getByRole('heading', { level: 1, name: 'Just arrived' })).toBeVisible();
});

test('the labels of the first screen know pieces that are sold or far down in the list', async ({ page, market, ipfs }) => {
  await market.mint(market.seller, ipfs.addNft('The oldest'), '1.5');
  await market.mint(market.seller, ipfs.addNft('Gone'));
  await market.send(market.buyer, 'createMarketSale', [2n], parseEther('1'));
  const uri = ipfs.addNft('One of many');
  for (let i = 0; i < 24; i++) await market.mint(market.seller, uri); // one page of the market
  const label = (tokenId) => page.locator('main section').first().locator(`a[href="/token/${tokenId}"]`);

  await page.route(`${RPC}/**`, (route) => route.abort());
  const noAnswer = page.waitForEvent('requestfailed', (request) => request.url().startsWith(RPC));
  await page.goto('/');
  await noAnswer;
  await expect(label(2)).toHaveAttribute('aria-label', / SCAI at the mint$/);

  await page.unroute(`${RPC}/**`);
  await page.reload();
  await expect(label(1)).toHaveAttribute('aria-label', /, 1\.5 SCAI$/);
  await expect(label(2)).toHaveAttribute('aria-label', /, Not for sale$/);
  await expect(label(3)).toHaveAttribute('aria-label', /, 1 SCAI$/);
});

test('the start page shows the last known state with its date while the explorer is down', async ({ page, explorer }) => {
  explorer.isDown = true;
  await page.goto('/');
  await expect(page.getByText(/^The explorer of SCAI does not answer at the moment\. This was the state on \d+ \w+ \d{4}/)).toBeAttached({ timeout: 20_000 });
  await expect(page.locator('section', { has: page.getByRole('heading', { name: 'Latest on the contract' }) }).getByRole('listitem')).toHaveCount(6);
});

test('the gallery is a room to walk through with keys, buttons and the mouse, and a list', async ({ page, market, ipfs }) => {
  for (const name of ['Last', 'Middle', 'First']) await market.mint(market.seller, ipfs.addNft(name));
  await addWallet(page, market.buyer);
  await page.goto('/contact');
  await page.evaluate(() => sessionStorage.setItem('gallery-view', 'room'));
  await page.goto('/explore');
  const place = (number, name) => Promise.all([
    expect(page.getByText(`${number} of 3`)).toBeVisible(),
    expect(page.getByRole('heading', { level: 2, name })).toBeVisible(),
  ]);
  await place(1, 'First');
  await expect(page.getByRole('button', { name: 'Previous piece' })).toBeDisabled();
  await page.keyboard.press('ArrowRight');
  await page.keyboard.press('ArrowRight'); // while the page is still on its way
  await place(3, 'Last');
  await expect(page.getByRole('button', { name: 'Next piece' })).toBeDisabled();
  await page.getByRole('button', { name: 'Previous piece' }).click();
  await place(2, 'Middle');

  // A drag begins on the seal and is not a click on it.
  const { width, height } = page.viewportSize();
  await page.waitForTimeout(800);
  await page.mouse.move(width * 0.7, height * 0.45);
  await page.mouse.down();
  await page.mouse.move(width * 0.25, height * 0.45, { steps: 8 });
  await page.mouse.up();
  await place(3, 'Last');
  await expect(page).toHaveURL(/\/explore$/);

  await connect(page);
  await page.getByRole('button', { name: 'Buy', exact: true }).click();
  await expect(page.getByText('Purchase successful!')).toBeVisible();
  expect(await market.read('ownerOf', [1n])).toBe(market.buyer);
  await expect(page.getByText('2 of 2')).toBeVisible();

  await page.getByRole('button', { name: 'Show as a list' }).click();
  await expect(page.getByRole('heading', { level: 3 })).toHaveText(['First', 'Middle']);
  await page.reload();
  await expect(page.getByRole('heading', { level: 3 })).toHaveText(['First', 'Middle']);
});

test('whoever comes from further down the start page begins at the first piece of the gallery', async ({ page, market, ipfs }) => {
  for (const name of ['Last', 'Middle', 'First']) await market.mint(market.seller, ipfs.addNft(name));
  await page.goto('/contact');
  await page.evaluate(() => sessionStorage.setItem('gallery-view', 'room'));
  const menu = page.getByRole('navigation', { name: 'Main' });
  await menu.getByRole('link', { name: 'Gallery' }).click();
  await expect(page.getByText('1 of 3')).toBeVisible(); // from now on the page knows the pieces
  await page.locator('header').getByRole('link', { name: 'Provenance' }).click();
  await expect(page.locator('.part').first()).toHaveCSS('opacity', '1');
  await page.evaluate(() => window.scrollTo(0, 4 * window.innerHeight));
  await expect(page.locator('.part').nth(4)).toHaveCSS('opacity', '1');
  await page.evaluate(() => {
    window.places = new Set();
    const look = () => {
      const [place] = document.querySelector('main').textContent.match(/\d of 3/) ?? [];
      if (place) window.places.add(place);
      requestAnimationFrame(look);
    };
    look();
  });
  await menu.getByRole('link', { name: 'Gallery' }).click();
  await expect(page.getByText('1 of 3')).toBeVisible();
  await page.waitForTimeout(500);
  expect(await page.evaluate(() => [...window.places])).toEqual(['1 of 3']);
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
      if (path === '/') await expect(page.getByText(/^Read from the explorer of SCAI/)).toBeAttached();
      const wider = await page.evaluate(() => [...document.querySelectorAll('main *')].filter((e) => !e.closest('svg, .overflow-clip *') && e.getBoundingClientRect().right > innerWidth + 1)
        .map((e) => `<${e.localName} class="${e.className}"> ${Math.round(e.getBoundingClientRect().right)} px`));
      expect(wider, path).toEqual([]);
    }
  });
});
