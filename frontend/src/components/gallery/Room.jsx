import { useEffect, useLayoutEffect, useMemo, useRef, useState } from 'react';
import { Link } from 'react-router-dom';
import { ArrowLeft, ArrowRight } from 'lucide-react';
import UnderBar from '../layout/UnderBar';
import BuyButton from '../ui/BuyButton';
import { useReducedMotion } from '../../hooks/useReducedMotion';
import { useSeals } from '../../hooks/useSeals';
import Hall from '../../seal/Hall';
import { AHEAD, galleryLayout } from '../../seal/layout';
import { MARKETPLACE_ADDRESS } from '../../utils/contract';
import { formatPrice } from '../../utils/format';

const STEP = 0.7; // the way from one piece to the next, in heights of the screen
const placeOf = (room) => (window.scrollY - room.offsetTop) / (STEP * window.innerHeight);

/**
 * The gallery as a room. The place in it is the place of the page, so the wheel, a finger, the scroll bar and the space key
 * work by themselves. The mouse can also drag, and the arrow keys and two buttons go from piece to piece.
 */
const Room = ({ list, count, buyingId, onBuy, children }) => {
  const { nfts, hasNextPage, isFetchingNextPage, fetchNextPage } = list;
  const track = useRef(null);
  const hall = useRef(null);
  const [current, setCurrent] = useState(0);
  const isStill = useReducedMotion();
  const last = nfts.length - 1;
  const index = Math.min(current, last);
  const nft = nfts[index];

  // Only the pieces near the visitor are in the scene.
  const near = useMemo(() => nfts.slice(Math.max(0, index - 1), index + AHEAD + 1), [nfts, index]);
  const seals = useSeals(near);
  const pieces = useMemo(() => near.map(({ tokenId, name, price }, i) => ({
    id: tokenId,
    to: `/token/${tokenId}`,
    name,
    price: `${formatPrice(price)} SCAI`,
    back: `Token ${tokenId}\n${name.length > 34 ? `${name.slice(0, 32)}...` : name}\n${MARKETPLACE_ADDRESS}\nSCAI Mainnet`,
    size: 4096,
    ...seals[i],
  })), [near, seals]);
  const layout = useMemo(() => galleryLayout(nfts.map(({ tokenId }) => tokenId)), [nfts]);

  useLayoutEffect(() => {
    let frame = 0;
    const update = () => {
      frame = 0;
      const place = Math.min(last, Math.max(0, placeOf(track.current)));
      hall.current.go(isStill ? Math.round(place) : place);
      setCurrent(Math.round(place));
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
  }, [isStill, last, layout]);

  useEffect(() => {
    if (hasNextPage && !isFetchingNextPage && index > last - AHEAD) fetchNextPage();
  }, [hasNextPage, isFetchingNextPage, fetchNextPage, index, last]);

  // A second press while the page is still on its way counts from where it is going.
  const goal = useRef({ target: 0, until: 0 });
  const goBy = (steps) => {
    const now = performance.now();
    // Not `index`, which is one picture late during a drag.
    const from = now < goal.current.until ? goal.current.target : Math.round(placeOf(track.current));
    const target = Math.min(last, Math.max(0, from + steps));
    goal.current = { target, until: now + 600 };
    window.scrollTo({ top: track.current.offsetTop + target * STEP * window.innerHeight, behavior: isStill ? 'instant' : 'smooth' });
  };

  useEffect(() => {
    const press = (event) => {
      if (event.altKey || event.ctrlKey || event.metaKey || event.target.closest('input, textarea, select, [role=dialog]')) return;
      if (event.key === 'ArrowRight') goBy(1);
      if (event.key === 'ArrowLeft') goBy(-1);
    };
    window.addEventListener('keydown', press);
    return () => window.removeEventListener('keydown', press);
  });

  // Dragging the room with the mouse, also by a seal. Fingers scroll the page by themselves.
  const dragged = useRef(null);
  const drag = {
    onPointerDown(event) {
      const isFree = !event.button && event.pointerType === 'mouse' && !event.target.closest('button');
      dragged.current = isFree ? { from: event.clientX, last: event.clientX, hasMoved: false } : null;
    },
    onPointerMove(event) {
      const held = dragged.current;
      if (!held || !event.buttons || (!held.hasMoved && Math.abs(event.clientX - held.from) < 6)) return;
      if (!held.hasMoved) event.currentTarget.setPointerCapture(event.pointerId);
      window.scrollBy({ top: (held.last - event.clientX) * 1.4, behavior: 'instant' });
      Object.assign(held, { hasMoved: true, last: event.clientX });
    },
    onPointerUp() {
      if (!dragged.current?.hasMoved) return;
      goal.current.until = 0;
      goBy(0); // to the nearest piece
    },
    onClickCapture(event) {
      // The end of a drag is not a click on the seal below it.
      if (dragged.current?.hasMoved) event.preventDefault();
      dragged.current = null;
    },
  };

  const arrow = 'btn !w-12 !px-0 bg-deep/70';
  return (
    <section ref={track} aria-label="Gallery" className="relative -mt-18" style={{ height: `${100 + last * STEP * 100}lvh` }}>
      <UnderBar isWhole />
      <div {...drag} className="sticky top-0 h-lvh overflow-clip cursor-grab active:cursor-grabbing">
        <Hall ref={hall} pieces={pieces} layout={layout} hasTour={false} canSpin={false} className="absolute inset-0" />
        <div className="scrim absolute inset-0 pointer-events-none" />
        {/* The seals that the visitor has passed go by behind the title. */}
        <div className="absolute inset-0 pointer-events-none bg-[radial-gradient(38%_32%_at_12%_8%,rgb(6_11_13/0.86)_35%,transparent)]" />
        <div className="page absolute inset-x-0 top-0 h-svh pt-22 md:pt-26 pb-[5svh] flex flex-col justify-between pointer-events-none [&_:is(a,button)]:pointer-events-auto">
          <div className="flex flex-wrap items-center justify-between gap-4">
            <h1 className="text-2xl md:text-3xl font-extrabold text-white">Gallery</h1>
            {children}
          </div>
          <div className="max-w-[34rem]">
            <p className="text-lg tabular-nums">{index + 1} of {Math.max(count ?? 0, nfts.length)}</p>
            <h2 className="mt-1 text-2xl md:text-3xl font-extrabold text-white break-words">
              <Link to={`/token/${nft.tokenId}`} className="inline-block min-h-11 min-w-11 hover:text-lime transition-colors"><span className="line-clamp-2">{nft.name}</span></Link>
            </h2>
            <p className="mt-2 text-xl font-bold text-white break-words">{formatPrice(nft.price)} SCAI</p>
            <div className="mt-5 flex flex-wrap gap-3">
              <BuyButton nft={nft} isBuying={buyingId === nft.tokenId} onBuy={onBuy} className="min-w-40" />
              <button type="button" aria-label="Previous piece" disabled={index === 0} onClick={() => goBy(-1)} className={arrow}><ArrowLeft size={20} /></button>
              <button type="button" aria-label="Next piece" disabled={index === last} onClick={() => goBy(1)} className={arrow}><ArrowRight size={20} /></button>
            </div>
          </div>
        </div>
      </div>
    </section>
  );
};

export default Room;
