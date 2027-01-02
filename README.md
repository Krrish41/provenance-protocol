# Provenance Protocol

Provenance Protocol is an NFT marketplace on SCAI Mainnet. You mint an image as an NFT, sell it at a fixed price, and buy, resell or withdraw NFTs. One smart contract is both the token and the market, and it holds every listed NFT until the full price is paid.

![The gallery on 1 January 2027 as a dark room: the seal of the newest NFT, "Paradox Engine", glows red in front, and the one of "Genesis Anchor" stands behind it above a floor that mirrors both](docs/gallery.jpg)

*The gallery with the nine NFTs of 1 January 2027, taken with a test wallet on a local copy of the market.*

The website runs at [provenance-protocol.vercel.app](https://provenance-protocol.vercel.app). The contract is [`0x67c7Dcb2A1eD86a11aDCE6058a0B38C43bc091d2`](https://explorer.securechain.ai/address/0x67c7Dcb2A1eD86a11aDCE6058a0B38C43bc091d2#code) on SCAI Mainnet (chain ID 34), and its verified source code is on the explorer.

The first NFT was minted with MetaMask on 31 December 2026 in [this transaction](https://explorer.securechain.ai/tx/0xefb9c9ebf0e3f6dea166453b7078f9134cf88f9520bb8e8ca34486c985bc3a4a). Its picture is drawn from the address of the contract. Numbers 2 to 9 come from the first version of this contract and were minted again on 1 January 2027. Each description names the old number.

## What You Can Do

* Try it without a wallet. An image that you drop on the start page becomes a [seal](#the-seal) at once, and nothing is uploaded. One button takes the image along to the mint form.
* Mint an image and list it in one step. The image goes to IPFS. The name, the description and the address of the image are stored in the token itself, so no other server is needed to read them.
* Let the form suggest names that fit the main colours of your image. They come from a fixed list, and the image stays in the browser until you mint.
* Walk through the gallery. It is a room through which you scroll, drag or go with the arrow keys, and a button shows it as a list instead.
* Buy an NFT. It changes hands in the same transaction as the payment, and the seller gets the full price.
* List an NFT that you bought here, or one that somebody sent to your wallet.
* Take your NFT off the market at any time. It comes back to your wallet.
* Follow an NFT from its mint to its owner. Each one has a page of its own, such as [number 1](https://provenance-protocol.vercel.app/token/1), with every sale and every transfer as one line. The start page lists the last six events of the whole marketplace.
* See what you own in the dashboard, also after a transfer outside the website. Beside your NFTs stands the pattern of your address, one ring for each of its 20 bytes.

The site offers MetaMask, Rainbow and every other browser wallet that announces itself (EIP-6963). On a phone, a link opens the site inside the wallet app. Only minting, buying and the dashboard need a wallet, the rest is open to everyone.

Connecting, buying and listing also work with the keyboard alone, and every page fits a screen 360 px wide.

On the website an NFT is called a piece.

### The Seal

Every NFT has a seal. The 64 teeth of its edge are the 64 characters of the transaction that minted the NFT, from the shortest for `0` to the longest for `f`. The same characters are engraved in the ring, the picture lies under the glass, and the name and the contract are on the back. The seal shines in the strongest colour of its picture. On the page of the NFT it can be spun by hand.

A seal made from your own image on the start page has the SHA-256 of the file as its edge, which also has 64 characters. The mint replaces it with the hash of the transaction.

![The page of the first NFT, "Contract Fingerprint": its seal of metal and glass, its price, its owner and the transaction of its mint](docs/market.png)

The seals are drawn with three.js in a web worker, so the page stays quick while the graphics processor is still getting ready, and only while they are on the screen. A device without a graphics processor, or with a very slow one, shows them as photos or flat drawings and the gallery as a list. The photos of the first nine pieces also stand there while the scene is loading. `npm run photos` in `frontend/` takes them again after a change to the seals. With reduced motion switched on in the system, nothing moves by itself.

### What It Costs

A listing costs a fee of 0.025 SCAI, which goes to the owner of the marketplace. A sale costs no commission. The network charges for each transaction:

| Action | Gas | Network fee at 1 gwei |
| :--- | ---: | ---: |
| Mint and list, description of 50 letters | 377,950 | 0.00038 SCAI |
| Mint and list, the first NFT (274 letters) | 608,474 | 0.00061 SCAI |
| Buy | 64,160 | 0.00006 SCAI |
| List a bought NFT again | 116,397 | 0.00012 SCAI |
| Take an NFT off the market | 59,507 | 0.00006 SCAI |

Measured with `npm run gas` in `contracts/` on a local chain with SCAI's gas rules. The second row is exactly what the real transaction used. SCAI's gas price was 1 gwei on 31 December 2026.

These numbers do not grow with the market. A test mints 1,100 NFTs and checks that the next mint and the next purchase cost the same as in an empty market.

## What Happens When Something Goes Wrong

Every case below has an automated test.

### Buying and Selling
* If a seller's wallet refuses the payment, the sale still goes through, and the contract keeps the money for that seller. Only the seller can collect it later, also to another wallet, with `withdrawHeldPayout`.
* When two people buy the same NFT at the same moment, the first purchase counts. The second one is refused, and that buyer loses no more than the network fee.
* A purchase is refused if the price has changed in the meantime, so a buyer never pays a price other than the one shown.
* The listing fee can change, even to 0. Existing listings can still be sold and cancelled, and every collected fee can still be withdrawn.
* An NFT that somebody sends straight to the contract is refused, because it would be stuck there.

### Minting
* The site tries the transaction out first. A wallet with too little SCAI or a text that is too long shows up before an image is uploaded or a fee is paid.
* If the mint fails or is rejected in the wallet, the form keeps its content, and the next try uses the image that is already uploaded. The browser remembers it for 24 hours.
* Clicking twice or leaving the page mints only one NFT.
* The browser makes an image larger than 4 MB smaller before the upload. Only GIFs of that size are refused, because they would lose their animation.

### Network and Wallet
* When a SCAI node is slow or down, the site asks a second node as well and uses the first good answer.
* If the network cannot be reached at all, the page says so and offers a retry. It never shows an empty marketplace instead.
* The history and the teeth of the seal come from the explorer. If it does not answer, the page says that they are missing and offers to ask again. Buying works without it. The start page then shows the last state that is part of the website, with its date.
* A mint that gets no answer stops after 30 seconds and says so, before anything is uploaded or signed.
* The first nine pieces need no IPFS gateway, because the site has its own copies of their images. If another image does not load, the site tries other gateways. If all of them fail, only this image is missing, and a button tries again.
* Broken data in one NFT affects only its own card.
* If the wallet is on another network, a button asks it to switch to SCAI Mainnet, and to add the network if it does not know it yet.
* The site follows a transaction that is sped up or cancelled in the wallet, and shows the real result.
* After five minutes without a confirmation, the site asks the user to check the explorer before trying again, so that nobody pays twice.

### Running the Marketplace
* If the owner offers the contract to a wrong address, nothing changes until that address accepts, and the owner can take the offer back.
* The [owner page](#owner-page) can be closed or reloaded while the contract is being deployed. It remembers the deployment and goes on from there, so there is never a second contract by accident.

## The Contract

`contracts/contracts/NFTMarketplace.sol` is written in Solidity 0.8.24 on top of OpenZeppelin (ERC-721, Ownable2Step, ReentrancyGuard).

A listed NFT belongs to the contract until it is sold or cancelled. Nobody can move it in the meantime, not even with an old approval. One storage slot holds the listing marks of 256 tokens (a bitmap), and every list is read in pages, newest first.

Every market function that moves tokens or money uses `ReentrancyGuard`. The listing is closed and the NFT handed over before the seller is paid. Only a payment that was refused is written down afterwards. A test lets a seller's wallet call back into the contract while it is being paid, and every such call fails.

The owner of the contract can withdraw the collected fees and change the fee for new listings, but cannot touch NFTs, prices or the money of sellers. A new owner has to accept the role, and nobody can give it up by accident.

```mermaid
sequenceDiagram
    participant User
    participant Website
    participant Server as Vercel function
    participant IPFS as IPFS (Pinata)
    participant Wallet
    participant Contract as Contract (SCAI)

    User->>Website: Image, name, description, price
    Website->>Contract: Trial run (network, funds, fee, length)
    Website->>Server: Image, 4 MB at most
    Server->>Server: Check origin, content and limits
    Server->>IPFS: Store the image with the secret key
    IPFS-->>Website: Content address
    Website->>Wallet: createToken
    User-->>Wallet: Confirm
    Wallet->>Contract: Send the transaction
    Contract-->>Contract: Mint the token and list it
    Website-->>User: Transaction hash, updated lists
```

## Known Limits

* The contract cannot be changed or stopped. It has no royalties, offers or auctions, and a new price means a new listing with a new fee.
* The contract has not been audited by a third party.
* Minting is tested with the real MetaMask on SCAI Mainnet. Buying, reselling, cancelling and withdrawing are tested on local chains only.
* An entry on SCAI Mainnet can disappear. The chain goes straight from block 40208783 (29 May 2026) to block 40208784 (3 August 2026), and what was confirmed in between is gone. For example, [this transaction](https://explorer.securechain.ai/tx/0x5b4ec475c122bec9f9e72669fbfab7bd5a5b43ac31e4fb9937049c73645acd0b) of 4 June is still listed by the explorer, but the nodes of the network no longer know it. There are also no blocks between 9 and 14 December 2026.
* The history of an NFT is read from the explorer, because the nodes of SCAI search only 5,000 blocks at once. If the explorer is down for good, the website cannot show it.
* Anyone can list any image, and nobody can remove it from the chain.
* Images up to 4 MB are stored as they are, including the location that a phone may have saved in a photo.
* NFTs of the first version of the contract (`0xed83F8A06dCa0624037DB45AF909a17e88550DCA`) do not appear on the website.

## Run It Yourself

You need Node.js 24.

### Contract

```bash
git clone https://github.com/Krrish41/provenance-protocol.git
cd provenance-protocol/contracts
npm install
npm test
```

After a change to the contract's functions, events or errors, run `npm run export-abi`. It copies the ABI to the frontend, and a test fails if that was forgotten.

The compiler is held at the EVM version `berlin`, because the nodes of SCAI Mainnet do not know newer instructions.

### Website

```bash
cd ../frontend
npm install
npm run dev
```

The site runs at `http://localhost:5200` and uses the contract in `src/utils/deployment.json`. Without an address in this file it does not start. Reading, buying and selling work without any configuration.

Minting needs a Pinata key with the permission "Files: Write". Copy `.env.example` to `.env` and set `PINATA_JWT`.

### Tests of the Website

```bash
npm run lint
npm test
npx playwright install chromium
npm run test:e2e
```

The browser tests start three private local chains and a copy of the site (ports 8645 to 8647, 5202, and 5210 to 5212). They need the packages of `contracts` installed, and never touch SCAI Mainnet or Pinata. Set `TEST_BROWSERS` to a list such as `chromium,webkit,firefox` to use other browsers, and `TEST_WORKERS` to run more tests at once, each with its own chain.

### Owner Page

```bash
cd ../contracts
npm run owner-page
```

This starts a page at `http://localhost:5203`, for this computer only. Open it in the browser that has MetaMask. It withdraws collected fees, changes the listing fee and hands the ownership over.

It also deploys a contract of your own through the wallet, so no private key is ever written to a file. The connected wallet becomes the owner. After the deployment the page checks the code on the chain and writes the address to `frontend/src/utils/deployment.json`, where the website reads it.

To show the source code on the explorer:

```bash
npx hardhat verify --network scai <contract address>
```

### Deploying the Website to Vercel

Set the root directory to `frontend` and add the environment variable `PINATA_JWT`. There are no other variables.

The key is used only by the server function `frontend/api/upload.js`. It accepts images from this website only, recognizes them by their content, and limits every visitor to 10 images in 10 minutes and 30 a day, and the whole site to 100 images and 200 MB a day. The numbers are at the top of the file. A rate limit for `/api/upload` in the Vercel firewall stops floods before they reach the function and is recommended.

## License

[MIT](LICENSE)
