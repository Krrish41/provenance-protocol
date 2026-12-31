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
        <h3 className="text-lg font-bold text-white mb-2 break-words">
          <button type="button" className="text-left interactive py-2 -my-2 min-w-11" onClick={(e) => { e.stopPropagation(); onClick(item); }}>
            <span className="line-clamp-2">{item.name}</span>
          </button>
        </h3>
        <p className={`text-[#C5C6C7] text-sm mb-4 line-clamp-2 break-words ${item.isPending || item.isFailed ? 'italic opacity-60' : ''}`}>
          {item.description}
        </p>

        <div className="flex justify-between items-end mt-auto gap-2">
          <div className="min-w-0">
            <p className="text-sm text-gray-400 uppercase tracking-wider mb-1">Price</p>
            <p className="text-lg leading-tight font-bold text-white break-words">{item.price} SCAI</p>
          </div>
          <button
            type="button"
            onClick={(e) => { e.stopPropagation(); button.action?.(); }}
            disabled={button.disabled || isBuying}
            className={`provenance-btn shrink-0 !px-3 whitespace-nowrap ${
              button.isWarning
                ? '!border-red-500 !text-red-400 hover:!bg-red-950/60 !shadow-[0_0_10px_rgba(239,68,68,0.3)]'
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
