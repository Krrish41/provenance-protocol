# Frontend

Setup, tests and deployment are described in the [main README](../README.md).

| Folder | Content |
| :--- | :--- |
| `api/upload.js` | Vercel function that checks an image and stores it on IPFS. The only place that uses the Pinata key. |
| `src/utils/deployment.json` | The address of the contract, written by the owner page in `contracts/` |
| `src/utils/market.js` | Every read and write of the marketplace contract |
| `src/utils/wagmi.js` | Wallets, and the two SCAI nodes that stand in for each other |
| `src/utils/history.js` | What has happened to an NFT, read from the explorer |
| `src/seal/` | The seal: its geometry (`shape.js`), the three.js scene (`scene.js`), the worker that draws it and the flat drawing for devices that cannot |
| `src/assets/fonts/` | Archivo and Red Hat Mono with their licenses |
| `src/hooks/` | React hooks on top of it: lists, transactions, buy button, dialogs |
| `src/pages/`, `src/components/` | User interface |
| `tests/unit/` | Vitest |
| `tests/e2e/` | Playwright with local chains, for the website and the owner page |
