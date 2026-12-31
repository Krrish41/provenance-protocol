import { useConnection, useSwitchChain } from 'wagmi';
import toast from 'react-hot-toast';
import { useWalletModal } from '../context/useWalletModal';
import { ensureSCAINetwork, SCAI_CHAIN_ID } from '../utils/chain';

/** What the main button of an asset says and does for the connected wallet. */
export function useBuyButton(nft, onBuy) {
  const { address, isConnected, chainId } = useConnection();
  const { mutateAsync: switchChain } = useSwitchChain();
  const { openWalletModal } = useWalletModal();

  if (!isConnected) return { text: 'Connect Wallet', action: openWalletModal };
  if (nft.owner === address.toLowerCase()) return { text: 'Owned by You', disabled: true };

  if (chainId !== SCAI_CHAIN_ID) {
    return {
      text: 'Switch to SCAI',
      isWarning: true,
      action: async () => {
        try {
          await ensureSCAINetwork(chainId, switchChain);
          toast.success('Switched to SCAI Mainnet!');
        } catch (error) {
          toast.error(error.message);
        }
      },
    };
  }

  return { text: 'Buy Asset', action: () => onBuy(nft) };
}
