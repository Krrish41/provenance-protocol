import hre from "hardhat";

// Prints what every action costs, measured on a fresh local chain with the gas rules of SCAI Mainnet.
// The first mint repeats the first NFT on SCAI Mainnet, so its number can be compared with the real receipt:
// https://explorer.securechain.ai/tx/0xefb9c9ebf0e3f6dea166453b7078f9134cf88f9520bb8e8ca34486c985bc3a4a
const { ethers } = hre;
const FIRST_NFT = {
  name: "Contract Fingerprint",
  description: "Drawn from the address of this marketplace's contract. Each ring is one byte of 0x67c7Dcb2A1eD86a11aDCE6058a0B38C43bc091d2, starting in the middle. The eight bits of a byte decide which segments are bright, and its value sets how far the ring is turned and how bright it is.",
  image: "ipfs://bafkreidn3qrzmw5ajohlcgrsnob44yht6b7wpppfn7zqvve2mmsx5c45vm",
};
const toUri = (details) => `data:application/json;base64,${Buffer.from(JSON.stringify(details)).toString("base64")}`;

await hre.run("compile", { quiet: true });
const [owner, seller, buyer] = await ethers.getSigners();
const market = await ethers.deployContract("NFTMarketplace");
const fee = await market.listingPrice();
const price = ethers.parseEther("0.01");

const rows = [];
async function measure(action, transaction) {
  const { gasUsed } = await (await transaction).wait();
  rows.push({ action, gas: Number(gasUsed), "SCAI at 1 gwei": ethers.formatUnits(gasUsed, "gwei") });
}
const as = (account) => market.connect(account);

await measure(`Mint and list, the first NFT on SCAI Mainnet (${FIRST_NFT.description.length} letters)`, as(owner).createToken(toUri(FIRST_NFT), price, { value: fee }));
await measure("Mint and list, a description of 50 letters", as(seller).createToken(toUri({ ...FIRST_NFT, description: "x".repeat(50) }), price, { value: fee }));
await measure("Buy", as(buyer).createMarketSale(2, { value: price }));
await measure("List a bought NFT again", as(buyer).resellToken(2, price, { value: fee }));
await measure("Take an NFT off the market", as(buyer).cancelListing(2));
await measure("Withdraw the fees (owner)", as(owner).withdrawFees());
console.table(rows);
