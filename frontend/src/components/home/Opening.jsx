import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import toast from 'react-hot-toast';
import { ImagePlus } from 'lucide-react';
import UnderBar from '../layout/UnderBar';
import Hash from '../ui/Hash';
import { usePresent } from '../../hooks/useMarket';
import { useReducedMotion } from '../../hooks/useReducedMotion';
import { useWalk } from '../../hooks/useWalk';
import Hall from '../../seal/Hall';
import { OWN } from '../../seal/layout';
import { clearOf, eased } from '../../utils/glide';
import { carryPicture, hashOf } from '../../utils/ownPicture';
import { KNOWN_PIECES, priceOf } from '../../utils/pieces';
import { IMAGE_TYPES } from '../../utils/uploadRules';

const NUMBERS = KNOWN_PIECES.map(({ tokenId }) => tokenId);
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
  const texts = useRef(null);
  const [isOpen, setIsOpen] = useState(true);
  const [own, setOwn] = useState(null); // { file, url, hash }
  const [isOver, setIsOver] = useState(false);
  const present = usePresent(NUMBERS);
  const navigate = useNavigate();
  const isStill = useReducedMotion();

  const pieces = useMemo(() => [
    ...KNOWN_PIECES.map((piece, index) => {
      const { tokenId, hash, picture, address, back, photo, blankPhoto } = piece;
      const nft = present[index];
      return {
        id: tokenId,
        to: `/token/${tokenId}`,
        name: nft?.name && !nft.isPending && !nft.isFailed ? nft.name : piece.name,
        price: priceOf(piece, nft),
        hash,
        picture,
        address,
        light: piece.light,
        back,
        photo,
        blankPhoto,
        size: [1, 3, 6, 7, 9].includes(tokenId) ? 4096 : 2048, // these come close to the camera
        how: tokenId === 1 ? 'strike' : 'done',
      };
    }),
    { id: OWN, hash: own?.hash, picture: own?.url, size: 4096, how: 'strike', back: 'Yours' },
  ], [present, own]);

  const ownUrl = own?.url;
  useEffect(() => () => { if (ownUrl) URL.revokeObjectURL(ownUrl); }, [ownUrl]);

  const tryPicture = async (file) => {
    if (!IMAGE_TYPES.includes(file.type)) {
      toast.error('Please choose a PNG, JPG, GIF, WebP or AVIF image.');
      return;
    }
    setOwn({ file, url: URL.createObjectURL(file), hash: await hashOf(file) });
    walk.current.to(1);
  };

  const mintIt = () => {
    carryPicture(own.file);
    navigate('/mint');
  };

  const walk = useWalk(track, { last: PARTS.length + 1, isStill, onPlace: (place, isAtOnce) => hall.current.go(eased(place, 0.1), isAtOnce) });

  const showTexts = useCallback((place) => {
    setIsOpen(place < 0.11); // as long as the first text is there
    [...texts.current.children].forEach((element, index) => {
      const opacity = clearOf(place - index);
      if (element.style.opacity === `${opacity}`) return;
      element.style.opacity = opacity;
      element.toggleAttribute('data-gone', opacity === 0);
    });
  }, []);

  /** The Tab key can reach a button that cannot be seen yet. Then the page goes there. */
  const goToFocus = ({ target }) => {
    if (target.matches(':focus-visible')) walk.current.to([...texts.current.children].indexOf(target.closest('.part')));
  };

  const over = (value) => (event) => {
    if (!event.dataTransfer.types.includes('Files')) return;
    event.preventDefault();
    setIsOver(value);
  };

  return (
    <section
      ref={track}
      className="relative -mt-18"
      style={{ height: `${(PARTS.length + 2) * 100}lvh` }}
      onDragOver={over(true)}
      onDragLeave={over(false)}
      onDrop={(event) => {
        over(false)(event);
        const [file] = event.dataTransfer.files;
        if (file) tryPicture(file);
      }}
    >
      <UnderBar isWhole />
      {/* The room and its texts stand still. What moves with the page is the way through the room. */}
      <div className="sticky top-0 h-lvh overflow-clip">
        <Hall ref={hall} pieces={pieces} onPlace={showTexts} isOpen={isOpen} className="absolute inset-0" />
        <div className={`scrim absolute inset-0 pointer-events-none transition-shadow ${isOver ? 'shadow-[inset_0_0_0_4px_var(--color-lime)]' : ''}`} />
        <div
          ref={texts}
          onFocus={goToFocus}
          className="absolute inset-x-0 top-0 h-svh pointer-events-none [&_:is(a,button,label)]:pointer-events-auto [&_[data-gone]_:is(a,button,label)]:!pointer-events-none"
        >
          <div className="page part !pb-[6svh]">
            <h1 className="hero-title text-white">True Digital{' '}<br />Provenance.</h1>
            <p className="mt-4 md:mt-5 max-w-md text-lg text-white">
              Mint an image as an NFT, sell it at a fixed price and buy from others on SCAI Mainnet.
            </p>
            <div className="mt-5 md:mt-6 flex flex-wrap gap-3">
              <PictureButton className="btn-main max-sm:w-full" onFile={tryPicture}>Make one from your picture</PictureButton>
              <Link to="/explore" className="btn bg-deep/70 max-sm:w-full">Go to the gallery</Link>
            </div>
          </div>

          <div className="page part">
            <h2 className={`display text-white ${own ? 'max-w-[8em]' : 'max-w-[46rem] landscape:max-w-[min(46rem,48vw)]'}`}>{own ? 'This one is yours' : 'Make one from your picture'}</h2>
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

          {PARTS.map((part) => (
            <div key={part.title} className="page part">
              <h2 className="display text-white max-w-[46rem] landscape:max-w-[min(46rem,48vw)]">{part.title}</h2>
              <p className="mt-4 text-lg max-w-[30rem]">{part.text}</p>
              {part.extra && <div className="mt-4">{part.extra}</div>}
            </div>
          ))}
        </div>
      </div>
    </section>
  );
};

export default Opening;
