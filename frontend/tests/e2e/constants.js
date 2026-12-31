// The address of the node that is built into the tested site.
export const RPC = 'http://127.0.0.1:8645';
// Every worker has a chain of its own; the requests of its pages are sent there instead.
export const WORKERS = Number(process.env.TEST_WORKERS || 3);
export const rpcOfWorker = (index) => `http://127.0.0.1:${8645 + index}`;
// The first contract of the first account of a new Hardhat chain always gets this address.
export const MARKET = '0x5FbDB2315678afecb367f032d93F642f64180aa3';
// Set as the Pinata key while building the tested site. It must not appear in any file of that site.
export const LEAK_CANARY = 'leak-canary-5f0c1d';
