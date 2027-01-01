import { useState } from 'react';
import { formatEther } from 'viem';
import { Link } from 'react-router-dom';
import { useConfig } from 'wagmi';
import toast from 'react-hot-toast';
import { ChevronDown, RefreshCw, Settings2 } from 'lucide-react';
import NFTImage from './NFTImage';
import { useListingFee } from '../../hooks/useMarket';
import { useTransaction } from '../../hooks/useTransaction';
import { formatPrice } from '../../utils/format';
import { askListingFee, parsePrice } from '../../utils/market';

const ManagementNFTCard = ({ item }) => {
  const [newPrice, setNewPrice] = useState('');
  const [isWorking, setIsWorking] = useState(false);
  const [isPanelOpen, setIsPanelOpen] = useState(false);
  const config = useConfig();
  const fee = useListingFee();
  const runTransaction = useTransaction();
  const page = `/token/${item.tokenId}`;

  const run = async (getCall, successText) => {
    setIsWorking(true);
    await runTransaction(getCall, successText);
    setIsWorking(false);
  };

  const handleCancel = () => run(
    () => ({ functionName: 'cancelListing', args: [BigInt(item.tokenId)] }),
    'Your piece is off the market.',
  );

  const handleResell = (e) => {
    e.preventDefault();
    const price = parsePrice(newPrice);
    if (!price) return toast.error('Enter a valid price');
    run(
      async () => ({ functionName: 'resellToken', args: [BigInt(item.tokenId), price], value: await askListingFee(config) }),
      'Your piece is for sale.',
    );
  };

  return (
    <article
      // Only a real mouse opens the panel by hovering. On a touch screen the Manage button does it.
      onPointerEnter={(e) => e.pointerType === 'mouse' && setIsPanelOpen(true)}
      onPointerLeave={(e) => e.pointerType === 'mouse' && setIsPanelOpen(false)}
      className="flex flex-col min-w-0"
    >
      <div className="relative aspect-square overflow-clip rounded-lg bg-raised ring-1 ring-white/10 shadow-[0_26px_50px_-18px_rgb(0_0_0/0.8)]">
        <NFTImage nft={item} className="object-cover w-full h-full" />
        <Link to={page} tabIndex={-1} aria-hidden="true" className="absolute inset-0" />

        <span className={`absolute top-3 left-3 pointer-events-none px-3 py-1.5 rounded-lg text-sm font-semibold bg-deep ${item.isListed ? 'text-good' : 'text-white'}`}>
          {item.isListed ? 'For sale' : 'In wallet'}
        </span>

        {(isPanelOpen || isWorking) && (
          <div className="animate-slide absolute inset-x-0 bottom-0 z-20 p-4 sm:p-5 bg-surface border-t border-line">
            <h4 className="text-base text-mist">Manage piece</h4>
            {item.isListed ? (
              <button type="button" onClick={handleCancel} disabled={isWorking} className="btn w-full mt-3">
                {isWorking && <RefreshCw className="animate-spin" size={18} />}
                {isWorking ? 'Working...' : 'Take off the market'}
              </button>
            ) : (
              <form onSubmit={handleResell} noValidate className="mt-3 space-y-3">
                <div className="relative">
                  <input
                    type="text"
                    inputMode="decimal"
                    aria-label="New price in SCAI"
                    placeholder="0.00"
                    value={newPrice}
                    disabled={isWorking}
                    onChange={(e) => setNewPrice(e.target.value)}
                    className="field !pr-18"
                  />
                  <span className="absolute right-4 top-1/2 -translate-y-1/2 font-semibold pointer-events-none">SCAI</span>
                </div>
                {fee > 0n && <p className="text-base">Listing fee: {formatEther(fee)} SCAI</p>}
                <button type="submit" disabled={isWorking} className="btn-main w-full">
                  {isWorking && <RefreshCw className="animate-spin" size={18} />}
                  {isWorking ? 'Working...' : 'Put up for sale'}
                </button>
              </form>
            )}
            <button type="button" onClick={() => setIsPanelOpen(false)} className="flex items-center gap-1 mx-auto mt-2 px-3 min-h-11 text-base text-silver hover:text-white cursor-pointer">
              <ChevronDown size={18} /> Hide
            </button>
          </div>
        )}
      </div>

      <div className="relative flex items-start justify-between gap-4 pt-4">
        <div className="min-w-0">
          <h3 className="text-xl font-bold text-white break-words">
            <Link to={page} className="inline-block min-h-11 min-w-11 py-1.5 -my-1.5 hover:text-lime transition-colors">
              <span className="line-clamp-2">{item.name}</span>
            </Link>
          </h3>
          <p className="mt-1 text-lg break-words">{item.isListed ? `${formatPrice(item.price)} SCAI` : 'Not for sale'}</p>
        </div>
        <button type="button" onClick={() => setIsPanelOpen((open) => !open)} aria-expanded={isPanelOpen} className="btn shrink-0 !px-4">
          <Settings2 size={18} /> Manage
        </button>
      </div>
    </article>
  );
};

export default ManagementNFTCard;
