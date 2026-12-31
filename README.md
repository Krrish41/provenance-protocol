# Provenance Protocol

The **Provenance Protocol** is a full-stack, decentralized NFT marketplace for the SCAI Mainnet. Users mint images as NFTs, list them at a fixed price, and buy, resell or withdraw them, all through one smart contract.

---

## Deployment Details

* **Live Demo (Vercel):** [https://provenance-protocol.vercel.app](https://provenance-protocol.vercel.app)
* **Network:** SCAI Mainnet, chain ID 34
* **Smart Contract Address:** see [frontend/src/utils/deployment.json](frontend/src/utils/deployment.json). The website reads the address from this file.

An older version of the contract at `0xed83F8A06dCa0624037DB45AF909a17e88550DCA` is no longer used by the website.

---

## Project Requirements and Use Cases

### Core Functional Requirements
* **Minting Engine:** Uploads an image to IPFS and issues an ERC-721 token that contains the name, the description and the address of the image.
* **Fixed-Price Listing:** NFT owners list assets at a fixed price in SCAI.
* **Wallet Integration:** Connects MetaMask, Rainbow and every other browser wallet that announces itself (EIP-6963). On phones the site opens inside the wallet app's browser.
* **Marketplace Mechanics:** The contract swaps the NFT and the payment in one transaction. Listing costs a fixed fee.

### Real-World Use Cases
1. **Digital Art and Collectibles:** Creators sell digital assets without a central intermediary.
2. **Gaming Assets:** In-game items as NFTs that players own and trade.
3. **Digital Identity and Credentials:** Verifiable certificates or access passes for digital communities.

---

## System Architecture and Logic

### Smart Contract Logic
`contracts/contracts/NFTMarketplace.sol` combines the ERC-721 token with the market.

* **Minting:** A new token gets the next ID and its details. The details are a small JSON document inside the token, so they load with it and cannot get lost.
* **Listing:** The contract takes custody of the NFT (escrow) and stores the price. The listing fee belongs to the owner of the contract from this moment on.
* **Sale:** The buyer pays the exact price. The NFT goes to the buyer and the full payment to the seller in the same transaction. If the seller's wallet refuses the payment, the sale still completes and the seller collects the money with `withdrawHeldPayout`.
* **Cancelling:** The NFT returns to the seller. The listing fee is not refunded.
* **Lists:** Every list is read in pages, newest first, from a bitmap with one bit per token. Reading and trading stay cheap with many thousands of tokens.
* **Owner:** Can withdraw the collected fees at any time and change the listing fee, also to 0. A change applies to new listings only. The owner cannot touch NFTs, prices or the money of sellers. A new owner has to accept the role first, and it cannot be given up by accident.

The contract cannot be changed after deployment. It has no royalties, no offers and no auctions, and a new price means a new listing.

### Workflow Diagram

```mermaid
sequenceDiagram
    participant User
    participant Frontend
    participant Server as Vercel Function
    participant IPFS as IPFS (Pinata)
    participant Wallet
    participant SmartContract as Smart Contract (SCAI)

    User->>Frontend: Image, name, description, price
    Frontend->>SmartContract: Trial run (network, funds, fee, length)
    Frontend->>Server: Upload image (4 MB at most)
    Server->>Server: Check origin, content and limits
    Server->>IPFS: Store image with the secret key
    IPFS-->>Frontend: Content address
    Frontend->>Wallet: Request transaction (createToken)
    User-->>Wallet: Approve
    Wallet->>SmartContract: Send transaction
    SmartContract-->>SmartContract: Mint token and list it (escrow)
    Frontend-->>User: Confirmation, refreshed lists
```

---

## Technology Stack

* **Smart Contracts:** Solidity 0.8.24, Hardhat, OpenZeppelin (ERC-721, Ownable2Step, ReentrancyGuard)
* **Frontend:** React, Vite, Tailwind CSS, TanStack Query
* **Web3 Integration:** wagmi and viem
* **Storage:** Details on the chain, images on IPFS via Pinata, with public gateways as fallback
* **Tests:** Hardhat with Chai, Vitest, Playwright

---

## Local Development Setup

Requires Node.js 24. Vercel uses the same version, because `frontend/package.json` asks for it.

### 1. Clone the Repository
```bash
git clone https://github.com/Krrish41/provenance-protocol.git
cd provenance-protocol
```

### 2. Smart Contracts
```bash
cd contracts
npm install
npm test
```

After a change to the contract's functions, events or errors, run `npm run export-abi`. It copies the ABI to the frontend, and a test fails if that was forgotten.

The compiler is held at the EVM version `berlin`, because the nodes of SCAI Mainnet do not know newer instructions.

#### Deploying and managing the contract

```bash
npm run owner-page
```

This starts a page at `http://localhost:5203`, for this computer only. Open it in the browser that has MetaMask. It deploys the contract through the wallet, so no private key is ever written to a file. The connected wallet becomes the owner. After the deployment the page checks the code on the chain and writes the address to `frontend/src/utils/deployment.json`. Commit this file to point the website to the new contract.

The same page withdraws collected fees, changes the listing fee and hands the ownership over.

To show the source code on the explorer:

```bash
npx hardhat verify --network scai <contract address>
```

### 3. Frontend
```bash
cd frontend
npm install
npm run dev
```

The site runs at `http://localhost:5200` and uses the contract in `src/utils/deployment.json`. Without an address in this file it does not start. Reading, buying and selling work without any configuration.

Minting needs a Pinata key with the permission "Files: Write". Copy `.env.example` to `.env` and set `PINATA_JWT`.

### 4. Frontend Tests
```bash
npm run lint
npm test
npx playwright install chromium   # once
npm run test:e2e
```

The browser tests start three private local chains and a copy of the site (ports 8645 to 8647, 5202, and 5210 to 5212). They need the packages of `contracts` installed, and never touch SCAI Mainnet or Pinata. Set `TEST_BROWSERS` to a list such as `chromium,webkit,firefox` to use other browsers, and `TEST_WORKERS` to run more tests at once, each with its own chain.

### 5. Deploying the Frontend to Vercel
Set the root directory to `frontend` and add the environment variable `PINATA_JWT`. There are no other variables.

The upload function limits every visitor to 10 images in 10 minutes and 30 a day, and the whole site to 100 images and 200 MB a day. The numbers are at the top of `frontend/api/upload.js`. A rate limit for `/api/upload` in the Vercel firewall stops floods before they reach the function and is recommended.

---

## Security Summary

* **Reentrancy Protection:** Every function that moves tokens or money through the market uses `ReentrancyGuard`, and state changes before any payment is sent.
* **Escrow Mechanism:** Listed NFTs are held by the contract, so a sale either completes fully or not at all.
* **Two-Step Ownership:** A wrong address cannot take over the contract, because the new owner has to accept.
* **Upload Key:** The Pinata key is used only by the server function `frontend/api/upload.js`. No variable of the build can reach the public files, except the test settings that start with `SITE_TEST_`.
* **Upload Limits:** Only images from this website are accepted, recognized by their content, up to 4 MB, and with limits per visitor and per day.
* **No Audit:** The contract has not been audited by a third party.

## License
This project is licensed under the MIT License.
