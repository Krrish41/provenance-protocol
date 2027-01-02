import { useEffect, useMemo, useState } from 'react';
import { Link } from 'react-router-dom';
import { usePieces, useStories } from '../../hooks/useMarket';
import { useSeals } from '../../hooks/useSeals';
import SealFlat from '../../seal/SealFlat';
import { formatAgo, formatPrice, formatTime } from '../../utils/format';
import { latestOf } from '../../utils/history';
import { KNOWN_AT, KNOWN_PIECES } from '../../utils/pieces';

const AMOUNT = 6;
const SAYS = {
  minted: ({ price }) => (price ? `Minted, for sale at ${formatPrice(price)} SCAI` : 'Minted'),
  listed: ({ price }) => `Put up for sale at ${formatPrice(price)} SCAI`,
  sold: ({ price }) => `Sold for ${formatPrice(price)} SCAI`,
  unlisted: () => 'Taken off the market',
  sent: () => 'Sent to another wallet',
};

/** The time of this minute, so that "2 minutes ago" stays true. */
function useMinute() {
  const [now, setNow] = useState(Date.now);
  useEffect(() => {
    const timer = setInterval(() => setNow(Date.now()), 30_000);
    return () => clearInterval(timer);
  }, []);
  return now;
}

/** What has happened last on the marketplace, from the explorer. Without an answer, the last known state with its date. */
const Latest = () => {
  const { data: stories, isError, dataUpdatedAt } = useStories({ isLive: true });
  const now = useMinute();
  const events = useMemo(() => latestOf(stories ?? KNOWN_PIECES, AMOUNT), [stories]);
  const numbers = useMemo(() => events.map(({ tokenId }) => tokenId), [events]);
  const pieces = usePieces(numbers);
  const seals = useSeals(pieces);

  return (
    <section className="page pt-10 pb-24 md:py-36 grid lg:grid-cols-[1fr_1.25fr] gap-x-20 gap-y-12">
      <div className="lg:sticky lg:top-32 self-start">
        <h2 className="display text-white">Latest on the contract</h2>
        <p role="status" className="mt-6 text-lg max-w-md">
          {stories && `Read from the explorer of SCAI, ${formatTime(dataUpdatedAt)}. This list renews itself.`}
          {!stories && isError && `The explorer of SCAI does not answer at the moment. This was the state on ${formatTime(KNOWN_AT)}.`}
          {!stories && !isError && 'Asking the explorer of SCAI...'}
        </p>
        <Link to="/explore" className="btn-main mt-8">Go to the gallery</Link>
      </div>
      <ol className="min-w-0 border-t border-line">
        {events.map((event, index) => (
          <li key={`${event.hash}${event.kind}${event.tokenId}`} className="border-b border-line">
            <Link to={`/token/${event.tokenId}`} className="group flex items-center gap-4 sm:gap-6 py-4">
              <SealFlat {...seals[index]} hasLetters={false} className="shrink-0 w-20 h-20 sm:w-24 sm:h-24 transition-transform duration-500 ease-out group-hover:rotate-45" />
              <span className="min-w-0 flex-1">
                <span className="block text-lg sm:text-xl font-bold text-white break-words line-clamp-2 group-hover:text-lime transition-colors">{pieces[index].name}</span>
                <span className="block text-base sm:text-lg break-words">{SAYS[event.kind](event)}</span>
                <time dateTime={new Date(event.time).toISOString()} title={formatTime(event.time)} className="block text-base text-mist">{formatAgo(event.time, now)}</time>
              </span>
            </Link>
          </li>
        ))}
      </ol>
    </section>
  );
};

export default Latest;
