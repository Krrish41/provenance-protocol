// Where the seals and the camera of the hall are. The page needs this as well as the scene, because the links that lie over
// the seals have to be in the same place, so there is no three.js here.
import { HALL_ANGLE } from './shape';

const HALF = Math.tan((HALL_ANGLE / 2) * (Math.PI / 180));
/** How far the camera goes along with the pointer, to the side and up. */
export const PARALLAX = { x: 0.55, y: 0.22 };
/** From the middle of a seal to the end of its longest tooth. */
export const RADIUS = 1.49;

const clamp = (value) => Math.min(1, Math.max(0, value));
const smooth = (value) => value * value * (3 - 2 * value);
const minus = (a, b) => a.map((value, i) => value - b[i]);
const dot = (a, b) => a.reduce((sum, value, i) => sum + value * b[i], 0);
const cross = ([a, b, c], [d, e, f]) => [b * f - c * e, c * d - a * f, a * e - b * d];
const unit = (a) => a.map((value) => value / Math.hypot(...a));

/**
 * Where the camera sees a seal: `left` and `top` of its middle from 0 to 1, its `radius` as a share of the height of the
 * picture, and how far away it is.
 */
export function project(view, { x, y, z, scale }, aspect) {
  const eye = [view.x, view.y, view.z];
  const forward = unit(minus([view.atX, view.atY, view.atZ], eye));
  const right = unit(cross(forward, [0, 1, 0]));
  const up = cross(right, forward);
  const way = minus([x, y, z], eye);
  const far = dot(way, forward);
  return {
    left: 0.5 + dot(way, right) / (far * HALF * aspect) / 2,
    top: 0.5 - dot(way, up) / (far * HALF) / 2,
    radius: (RADIUS * scale) / (far * HALF) / 2,
    far,
  };
}

/**
 * The way that brings a seal wholly into the picture and to the front, or null if it is there already. On a tall screen it
 * also stays above the text.
 */
export function pullInto(view, { x, y, z, scale }, aspect) {
  const { left, top, radius, far } = project(view, { x, y, z, scale }, aspect);
  const lowest = aspect > 1 ? 1 : 0.56;
  const isCut = Math.min(left * aspect, (1 - left) * aspect, top) < radius * 0.95 || top + radius * 0.95 > lowest;
  if (!isCut) return null;
  const size = RADIUS * scale;
  const pullZ = Math.max(0, 1.4 - z);
  const near = far - pullZ;
  const high = HALF * near;
  const wide = high * aspect;
  const middle = view.y + ((view.atY - view.y) * near) / (view.z - view.atZ);
  const within = (value, from, to) => (from > to ? (from + to) / 2 : Math.min(to, Math.max(from, value)));
  const newX = within(view.x + ((x - view.x) * near) / far, view.x - wide * 0.98 + size, view.x + wide * 0.98 - size);
  const newY = within(middle + ((y - middle) * near) / far, middle + high * (1 - 2 * lowest) + size, middle + high * 0.84 - size);
  return { pullX: newX - x, pullY: newY - y, pullZ: pullZ || 0.001 };
}

const mixed = (a, b, share) => Object.fromEntries(Object.keys(a).map((key) => [key, a[key] + (b[key] - a[key]) * share]));
const seal = (x, y, z, scale, turn = 0, tilt = 0.06, apart = 0) => ({ x, y, z, scale, turn, tilt, apart });

/* ---------- The gallery ---------- */

const STEP = 6.4; // from one piece to the next
/** How many pieces ahead and behind are in the room. */
export const AHEAD = 5;

/** A corridor. `numbers` are the numbers of the pieces in their order, and `place` is the position of the visitor in it. */
export const galleryLayout = (numbers) => (place, aspect) => {
  const isWide = aspect > 1;
  const sideOf = (index) => (index % 2 ? -1 : 1);
  const spread = isWide ? 2.5 : 1.15;
  const from = Math.floor(place);
  const middle = (sideOf(from) + (sideOf(from + 1) - sideOf(from)) * smooth(clamp(place - from))) * spread;
  const x = middle - (isWide ? 2.3 : 0);
  const z = -place * STEP + (isWide ? 9.6 + Math.max(0, 1.75 - aspect) * 5 : 12 + Math.max(0, 0.46 - aspect) * 12);
  const places = {};
  numbers.forEach((number, index) => {
    const distance = index - place;
    if (distance < -1.6 || distance > AHEAD + 1.6) return;
    const gone = Math.max(0, -distance); // a piece that the visitor has passed swings out of the way
    const side = sideOf(index);
    places[number] = seal(
      side * spread + (side * gone * gone * (isWide ? 3.5 : 2.4)) + side * Math.max(0, distance - 1) * 0.5,
      (isWide ? 0.1 : 0.78) + gone * 0.6,
      -index * STEP,
      isWide ? 1.3 : 0.9,
      (-0.3 * side - side * gone * 1.1) * clamp(0.5 + distance * 0.5 + gone),
    );
  });
  return { view: { x, y: isWide ? 0.35 : 0.5, z, atX: x, atY: 0.1, atZ: z - 10 }, places };
};

/* ---------- The start page ---------- */

/** The seal that visitors make from their own picture. Until its part it waits beside the room. */
export const OWN = 10;

// Of the first screen, from piece 1 to piece 9.
const WIDE_HOMES = [
  seal(2.5, 0.2, 0, 1.36, -0.34, 0.08),
  seal(-3.3, 1.6, -2.2, 0.86, 0.42),
  seal(5.7, 1.75, -1.4, 0.74, -0.5),
  seal(-1.35, 2.2, -4.4, 0.84, 0.3),
  seal(-7.2, 1.5, -5.6, 1, 0.5),
  seal(4.75, -1.3, 1.9, 0.5, -0.5),
  seal(0.3, 1.25, -9, 1, 0.2),
  seal(7.7, -0.4, -4.4, 1, -0.6),
  seal(0.85, -1.5, 2, 0.36, 0.35),
];
const TALL_HOMES = [
  seal(0.12, 0.95, 0, 0.84, -0.3, 0.08),
  seal(-1.5, 2.95, -2.4, 0.62, 0.4),
  seal(1.72, 2.55, -2.8, 0.66, -0.4),
  seal(0.2, 3.7, -6, 0.8, 0.1),
  seal(-2.3, 1.1, -4.5, 0.8, 0.5),
  seal(1.35, -0.72, 1.1, 0.36, -0.4),
  seal(-1.1, 5.1, -8, 0.9, 0.2),
  seal(2.7, 0.5, -5.2, 0.8, -0.5),
  seal(-1.3, -0.55, 0.4, 0.38, 0.4),
];
const HOME_VIEWS = {
  wide: { x: 0, y: 0.35, z: 10.5, atX: 0, atY: 0.1, atZ: 0 },
  tall: { x: 0, y: 0.5, z: 12.4, atX: 0, atY: 0.1, atZ: 0 },
};

// The parts that follow. `seal` is the piece that comes forward. It changes places with piece 1.
const WIDE_PARTS = [
  { id: OWN, at: seal(2.4, 0.1, 0.6, 1.3, -0.28, 0.06), view: { x: 0.5, y: 0.5, z: 10.2, atX: 0.1, atY: 0.1, atZ: 0 } },
  { id: 3, at: seal(3.5, -0.1, 2.2, 1.56, -0.6, 0.1), view: { x: -0.9, y: 0.2, z: 10, atX: 0.3, atY: 0.1, atZ: 0 } },
  { id: 9, at: seal(2.3, 0.1, 0.5, 1.12, -0.98, 0.2, 1), view: { x: 0.9, y: 0.9, z: 10.4, atX: 0, atY: 0, atZ: 0 } },
  { id: 4, at: seal(2.3, 0.1, 0.5, 1.3, -Math.PI + 0.34, 0.04), view: { x: -0.7, y: 0.3, z: 10.2, atX: 0, atY: 0.1, atZ: 0 } },
  { id: 6, at: seal(2.3, 0.1, 0.5, 1.28, -0.4, 0.08), view: { x: 0.4, y: 0.4, z: 10.2, atX: 0, atY: 0.1, atZ: 0 } },
];
const TALL_PARTS = WIDE_PARTS.map(({ id, at }, index) => ({
  id,
  at: { ...at, x: index === 1 ? 0.9 : 0, y: 1.5, z: 0, scale: [0.86, 1.15, 0.72, 0.86, 0.86][index], apart: at.apart * 0.75 },
  view: { ...HOME_VIEWS.tall, x: [0.3, -0.5, 0.5, -0.4, 0.2][index] },
}));
const AWAY = seal(9.5, 0.6, -3.5, 1, -0.6);

/** All seals and the camera while part `index` is on the screen. */
function homePart(index, isWide) {
  const homes = Object.fromEntries((isWide ? WIDE_HOMES : TALL_HOMES).map((place, i) => [i + 1, place]));
  homes[OWN] = AWAY;
  const view = isWide ? HOME_VIEWS.wide : HOME_VIEWS.tall;
  if (!index) return { view, places: homes };
  const part = (isWide ? WIDE_PARTS : TALL_PARTS)[index - 1];
  // The others step back, so that the one in front stands alone.
  const places = Object.fromEntries(Object.entries(homes).map(([id, place]) => [id, { ...place, z: place.z - 3, y: place.y + (isWide ? 0.25 : 0.4) }]));
  places[1] = places[part.id];
  places[part.id] = part.at;
  return { view: part.view, places };
}

/** The start page between two of its parts. Around the middle of each part everything stands still. */
export function homeLayout(place, aspect) {
  const isWide = aspect > 1;
  const from = Math.min(WIDE_PARTS.length, Math.floor(place));
  const [a, b] = [homePart(from, isWide), homePart(Math.min(WIDE_PARTS.length, from + 1), isWide)];
  const share = smooth(clamp((place - from - 0.18) / 0.64));
  // On a screen that is hardly wider than high, the camera steps back.
  const back = isWide ? Math.max(0, 1.75 - aspect) * 5 : Math.max(0, 0.46 - aspect) * 12;
  const view = mixed(a.view, b.view, share);
  return {
    view: { ...view, z: view.z + back },
    places: Object.fromEntries(Object.keys(a.places).map((id) => [id, mixed(a.places[id], b.places[id], share)])),
  };
}
