import { X, Database, Wallet, AlertTriangle } from 'lucide-react';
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
        className="animate-pop relative w-full max-w-5xl bg-[#0B0C10]/95 border border-[#45A29E]/30 rounded-xl overflow-hidden shadow-2xl flex flex-col md:flex-row max-h-[90vh] md:max-h-[85vh] backdrop-blur-xl outline-none"
      >
        {/* Close Button */}
        <button
          type="button"
          onClick={onClose}
          aria-label="Close"
          className="absolute top-3 right-3 z-20 flex items-center justify-center w-11 h-11 bg-[#0B0C10]/80 hover:bg-[#66FCF1] hover:text-[#0B0C10] rounded-full transition-all text-white border border-[#45A29E]/20"
        >
          <X size={20} />
        </button>

        {/* Left: Image Section */}
        <div className="w-full md:w-3/5 bg-black/40 relative flex items-center justify-center min-h-[min(250px,30vh)] shrink-0 md:shrink md:h-auto border-b md:border-b-0 md:border-r border-[#45A29E]/10">
          <NFTImage nft={nft} isLarge className="w-full h-full max-h-[40vh] md:max-h-full object-contain p-4 md:p-8" />
        </div>

        {/* Right: Info Section */}
        <div className="w-full md:w-2/5 min-h-0 flex flex-col">
          <div className="p-6 md:p-8 overflow-y-auto custom-scrollbar flex-grow">
          <div className="mb-6 md:mb-8">
            <span className="text-gray-400 font-mono text-sm mb-2 block">
              Token #{nft.tokenId}
            </span>
            <h2 className="text-xl md:text-2xl font-bold text-white mb-4 md:mb-6 pr-10 leading-tight tracking-tight break-words">{nft.name}</h2>

            <div className="p-3 md:p-4 bg-[#66FCF1]/5 border border-[#66FCF1]/20 rounded-lg">
              <span className="text-gray-400 text-sm uppercase tracking-wider font-mono block mb-1">Price</span>
              <span className="text-white text-xl md:text-2xl font-bold font-mono break-words">{nft.isListed ? <>{nft.price} <span className="text-lg font-normal">SCAI</span></> : 'Not for sale'}</span>
            </div>
          </div>

          <div className="space-y-4 md:space-y-6">
            <div>
              <h4 className="text-[#C5C6C7] font-bold text-sm uppercase tracking-wider mb-2 md:mb-3 flex items-center gap-2">
                <Database size={16} className="text-[#66FCF1]" /> Description
              </h4>
              <p className="text-[#C5C6C7] text-base leading-relaxed break-words">
                {nft.description}
              </p>
            </div>

            <div className="grid grid-cols-2 gap-2 md:gap-3">
              <div className="bg-white/5 p-2 md:p-3 rounded-lg border border-[#45A29E]/10 text-center md:text-left">
                <span className="text-gray-400 text-sm uppercase block mb-1 font-mono">Chain</span>
                <span className="text-white text-base font-mono block">SCAI Mainnet</span>
              </div>
              <div className="bg-white/5 p-2 md:p-3 rounded-lg border border-[#45A29E]/10 text-center md:text-left">
                <span className="text-gray-400 text-sm uppercase block mb-1 font-mono">Standard</span>
                <span className="text-white text-base font-mono block">ERC-721</span>
              </div>
            </div>
          </div>

          </div>

          {/* Stays in view while the text above scrolls. */}
          <div className="px-6 md:px-8 py-4 md:py-6 border-t border-[#45A29E]/20 shrink-0">
            <button
              type="button"
              onClick={() => button.action?.()}
              disabled={button.disabled || isBuying}
              className={`provenance-btn w-full !py-4 !text-base ${
                button.isWarning
                  ? '!border-red-500 !text-red-400 hover:!bg-red-950/60 !shadow-[0_0_15px_rgba(239,68,68,0.3)]'
                  : ''
              }`}
            >
              <ButtonIcon size={18} className={`mr-2 ${button.isWarning ? 'text-red-400' : ''}`} />
              {isBuying ? 'Buying...' : button.text}
            </button>
          </div>
        </div>
      </div>
    </div>
  );
};

export default NFTModal;
