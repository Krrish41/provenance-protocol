import { describe, expect, it } from 'vitest';
import { aimOf, clearOf, eased, glided, isBetween, isThere } from '../../src/utils/glide';

/** Glides until it is there, with one picture every `gap` milliseconds. */
function run(from, aim, gap, speed = 0) {
  let now = { place: from, speed };
  const places = [from];
  while (!isThere(now.place, now.speed, aim) && places.length < 5000) {
    now = glided(now.place, now.speed, aim, gap);
    places.push(now.place);
  }
  return { places, time: (places.length - 1) * gap };
}

describe('the glide between two places', () => {
  it('goes on in the direction of the visitor, also after a single step of the wheel', () => {
    expect([aimOf(1.1, 1), aimOf(1.9, 1), aimOf(1.9, -1), aimOf(1.1, -1)]).toEqual([2, 2, 1, 1]);
  });

  it('goes back after a nudge, and to the nearest place if there is no direction', () => {
    expect([aimOf(1.02, 1), aimOf(1.98, -1), aimOf(1.4, 0), aimOf(1.6, 0)]).toEqual([1, 2, 1, 2]);
    expect(aimOf(3, 1)).toBe(3);
  });

  it('arrives within two seconds, never goes back and never goes too far', () => {
    for (const [from, aim] of [[0.1, 1], [1.9, 1], [3.95, 4]]) {
      const { places, time } = run(from, aim, 1000 / 360);
      expect(time).toBeLessThan(2000);
      const way = Math.sign(aim - from);
      places.slice(1).forEach((place, i) => expect((place - places[i]) * way).toBeGreaterThanOrEqual(0));
    }
  });

  it('leaves less than a third of a screen without a text, and shows every text whole around its place', () => {
    const places = Array.from({ length: 1001 }, (_, i) => i / 1000);
    const opacity = places.map((place) => Math.max(clearOf(eased(place)), clearOf(eased(place) - 1)));
    expect(opacity.filter((value) => value === 0).length / 1000).toBeLessThan(0.33);
    places.forEach((place, i) => { if (Math.min(place, 1 - place) < 0.24) expect(opacity[i]).toBe(1); });
    places.forEach((place, i) => { if (opacity[i] === 0) expect(isBetween(place)).toBe(true); });
    expect([eased(0), eased(2), eased(2.5), eased(5)]).toEqual([0, 2, 2.5, 5]);
  });

  it('is at the same place after the same time on every screen', () => {
    const after = (gap) => run(0, 1, gap).places[Math.round(300 / gap)];
    expect(after(1000 / 360)).toBeCloseTo(after(50 / 3), 6);
  });
});
