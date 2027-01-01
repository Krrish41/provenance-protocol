import { describe, expect, it } from 'vitest';
import { mainColors, namesFor } from '../../src/utils/suggestNames';

const picture = (...parts) => parts.flatMap(([count, ...color]) => Array.from({ length: count }, () => [...color, 255]).flat());

describe('names from the colours of a picture', () => {
  it.each([
    ['red', [200, 30, 30]], ['orange', [230, 130, 30]], ['yellow', [230, 215, 40]], ['green', [40, 150, 60]], ['teal', [40, 190, 180]],
    ['blue', [40, 80, 200]], ['violet', [120, 40, 200]], ['pink', [230, 60, 160]], ['dark', [12, 14, 20]], ['light', [245, 245, 240]], ['grey', [130, 130, 128]],
  ])('recognizes %s', (name, color) => {
    expect(mainColors(picture([10, ...color]))).toEqual([name]);
  });

  it('prefers a real colour to a dark background, and takes two at most', () => {
    expect(mainColors(picture([60, 10, 10, 12], [30, 40, 80, 200], [5, 200, 30, 30]))).toEqual(['blue', 'dark']);
  });

  it('takes clear parts as light', () => {
    expect(mainColors([0, 0, 0, 0])).toEqual(['light']);
  });

  it('gives different names, also for every starting point', () => {
    for (const start of [0, 3, 17165, 4_194_304]) {
      const names = namesFor(['blue', 'dark'], start);
      expect(names).toHaveLength(12);
      expect(new Set(names).size).toBe(12);
    }
    expect(namesFor(['blue'], 1)[0]).not.toBe(namesFor(['blue'], 2)[0]);
  });
});
