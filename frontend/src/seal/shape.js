// The seal of a token. Its edge has 64 teeth, one for each character of the transaction hash of the mint.
// All sizes are relative to the radius of the picture, which is 1.

export const TEETH = 64;
export const RING_INSIDE = 1.02;
export const RING_OUTSIDE = 1.3;
const SHORTEST = 0.035;
const LONGEST = 0.19;
/** The width and height that the shorter side of a box shows. */
export const VIEW = 3.51;
// The hall: the height of its floor, the angle of its camera and the colour of its darkness, which is that of the page.
export const FLOOR = -2.15;
export const HALL_ANGLE = 32;
export const GROUND = '#060b0d';
/** Where its fog begins and where nothing can be seen any more. */
export const FOG = [13, 27];
/** How much of a seal the fog leaves, from 0 to 1. */
export const clearAt = (far) => Math.min(1, Math.max(0, (FOG[1] - far) / (FOG[1] - FOG[0])));
/** A seal is struck, in milliseconds: the press hits, the first tooth comes out, all of them, everything is calm again. */
export const STRIKE = { hit: 260, teeth: 330, teethTime: 1250, end: 1900 };

/** The length of every tooth: "0" is the shortest, "f" the longest. Without a hash the edge is smooth. */
export function toothLengths(hash) {
  if (!/^0x[0-9a-f]{64}$/i.test(hash ?? '')) return null;
  return [...hash.slice(2)].map((digit) => SHORTEST + (LONGEST - SHORTEST) * parseInt(digit, 16) / 15);
}

/** The angle of the middle of a tooth, clockwise from the top. */
export const toothAngle = (index) => ((index + 0.5) / TEETH) * 2 * Math.PI;

/** In each ring of a fingerprint, one for each bit. */
export const SEGMENTS = 8;
// Sizes in the picture of token 1, which is 1200 pixels wide.
const [FIRST_RING, RING_STEP, RING_GAP, HALF] = [84, 23.6, 5.5, 600];

/**
 * The picture of token 1 as shapes. Each ring is one byte of the contract's address, from the inside out. The bits of
 * the byte say which segments are there, its value says how bright the ring is and how far it is turned.
 */
export function fingerprint(address) {
  const bytes = address.slice(2).match(/../g).map((pair) => parseInt(pair, 16));
  return bytes.flatMap((byte, ring) => Array.from({ length: SEGMENTS }, (_, segment) => {
    const inside = (FIRST_RING + ring * RING_STEP + RING_GAP) / HALF;
    const outside = (FIRST_RING + (ring + 1) * RING_STEP) / HALF;
    const gap = RING_GAP / 2 / HALF / outside;
    const start = (byte / 256 + segment / SEGMENTS) * 2 * Math.PI;
    return {
      inside,
      outside,
      from: start + gap,
      to: start + (2 * Math.PI) / SEGMENTS - gap,
      isOn: !!(byte & (128 >> segment)),
      brightness: byte / 255,
    };
  }));
}

/** The colour of a segment that is there, as [r, g, b]. */
export const enamel = (brightness) => [[47, 102], [143, 252], [136, 241]].map(([dark, bright]) => Math.round(dark + (bright - dark) * brightness));

const point = (radius, angle) => `${(Math.sin(angle) * radius).toFixed(4)} ${(-Math.cos(angle) * radius).toFixed(4)}`;

/** One segment of a ring as an SVG path. */
export function arcPath({ inside, outside, from, to }) {
  return `M${point(inside, from)}A${inside} ${inside} 0 0 1 ${point(inside, to)}L${point(outside, to)}A${outside} ${outside} 0 0 0 ${point(outside, from)}Z`;
}

/** The outline of the metal ring with its teeth as an SVG path. */
export function edgePath(hash) {
  const lengths = toothLengths(hash);
  if (!lengths) return `M${point(RING_OUTSIDE, 0)}A${RING_OUTSIDE} ${RING_OUTSIDE} 0 1 1 ${point(RING_OUTSIDE, Math.PI)}A${RING_OUTSIDE} ${RING_OUTSIDE} 0 1 1 ${point(RING_OUTSIDE, 0)}Z`;
  const half = (Math.PI / TEETH) * 0.68;
  const corners = lengths.flatMap((length, index) => {
    const angle = toothAngle(index);
    const top = RING_OUTSIDE + length;
    return [point(RING_OUTSIDE, angle - half), point(top, angle - half * 0.8), point(top, angle + half * 0.8), point(RING_OUTSIDE, angle + half)];
  });
  return `M${corners.join('L')}Z`;
}
