import { useState } from 'react';
import { formatEther } from 'viem';
import { useConfig } from 'wagmi';
import toast from 'react-hot-toast';
import { Tag, XCircle, RefreshCw, ChevronUp, Settings2 } from 'lucide-react';
import NFTImage from './NFTImage';
import { useListingFee } from '../../hooks/useMarket';
import { useTransaction } from '../../hooks/useTransaction';
import { fetchListingFee, parsePrice } from '../../utils/market';

const ManagementNFTCard = ({ item, onClick }) => {
  const [newPrice, setNewPrice] = useState('');
  const [isWorking, setIsWorking] = useState(false);
  const [isPanelOpen, setIsPanelOpen] = useState(false);
  const config = useConfig();
  const fee = useListingFee();
  const runTransaction = useTransaction();

  const run = async (getCall, successText) => {
    setIsWorking(true);
    await runTransaction(getCall, successText);
    setIsWorking(false);
  };

  const handleCancel = () => run(
    () => ({ functionName: 'cancelListing', args: [BigInt(item.tokenId)] }),
    'Listing removed!',
  );

  const handleResell = (e) => {
    e.preventDefault();
    const price = parsePrice(newPrice);
    if (!price) return toast.error('Enter a valid price');
    run(
      async () => ({
        functionName: 'resellToken',
        args: [BigInt(item.tokenId), price],
        value: await fetchListingFee(config),
      }),
      'Asset listed!',
    );
  };

  return (
    <div
      // Only a real mouse opens the panel by hovering. On a touch screen the Manage button does it.
      onPointerEnter={(e) => e.pointerType === 'mouse' && setIsPanelOpen(true)}
      onPointerLeave={(e) => e.pointerType === 'mouse' && setIsPanelOpen(false)}
      className="animate-rise relative bg-[#1e2024]/90 border border-[#45A29E]/30 rounded-2xl overflow-hidden flex flex-col group h-full transition-shadow duration-300 hover:shadow-[0_10px_40px_-10px_rgba(102,252,241,0.4)]"
    >
      <div className="relative aspect-square overflow-clip">
        <div onClick={() => onClick(item)} className="w-full h-full interactive">
          <NFTImage nft={item} className="object-cover w-full h-full transition-transform duration-700 group-hover:scale-110" />
        </div>

        <div className="absolute top-4 left-4 z-10 pointer-events-none">
          <span className={`px-3 py-1.5 rounded-full text-sm font-bold uppercase tracking-wide backdrop-blur-md border ${
            item.isListed
              ? 'bg-[#0B0C10]/80 text-emerald-400 border-emerald-500/50'
              : 'bg-[#0B0C10]/80 text-[#66FCF1] border-[#66FCF1]/50'
          }`}>
            {item.isListed ? 'Active Listing' : 'In Wallet'}
          </span>
        </div>

        {(isPanelOpen || isWorking) && (
          <div className="animate-slide absolute inset-0 bg-[#0B0C10]/90 backdrop-blur-md z-20 p-4 sm:p-6 flex flex-col justify-center items-center text-center">
            <div className="w-full space-y-4">
              <div className="space-y-1">
                <h4 className="text-[#66FCF1] text-sm font-bold uppercase tracking-wider">Manage Asset</h4>
                <button type="button" onClick={() => onClick(item)} className="text-white text-lg font-bold truncate px-2 max-w-full hover:text-[#66FCF1]">
                  {item.name}
                </button>
              </div>

              {item.isListed ? (
                <div className="space-y-4 w-full">
                  <div className="bg-black/40 p-3 rounded-xl border border-[#45A29E]/20">
                    <p className="text-gray-400 text-sm uppercase">Current Price</p>
                    <p className="text-[#66FCF1] font-mono text-xl font-bold truncate">{item.price} SCAI</p>
                  </div>

                  <button
                    type="button"
                    onClick={handleCancel}
                    disabled={isWorking}
                    className="w-full py-3 bg-red-500/10 text-red-400 border border-red-500/20 rounded-xl hover:bg-red-500/20 transition-all flex items-center justify-center gap-2 font-bold disabled:opacity-50"
                  >
                    {isWorking ? <RefreshCw className="animate-spin" size={18} /> : <XCircle size={18} />}
                    {isWorking ? 'Processing...' : 'Delist Asset'}
                  </button>
                </div>
              ) : (
                <form onSubmit={handleResell} noValidate className="space-y-3 w-full">
                  <div className="relative">
                    <input
                      type="text"
                      inputMode="decimal"
                      aria-label="New price in SCAI"
                      placeholder="0.00"
                      value={newPrice}
                      disabled={isWorking}
                      onChange={(e) => setNewPrice(e.target.value)}
                      className="w-full bg-black/60 border border-[#45A29E]/40 rounded-xl py-4 pl-4 pr-18 text-white placeholder:text-gray-600 focus:border-[#66FCF1] outline-none transition-all font-mono"
                    />
                    <div className="absolute right-4 top-1/2 -translate-y-1/2 text-[#66FCF1]/80 text-base font-bold uppercase pointer-events-none">
                      SCAI
                    </div>
                  </div>
                  {fee > 0n && <p className="text-[#C5C6C7] text-sm">Listing fee: {formatEther(fee)} SCAI</p>}

                  <button
                    type="submit"
                    disabled={isWorking}
                    className="w-full py-4 bg-[#66FCF1] text-[#0B0C10] rounded-xl hover:bg-[#45A29E] transition-all flex items-center justify-center gap-2 font-black shadow-[0_0_20px_rgba(102,252,241,0.2)] disabled:opacity-50"
                  >
                    {isWorking ? <RefreshCw className="animate-spin" size={18} /> : <Tag size={18} />}
                    {isWorking ? 'Listing...' : 'LIST & SELL'}
                  </button>
                </form>
              )}
              <button type="button" onClick={() => setIsPanelOpen(false)} className="text-gray-400 hover:text-white text-sm uppercase tracking-wider min-h-8 flex items-center gap-1 mx-auto">
                <ChevronUp size={16} /> Hide
              </button>
            </div>
          </div>
        )}
      </div>

      <div className="p-5 flex flex-col flex-grow bg-gradient-to-b from-transparent to-black/20">
        <div className="flex justify-between items-start gap-2 mb-2">
          <h3 className="text-xl font-bold text-white group-hover:text-[#66FCF1] transition-colors truncate">{item.name}</h3>
          <span className="text-[#45A29E] text-base font-mono leading-7">#{item.tokenId}</span>
        </div>
        <p className="text-[#C5C6C7] text-sm line-clamp-2 mb-4 break-words">{item.description}</p>
        <div className="mt-auto flex items-center justify-between gap-2 pt-4 border-t border-[#45A29E]/10">
          <div className="min-w-0">
            <p className="text-sm text-[#45A29E] uppercase tracking-wider mb-1">Price</p>
            <p className="text-lg leading-tight font-bold text-[#66FCF1] break-words">{item.isListed ? `${item.price} SCAI` : 'Not for sale'}</p>
          </div>
          <button
            type="button"
            onClick={() => setIsPanelOpen((open) => !open)}
            aria-expanded={isPanelOpen}
            className="h-10 px-3 shrink-0 rounded-lg bg-[#45A29E]/10 flex items-center gap-2 border border-[#45A29E]/40 text-[#66FCF1] hover:border-[#66FCF1] text-sm font-bold"
          >
            <Settings2 size={18} /> Manage
          </button>
        </div>
      </div>
    </div>
  );
};

export default ManagementNFTCard;
