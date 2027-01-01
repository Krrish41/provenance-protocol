// The first nine pieces of the marketplace, as they were when this site was built. The start page shows them at once and
// asks the network for their present prices afterwards. A mint never changes, so their names, pictures and hashes stay.
import { RELIEF_LIGHT } from '../seal/light';
import { MARKETPLACE_ADDRESS } from './contract';
import { FIRST_TOKEN } from './firstToken';
import { formatPrice } from './format';
import known from './knownPieces.json';

const pictures = import.meta.glob('../assets/pieces/*.webp', { eager: true, query: '?url', import: 'default' });

// The light of each seal. Pieces 3 and 6 to 9 have the one that lightOfPicture() finds, written down here so that the
// first drawing has it already. Many of the pictures are mostly blue, so 2, 4 and 5 shine in another colour that is in
// them: the gold of the fingerprint, the pale haze around the lightning, and a deeper blue.
const LIGHTS = {
  1: RELIEF_LIGHT,
  2: [1, 0.62, 0.2],
  3: [0.78, 1, 0.1],
  4: [0.6, 0.68, 0.95],
  5: [0.14, 0.42, 1],
  6: [1, 0.77, 0.1],
  7: [0.1, 0.85, 1],
  8: [0.8, 0.9, 1],
  9: [1, 0.1, 0.21],
};

/** When the list was read from the explorer. */
export const KNOWN_AT = known.asOf;

export const KNOWN_PIECES = known.pieces.map((piece) => {
  const [mint] = piece.history;
  return {
    ...piece,
    hash: mint.hash,
    light: LIGHTS[piece.tokenId],
    // The picture of piece 1 is drawn from the address of the contract.
    ...(piece.tokenId === FIRST_TOKEN.tokenId ? { address: known.market } : { picture: pictures[`../assets/pieces/${piece.tokenId}.webp`] }),
    back: `Token ${piece.tokenId}\n${piece.name}\n${known.market}\nSCAI Mainnet`,
  };
});

/** One of these pieces by its number, if this site belongs to their contract. */
export const knownPiece = (tokenId) => (MARKETPLACE_ADDRESS === known.market ? KNOWN_PIECES.find((piece) => piece.tokenId === tokenId) : undefined);

/** What the label of a piece says about its price. `nft` is its present state, if the network has answered already. */
export function priceOf(piece, nft) {
  if (nft) return nft.isListed ? `${formatPrice(nft.price)} SCAI` : 'Not for sale';
  const { price } = piece.history.find(({ kind }) => kind === 'listed') ?? {};
  return price ? `${formatPrice(price)} SCAI at the mint` : '';
}
