import { useRef, useState } from 'react';
import { Link, useParams } from 'react-router-dom';
import { getAddress } from 'viem';
import { useConnection } from 'wagmi';
import { RotateCw } from 'lucide-react';
import UnderBar from '../components/layout/UnderBar';
import BuyButton from '../components/ui/BuyButton';
import CopyButton from '../components/ui/CopyButton';
import Hash from '../components/ui/Hash';
import HistoryLine from '../components/ui/HistoryLine';
import LoadError from '../components/ui/LoadError';
import NFTImage from '../components/ui/NFTImage';
import { useBuy } from '../hooks/useBuy';
import { useLight } from '../hooks/useLight';
import { useHistory, useNft } from '../hooks/useMarket';
import { usePicture } from '../hooks/usePicture';
import { useSlow } from '../hooks/useSlow';
import Seal from '../seal/Seal';
import { formatPrice, shorten } from '../utils/format';
import { MARKETPLACE_ADDRESS } from '../utils/contract';
import { FIRST_TOKEN } from '../utils/firstToken';
import { knownPiece } from '../utils/pieces';

const Waiting = ({ what, className = '' }) => {
  const isSlow = useSlow('token');
  return <p role="status" className={className}>{isSlow ? 'The SCAI network is slow at the moment. Still loading...' : `Loading ${what}...`}</p>;
};

const Missing = () => (
  <div className="page py-16 min-h-[70vh]">
    <h1 className="display text-white">There is no such piece</h1>
    <p className="mt-5 mb-8 text-lg max-w-md">Nobody has minted this number yet. The pieces are numbered from 1 upwards.</p>
    <Link to="/explore" className="btn-main">Go to the gallery</Link>
  </div>
);

/** What is known of a piece before the chain has answered. */
const knownBefore = (tokenId) => (tokenId === FIRST_TOKEN.tokenId && MARKETPLACE_ADDRESS === FIRST_TOKEN.market ? FIRST_TOKEN : undefined);

/** `nft` is undefined until the chain has answered. The explorer is often faster, then the seal already turns with its real edge. */
const Certificate = ({ tokenId, nft }) => {
  const seal = useRef(null);
  const [isSolid, setIsSolid] = useState(false);
  const { address } = useConnection();
  const { buy, buyingId } = useBuy();
  const history = useHistory(tokenId);
  const piece = nft ?? knownBefore(tokenId); // what cannot change: name, description and picture
  const { src, isMissing } = usePicture(piece, { isLarge: true });
  const mint = history.data?.[0] ?? knownBefore(tokenId)?.history[0];
  const { light: knownLight, photo } = knownPiece(tokenId) ?? {};
  const light = useLight(src, knownLight);
  const owner = nft && getAddress(nft.owner);
  const name = piece?.name ?? '';
  const shortName = name.length > 34 ? `${name.slice(0, 32)}...` : name;
  const isMine = !!owner && !!address && getAddress(address) === owner;

  return (
    <div style={light}>
      <section className="glow">
        <UnderBar />
        <div className="page grid lg:grid-cols-[1.05fr_1fr] items-center gap-x-14 gap-y-6 pt-4 pb-14 lg:py-10 lg:min-h-[calc(100svh-4.5rem)]">
          <div className="relative">
            <Seal
              ref={seal}
              photo={photo}
              hash={mint?.hash}
              picture={src}
              light={knownLight}
              back={`Token ${tokenId}\n${shortName}\n${MARKETPLACE_ADDRESS}\nSCAI Mainnet`}
              label={`The seal of ${piece?.name ?? `piece ${tokenId}`}`}
              isWaiting={(!mint && history.isPending) || (!!piece?.image && !src && !isMissing)}
              onSolid={setIsSolid}
              className="relative w-full h-[min(100vw,52svh)] lg:h-[min(46vw,74svh)]"
            />
            <div className="min-h-11 flex justify-center">
              {isSolid && (
                <button type="button" onClick={() => seal.current.turnOver()} className="inline-flex items-center gap-2 min-h-11 px-3 rounded-lg text-base font-semibold text-lime hover:bg-lime/15 cursor-pointer">
                  <RotateCw size={18} /> Turn over
                </button>
              )}
            </div>
          </div>

          {piece ? (
            <div aria-busy={!nft} className="min-w-0">
              <p className="text-lg">Piece {tokenId}</p>
              <h1 className="mt-1 text-2xl md:text-3xl font-extrabold text-white text-balance break-words">{piece.name}</h1>
              <p className={`mt-4 text-lg break-words max-w-2xl ${piece.isPending || piece.isFailed ? 'text-mist' : ''}`}>{piece.description}</p>

              <div className="mt-8 flex items-end justify-between gap-x-6 py-6 border-y border-line max-lg:sticky max-lg:bottom-0 max-lg:z-10 max-lg:py-4 max-lg:bg-deep max-lg:-mx-[clamp(1rem,4.5vw,4.5rem)] max-lg:px-[clamp(1rem,4.5vw,4.5rem)]">
                <div className="min-w-0">
                  <p className="text-base">Price</p>
                  {nft
                    ? <p className="text-xl sm:text-2xl font-bold text-white break-words">{nft.isListed ? `${formatPrice(nft.price)} SCAI` : 'Not for sale'}</p>
                    : <Waiting what="price and owner" className="text-lg text-white min-h-9" />}
                </div>
                {nft?.isListed && <BuyButton nft={nft} isBuying={buyingId === nft.tokenId} onBuy={buy} className="shrink-0 sm:min-w-44" />}
                {nft && !nft.isListed && isMine && <Link to="/my-provenance" className="btn">Sell it in the dashboard</Link>}
              </div>

              <dl className="mt-6 space-y-5">
                <div>
                  <dt className="text-base">Owner</dt>
                  <dd className="flex flex-wrap items-center gap-x-2 text-lg text-white">
                    {owner ? <span className="font-mono">{shorten(owner, 10, 8)}</span> : <span className="inline-flex items-center min-h-11">...</span>}
                    {isMine && <span className="text-good font-semibold">That is you</span>}
                    {owner && <CopyButton value={owner} what="Address" />}
                  </dd>
                </div>
                <div>
                  <dt className="text-base">Transaction of the mint</dt>
                  <dd>
                    {mint && <Hash hash={mint.hash} isShort />}
                    {!mint && history.isPending && <p className="text-lg">Asking the explorer of SCAI...</p>}
                    {!mint && !history.isPending && (
                      <p className="text-lg">
                        The explorer of SCAI did not answer or does not know this piece yet. Until then the seal has a smooth edge and the history is missing.{' '}
                        <button type="button" onClick={() => history.refetch()} disabled={history.isFetching} className="inline-flex items-center min-h-11 underline underline-offset-4 text-lime cursor-pointer disabled:text-mist">
                          {history.isFetching ? 'Asking again...' : 'Ask again'}
                        </button>
                      </p>
                    )}
                  </dd>
                </div>
              </dl>
            </div>
          ) : (
            <div aria-busy="true" className="min-w-0 max-lg:min-h-[48svh]">
              <p className="text-lg">Piece {tokenId}</p>
              <Waiting what="this piece" className="mt-2 text-xl text-white" />
            </div>
          )}
        </div>
      </section>

      {nft && history.data?.length > 0 && (
        <section>
          <div className="page py-20 md:py-28 grid lg:grid-cols-[1fr_1.1fr] gap-x-16 gap-y-12">
            <h2 className="display text-white lg:sticky lg:top-32 self-start">From the mint to the owner</h2>
            <HistoryLine events={history.data} owner={nft.owner} isListed={nft.isListed} price={nft.price} />
          </div>
        </section>
      )}

      {nft && (
        <section className="page py-20 md:py-28">
          <h2 className="text-2xl md:text-3xl font-bold text-white mb-8">The whole picture</h2>
          <NFTImage nft={nft} isLarge className="max-w-full max-h-[85svh] rounded-lg" />
        </section>
      )}
    </div>
  );
};

/** The page of one piece: its seal, its price, its history and its whole picture. */
const Token = () => {
  const { id } = useParams();
  const isNumber = /^[1-9]\d{0,14}$/.test(id);
  return isNumber ? <Loaded key={id} tokenId={Number(id)} /> : <Missing />;
};

const Loaded = ({ tokenId }) => {
  const { nft, isPending, isError, refetch } = useNft(tokenId);
  if (nft || isPending) return <Certificate tokenId={tokenId} nft={nft ?? undefined} />;
  return isError ? <div className="page min-h-[70vh]"><LoadError onRetry={refetch} /></div> : <Missing />;
};

export default Token;
