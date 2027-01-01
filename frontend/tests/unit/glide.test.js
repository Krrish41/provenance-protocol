import { describe, expect, it } from 'vitest';
import { aimOf, clearOf, eased, glided, isThere } from '../../src/utils/glide';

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
  it('leaves the page where it is as long as the visitor has gone less than nearly half the way', () => {
    for (const [place, way] of [[1, 1], [1.1, 1], [1.4, 1], [1.4, 0], [1.6, -1], [1.9, -1], [1.9, 1]]) expect(aimOf(place, way)).toBeNull();
  });

  it('goes on from nearly half the way, in the direction of the visitor', () => {
    expect([aimOf(1.43, 1), aimOf(1.57, 1), aimOf(1.57, -1), aimOf(1.43, -1)]).toEqual([2, 2, 1, 1]);
    expect([aimOf(1.43, 0), aimOf(1.57, 0)]).toEqual([1, 2]);
  });

  it('arrives within three seconds, never goes back and never goes too far', () => {
    for (const [from, aim] of [[0.43, 1], [1.57, 1], [3.95, 4]]) {
      const { places, time } = run(from, aim, 1000 / 360);
      expect(time).toBeLessThan(3000);
      const way = Math.sign(aim - from);
      places.slice(1).forEach((place, i) => expect((place - places[i]) * way).toBeGreaterThanOrEqual(0));
    }
  });

  it('a text is whole wherever the page can rest, and the room answers to every bit of scrolling', () => {
    for (const [near, whole, gone] of [[0.1, 0.1, 0.22], [0.16, 0.17, 0.3]]) {
      const places = Array.from({ length: 1001 }, (_, i) => i / 1000);
      for (const place of places) {
        if (aimOf(place, 1) === null) expect(clearOf(eased(place, near) - Math.round(place), whole + 1e-9, gone), `${place}`).toBe(1);
      }
      places.slice(1).forEach((place, i) => expect(eased(place, near)).toBeGreaterThan(eased(places[i], near)));
      expect([eased(0, near), eased(2, near), eased(5, near)]).toEqual([0, 2, 5]);
      expect(eased(2.5, near)).toBeCloseTo(2.5);
    }
  });

  it('is at the same place after the same time on every screen', () => {
    const after = (gap) => run(0, 1, gap).places[Math.round(300 / gap)];
    expect(after(1000 / 360)).toBeCloseTo(after(50 / 3), 6);
  });
});
