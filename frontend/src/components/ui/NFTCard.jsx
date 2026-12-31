import NFTImage from './NFTImage';
import { useBuyButton } from '../../hooks/useBuyButton';

const NFTCard = ({ item, isBuying, onAction, onClick }) => {
  const button = useBuyButton(item, onAction);

  return (
    <div
      onClick={() => onClick(item)}
      className="animate-rise bg-[#1e2024]/90 border border-[#45A29E]/30 rounded-xl overflow-hidden flex flex-col interactive group transition hover:-translate-y-1 hover:shadow-[0_10px_30px_-10px_rgba(102,252,241,0.4)]"
    >
      <div className="relative aspect-square overflow-hidden bg-[#0B0C10]">
        <NFTImage nft={item} className="object-cover w-full h-full transition-transform duration-500 hover:scale-110" />
      </div>
      <div className="p-5 flex flex-col flex-grow">
        <h3 className="text-xl font-bold text-white mb-2 break-words line-clamp-2">
          <button type="button" className="text-left interactive" onClick={(e) => { e.stopPropagation(); onClick(item); }}>
            {item.name}
          </button>
        </h3>
        <p className={`text-[#C5C6C7] text-sm mb-4 line-clamp-2 flex-grow break-words ${item.isPending || item.isFailed ? 'italic opacity-60' : ''}`}>
          {item.description}
        </p>

        <div className="flex justify-between items-end mt-auto gap-2">
          <div className="min-w-0">
            <p className="text-[10px] text-[#45A29E] uppercase tracking-wider mb-0.5">Price</p>
            <p className="text-sm md:text-lg font-bold text-[#66FCF1] truncate">{item.price} SCAI</p>
          </div>
          <button
            type="button"
            onClick={(e) => { e.stopPropagation(); button.action?.(); }}
            disabled={button.disabled || isBuying}
            className={`provenance-btn !py-1.5 !px-3 !text-[10px] md:!text-sm whitespace-nowrap ${
              button.isWarning
                ? '!border-red-500 !text-red-400 hover:!bg-red-950/60 !shadow-[0_0_10px_rgba(239,68,68,0.3)] animate-pulse'
                : ''
            }`}
          >
            {isBuying ? 'Buying...' : button.text}
          </button>
        </div>
      </div>
    </div>
  );
};

export default NFTCard;
