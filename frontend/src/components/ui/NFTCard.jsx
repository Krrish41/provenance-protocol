import { Link } from 'react-router-dom';
import BuyButton from './BuyButton';
import NFTImage from './NFTImage';
import { useTilt } from '../../hooks/useTilt';
import { formatPrice } from '../../utils/format';

/** One asset in the gallery. The picture leans towards the mouse, and all of it is a link. */
const NFTCard = ({ nft, isBuying, onBuy, className = '', pictureClass }) => {
  const tilt = useTilt(7);
  const page = `/token/${nft.tokenId}`;

  return (
    <article {...tilt} className={`flex flex-col min-w-0 [perspective:1100px] ${className}`}>
      <div className={`tilt relative rounded-lg overflow-hidden bg-raised shadow-[0_26px_50px_-18px_rgb(0_0_0/0.8)] ring-1 ring-white/10 ${pictureClass}`}>
        <NFTImage nft={nft} className="w-full h-full object-cover" />
        <span className="shine" />
        {/* For the mouse. The keyboard uses the link in the title. */}
        <Link to={page} tabIndex={-1} aria-hidden="true" className="absolute inset-0" />
      </div>
      <div className="relative flex items-start justify-between gap-4 pt-4">{/* "relative" keeps it above the shadow of the picture */}
        <div className="min-w-0">
          <h3 className="text-xl font-bold text-white break-words">
            <Link to={page} className="inline-block min-h-11 min-w-11 py-1.5 -my-1.5 hover:text-lime transition-colors">
              <span className="line-clamp-2">{nft.name}</span>
            </Link>
          </h3>
          <p className="mt-1 text-lg text-silver break-words">{formatPrice(nft.price)} SCAI</p>
          {nft.isFailed && <p className="mt-1 text-base text-mist">{nft.description}</p>}
        </div>
        <BuyButton nft={nft} isBuying={isBuying} onBuy={onBuy} className="shrink-0 !px-4" />
      </div>
    </article>
  );
};

export default NFTCard;
