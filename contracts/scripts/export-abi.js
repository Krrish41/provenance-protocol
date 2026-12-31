import { writeFileSync } from "node:fs";
import hre from "hardhat";

// Copies the compiled ABI to the frontend. Run it after every change to the contract's functions, events or errors.
await hre.run("compile");
const { contractName, abi } = await hre.artifacts.readArtifact("NFTMarketplace");
const target = new URL("../../frontend/src/utils/NFTMarketplace.json", import.meta.url);
writeFileSync(target, `${JSON.stringify({ contractName, abi }, null, 2)}\n`);
console.log(`Wrote ${abi.length} ABI entries to frontend/src/utils/NFTMarketplace.json`);
