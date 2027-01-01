import { useState } from 'react';
import { Link } from 'react-router-dom';
import Room from '../components/gallery/Room';
import BuyButton from '../components/ui/BuyButton';
import NFTCard from '../components/ui/NFTCard';
import NFTList from '../components/ui/NFTList';
import Showpiece from '../components/ui/Showpiece';
import { useBuy } from '../hooks/useBuy';
import { useMarketCount, useMarketNfts } from '../hooks/useMarket';
import { useReducedMotion } from '../hooks/useReducedMotion';
import { canDrawSeals } from '../seal/client';
import { formatPrice } from '../utils/format';

/** The newest piece, large, at the entrance of the gallery. */
const Featured = ({ nft, isBuying, onBuy }) => (
  <article className="grid md:grid-cols-[1.15fr_1fr] items-center gap-x-14 gap-y-8 md:pb-40">
    <Showpiece nft={nft} />
    <div className="min-w-0">
      <h3 className="text-2xl md:text-3xl font-extrabold text-white break-words">
        <Link to={`/token/${nft.tokenId}`} className="inline-block min-h-11 min-w-11 hover:text-lime transition-colors">
          <span className="line-clamp-4">{nft.name}</span>
        </Link>
      </h3>
      <p className={`mt-4 text-lg break-words line-clamp-5 ${nft.isPending || nft.isFailed ? 'text-mist' : ''}`}>{nft.description}</p>
      <p className="mt-8 text-2xl font-bold text-white break-words">{formatPrice(nft.price)} SCAI</p>
      <BuyButton nft={nft} isBuying={isBuying} onBuy={onBuy} className="mt-5 max-md:w-full" />
    </div>
  </article>
);

// Two wide pictures, then three narrow ones, and so on.
const PLACES = [
  { className: 'md:col-span-7', pictureClass: 'h-80 md:h-[30rem]' },
  { className: 'md:col-span-5', pictureClass: 'h-80 md:h-[30rem]' },
  { className: 'md:col-span-4', pictureClass: 'h-80 md:h-88' },
  { className: 'md:col-span-4', pictureClass: 'h-80 md:h-88' },
  { className: 'md:col-span-4', pictureClass: 'h-80 md:h-88' },
];

const VIEW_KEY = 'gallery-view';

/** The gallery is a room or a list. Devices that cannot draw the room, and visitors who want less movement, start with the list. */
function useView() {
  const isStill = useReducedMotion();
  const [chosen, setChosen] = useState(() => sessionStorage.getItem(VIEW_KEY));
  const choose = (view) => {
    sessionStorage.setItem(VIEW_KEY, view);
    setChosen(view);
    window.scrollTo(0, 0);
  };
  return [chosen ?? (!isStill && canDrawSeals() ? 'room' : 'list'), choose];
}

const Explore = () => {
  const market = useMarketNfts();
  const count = useMarketCount();
  const { buy, buyingId } = useBuy();
  const [view, setView] = useView();

  if (view === 'room' && market.nfts.length > 0) {
    return (
      <Room list={market} count={count} buyingId={buyingId} onBuy={buy}>
        <button type="button" onClick={() => setView('list')} className="btn bg-deep/70">Show as a list</button>
      </Room>
    );
  }

  return (
    <div className="flex-grow overflow-clip">
      <div className="page pt-10 md:pt-16 pb-24">
        <div className="flex flex-wrap items-end justify-between gap-x-8 gap-y-3 mb-10 md:mb-14">
          <h1 className="display text-white">Gallery</h1>
          <div className="flex flex-wrap items-center gap-x-6 gap-y-3">
            {count > 0 && <p className="text-lg text-silver">{count} {count === 1 ? 'piece' : 'pieces'} for sale</p>}
            {market.nfts.length > 0 && canDrawSeals() && <button type="button" onClick={() => setView('room')} className="btn">Show as a room</button>}
          </div>
        </div>

        <NFTList
          list={market}
          empty={(
            <div className="py-16 max-w-xl">
              <p className="text-2xl font-bold text-white">No pieces for sale</p>
              <p className="mt-3 text-lg">Everything here has been sold or taken back. An image that you mint appears here.</p>
              <Link to="/mint" className="btn-main mt-7">Mint a piece</Link>
            </div>
          )}
          renderList={([first, ...others]) => (
            <>
              <Featured nft={first} isBuying={buyingId === first.tokenId} onBuy={buy} />
              {others.length > 0 && (
                <div className="mt-16 md:mt-0 grid md:grid-cols-12 gap-x-8 gap-y-14">
                  {others.map((nft, index) => (
                    <NFTCard key={nft.tokenId} nft={nft} isBuying={buyingId === nft.tokenId} onBuy={buy} {...PLACES[index % PLACES.length]} />
                  ))}
                </div>
              )}
            </>
          )}
        />
      </div>
    </div>
  );
};

export default Explore;
