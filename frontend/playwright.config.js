import { defineConfig } from '@playwright/test';
import { LEAK_CANARY, MARKET, RPC, rpcOfWorker, WORKERS } from './tests/e2e/constants.js';

const site = 'http://127.0.0.1:5202';
const browsers = (process.env.TEST_BROWSERS || 'chromium').split(',');

export default defineConfig({
  testDir: './tests',
  testMatch: '**/*.spec.js',
  timeout: 60_000, // for a whole test on a slow computer
  expect: { timeout: 5_000 }, // for one step
  workers: WORKERS,
  fullyParallel: true,
  reporter: 'list',
  // No film strip: the animated background would keep it busy all the time, and the tests would be several times slower.
  use: { baseURL: site, actionTimeout: 5_000, trace: { mode: 'retain-on-failure', screenshots: false } },
  projects: browsers.map((browserName) => ({
    name: browserName,
    use: { browserName },
    grepInvert: browserName === 'firefox' ? /on a phone/ : undefined, // Playwright's Firefox cannot act as a phone
  })),
  webServer: [
    // Private chains that call themselves SCAI Mainnet. Nothing here reaches the real network.
    ...Array.from({ length: WORKERS }, (_, index) => ({
      command: `npx hardhat node --hostname 127.0.0.1 --port ${new URL(rpcOfWorker(index)).port}`,
      cwd: '../contracts',
      env: { HARDHAT_CHAIN_ID: '34' },
      url: rpcOfWorker(index),
      timeout: 60_000,
    })),
    {
      command: 'npx vite build --outDir node_modules/.e2e-dist --emptyOutDir --logLevel warn && npx vite preview --outDir node_modules/.e2e-dist --host 127.0.0.1 --port 5202',
      env: { SITE_TEST_MARKET: MARKET, SITE_TEST_RPC: RPC, VITE_PINATA_JWT: LEAK_CANARY, PINATA_JWT: LEAK_CANARY },
      url: site,
      timeout: 60_000,
    },
  ],
});
