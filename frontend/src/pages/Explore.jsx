import { useState } from 'react';
import { parseEther } from 'viem';
import toast from 'react-hot-toast';
import NFTCard from '../components/ui/NFTCard';
import NFTList from '../components/ui/NFTList';
import NFTModal from '../components/ui/NFTModal';
import { useMarketCount, useMarketNfts } from '../hooks/useMarket';
import { useTransaction } from '../hooks/useTransaction';

const Explore = () => {
  const market = useMarketNfts();
  const count = useMarketCount();
  const runTransaction = useTransaction();
  const [selectedId, setSelectedId] = useState(null);
  const [buyingId, setBuyingId] = useState(null);
  // Taken from the list, so the open window follows new data and closes when the asset is sold.
  const selectedNft = market.nfts.find(({ tokenId }) => tokenId === selectedId);

  const buyNft = async ({ tokenId, price }) => {
    if (buyingId !== null) return toast.error('Please finish the open purchase first.');
    setBuyingId(tokenId);
    const isBought = await runTransaction(
      () => ({ functionName: 'createMarketSale', args: [BigInt(tokenId)], value: parseEther(price) }),
      'Purchase successful!',
    );
    if (isBought) setSelectedId(null);
    setBuyingId(null);
  };

  return (
    <div className="animate-rise py-8 px-4 md:px-0">
      <div className="flex flex-col sm:flex-row justify-between items-start sm:items-center gap-4 mb-10 border-b border-[#45A29E]/30 pb-6">
        <h1 className="text-3xl md:text-5xl font-bold text-white uppercase tracking-wide">Explore Market</h1>
        {count > 0 && (
          <span className="text-[#45A29E] font-mono text-xs md:text-sm">
            {count} {count === 1 ? 'Asset' : 'Assets'} Found
          </span>
        )}
      </div>

      <NFTList
        list={market}
        empty={(
          <div className="text-center py-20 text-[#C5C6C7] bg-[#1e2024]/30 rounded-xl border border-[#45A29E]/10">
            <p className="text-xl">No items in marketplace</p>
          </div>
        )}
        renderCard={(nft) => (
          <NFTCard
            key={nft.tokenId}
            item={nft}
            isBuying={buyingId === nft.tokenId}
            onAction={buyNft}
            onClick={() => setSelectedId(nft.tokenId)}
          />
        )}
      />

      {selectedNft && (
        <NFTModal
          nft={selectedNft}
          isBuying={buyingId === selectedNft.tokenId}
          onClose={() => setSelectedId(null)}
          onAction={buyNft}
        />
      )}
    </div>
  );
};

export default Explore;
