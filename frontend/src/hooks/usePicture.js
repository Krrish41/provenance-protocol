import { useQueries, useQuery, useQueryClient } from '@tanstack/react-query';
import { firstAnswer } from '../utils/firstAnswer';
import { imageUrls } from '../utils/ipfs';
import { knownPiece } from '../utils/pieces';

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

const pictureQuery = (image, width, isWanted = true) => ({
  queryKey: ['picture', image, width],
  queryFn: () => firstAnswer(imageUrls(image, width), loadPicture, 2500),
  enabled: isWanted && !!image,
  staleTime: Infinity,
  retry: false,
});

/** Finds an address from which the picture of a piece can be loaded. `src` is undefined until then. The pieces that the site knows have a copy in it. */
export function usePicture(nft, { isLarge = false, isWanted = true } = {}) {
  const queryClient = useQueryClient();
  const copy = knownPiece(nft?.tokenId)?.copies[isLarge ? 'large' : 'small'];
  const { data, isError, refetch } = useQuery({
    ...pictureQuery(nft?.image, isLarge ? LARGE_WIDTH : CARD_WIDTH, isWanted && !copy),
    // The large view starts with the picture that the card already has.
    placeholderData: () => queryClient.getQueryData(['picture', nft?.image, CARD_WIDTH]),
  });
  return { src: copy ?? data, isError, refetch, isMissing: !copy && (isError || (!!nft && !nft.isPending && !nft.image)) };
}

const addresses = (results) => results.map(({ data }) => data);

/** Addresses from which several pictures can be loaded, in the same order. They are undefined until they are found. */
export const usePictures = (images) => useQueries({ queries: images.map((image) => pictureQuery(image, CARD_WIDTH)), combine: addresses });
