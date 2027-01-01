// Where the seals and the camera of the hall are. The page needs this as well as the scene, because the links that lie over
// the seals have to be in the same place, so there is no three.js here.
import { glided } from '../utils/glide';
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

/** Whether most of a seal can be seen. On a tall screen the text begins in the middle, so its seals are those above it. */
export function isInPicture(view, spot, aspect) {
  const { left, top, radius } = project(view, spot, aspect);
  return Math.min(left * aspect, (1 - left) * aspect, top, 1 - top) > radius * 0.45 && (aspect > 1 || top < 0.47);
}

const mixed = (a, b, share) => Object.fromEntries(Object.keys(a).map((key) => [key, a[key] + (b[key] - a[key]) * share]));
const seal = (x, y, z, scale, turn = 0, tilt = 0.06, apart = 0) => ({ x, y, z, scale, turn, tilt, apart });

/* ---------- The gallery ---------- */

const STEP = 6.4; // from one piece to the next
const AHEAD = 5; // pieces that can be seen before the fog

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
  seal(0.3, 1.25, -9, 1, 0.2),
  seal(-7.2, 1.5, -5.6, 1, 0.5),
  seal(4.75, -1.3, 1.9, 0.5, -0.5),
  seal(-1.35, 2.2, -4.4, 0.84, 0.3),
  seal(7.7, -0.4, -4.4, 1, -0.6),
  seal(1.05, -1.55, 2, 0.36, 0.35),
];
const TALL_HOMES = [
  seal(0.12, 1.4, 0, 0.8, -0.3, 0.08),
  seal(-1.5, 2.95, -2.4, 0.62, 0.4),
  seal(1.72, 2.55, -2.8, 0.66, -0.4),
  seal(-1.1, 5.1, -8, 0.9, 0.2),
  seal(-2.3, 1.1, -4.5, 0.8, 0.5),
  seal(1.28, 0.14, 1.5, 0.3, -0.4),
  seal(0.2, 3.7, -6, 0.8, 0.1),
  seal(2.7, 0.5, -5.2, 0.8, -0.5),
  seal(-1.2, 0.62, 1.5, 0.3, 0.4),
];
// How far some of them also go aside for the parts that follow, where a text needs their place.
const WIDE_ASIDE = { 2: { y: 0.36 }, 4: { x: 0.8, y: 0.5 }, 9: { x: 0.12, y: -0.06 } };
const TALL_ASIDE = { 6: { x: 0.35, y: -0.3 }, 9: { x: -0.3, y: -0.3 } };
const HOME_VIEWS = {
  wide: { x: 0, y: 0.35, z: 10.5, atX: 0, atY: 0.1, atZ: 0 },
  tall: { x: 0, y: 0.5, z: 12.4, atX: 0, atY: 0.1, atZ: 0 },
};

// The parts that follow. `id` is the piece that comes to the front. From its home it goes over the places in `way`, so that
// it passes around the others, and it goes back the same way. layout.test.js checks that no seal goes through another one.
const WIDE_PARTS = [
  { id: 1, at: WIDE_HOMES[0], way: [seal(6.4, 2, -11, 0.95), seal(1.9, 1, -6, 1.1, -0.1)], view: HOME_VIEWS.wide },
  { id: OWN, at: seal(2.4, 0.1, 0.6, 1.3, -0.28, 0.06), way: [seal(8, 0.4, 1.6, 1.2, -0.5)], view: { x: 0.5, y: 0.5, z: 10.2, atX: 0.1, atY: 0.1, atZ: 0 } },
  { id: 3, at: seal(3.5, -0.1, 2.2, 1.56, -0.6, 0.1), way: [seal(6, 1.6, 0.4, 1, -0.5)], view: { x: -0.9, y: 0.2, z: 10, atX: 0.3, atY: 0.1, atZ: 0 } },
  { id: 9, at: seal(2.3, 0.1, 0.5, 1.12, -0.98, 0.2, 1), way: [], view: { x: 0.9, y: 0.9, z: 10.4, atX: 0, atY: 0, atZ: 0 } },
  { id: 7, at: seal(2.3, 0.1, 0.5, 1.3, -Math.PI + 0.34, 0.04), way: [seal(-0.3, 2.5, -6.4, 0.9, 0), seal(1.5, 1.7, -2, 1.1, -1.2)], view: { x: -0.7, y: 0.3, z: 10.2, atX: 0, atY: 0.1, atZ: 0 } },
  { id: 6, at: seal(2.3, 0.1, 0.5, 1.28, -0.4, 0.08), way: [], view: { x: 0.4, y: 0.4, z: 10.2, atX: 0, atY: 0.1, atZ: 0 } },
];
const tallWays = {
  1: [seal(0.6, 1.3, -12.5, 0.72), seal(0.2, 0.75, -5, 0.72, -0.1)],
  [OWN]: [seal(4, 1.3, 0.8, 0.8, -0.5)],
  3: [seal(1.9, 2.4, -1.5, 0.8, -0.4)],
  7: [seal(0.2, 1.4, -10.5, 0.7, 0), seal(0.1, 0.95, -5, 0.7, -0.9)],
};
const TALL_PARTS = WIDE_PARTS.map(({ id, at }, index) => ({
  id,
  at: index ? { ...at, x: index === 2 ? 0.9 : 0, y: 1.5, z: 0, scale: [0, 0.86, 1.15, 0.72, 0.86, 0.86][index], apart: at.apart * 0.75 } : TALL_HOMES[0],
  way: tallWays[id] ?? [],
  view: { ...HOME_VIEWS.tall, x: [0, 0.3, -0.5, 0.5, -0.4, 0.2][index] },
}));
// Where piece 1 stands when it is not in front, and the seal of the visitor, which is out of the picture.
const BEHIND = { wide: seal(8.8, 2.6, -11, 0.9, -0.4), tall: seal(2.3, 4.9, -12, 0.85, -0.3) };
const OUTSIDE = seal(16, 0.6, -1, 1, -0.6);

/** A place on the way through some places, `share` from 0 to 1. The curve goes through all of them. */
function along(places, share) {
  const at = share * (places.length - 1);
  const i = Math.min(places.length - 2, Math.floor(at));
  const t = at - i;
  const [b, c] = [places[i], places[i + 1]];
  const [a, d] = [places[i - 1] ?? b, places[i + 2] ?? c];
  return Object.fromEntries(Object.keys(b).map((key) => [key, 0.5 * (
    2 * b[key] + (c[key] - a[key]) * t + (2 * a[key] - 5 * b[key] + 4 * c[key] - d[key]) * t ** 2 + (3 * b[key] - a[key] - 3 * c[key] + d[key]) * t ** 3
  )]));
}

const ANSWER = 1.9; // how far the seal in front turns while somebody scrolls around its place

/**
 * The start page between two of its parts. Around the middle of each part, only the seal in front turns a little with the
 * page. In between, first the one seal goes home and then the next one comes.
 */
export function homeLayout(place, aspect) {
  const isWide = aspect > 1;
  const parts = isWide ? WIDE_PARTS : TALL_PARTS;
  const from = Math.max(0, Math.min(parts.length - 2, Math.floor(place)));
  const share = clamp((place - from - 0.1) / 0.8);
  // From the first part on, the others stand farther back, so that the one in front is alone.
  const back = from ? 1 : smooth(share);
  const places = Object.fromEntries((isWide ? WIDE_HOMES : TALL_HOMES).map((home, i) => {
    const { x = 0, y = 0 } = (isWide ? WIDE_ASIDE : TALL_ASIDE)[i + 1] ?? {};
    return [i + 1, { ...home, x: home.x + x * back, y: home.y + ((isWide ? 0.25 : 0.4) + y) * back, z: home.z - 3 * back }];
  }));
  places[1] = isWide ? BEHIND.wide : BEHIND.tall;
  places[OWN] = OUTSIDE;
  const within = place - from;
  for (const [{ id, at, way }, front, off] of [
    [parts[from], 1 - clamp(share / 0.62), Math.max(0, Math.min(0.1, within))],
    [parts[from + 1], clamp((share - 0.38) / 0.62), Math.min(0, Math.max(-0.1, within - 1))],
  ]) places[id] = along([places[id], ...way, { ...at, turn: at.turn + off * ANSWER }], smooth(front));
  // On a screen that is hardly wider than high, the camera steps back.
  const away = isWide ? Math.max(0, 1.75 - aspect) * 5 : Math.max(0, 0.46 - aspect) * 12;
  const view = mixed(parts[from].view, parts[from + 1].view, smooth(share));
  return { view: { ...view, z: view.z + away }, places };
}

/** The gallery of these pieces, or without numbers the start page. Both the page and the worker of the scene ask here. */
export const layoutOf = (numbers) => (numbers ? galleryLayout(numbers) : homeLayout);

/** How strongly the next place pulls, per ms. The start page shows more on its way, so it takes its time. */
export const pullOf = (numbers) => (numbers ? 0.005 : 0.0035);

/**
 * Where somebody is after `passed` milliseconds on the way to `goal`: { now, speed }. It begins and ends softly, however fast the
 * page is scrolled. The page and the scene do the same steps. A long picture takes its whole time, or a slow computer would
 * show everything in slow motion.
 */
export function follow({ now, speed }, goal, passed, pull) {
  if (Math.abs(goal - now) < 0.0003 && Math.abs(speed) < 0.000003) return { now: goal, speed: 0 };
  const next = glided(now, speed, goal, Math.min(250, Math.max(0, passed)), pull); // the time of a picture can lie before the order
  return { now: next.place, speed: next.speed };
}
