import { useRef, useState } from 'react';
import { Link, useParams } from 'react-router-dom';
import { getAddress } from 'viem';
import { useConnection } from 'wagmi';
import { RotateCw } from 'lucide-react';
import BuyButton from '../components/ui/BuyButton';
import CopyButton from '../components/ui/CopyButton';
import Hash from '../components/ui/Hash';
import HistoryLine from '../components/ui/HistoryLine';
import LoadError from '../components/ui/LoadError';
import NFTImage from '../components/ui/NFTImage';
import { useBuy } from '../hooks/useBuy';
import { useHistory, useNft } from '../hooks/useMarket';
import { usePicture } from '../hooks/usePicture';
import { useSlow } from '../hooks/useSlow';
import Seal from '../seal/Seal';
import { shorten } from '../utils/format';
import { MARKETPLACE_ADDRESS } from '../utils/contract';

const Waiting = () => {
  const isSlow = useSlow('token');
  return (
    <div aria-busy="true" className="page py-16 min-h-svh">
      <p role="status" className="text-xl">{isSlow ? 'The SCAI network is slow at the moment. Still loading...' : 'Loading this asset...'}</p>
    </div>
  );
};

const Missing = () => (
  <div className="page py-16 min-h-[70vh]">
    <h1 className="display text-white">There is no such token</h1>
    <p className="mt-5 mb-8 text-lg max-w-md">Nobody has minted this number yet. Tokens are numbered from 1 upwards.</p>
    <Link to="/explore" className="btn-main">Explore Market</Link>
  </div>
);

const Certificate = ({ nft }) => {
  const seal = useRef(null);
  const [isSolid, setIsSolid] = useState(false);
  const { address } = useConnection();
  const { buy, buyingId } = useBuy();
  const history = useHistory(nft.tokenId);
  const { src } = usePicture(nft, { isLarge: true });
  const mint = history.data?.[0];
  const owner = getAddress(nft.owner);
  const isMine = !!address && getAddress(address) === owner;

  return (
    <>
      <section className="relative bg-[radial-gradient(64rem_44rem_at_26%_42%,#246464,transparent)]">
        <div className="page grid lg:grid-cols-[1.05fr_1fr] items-center gap-x-14 gap-y-6 pt-4 pb-14 lg:py-10 lg:min-h-[calc(100svh-4.5rem)]">
          <div className="relative">
            <Seal
              ref={seal}
              hash={mint?.hash}
              picture={src}
              back={`Token ${nft.tokenId}\n${nft.name.length > 34 ? `${nft.name.slice(0, 32)}...` : nft.name}\n${MARKETPLACE_ADDRESS}\nSCAI Mainnet`}
              label={`The seal of ${nft.name}`}
              onSolid={setIsSolid}
              className="relative w-full h-[min(100vw,52svh)] lg:h-[min(46vw,78svh)]"
            />
            {isSolid && (
              <button type="button" onClick={() => seal.current.turnOver()} className="absolute right-0 bottom-0 inline-flex items-center gap-2 min-h-11 px-3 rounded-lg text-base font-semibold text-lime hover:bg-lime/15 cursor-pointer">
                <RotateCw size={18} /> Turn over
              </button>
            )}
          </div>

          <div className="min-w-0">
            <p className="text-lg">Token {nft.tokenId}</p>
            <h1 className="mt-1 text-2xl md:text-3xl font-extrabold text-white break-words">{nft.name}</h1>
            <p className={`mt-4 text-lg break-words max-w-2xl ${nft.isPending || nft.isFailed ? 'text-mist' : ''}`}>{nft.description}</p>

            <div className="mt-8 flex items-end justify-between gap-x-6 py-6 border-y border-line max-lg:sticky max-lg:bottom-0 max-lg:z-10 max-lg:py-4 max-lg:bg-deep max-lg:-mx-4 max-lg:px-4">
              <div className="min-w-0">
                <p className="text-base">Price</p>
                <p className="text-xl sm:text-2xl font-bold text-white break-words">{nft.isListed ? `${nft.price} SCAI` : 'Not for sale'}</p>
              </div>
              {nft.isListed
                ? <BuyButton nft={nft} isBuying={buyingId === nft.tokenId} onBuy={buy} className="shrink-0 sm:min-w-44" />
                : isMine && <Link to="/my-provenance" className="btn">Sell it in the dashboard</Link>}
            </div>

            <dl className="mt-6 space-y-5">
              <div>
                <dt className="text-base">Owner</dt>
                <dd className="flex flex-wrap items-center gap-x-2 text-lg text-white">
                  <span className="font-mono">{shorten(owner, 10, 8)}</span>
                  {isMine && <span className="text-good font-semibold">That is you</span>}
                  <CopyButton value={owner} what="Address" />
                </dd>
              </div>
              <div>
                <dt className="text-base">Transaction of the mint</dt>
                <dd>
                  {mint && <Hash hash={mint.hash} isShort />}
                  {history.isPending && <p className="text-lg">Asking the explorer of SCAI...</p>}
                  {!mint && !history.isPending && (
                    <p className="text-lg">
                      The explorer of SCAI did not answer or does not know this token yet. Until then the seal has a smooth edge and the history is missing.{' '}
                      <button type="button" onClick={() => history.refetch()} disabled={history.isFetching} className="inline-flex items-center min-h-11 underline underline-offset-4 text-lime cursor-pointer disabled:text-mist">
                        {history.isFetching ? 'Asking again...' : 'Ask again'}
                      </button>
                    </p>
                  )}
                </dd>
              </div>
            </dl>
          </div>
        </div>
      </section>

      {mint && (
        <section className="bg-pale text-ink">
          <div className="page py-20 md:py-28 grid lg:grid-cols-[1fr_1.1fr] gap-x-16 gap-y-12">
            <h2 className="display lg:sticky lg:top-32 self-start">From the mint to the owner</h2>
            <HistoryLine events={history.data} owner={nft.owner} isListed={nft.isListed} price={nft.price} />
          </div>
        </section>
      )}

      <section className="page py-20 md:py-28">
        <h2 className="text-2xl md:text-3xl font-bold text-white mb-8">The whole picture</h2>
        <NFTImage nft={nft} isLarge className="max-w-full max-h-[85svh] rounded-lg" />
      </section>
    </>
  );
};

/** The page of one asset: its seal, its price, its history and its whole picture. */
const Token = () => {
  const { id } = useParams();
  const isNumber = /^[1-9]\d{0,14}$/.test(id);
  return isNumber ? <Loaded key={id} tokenId={Number(id)} /> : <Missing />;
};

const Loaded = ({ tokenId }) => {
  const { nft, isPending, isError, refetch } = useNft(tokenId);
  if (nft) return <Certificate nft={nft} />;
  if (isPending) return <Waiting />;
  return isError ? <div className="page min-h-[70vh]"><LoadError onRetry={refetch} /></div> : <Missing />;
};

export default Token;
