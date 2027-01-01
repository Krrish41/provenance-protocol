import { useLayoutEffect, useRef, useState } from 'react';
import { Link } from 'react-router-dom';
import { formatEther } from 'viem';
import HistoryLine from '../components/ui/HistoryLine';
import Hash from '../components/ui/Hash';
import Showpiece from '../components/ui/Showpiece';
import { useHistory, useListingFee, useMarketNfts, useNft } from '../hooks/useMarket';
import { useReducedMotion } from '../hooks/useReducedMotion';
import Seal from '../seal/Seal';
import { VIEW } from '../seal/shape';
import { FIRST_TOKEN } from '../utils/firstToken';
import { formatPrice } from '../utils/format';
import { parsePrice } from '../utils/market';

// Where the seal is during the five parts of the first scene. `left` and `up` go from -1 to 1, the edges of the screen.
const WIDE = [
  { left: 0.52, up: -0.52, scale: 0.94, turn: -0.42, tilt: 0.16, apart: 0 },
  { left: 0.62, up: -0.2, scale: 1.7, turn: -0.62, tilt: 0.1, apart: 0 },
  { left: 0.42, up: 0, scale: 0.86, turn: -0.98, tilt: 0.2, apart: 1 },
  { left: 0.45, up: 0, scale: 1.05, turn: -Math.PI + 0.32, tilt: 0.06, apart: 0 },
  { left: 0.45, up: 0, scale: 0.98, turn: -2 * Math.PI + 0.42, tilt: 0.1, apart: 0 },
];
const TALL = [
  { left: 0.14, up: -0.02, scale: 1.12, turn: -0.42, tilt: 0.16, apart: 0 },
  { left: 0.6, up: 0.46, scale: 1.4, turn: -0.5, tilt: 0.1, apart: 0 },
  { left: 0, up: 0.36, scale: 0.98, turn: -0.98, tilt: 0.2, apart: 0.8 },
  { left: 0, up: 0.36, scale: 1, turn: -Math.PI + 0.3, tilt: 0.06, apart: 0 },
  { left: 0, up: 0.36, scale: 1, turn: -2 * Math.PI + 0.4, tilt: 0.1, apart: 0 },
];

const clamp = (value) => Math.min(1, Math.max(0, value));
const smooth = (value) => value * value * (3 - 2 * value);

/**
 * The seal starts right under the headline and covers only the feet of its last letters. On a tall screen it also
 * ends above the text, because it would make the text hard to read.
 */
function startPose(pose, isWide, width, height, title, textTop) {
  const letter = parseFloat(getComputedStyle(title).fontSize);
  const top = title.offsetTop + title.offsetHeight - letter * 0.24;
  const full = Math.min(width, height) * 0.9; // its height at scale 1, with the teeth
  const scale = isWide ? pose.scale : Math.min(pose.scale, (textTop - top) / full);
  const middle = isWide ? top + (full * scale) / 2 : (top + textTop) / 2;
  return { ...pose, scale, up: 1 - (2 * middle) / height };
}

/** Keeps the seal beside the text on a phone held sideways, and above it on a tall screen. */
function clearPose(pose, isWide, width, height, textTop) {
  if (isWide) return width < 1024 ? { ...pose, left: 0.72, scale: Math.min(pose.scale, 0.86), apart: pose.apart * 0.5 } : pose;
  const full = Math.min(width, height) * 0.9;
  const isCut = pose.left > 0.5; // it leaves the screen on the right, and may do so at the top
  const scale = isCut ? pose.scale : Math.min(pose.scale, (textTop - 72) / full); // 72 px: the menu bar
  const middle = Math.min(((1 - pose.up) / 2) * height, textTop - (full * scale) / 2);
  return { ...pose, scale, up: 1 - (2 * middle) / height };
}

/** The position for a place between two parts. Around the middle of each part the seal stands still. */
function poseAt(place, width, height, title, [introTop, ...textTops]) {
  const isWide = width > height;
  const [first, ...others] = isWide ? WIDE : TALL;
  const poses = [
    startPose(first, isWide, width, height, title, introTop),
    ...others.map((pose, index) => clearPose(pose, isWide, width, height, textTops[index])),
  ];
  const from = Math.min(poses.length - 1, Math.floor(place));
  const [a, b] = [poses[from], poses[Math.min(poses.length - 1, from + 1)]];
  const share = smooth(clamp((place - from - 0.18) / 0.64));
  const pose = Object.fromEntries(Object.keys(a).map((key) => [key, a[key] + (b[key] - a[key]) * share]));
  const unit = VIEW / 2 / Math.min(width, height);
  return { ...pose, left: pose.left * width * unit, up: pose.up * height * unit };
}

const PARTS = [
  {
    title: 'The edge is the transaction',
    text: 'A mint is a transaction on SCAI, and its hash has 64 characters. Each one is a tooth of the seal: 0 is the shortest, f the longest. This edge belongs to token 1. No other transaction has the same.',
    extra: <Hash hash={FIRST_TOKEN.hash} isShort />,
  },
  {
    title: 'The picture lies under glass',
    text: 'It is stored on IPFS, where the address of a file is made from its content. Another picture would have another address. Token 1 shows the address of the contract itself: 20 bytes, one ring for each.',
  },
  {
    title: 'The name is on the back',
    text: 'Name, description and the address of the picture are written into the token. They do not depend on this website or on a database.',
  },
  {
    title: 'The contract holds it until it is paid',
    text: 'While a piece is for sale, only its seller can take it back. When somebody pays the price, the piece and the money change hands in the same transaction. The contract cannot be upgraded, and it has not been audited by a third party.',
  },
];

const Opening = () => {
  const track = useRef(null);
  const title = useRef(null);
  const intro = useRef(null);
  const parts = useRef([]);
  const seal = useRef(null);
  const isStill = useReducedMotion();

  // Before the first picture of the page, or the seal would stand in the middle for a moment.
  useLayoutEffect(() => {
    let frame = 0;
    const update = () => {
      frame = 0;
      const { top } = track.current.getBoundingClientRect();
      const height = window.innerHeight;
      const place = Math.min(PARTS.length, Math.max(0, -top / height));
      if (-top > (PARTS.length + 1.2) * height) return;
      const textTops = [height * 0.93 - intro.current.offsetHeight, ...parts.current.map((element) => height * 0.91 - element.offsetHeight)];
      seal.current.move(poseAt(isStill ? Math.round(place) : place, document.documentElement.clientWidth, height, title.current, textTops));
      title.current.style.opacity = clamp(1.25 - place * 2.2);
      const isWide = window.innerWidth > height;
      const fade = (element, opacity) => {
        element.style.opacity = clamp(opacity);
        element.toggleAttribute('data-gone', opacity <= 0);
      };
      fade(intro.current, 1.4 - place * (isWide ? 3.4 : 7)); // on a tall screen the seal is right above it
      title.current.style.transform = isStill ? '' : `translateY(${-place * 18}vh)`;
      parts.current.forEach((element, index) => {
        const distance = Math.abs(place - index - 1);
        fade(element, isWide ? 2.1 - distance * 2.8 : 2.2 - distance * 5.5);
      });
    };
    const ask = () => { frame ||= requestAnimationFrame(update); };
    update();
    window.addEventListener('scroll', ask, { passive: true });
    window.addEventListener('resize', ask);
    document.fonts?.ready.then(ask); // the headline can change its height
    return () => {
      cancelAnimationFrame(frame);
      window.removeEventListener('scroll', ask);
      window.removeEventListener('resize', ask);
    };
  }, [isStill]);

  return (
    <section ref={track} className="relative -mt-18">
      <div className="sticky top-0 h-lvh overflow-clip bg-[radial-gradient(90vmax_70vmax_at_70%_62%,#1f5a5a,#0d3233_45%,var(--color-deep)_82%)]">
        <h1 ref={title} className="hero-title page absolute inset-x-0 top-[calc(4.5rem+4svh)] text-white">
          True Digital{' '}<br />Provenance.
        </h1>
        <Seal
          ref={seal}
          hash={FIRST_TOKEN.hash}
          address={FIRST_TOKEN.market}
          back={`Token 1\n${FIRST_TOKEN.name}\n${FIRST_TOKEN.market}\nSCAI Mainnet`}
          className="absolute inset-0"
        />
      </div>

      {/* On a tall screen the seal stands above the text. There a text keeps its place while it comes and goes, instead of passing over the seal. */}
      <div className="relative -mt-[100lvh] pointer-events-none [&_a]:pointer-events-auto [&_button]:pointer-events-auto [&_[data-gone]_:is(a,button)]:!pointer-events-none">
        <div className="page h-svh flex flex-col justify-end landscape:pb-[7svh] portrait:h-[calc(100svh+50lvh)] portrait:-mb-[50lvh]">
          <div ref={intro} className="max-w-md focus-within:!opacity-100 portrait:sticky portrait:bottom-[7svh]">
            <p className="text-lg text-white">
              Mint an image as an NFT, sell it at a fixed price and buy from others on SCAI Mainnet.
            </p>
            <div className="mt-6 flex flex-wrap gap-3">
              <Link to="/mint" className="btn-main">Mint an image</Link>
              <Link to="/explore" className="btn bg-deep/70">See what is for sale</Link>
            </div>
          </div>
        </div>
        {PARTS.map((part, index) => (
          <div
            key={part.title}
            className={`page h-lvh flex flex-col landscape:justify-center portrait:justify-end ${index < PARTS.length - 1 ? 'portrait:h-[150lvh] portrait:-mb-[50lvh]' : 'portrait:pb-[9svh]'}`}
          >
            <div ref={(element) => { parts.current[index] = element; }} className="max-w-[34rem] focus-within:!opacity-100 portrait:sticky portrait:bottom-[9svh]">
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

const FirstHistory = () => {
  const { data: history } = useHistory(FIRST_TOKEN.tokenId);
  const { nft } = useNft(FIRST_TOKEN.tokenId);

  return (
    <section className="relative bg-pale text-ink">
      <div className="page py-24 md:py-36 grid lg:grid-cols-[1fr_1.1fr] gap-x-16 gap-y-14">
        <div className="lg:sticky lg:top-32 self-start max-w-xl">
          <h2 className="display">One line from the mint to the owner</h2>
          <p className="mt-6 text-lg text-moss">
            Every sale adds a bend. This is the line of token 1, read from the explorer of SCAI. Each piece in the gallery has its own.
          </p>
          <Link to="/token/1" className="btn mt-8">Open token 1</Link>
        </div>
        <HistoryLine
          events={history ?? FIRST_TOKEN.history}
          owner={nft?.owner ?? FIRST_TOKEN.maker}
          isListed={nft?.isListed ?? true}
          price={nft?.price ?? '0.01'}
        />
      </div>
    </section>
  );
};

const Price = () => {
  const [input, setInput] = useState('2.5');
  const listingFee = useListingFee();
  const price = parsePrice(input);
  const amount = price ? formatPrice(formatEther(price)) : null;
  const line = amount?.length > 9 ? 'wrap-anywhere' : 'whitespace-nowrap';

  return (
    <section className="page py-24 md:py-36">
      <div className="grid md:grid-cols-[1fr_auto] items-end gap-x-16 gap-y-8">
        <div className="max-w-2xl">
          <h2 className="text-2xl md:text-3xl font-bold text-white">What a sale brings</h2>
          <p className="mt-5 text-lg">
            There is no commission. Listing costs a fixed fee{listingFee !== undefined && <> of <strong className="text-white">{formatEther(listingFee)} SCAI</strong></>}, whatever the price. The network takes a little for each transaction: 0.0006 SCAI for the mint of token 1.
          </p>
        </div>
        <div>
          <label htmlFor="try-price" className="block text-lg mb-2">Your price in SCAI</label>
          <input
            id="try-price"
            type="text"
            inputMode="decimal"
            autoComplete="off"
            maxLength={20}
            value={input}
            onChange={(e) => setInput(e.target.value)}
            className="field !text-3xl font-extrabold tabular-nums md:max-w-80 !py-2"
          />
        </div>
      </div>
      <p aria-live="polite" className="sum mt-14 md:mt-20 text-white break-words">
        {amount
          ? <>The buyer pays <span className={line}>{amount} SCAI.</span>{' '}<br />You get <span className={line}>{amount} SCAI.</span></>
          : 'A price is a number above 0.'}
      </p>
    </section>
  );
};

const Newest = () => {
  const { nfts } = useMarketNfts();
  const [nft] = nfts;

  return (
    <section className="relative overflow-clip bg-[radial-gradient(80rem_36rem_at_50%_40%,#1d5455,transparent)]">
      <div className="page pt-20 pb-28 md:py-36 grid md:grid-cols-2 items-center gap-14">
        {nft && <Showpiece nft={nft} />}
        <div className="min-w-0">
          <h2 className="display text-white">{nft ? 'Newest in the gallery' : 'Step into the gallery'}</h2>
          {nft && (
            <p className="mt-6 text-xl break-words line-clamp-4">
              {nft.name}, for <strong className="text-white whitespace-nowrap">{formatPrice(nft.price)} SCAI</strong>
            </p>
          )}
          <Link to="/explore" className="btn-main mt-8">Go to the gallery</Link>
        </div>
      </div>
    </section>
  );
};

const Home = () => (
  <>
    <Opening />
    <FirstHistory />
    <Price />
    <Newest />
  </>
);

export default Home;
