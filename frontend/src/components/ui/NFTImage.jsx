import { useRef } from 'react';
import { useQuery, useQueryClient } from '@tanstack/react-query';
import { Boxes } from 'lucide-react';
import { useInView } from '../../hooks/useInView';
import { firstAnswer } from '../../utils/firstAnswer';
import { imageUrls } from '../../utils/ipfs';

const CARD_WIDTH = 640;
const LARGE_WIDTH = 1200;

/** Downloads a picture into the browser cache and returns its address. */
const loadPicture = (url, signal) => new Promise((resolve, reject) => {
  const picture = new Image();
  picture.onload = () => resolve(url);
  picture.onerror = () => reject(new Error('The picture could not be loaded'));
  signal.addEventListener('abort', () => { picture.src = ''; });
  picture.src = url;
});

/** The picture of an asset. It is loaded when it is about to scroll into view. */
const NFTImage = ({ nft, isLarge, className }) => {
  const boxRef = useRef(null);
  const isNear = useInView(boxRef, '300px');
  const queryClient = useQueryClient();
  const width = isLarge ? LARGE_WIDTH : CARD_WIDTH;
  const { data: src, isError, refetch } = useQuery({
    queryKey: ['picture', nft.image, width],
    queryFn: () => firstAnswer(imageUrls(nft.image, width), loadPicture, 2500),
    enabled: isNear && !!nft.image,
    // The large view starts with the picture that the card already has.
    placeholderData: () => queryClient.getQueryData(['picture', nft.image, CARD_WIDTH]),
    staleTime: Infinity,
    retry: false,
  });

  if (src) return <img src={src} alt={nft.name} decoding="async" className={className} />;

  const isMissing = isError || (!nft.isPending && !nft.image);
  return (
    <div ref={boxRef} className="w-full h-full min-h-[250px] flex flex-col items-center justify-center p-8 text-center">
      {isMissing ? (
        <>
          <div className="w-12 h-12 bg-[#45A29E]/10 rounded-full flex items-center justify-center mb-4 border border-[#45A29E]/20">
            <Boxes className="w-6 h-6 text-[#45A29E]" />
          </div>
          <p className="text-[10px] text-[#45A29E] uppercase tracking-widest leading-relaxed">Image not available</p>
          {isError && (
            <button
              type="button"
              onClick={(e) => { e.stopPropagation(); refetch(); }}
              className="mt-3 text-xs text-[#66FCF1] underline underline-offset-4"
            >
              Load again
            </button>
          )}
        </>
      ) : (
        <>
          <div className="w-12 h-12 border-2 border-[#66FCF1]/30 border-t-[#66FCF1] rounded-full animate-spin mb-4" />
          <p className="text-xs text-[#45A29E] uppercase tracking-tighter">Synchronizing...</p>
        </>
      )}
    </div>
  );
};

export default NFTImage;
