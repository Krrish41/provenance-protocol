import { useRef } from 'react';
import { useInView } from '../../hooks/useInView';
import { usePicture } from '../../hooks/usePicture';

/** The picture of a piece. It is loaded when it is about to scroll into view. */
const NFTImage = ({ nft, isLarge, className }) => {
  const boxRef = useRef(null);
  const isNear = useInView(boxRef, '300px');
  const { src, isError, isMissing, refetch } = usePicture(nft, { isLarge, isWanted: isNear });

  if (src) return <img src={src} alt={nft.name} loading="lazy" decoding="async" className={`animate-fade ${className}`} />;

  return (
    <div ref={boxRef} className="w-full h-full min-h-[250px] flex flex-col items-center justify-center p-6 text-center bg-raised">
      {isMissing ? (
        <>
          <p className="text-base text-silver">Image not available</p>
          {isError && (
            <button
              type="button"
              onClick={(e) => { e.preventDefault(); e.stopPropagation(); refetch(); }}
              className="relative z-10 mt-1 min-h-11 px-3 text-base text-lime underline underline-offset-4"
            >
              Load again
            </button>
          )}
        </>
      ) : (
        <p className="text-base text-mist animate-pulse">Loading image...</p>
      )}
    </div>
  );
};

export default NFTImage;
