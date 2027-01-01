// How the page goes on by itself between two places of a room, see useWalk.js. Places are whole numbers.

const PULL = 0.0058; // per ms. Nine tenths of the way take about 0.7 seconds.
const NUDGE = 0.04; // so little is not meant as a step

/** The whole place to go to from `place`: the next one in the direction `way` (1, -1 or 0 if it is not known). */
export function aimOf(place, way) {
  const nearest = Math.round(place);
  if (!way || Math.abs(place - nearest) < NUDGE) return nearest;
  return way > 0 ? Math.ceil(place) : Math.floor(place);
}

/** Place and speed after `passed` milliseconds, as if a spring without bounce pulled at it. It is the same at every frame rate. */
export function glided(place, speed, aim, passed) {
  const off = place - aim;
  const push = speed + PULL * off;
  const rest = Math.exp(-PULL * passed);
  return { place: aim + (off + push * passed) * rest, speed: (speed - PULL * push * passed) * rest };
}

/**
 * What is seen at a place of the page. Around the whole places the page can move without much of a change, and the stretch
 * between two of them is short.
 */
export function eased(place) {
  const from = Math.floor(place);
  const t = place - from;
  return from + t ** 3 * (t * (6 * t - 15) + 10);
}

/** Whether `place` is on the stretch between two whole places where no text can be seen. */
export const isBetween = (place) => Math.abs(place - Math.round(place)) > 0.33;

const [WHOLE, GONE] = [0.1, 0.22];
/** How much of a text can be seen so far `off` its place. It is there only while its seal stands still, so nothing passes behind it. */
export const clearOf = (off) => Math.min(1, Math.max(0, (GONE - Math.abs(off)) / (GONE - WHOLE)));

export const isThere= (place, speed, aim) => Math.abs(place - aim) < 0.0006 && Math.abs(speed) < 0.00001;
