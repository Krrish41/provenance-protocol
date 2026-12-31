import { Link } from 'react-router-dom';
import NFTImage from './NFTImage';
import { usePicture } from '../../hooks/usePicture';
import { useTilt } from '../../hooks/useTilt';

/** One piece, large, under a lamp and on a floor that mirrors it. The picture leans towards the pointer. */
const Showpiece = ({ nft }) => {
  const tilt = useTilt(9);
  const { src } = usePicture(nft, { isLarge: true, isWanted: false }); // NFTImage loads it

  return (
    <div {...tilt} className="max-md:mb-20 [perspective:1400px]">
      <div className="tilt relative">
        <div className="relative aspect-square rounded-lg overflow-hidden bg-raised shadow-[0_40px_80px_-20px_rgb(0_0_0/0.75)] ring-1 ring-white/15">
          <NFTImage nft={nft} isLarge className="w-full h-full object-cover" />
          <span aria-hidden="true" className="shine" />
        </div>
        {src && <span aria-hidden="true" className="mirror" style={{ backgroundImage: `url("${src}")` }} />}
        {/* For the mouse. The keyboard uses the link beside the picture. */}
        <Link to={`/token/${nft.tokenId}`} tabIndex={-1} aria-hidden="true" className="absolute inset-0" />
      </div>
    </div>
  );
};

export default Showpiece;
