import { useMemo } from 'react';
import { knownPiece } from '../utils/pieces';
import { useStories } from './useMarket';
import { usePictures } from './usePicture';

/** What the seals of some pieces look like, in the same order: { hash, picture, address, light, photo }. Parts that are not known yet are undefined. */
export function useSeals(nfts) {
  const { data: stories } = useStories();
  const pictures = usePictures(nfts.map(({ tokenId, image }) => (knownPiece(tokenId) ? undefined : image)));
  return useMemo(() => nfts.map(({ tokenId }, index) => {
    const known = knownPiece(tokenId);
    const [mint] = stories?.find((story) => story.tokenId === tokenId)?.history ?? [];
    return {
      hash: known?.hash ?? (mint?.kind === 'minted' ? mint.hash : undefined),
      picture: known?.picture ?? (known?.address ? undefined : pictures[index]),
      address: known?.address,
      light: known?.light,
      photo: known?.photo,
    };
  }), [nfts, stories, pictures]);
}
