import UnderBar from '../layout/UnderBar';
import { useWalletModal } from '../../context/useWalletModal';
import Seal from '../../seal/Seal';
import { MARKETPLACE_ADDRESS } from '../../utils/contract';

/** Shown instead of a page that needs a wallet: a seal whose rings are still looking for an address. */
const ConnectPrompt = ({ children }) => {
  const { openWalletModal } = useWalletModal();

  return (
    <div className="glow flex-grow flex [--light:#33f2e6] [--glow-x:72%]">
      <UnderBar />
      <div className="page grid md:grid-cols-2 items-center gap-10 py-12">
        <div className="max-md:order-2">
          <h2 className="display text-white">Connect your wallet</h2>
          <p className="mt-6 mb-8 text-lg max-w-md">{children}</p>
          <button onClick={openWalletModal} type="button" className="btn-main">Connect wallet</button>
        </div>
        <div className="min-w-0">
          <Seal address={MARKETPLACE_ADDRESS} isSearching back="Provenance" className="relative w-full max-w-[34rem] mx-auto h-[38svh] md:h-[min(34rem,66svh)]" />
          <p className="mt-2 max-w-sm mx-auto text-center text-base">
            Every address draws its own 20 rings, one for each byte. Yours appear in your dashboard.
          </p>
        </div>
      </div>
    </div>
  );
};

export default ConnectPrompt;
