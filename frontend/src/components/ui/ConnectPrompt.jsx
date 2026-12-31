import { ShieldAlert } from 'lucide-react';
import { useWalletModal } from '../../context/useWalletModal';

const ConnectPrompt = ({ children }) => {
  const { openWalletModal } = useWalletModal();

  return (
    <div className="flex flex-col items-center justify-center py-20 px-4 min-h-[60vh]">
      <div className="animate-pop bg-[#1e2024]/80 border border-[#45A29E]/30 backdrop-blur-md rounded-xl p-6 sm:p-10 max-w-xl w-full text-center shadow-[0_0_40px_rgba(69,162,158,0.1)]">
        <div className="w-20 h-20 mx-auto bg-[#45A29E]/10 rounded-full flex items-center justify-center mb-8 border border-[#45A29E]/30">
          <ShieldAlert className="w-10 h-10 text-[#66FCF1]" />
        </div>
        <h2 className="text-xl sm:text-2xl font-bold text-white uppercase tracking-tight mb-4 font-mono">Connect Your Wallet</h2>
        <p className="text-[#C5C6C7] mb-10 text-base leading-relaxed">{children}</p>
        <div className="flex justify-center">
          <button onClick={openWalletModal} type="button" className="provenance-btn !px-10 !py-4 !text-base">
            Connect Wallet
          </button>
        </div>
      </div>
    </div>
  );
};

export default ConnectPrompt;
