import { useQuery, useQueryClient } from '@tanstack/react-query';
import { firstAnswer } from '../utils/firstAnswer';
import { imageUrls } from '../utils/ipfs';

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

/** Finds an address from which the picture of an asset can be loaded. `src` is undefined until then. */
export function usePicture(nft, { isLarge = false, isWanted = true } = {}) {
  const queryClient = useQueryClient();
  const width = isLarge ? LARGE_WIDTH : CARD_WIDTH;
  const { data: src, isError, refetch } = useQuery({
    queryKey: ['picture', nft?.image, width],
    queryFn: () => firstAnswer(imageUrls(nft.image, width), loadPicture, 2500),
    enabled: isWanted && !!nft?.image,
    // The large view starts with the picture that the card already has.
    placeholderData: () => queryClient.getQueryData(['picture', nft?.image, CARD_WIDTH]),
    staleTime: Infinity,
    retry: false,
  });
  return { src, isError, refetch, isMissing: isError || (!!nft && !nft.isPending && !nft.image) };
}
