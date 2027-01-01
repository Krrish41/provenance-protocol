import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { Link } from 'react-router-dom';
import { ArrowLeft, ArrowRight } from 'lucide-react';
import UnderBar from '../layout/UnderBar';
import BuyButton from '../ui/BuyButton';
import { useReducedMotion } from '../../hooks/useReducedMotion';
import { useSeals } from '../../hooks/useSeals';
import { useArrowKeys, useWalk } from '../../hooks/useWalk';
import Hall from '../../seal/Hall';
import { MARKETPLACE_ADDRESS } from '../../utils/contract';
import { formatPrice } from '../../utils/format';
import { clearOf } from '../../utils/glide';

const STEP = 0.7; // the way from one piece to the next, in heights of the screen
const NEAR = 8; // pieces before and after the present one. About six can be seen, see layout.js.

/**
 * The gallery as a room. The place in it is the place of the page, so the wheel, a finger, the scroll bar and the space key
 * work by themselves. The mouse can also drag, and the arrow keys and two buttons go from piece to piece. See useWalk.js.
 */
const Room = ({ list, count, buyingId, onBuy, children }) => {
  const { nfts, hasNextPage, isFetchingNextPage, fetchNextPage } = list;
  const track = useRef(null);
  const hall = useRef(null);
  const text = useRef(null);
  const [current, setCurrent] = useState(0);
  const isStill = useReducedMotion();
  const last = nfts.length - 1;
  const index = Math.min(current, last);
  const nft = nfts[index];

  // The pieces near the visitor are in the scene, and a few more than can be seen, so that each one is ready in time.
  const [start, end] = [Math.max(0, index - NEAR), index + NEAR + 1];
  const near = useMemo(() => nfts.slice(start, end), [nfts, start, end]);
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
  const numbers = useMemo(() => nfts.map(({ tokenId }) => tokenId), [nfts]);

  const walk = useWalk(track, { step: STEP, last, isStill, onPlace: (place, isAtOnce) => hall.current.go(place, isAtOnce) });
  const showText = useCallback((place) => {
    const nearest = Math.round(place);
    setCurrent(nearest);
    text.current.style.opacity = clearOf(place - nearest);
  }, []);
  useArrowKeys((steps) => walk.current.by(steps));

  useEffect(() => {
    if (hasNextPage && !isFetchingNextPage && index > last - NEAR) fetchNextPage();
  }, [hasNextPage, isFetchingNextPage, fetchNextPage, index, last]);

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
      if (dragged.current?.hasMoved) walk.current.toNearest();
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
        <Hall ref={hall} pieces={pieces} numbers={numbers} onPlace={showText} hasTour={false} canSpin={false} className="absolute inset-0" />
        <div className="scrim absolute inset-0 pointer-events-none" />
        {/* The seals that the visitor has passed go by behind the title. */}
        <div className="absolute inset-0 pointer-events-none bg-[radial-gradient(38%_32%_at_12%_8%,rgb(6_11_13/0.86)_35%,transparent)]" />
        <div className="page absolute inset-x-0 top-0 h-svh pt-22 md:pt-26 pb-[5svh] flex flex-col justify-between pointer-events-none [&_:is(a,button)]:pointer-events-auto">
          <div className="flex flex-wrap items-center justify-between gap-4">
            <h1 className="text-2xl md:text-3xl font-extrabold text-white">Gallery</h1>
            {children}
          </div>
          <div className="max-w-[34rem]">
            <div ref={text}>
              <p className="text-lg tabular-nums">{index + 1} of {Math.max(count ?? 0, nfts.length)}</p>
              <h2 className="mt-1 text-2xl md:text-3xl font-extrabold text-white break-words">
                <Link to={`/token/${nft.tokenId}`} className="inline-block min-h-11 min-w-11 hover:text-lime transition-colors"><span className="line-clamp-2">{nft.name}</span></Link>
              </h2>
              <p className="mt-2 text-xl font-bold text-white break-words">{formatPrice(nft.price)} SCAI</p>
            </div>
            <div className="mt-5 flex flex-wrap gap-3">
              <BuyButton nft={nft} isBuying={buyingId === nft.tokenId} onBuy={onBuy} className="min-w-40" />
              <button type="button" aria-label="Previous piece" disabled={index === 0} onClick={() => walk.current.by(-1)} className={arrow}><ArrowLeft size={20} /></button>
              <button type="button" aria-label="Next piece" disabled={index === last} onClick={() => walk.current.by(1)} className={arrow}><ArrowRight size={20} /></button>
            </div>
          </div>
        </div>
      </div>
    </section>
  );
};

export default Room;
