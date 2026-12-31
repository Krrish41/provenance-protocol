import { defineChain } from 'viem';

export const SCAI_CHAIN_ID = 34;
export const EXPLORER_URL = 'https://explorer.securechain.ai';

const testNode = import.meta.env.SITE_TEST_RPC;
// SCAI's own node comes first because it answers several times faster than the thirdweb one.
export const RPC_URLS = testNode
  ? [testNode, `${testNode}/second`]
  : ['https://mainnet-rpc.scai.network', 'https://34.rpc.thirdweb.com'];

export const scaiMainnet = defineChain({
  id: SCAI_CHAIN_ID,
  name: 'SCAI Mainnet',
  nativeCurrency: { decimals: 18, name: 'SCAI', symbol: 'SCAI' },
  rpcUrls: { default: { http: RPC_URLS } },
  blockExplorers: {
    default: { name: 'SCAI Explorer', url: EXPLORER_URL },
  },
});

/**
 * Makes sure that the wallet is on SCAI Mainnet. If it is not, the wallet is asked to switch, or to
 * add the network first.
 *
 * Pass the chain id from useConnection() or getConnection(). useChainId() only knows configured
 * chains, so it says 34 even while the wallet is on another network.
 */
export async function ensureSCAINetwork(currentChainId, switchChain) {
  if (currentChainId === SCAI_CHAIN_ID) return;
  try {
    await switchChain({ chainId: SCAI_CHAIN_ID });
  } catch (cause) {
    const message = cause?.code === 4001
      ? 'Network switch was rejected in wallet'
      : cause?.shortMessage || cause?.message || 'Please switch to SCAI Mainnet in your wallet';
    throw new Error(message, { cause });
  }
}
