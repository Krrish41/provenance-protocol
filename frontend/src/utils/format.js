/** 0x1234...abcd, for places where a whole address or hash does not fit into one line. */
export const shorten = (value, start = 6, end = 4) => `${value.slice(0, start)}...${value.slice(-end)}`;

/** "10,000.5" for a price of "10000.5". Only to show it: a purchase needs the price without commas. */
export const formatPrice = (price) => {
  const [whole, ...rest] = price.split('.');
  return [whole.replace(/\B(?=(\d{3})+$)/g, ','), ...rest].join('.');
};

const day = new Intl.DateTimeFormat('en-GB', { day: 'numeric', month: 'long', year: 'numeric' });
const clock = new Intl.DateTimeFormat('en-GB', { hour: '2-digit', minute: '2-digit' });

const ago = new Intl.RelativeTimeFormat('en-GB');
const [MINUTE, HOUR, DAY] = [60_000, 3_600_000, 86_400_000];

/** "5 minutes ago", or the date if it is longer ago than a week. */
export function formatAgo(milliseconds, now) {
  const passed = Math.max(0, now - milliseconds);
  if (passed < MINUTE) return 'Just now';
  if (passed < HOUR) return ago.format(-Math.floor(passed / MINUTE), 'minute');
  if (passed < DAY) return ago.format(-Math.floor(passed / HOUR), 'hour');
  if (passed < 7 * DAY) return ago.format(-Math.floor(passed / DAY), 'day');
  return formatTime(milliseconds);
}

/** "31 December 2026, 21:34" in the time zone of the visitor. */
export const formatTime = (milliseconds) => `${day.format(milliseconds)}, ${clock.format(milliseconds)}`;
