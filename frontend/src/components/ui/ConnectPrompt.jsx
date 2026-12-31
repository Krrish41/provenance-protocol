import { useWalletModal } from '../../context/useWalletModal';
import Seal from '../../seal/Seal';

/** Shown instead of a page that needs a wallet: a seal that is still blank. */
const ConnectPrompt = ({ children }) => {
  const { openWalletModal } = useWalletModal();

  return (
    <div className="flex-grow flex bg-[radial-gradient(60rem_40rem_at_72%_45%,#1f5a5a,transparent)]">
      <div className="page grid md:grid-cols-2 items-center gap-10 py-12">
        <div className="max-md:order-2">
          <h2 className="display text-white">Connect Your Wallet</h2>
          <p className="mt-6 mb-8 text-lg max-w-md">{children}</p>
          <button onClick={openWalletModal} type="button" className="btn-main">Connect Wallet</button>
        </div>
        <Seal back={'Provenance'} className="relative w-full max-w-[34rem] mx-auto h-[38svh] md:h-[34rem]" />
      </div>
    </div>
  );
};

export default ConnectPrompt;
