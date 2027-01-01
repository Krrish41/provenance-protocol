import { useEffect, useLayoutEffect, useMemo, useRef, useState } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import toast from 'react-hot-toast';
import { ImagePlus } from 'lucide-react';
import UnderBar from '../layout/UnderBar';
import Hash from '../ui/Hash';
import { useMarketNfts } from '../../hooks/useMarket';
import { useReducedMotion } from '../../hooks/useReducedMotion';
import Hall from '../../seal/Hall';
import { homeLayout, OWN } from '../../seal/layout';
import { carryPicture, hashOf } from '../../utils/ownPicture';
import { KNOWN_PIECES, priceOf } from '../../utils/pieces';
import { IMAGE_TYPES } from '../../utils/uploadRules';

const clamp = (value) => Math.min(1, Math.max(0, value));
const nameOf = (tokenId) => KNOWN_PIECES.find((piece) => piece.tokenId === tokenId);

// Each part shows another piece. layout.js says which one and where it stands.
const PARTS = [
  {
    title: 'The edge is the transaction',
    text: 'The hash of a mint has 64 characters. Each one is a tooth: 0 is the shortest, f the longest.',
    extra: <Hash hash={nameOf(3).hash} isShort />,
  },
  {
    title: 'The picture lies under glass',
    text: 'It is stored on IPFS, where the address of a file is made from its content. Another picture would have another address.',
  },
  {
    title: 'The name is on the back',
    text: 'Name, description and the address of the picture are on the chain itself, not in a database.',
  },
  {
    title: 'The contract holds it until it is paid',
    text: 'The piece and the money change hands in the same transaction. The contract cannot be upgraded, and it has not been audited by a third party.',
  },
];

const PictureButton = ({ className, onFile, children }) => (
  <label className={`${className} focus-within:outline-2 focus-within:outline-offset-3 focus-within:outline-lime`}>
    <ImagePlus size={20} className="shrink-0" />
    {children}
    <input
      type="file"
      accept={IMAGE_TYPES.join(',')}
      className="sr-only"
      onChange={(event) => {
        const [file] = event.target.files;
        event.target.value = ''; // so that choosing the same file again is noticed
        if (file) onFile(file);
      }}
    />
  </label>
);

/** The first screen and the parts below it. They are all in one room, and scrolling leads through it. */
const Opening = () => {
  const track = useRef(null);
  const hall = useRef(null);
  const texts = useRef([]);
  const [isOpen, setIsOpen] = useState(true);
  const [own, setOwn] = useState(null); // { file, url, hash }
  const [isOver, setIsOver] = useState(false);
  const { nfts } = useMarketNfts();
  const navigate = useNavigate();
  const isStill = useReducedMotion();

  const pieces = useMemo(() => [
    ...KNOWN_PIECES.map((piece) => {
      const { tokenId, hash, picture, address, back } = piece;
      const nft = nfts.find((item) => item.tokenId === tokenId);
      return {
        id: tokenId,
        to: `/token/${tokenId}`,
        name: nft && !nft.isPending && !nft.isFailed ? nft.name : piece.name,
        price: priceOf(piece, nft),
        hash,
        picture,
        address,
        light: piece.light,
        back,
        size: [1, 3, 4, 6, 9].includes(tokenId) ? 4096 : 2048, // these come close to the camera
        how: tokenId === 1 ? 'strike' : 'done',
      };
    }),
    { id: OWN, hash: own?.hash, picture: own?.url, size: 4096, how: 'strike', back: 'Yours' },
  ], [nfts, own]);

  const ownUrl = own?.url;
  useEffect(() => () => { if (ownUrl) URL.revokeObjectURL(ownUrl); }, [ownUrl]);

  const tryPicture = async (file) => {
    if (!IMAGE_TYPES.includes(file.type)) {
      toast.error('Please choose a PNG, JPG, GIF, WebP or AVIF image.');
      return;
    }
    setOwn({ file, url: URL.createObjectURL(file), hash: await hashOf(file) });
    window.scrollTo({ top: track.current.offsetTop + window.innerHeight, behavior: isStill ? 'auto' : 'smooth' });
  };

  const mintIt = () => {
    carryPicture(own.file);
    navigate('/mint');
  };

  // Before the first picture of the page, or the seals would jump.
  useLayoutEffect(() => {
    let frame = 0;
    const update = () => {
      frame = 0;
      const { top } = track.current.getBoundingClientRect();
      const height = window.innerHeight;
      const last = texts.current.length - 1;
      const place = Math.min(last, Math.max(0, -top / height));
      if (-top > (last + 1.2) * height) return;
      hall.current.go(isStill ? Math.round(place) : place);
      setIsOpen(place < 0.35);
      texts.current.forEach((element, index) => {
        const opacity = clamp(2.1 - Math.abs(place - index) * 3.6);
        element.style.opacity = opacity;
        element.toggleAttribute('data-gone', opacity === 0);
      });
    };
    const ask = () => { frame ||= requestAnimationFrame(update); };
    update();
    window.addEventListener('scroll', ask, { passive: true });
    window.addEventListener('resize', ask);
    return () => {
      cancelAnimationFrame(frame);
      window.removeEventListener('scroll', ask);
      window.removeEventListener('resize', ask);
    };
  }, [isStill]);

  const over = (value) => (event) => {
    if (!event.dataTransfer.types.includes('Files')) return;
    event.preventDefault();
    setIsOver(value);
  };

  return (
    <section
      ref={track}
      className="relative -mt-18"
      onDragOver={over(true)}
      onDragLeave={over(false)}
      onDrop={(event) => {
        over(false)(event);
        const [file] = event.dataTransfer.files;
        if (file) tryPicture(file);
      }}
    >
      <UnderBar isWhole />
      <div className="sticky top-0 h-lvh overflow-clip">
        <Hall ref={hall} pieces={pieces} layout={homeLayout} isOpen={isOpen} className="absolute inset-0" />
        <div className={`scrim absolute inset-0 pointer-events-none transition-shadow ${isOver ? 'shadow-[inset_0_0_0_4px_var(--color-lime)]' : ''}`} />
      </div>

      {/* The texts go along with the page, over the room. */}
      <div className="relative -mt-[100lvh] pointer-events-none [&_:is(a,button,label)]:pointer-events-auto [&_[data-gone]_:is(a,button,label)]:!pointer-events-none">
        <div className="page h-svh flex flex-col justify-end pb-[6svh]">
          <div ref={(element) => { texts.current[0] = element; }} className="w-fit focus-within:!opacity-100">
            <h1 className="hero-title text-white">True Digital{' '}<br />Provenance.</h1>
            <p className="mt-4 md:mt-5 max-w-md text-lg text-white">
              Mint an image as an NFT, sell it at a fixed price and buy from others on SCAI Mainnet.
            </p>
            <div className="mt-5 md:mt-6 flex flex-wrap gap-3">
              <PictureButton className="btn-main max-sm:w-full" onFile={tryPicture}>Make one from your picture</PictureButton>
              <Link to="/explore" className="btn bg-deep/70 max-sm:w-full">Go to the gallery</Link>
            </div>
          </div>
        </div>

        <div className="page part">
          <div ref={(element) => { texts.current[1] = element; }} className="max-w-[46rem] focus-within:!opacity-100">
            <h2 className={`display text-white ${own ? 'max-w-[8em] text-balance' : ''}`}>{own ? 'This one is yours' : 'Make one from your picture'}</h2>
            <p className="mt-4 text-lg max-w-[30rem]">
              {own
                ? 'Its edge is the SHA-256 of your file, which also has 64 characters. After a mint, the edge is the hash of the transaction.'
                : <><span className="pointer-coarse:hidden">Drop an image here or choose one. </span>It becomes a seal at once, without a wallet, and nothing is uploaded.</>}
            </p>
            {own && <p className="mt-4 font-mono text-base text-white max-w-[30rem] break-all">{own.hash.slice(2)}</p>}
            <div className="mt-6 flex flex-wrap gap-3">
              {own && <button type="button" onClick={mintIt} className="btn-main max-sm:w-full">Mint this picture</button>}
              <PictureButton className={`${own ? 'btn' : 'btn-main'} max-sm:w-full`} onFile={tryPicture}>{own ? 'Try another one' : 'Choose an image'}</PictureButton>
            </div>
          </div>
        </div>

        {PARTS.map((part, index) => (
          <div key={part.title} className="page part">
            <div ref={(element) => { texts.current[index + 2] = element; }} className="max-w-[46rem] focus-within:!opacity-100">
              <h2 className="display text-white">{part.title}</h2>
              <p className="mt-4 text-lg max-w-[30rem]">{part.text}</p>
              {part.extra && <div className="mt-4">{part.extra}</div>}
            </div>
          </div>
        ))}
      </div>
    </section>
  );
};

export default Opening;
