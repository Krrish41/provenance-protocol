// How the page goes on by itself between two places of a room, see useWalk.js. Places are whole numbers.

/** The pull of a spring, per ms. With 0.005, nine tenths of the way take about 0.8 seconds. */
const PULL = 0.005;
const FREE = 0.42; // so far around a place the page stays where the visitor leaves it

/**
 * The whole place to go on to from `place`, or null if the page stays there. Nearly half the way decides: then it is the next
 * one in the direction `way` (1, -1 or 0 if it is not known).
 */
export function aimOf(place, way) {
  const nearest = Math.round(place);
  if (Math.abs(place - nearest) < FREE) return null;
  if (!way) return nearest;
  return way > 0 ? Math.ceil(place) : Math.floor(place);
}

/** Place and speed after `passed` milliseconds, as if a spring without bounce pulled at it. It is the same at every frame rate. */
export function glided(place, speed, aim, passed, pull = PULL) {
  const off = place - aim;
  const push = speed + pull * off;
  const rest = Math.exp(-pull * passed);
  return { place: aim + (off + push * passed) * rest, speed: (speed - pull * push * passed) * rest };
}

const EDGE = 0.44; // just after FREE, so the page never rests on the way between two places
/**
 * What is seen at a place of the page. Around the whole places the room answers only a little, up to `near`, and the text stays.
 * The way to the next one is short. How long it takes does not depend on it: the room follows at its own pace (see layout.js).
 */
export function eased(place, near) {
  const from = Math.floor(place);
  const t = place - from;
  if (t <= EDGE) return from + (near * t) / EDGE;
  if (t >= 1 - EDGE) return from + 1 - (near * (1 - t)) / EDGE;
  const u = (t - EDGE) / (1 - 2 * EDGE);
  const slope = (near / EDGE) * (1 - 2 * EDGE);
  return from + near + u * u * (3 - 2 * u) * (1 - 2 * near) + slope * u * (1 - u) * (1 - 2 * u);
}

/** How much of a text can be seen so far `off` its place: whole up to `whole`, nothing from `gone` on. So nothing passes behind it. */
export const clearOf = (off, whole = 0.1, gone = 0.22) => Math.min(1, Math.max(0, (gone - Math.abs(off)) / (gone - whole)));

export const isThere = (place, speed, aim) => Math.abs(place - aim) < 0.0006 && Math.abs(speed) < 0.00001;
