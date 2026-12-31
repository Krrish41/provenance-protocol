import { X, ShieldCheck, Database, Wallet, AlertTriangle } from 'lucide-react';
import NFTImage from './NFTImage';
import { useBuyButton } from '../../hooks/useBuyButton';
import { useDialog } from '../../hooks/useDialog';

const NFTModal = ({ nft, isBuying, onClose, onAction }) => {
  const button = useBuyButton(nft, onAction);
  const dialog = useDialog(onClose);
  const ButtonIcon = button.isWarning ? AlertTriangle : Wallet;

  return (
    <div className="animate-fade fixed inset-0 z-[100] flex items-center justify-center p-4 sm:p-6 md:p-8">
      <div onClick={onClose} className="absolute inset-0 bg-[#0B0C10]/60 backdrop-blur-md" />

      <div
        {...dialog}
        aria-label={nft.name}
        className="animate-pop relative w-full max-w-5xl bg-[#0B0C10]/95 border border-[#45A29E]/30 rounded-2xl overflow-hidden shadow-2xl flex flex-col md:flex-row max-h-[90vh] md:max-h-[85vh] backdrop-blur-xl outline-none"
      >
        {/* Close Button */}
        <button
          type="button"
          onClick={onClose}
          aria-label="Close"
          className="absolute top-4 right-4 z-20 p-2 bg-[#0B0C10]/80 hover:bg-[#66FCF1] hover:text-[#0B0C10] rounded-full transition-all text-white border border-[#45A29E]/20"
        >
          <X size={20} />
        </button>

        {/* Left: Image Section */}
        <div className="w-full md:w-3/5 bg-black/40 relative flex items-center justify-center min-h-[250px] sm:min-h-[300px] md:h-auto border-b md:border-b-0 md:border-r border-[#45A29E]/10">
          <NFTImage nft={nft} isLarge className="w-full h-full max-h-[40vh] md:max-h-full object-contain p-4 md:p-8" />
          <div className="absolute bottom-4 left-4 md:bottom-6 md:left-6 flex gap-2">
            <span className="bg-[#66FCF1]/10 border border-[#66FCF1]/30 text-[#66FCF1] px-2 py-0.5 md:px-3 md:py-1 rounded-full text-[8px] md:text-[10px] uppercase font-mono tracking-widest flex items-center gap-1.5 md:gap-2 backdrop-blur-md">
              <ShieldCheck size={10} className="md:w-[12px]" /> Protocol Verified
            </span>
          </div>
        </div>

        {/* Right: Info Section */}
        <div className="w-full md:w-2/5 p-6 md:p-8 overflow-y-auto custom-scrollbar flex flex-col">
          <div className="mb-6 md:mb-8">
            <span className="text-[#45A29E] font-mono text-[9px] md:text-[10px] uppercase tracking-[0.2em] md:tracking-[0.3em] mb-2 md:mb-3 block opacity-70">
              Network Asset // ID-{nft.tokenId}
            </span>
            <h2 className="text-2xl md:text-4xl font-bold text-white mb-4 md:mb-6 leading-tight tracking-tight break-words">{nft.name}</h2>

            <div className="p-3 md:p-4 bg-[#66FCF1]/5 border border-[#66FCF1]/20 rounded-xl">
              <span className="text-[#45A29E] text-[9px] md:text-[10px] uppercase font-mono block mb-1">Current Valuation</span>
              <span className="text-[#66FCF1] text-2xl md:text-3xl font-bold font-mono break-words">{nft.isListed ? <>{nft.price} <span className="text-xs md:text-sm font-normal opacity-70">SCAI</span></> : 'Not for sale'}</span>
            </div>
          </div>

          <div className="space-y-4 md:space-y-6 flex-grow">
            <div>
              <h4 className="text-[#C5C6C7] font-bold text-[10px] md:text-xs uppercase tracking-wider mb-2 md:mb-3 flex items-center gap-2">
                <Database size={12} className="text-[#66FCF1] md:w-[14px]" /> Description
              </h4>
              <p className="text-[#C5C6C7]/70 text-xs md:text-sm leading-relaxed font-sans break-words">
                {nft.description}
              </p>
            </div>

            <div className="grid grid-cols-2 gap-2 md:gap-3">
              <div className="bg-white/5 p-2 md:p-3 rounded-lg border border-[#45A29E]/10 text-center md:text-left">
                <span className="text-[#45A29E] text-[8px] md:text-[9px] uppercase block mb-1 font-mono">Chain</span>
                <span className="text-white text-[9px] md:text-[10px] font-mono block">SCAI Mainnet</span>
              </div>
              <div className="bg-white/5 p-2 md:p-3 rounded-lg border border-[#45A29E]/10 text-center md:text-left">
                <span className="text-[#45A29E] text-[8px] md:text-[9px] uppercase block mb-1 font-mono">Standard</span>
                <span className="text-white text-[9px] md:text-[10px] font-mono block">ERC-721</span>
              </div>
            </div>
          </div>

          <div className="mt-6 md:mt-8 pt-4 md:pt-6 border-t border-[#45A29E]/10">
            <button
              type="button"
              onClick={() => button.action?.()}
              disabled={button.disabled || isBuying}
              className={`provenance-btn w-full !py-3.5 md:!py-4 !text-xs md:!text-sm ${
                button.isWarning
                  ? '!border-red-500 !text-red-400 hover:!bg-red-950/60 !shadow-[0_0_15px_rgba(239,68,68,0.3)] animate-pulse'
                  : ''
              }`}
            >
              <ButtonIcon size={16} className={`md:w-[18px] mr-2 ${button.isWarning ? 'text-red-400' : ''}`} />
              {isBuying ? 'Buying...' : button.text}
            </button>
          </div>
        </div>
      </div>
    </div>
  );
};

export default NFTModal;
