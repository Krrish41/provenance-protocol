import "@nomicfoundation/hardhat-chai-matchers";
import "@nomicfoundation/hardhat-ethers";
import "@nomicfoundation/hardhat-network-helpers";
import "@nomicfoundation/hardhat-verify";

// SCAI Mainnet runs a node from 2022 that rejects newer instructions such as PUSH0 and BASEFEE.
const COMPILE_FOR = "berlin";
// It charges gas by the older rules of "istanbul". With them, a local chain gives the same gas as a real receipt.
const SCAI_RULES = "istanbul";

/** @type import('hardhat/config').HardhatUserConfig */
export default {
  solidity: {
    version: "0.8.24",
    settings: {
      evmVersion: COMPILE_FOR,
      // The Yul step is off because it has known bugs in this compiler version.
      optimizer: { enabled: true, runs: 200, details: { yul: false } },
    },
  },
  networks: {
    hardhat: {
      hardfork: SCAI_RULES,
      gasPrice: 0, // so that tests can compare balances exactly
      // The browser tests set 34 so that the local chain looks like SCAI Mainnet to the site.
      chainId: Number(process.env.HARDHAT_CHAIN_ID || 1337),
    },
    // Only for "hardhat verify". The owner page deploys with a wallet, so no private key is needed.
    scai: { url: "https://mainnet-rpc.scai.network", chainId: 34 },
  },
  etherscan: {
    apiKey: { scai: "not-needed" },
    customChains: [
      {
        network: "scai",
        chainId: 34,
        urls: {
          apiURL: "https://explorer.securechain.ai/api",
          browserURL: "https://explorer.securechain.ai",
        },
      },
    ],
  },
  sourcify: { enabled: false },
};
