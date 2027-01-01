// No seal may go through another one, wherever the page is scrolled to. This needs no browser: layout.js says where the
// seals are, and the sizes are those of the model.
import { describe, expect, it } from 'vitest';
import { follow, galleryLayout, homeLayout, OWN, pullOf } from '../../src/seal/layout';

const SCREENS = { '1920 x 935': 1920 / 935, '1366 x 768': 1366 / 768, '1024 x 768': 1024 / 768, '768 x 1024': 768 / 1024, '390 x 844': 390 / 844, '360 x 740': 360 / 740 };
const STEPS = 200; // places from the first to the last part

// The layers of a seal: how far they stand apart, their radius, half their thickness. See model.js.
const LAYERS = [[-0.1, 1.49, 0.16], [0.62, 1, 0.05], [1.35, 1, 0.16], [-0.85, 1, 0.05]];
const ANGLES = Array.from({ length: 28 }, (_, i) => (i / 28) * 2 * Math.PI);

/** Moves a point of a seal into the room. Like the model: first around the y axis, then around the x axis. */
function outOf({ x, y, z, scale, turn, tilt }, [px, py, pz]) {
  const [c, s, e, f] = [Math.cos(turn), Math.sin(turn), Math.cos(tilt), Math.sin(tilt)];
  const [ax, az] = [px * c + pz * s, -px * s + pz * c];
  return [x + scale * ax, y + scale * (py * e - az * f), z + scale * (py * f + az * e)];
}
function into({ x, y, z, scale, turn, tilt }, [px, py, pz]) {
  const [c, s, e, f] = [Math.cos(turn), Math.sin(turn), Math.cos(tilt), Math.sin(tilt)];
  const [dx, dy, dz] = [(px - x) / scale, (py - y) / scale, (pz - z) / scale];
  const [ay, az] = [dy * e + dz * f, -dy * f + dz * e];
  return [dx * c - az * s, ay, dx * s + az * c];
}

/** Whether any point of seal `a` is inside seal `b`. */
function reaches(a, b) {
  const size = (seal) => seal.scale * (1.5 + seal.apart * 1.4);
  if (Math.hypot(a.x - b.x, a.y - b.y, a.z - b.z) > size(a) + size(b)) return false;
  return LAYERS.some(([far, radius, half]) => [-half, half].some((z) => [0.4, 0.75, 1].some((share) => ANGLES.some((angle) => {
    const [px, py, pz] = into(b, outOf(a, [Math.cos(angle) * radius * share, Math.sin(angle) * radius * share, far * a.apart + z]));
    return LAYERS.some(([bFar, bRadius, bHalf]) => Math.abs(pz - bFar * b.apart) < bHalf && Math.hypot(px, py) < bRadius);
  }))));
}

/** Every pair of seals that touches, for the pointer at the left, in the middle and at the right, while they sway. */
function touching(places) {
  const found = new Set();
  for (const look of [-1, 0, 1]) {
    for (const sway of [-0.2, 0, 0.2]) {
      const seals = Object.entries(places).map(([id, seal], i) => [id, { ...seal, turn: seal.turn + look * 0.3 + (i % 2 ? sway : -sway) }]);
      seals.forEach(([a, first], i) => seals.slice(i + 1).forEach(([b, second]) => {
        if (reaches(first, second) || reaches(second, first)) found.add(`${a} and ${b}`);
      }));
    }
  }
  return [...found];
}

describe('nothing goes through something else', { timeout: 60_000 }, () => {
  it('the check itself finds two seals in one another, and not two that only stand behind one another', () => {
    const seal = { x: 0, y: 0, z: 0, scale: 1, turn: 0, tilt: 0, apart: 0 };
    expect(touching({ 1: seal, 2: { ...seal, x: 1, turn: 1.2 } })).toEqual(['1 and 2']);
    expect(touching({ 1: seal, 2: { ...seal, x: 1, z: -2 } })).toEqual([]);
  });

  it.each(Object.entries(SCREENS))('on the start page at %s', (_, aspect) => {
    const found = {};
    for (let i = 0; i <= STEPS; i++) {
      const place = (i / STEPS) * 5;
      for (const pair of touching(homeLayout(place, aspect).places)) (found[pair] ??= []).push(place.toFixed(2));
    }
    expect(found).toEqual({});
  });

  it.each(Object.entries(SCREENS))('in the gallery at %s', (_, aspect) => {
    const layout = galleryLayout([9, 8, 7, 6, 5, 4, 3, 2, 1]);
    const found = {};
    for (let i = 0; i <= STEPS; i++) {
      const place = (i / STEPS) * 8;
      for (const pair of touching(layout(place, aspect).places)) (found[pair] ??= []).push(place.toFixed(2));
    }
    expect(found).toEqual({});
  });

  it('a place a little before the first part or after the last one is no problem', () => {
    for (const aspect of Object.values(SCREENS)) {
      expect(homeLayout(-0.01, aspect)).toEqual(homeLayout(0, aspect));
      expect(homeLayout(5.01, aspect)).toEqual(homeLayout(5, aspect));
    }
    expect(follow({ now: 0, speed: 0 }, 1, -0.3, pullOf()).now).toBe(0); // the first picture can have been begun before the order to go
  });

  it('the room takes as long on a slow computer, begins softly and takes its time', () => {
    const shown = (gap, until, numbers) => {
      let walk = { now: 0, speed: 0 };
      for (let time = 0; time < until; time += gap) walk = follow(walk, 1, gap, pullOf(numbers));
      return walk.now;
    };
    expect(shown(200, 800)).toBeCloseTo(shown(1000 / 360, 800), 1);
    expect(shown(10, 100)).toBeLessThan(0.06);
    expect(shown(10, 600)).toBeLessThan(0.65);
    expect(shown(10, 1800)).toBeGreaterThan(0.98);
  });

  it('the seal of the visitor is out of the picture until its part comes', () => {
    for (const aspect of Object.values(SCREENS)) expect(homeLayout(0, aspect).places[OWN].x).toBeGreaterThan(12);
  });
});
