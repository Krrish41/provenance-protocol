import { createTransport, ExecutionRevertedError, http } from 'viem';
import { createConfig, injected } from 'wagmi';
import { disconnect, getConnections } from 'wagmi/actions';
import { RPC_URLS, scaiMainnet } from './chain';
import { firstAnswer } from './firstAnswer';

const isRevert = (error) => ExecutionRevertedError.nodeMessage.test(error.message);

/** Also asks the second node when the first one fails or is slow. SCAI's nodes sometimes hang for minutes. */
export const scaiNodes = (urls, patience = 2500) => (options) => {
  // Calls made at the same time share one request.
  const nodes = urls.map((url) => http(url, { batch: true, retryCount: 0, timeout: 15_000 })(options));
  return createTransport({
    key: 'scai',
    name: 'SCAI nodes',
    type: 'scai',
    retryCount: 1,
    request: (request) => firstAnswer(nodes, (node) => node.request(request), patience, isRevert),
  });
};

// Browser wallets that announce themselves (EIP-6963) are added to this list automatically.
export const config = createConfig({
  chains: [scaiMainnet],
  connectors: [
    injected(),
    injected({ target: 'metaMask' }),
    injected({ target: 'rainbow' }),
  ],
  transports: { [scaiMainnet.id]: scaiNodes(RPC_URLS) },
  pollingInterval: 2000, // SCAI makes a block every 2 seconds
});

/** One wallet can have several entries in the list: its own, "metaMask" and the generic one. All of them have to go. */
export async function disconnectAll(wagmiConfig) {
  // Without this mark, another entry of the same wallet would connect by itself after a reload.
  for (const { id } of wagmiConfig.connectors) await wagmiConfig.storage.setItem(`${id}.disconnected`, true);
  for (const { connector } of getConnections(wagmiConfig)) await disconnect(wagmiConfig, { connector });
}
