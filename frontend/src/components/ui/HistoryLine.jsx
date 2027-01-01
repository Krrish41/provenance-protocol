import { useEffect, useRef } from 'react';
import { getAddress } from 'viem';
import { useReducedMotion } from '../../hooks/useReducedMotion';
import { EXPLORER_URL } from '../../utils/chain';
import { formatPrice, formatTime, shorten } from '../../utils/format';

const STEP = 168; // the height of one event
const [WIDTH, LEFT, RIGHT] = [120, 14, 106]; // of the line, which swings from side to side

const TITLES = {
  minted: () => 'Minted',
  listed: ({ price }) => `Put up for sale at ${formatPrice(price)}\u00a0SCAI`,
  sold: ({ price }) => `Sold for ${formatPrice(price)}\u00a0SCAI`,
  unlisted: () => 'Taken off the market',
  sent: () => 'Sent to another wallet',
};
const WHO = { minted: 'by', listed: 'by', sold: 'to', unlisted: 'by', sent: 'to' };

const sideOf = (index) => (index % 2 ? RIGHT : LEFT);
const linePath = (count) => Array.from({ length: count }, (_, index) => {
  const [x, y] = [sideOf(index), index * STEP + 22];
  if (index === 0) return `M${x} ${y}`;
  const from = y - STEP;
  return `C${sideOf(index - 1)} ${from + STEP * 0.62} ${x} ${y - STEP * 0.62} ${x} ${y}`;
}).join('');

/** What has happened to a piece, as one line from the mint to the present owner. The line grows with the scrolling. */
const HistoryLine = ({ events, owner, isListed, price }) => {
  const box = useRef(null);
  const line = useRef(null);
  const isStill = useReducedMotion();
  const entries = [
    ...events.map((event) => ({ ...event, title: TITLES[event.kind](event), who: `${WHO[event.kind]} ${shorten(getAddress(event.who))}` })),
    { isNow: true, title: isListed ? `For sale now at ${formatPrice(price)}\u00a0SCAI` : 'Not for sale now', who: `owned by ${shorten(getAddress(owner))}` },
  ];
  const height = (entries.length - 1) * STEP + 44;

  useEffect(() => {
    if (isStill) return;
    const element = line.current;
    let frame = 0;
    const draw = () => {
      frame = 0;
      if (!box.current) return; // the page has just been left
      const { top, height: full } = box.current.getBoundingClientRect();
      // Its end is always a little below the middle of the screen.
      const share = Math.min(1, Math.max(0, (window.innerHeight * 0.72 - top) / full));
      const isAtEnd = window.innerHeight + window.scrollY >= document.documentElement.scrollHeight - 4;
      element.style.clipPath = `inset(0 0 ${isAtEnd ? 0 : (1 - share) * 100}% 0)`;
    };
    const ask = () => { frame ||= requestAnimationFrame(draw); };
    draw();
    window.addEventListener('scroll', ask, { passive: true });
    window.addEventListener('resize', ask);
    return () => {
      cancelAnimationFrame(frame);
      window.removeEventListener('scroll', ask);
      window.removeEventListener('resize', ask);
      element.style.clipPath = '';
    };
  }, [isStill, height]);

  return (
    <div ref={box} className="relative min-w-0">
      {/* In the colour of the picture, with some white in it, so that dark colours are seen as well. */}
      <svg width={WIDTH} height={height} className="absolute left-0 top-0 text-[color-mix(in_srgb,var(--light)_75%,white)]" aria-hidden="true">
        <path d={linePath(entries.length)} fill="none" stroke="currentColor" strokeOpacity="0.22" strokeWidth="2" />
        {entries.map(({ isNow }, index) => (
          <circle key={index} cx={sideOf(index)} cy={index * STEP + 22} r={isNow ? 12 : 8} fill="currentColor" />
        ))}
      </svg>
      <svg ref={line} width={WIDTH} height={height} className="absolute left-0 top-0 text-[color-mix(in_srgb,var(--light)_75%,white)]" aria-hidden="true">
        <path d={linePath(entries.length)} fill="none" stroke="currentColor" strokeWidth="6" strokeLinecap="round" />
      </svg>
      <ol>
        {entries.map(({ title, who, time, hash, isNow }, index) => (
          <li key={index} style={{ minHeight: index < entries.length - 1 ? STEP : 0 }} className="pl-[148px] sm:pl-[172px]">
            <p className="text-lg sm:text-xl font-bold text-white leading-snug pt-1.5 break-words">{title}</p>
            <p className="font-mono text-base sm:text-lg mt-1">{who}</p>
            {!isNow && (
              <p className="text-base">
                {formatTime(time)}{' '}
                <a href={`${EXPLORER_URL}/tx/${hash}`} target="_blank" rel="noopener noreferrer" className="inline-flex items-center min-h-11 text-lime underline underline-offset-4 whitespace-nowrap">
                  See the transaction
                </a>
              </p>
            )}
          </li>
        ))}
      </ol>
    </div>
  );
};

export default HistoryLine;
