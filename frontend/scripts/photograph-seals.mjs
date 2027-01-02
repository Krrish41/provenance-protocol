// Takes the photos that stand in for the seals until the real ones are drawn: src/assets/seals/<number>.webp.
// Run it again after a change to the look of the seals or to knownPieces.json. It needs Edge and a graphics processor.
//   npm run photos
import { mkdirSync, writeFileSync } from 'node:fs';
import { chromium } from '@playwright/test';
import { createServer } from 'vite';

const folder = new URL('../src/assets/seals/', import.meta.url);
mkdirSync(folder, { recursive: true });

const server = await createServer({ server: { port: 5220 }, optimizeDeps: { include: ['three', 'viem'] }, logLevel: 'error' });
await server.listen();
const browser = await chromium.launch({ channel: 'msedge', args: ['--use-angle=d3d11', '--enable-gpu', '--ignore-gpu-blocklist'] });
const page = await browser.newPage();
// An empty page, because the site itself would draw its own seals beside the work.
const address = `${server.resolvedUrls.local[0]}photos`;
await page.route(address, (route) => route.fulfill({ contentType: 'text/html', body: '<!doctype html>' }));
await page.goto(address);

// Piece 1 stands in front on the start page. It is struck when the room is ready, until then its edge is smooth.
const photos = [
  ...Array.from({ length: 9 }, (_, index) => ({ tokenId: index + 1, size: index ? 560 : 1000 })),
  { tokenId: 1, size: 1000, isBlank: true },
];
for (const { tokenId, ...options } of photos) {
  const file = await page.evaluate(async ([number, settings]) => {
    const { photograph } = await import('/scripts/photograph-seals.page.js');
    return photograph(number, settings);
  }, [tokenId, { quality: 0.8, ...options }]);
  const name = `${tokenId}${options.isBlank ? '-blank' : ''}.webp`;
  writeFileSync(new URL(name, folder), Buffer.from(file, 'base64'));
  console.log(name, `${Math.round((file.length * 0.75) / 1024)} KB`);
}
await browser.close();
await server.close();
