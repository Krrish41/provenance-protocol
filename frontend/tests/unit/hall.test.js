import { createHash } from 'node:crypto';
import { describe, expect, it } from 'vitest';
import { galleryLayout, homeLayout, isInPicture, OWN, project } from '../../src/seal/layout';
import { lightOf } from '../../src/seal/light';
import { clearAt } from '../../src/seal/shape';
import { formatAgo } from '../../src/utils/format';
import { latestOf } from '../../src/utils/history';
import { carryPicture, hashOf, takeCarriedPicture } from '../../src/utils/ownPicture';
import { KNOWN_PIECES, priceOf } from '../../src/utils/pieces';

const SCREENS = { wide: 1920 / 935, tablet: 768 / 1024, phone: 390 / 844, small: 360 / 740 };
const pixels = (...colours) => colours.flatMap(([r, g, b, times = 1]) => Array.from({ length: times }, () => [r, g, b, 255]).flat());

describe('the places in the hall', () => {
  it('a seal straight ahead is in the middle of the picture, and a farther one is smaller', () => {
    const view = { x: 0, y: 0, z: 10, atX: 0, atY: 0, atZ: 0 };
    const near = project(view, { x: 0, y: 0, z: 0, scale: 1 }, 2);
    expect([near.left, near.top, near.far]).toEqual([0.5, 0.5, 10]);
    expect(project(view, { x: 0, y: 0, z: -10, scale: 1 }, 2).radius).toBeCloseTo(near.radius / 2);
    expect(project(view, { x: 1, y: 1, z: 0, scale: 1 }, 2).left).toBeGreaterThan(0.5);
    expect(project(view, { x: 1, y: 1, z: 0, scale: 1 }, 2).top).toBeLessThan(0.5);
  });

  it.each(Object.entries(SCREENS))('the gallery shows the present piece whole, on a %s screen', (_, aspect) => {
    const layout = galleryLayout([9, 8, 7, 6, 5, 4, 3, 2, 1]);
    for (const [place, id] of [[0, 9], [1, 8], [4, 5], [8, 1]]) {
      const { view, places } = layout(place, aspect);
      const { left, top, radius } = project(view, places[id], aspect);
      expect(left * aspect - radius, `left of ${id}`).toBeGreaterThan(-0.01);
      expect((1 - left) * aspect - radius, `right of ${id}`).toBeGreaterThan(-0.01);
      expect(top - radius, `top of ${id}`).toBeGreaterThan(0);
      expect(top + radius, `bottom of ${id}`).toBeLessThan(1);
    }
  });

  it('the gallery holds only the pieces near the visitor', () => {
    const { places } = galleryLayout(Array.from({ length: 100 }, (_, i) => i + 1))(50, 2);
    expect(Object.keys(places).length).toBeLessThan(10);
    expect(places[51]).toBeDefined(); // the piece at place 50
  });

  it.each(Object.entries(SCREENS))('on the start page several seals can be seen well enough to light up, on a %s screen', (_, aspect) => {
    const { view, places } = homeLayout(0, aspect);
    const seen = KNOWN_PIECES.map(({ tokenId }) => tokenId).filter((id) => isInPicture(view, places[id], aspect));
    expect(seen).toContain(KNOWN_PIECES[0].tokenId); // it is the first to light up
    expect(seen.length).toBeGreaterThan(3);
    expect(isInPicture(view, places[OWN], aspect)).toBe(false);
  });

  it('the fog hides what is far away and nothing that is near', () => {
    expect([0, 13, 20, 27, 90].map(clearAt)).toEqual([1, 1, 0.5, 0, 0]);
  });

  it('the first drawing of every known piece has its colour already', () => {
    for (const { tokenId, light } of KNOWN_PIECES) {
      expect(light, `piece ${tokenId}`).toHaveLength(3);
      expect(Math.max(...light), `piece ${tokenId}`).toBeGreaterThan(0.9);
    }
  });

  it('the part with the picture of the visitor shows their seal in front of all others', () => {
    for (const aspect of Object.values(SCREENS)) {
      const { view, places } = homeLayout(1, aspect);
      const sizes = Object.entries(places).map(([id, spot]) => [Number(id), project(view, spot, aspect).radius]);
      expect(sizes.sort((a, b) => b[1] - a[1])[0][0]).toBe(OWN);
    }
  });
});

describe('the light of a picture', () => {
  it('is its strongest colour, also when most of it is dark', () => {
    const [r, g, b] = lightOf(pixels([12, 12, 16, 900], [230, 40, 30, 60]));
    expect(r).toBe(1);
    expect(Math.max(g, b)).toBeLessThan(0.3);
  });

  it('is moonlight for a picture without colour', () => {
    const grey = lightOf(pixels([20, 20, 20, 50], [200, 200, 200, 50]));
    expect(lightOf(pixels([0, 0, 0, 100]))).toEqual(grey);
    expect(Math.min(...grey)).toBeGreaterThan(0.7);
  });
});

describe('a picture that a visitor tries out', () => {
  it('has its SHA-256 as the edge', async () => {
    const content = 'a picture';
    expect(await hashOf(new Blob([content]))).toBe(`0x${createHash('sha256').update(content).digest('hex')}`);
  });

  it('is handed over once', () => {
    const file = new Blob(['x']);
    carryPicture(file);
    expect(takeCarriedPicture()).toBe(file);
    expect(takeCarriedPicture()).toBeNull();
  });
});

describe('what has happened last', () => {
  const minted = (time, hash, price) => [{ kind: 'minted', time, hash }, { kind: 'listed', time, hash, price }];
  const stories = [
    { tokenId: 1, history: [...minted(1000, '0xa', '1'), { kind: 'sold', time: 5000, hash: '0xd', price: '1' }, { kind: 'listed', time: 6000, hash: '0xe', price: '2' }] },
    { tokenId: 2, history: minted(3000, '0xb', '4') },
    { tokenId: 3, history: [{ kind: 'minted', time: 3000, hash: '0xc' }] },
  ];

  it('is told newest first, and a mint with its listing is one entry', () => {
    expect(latestOf(stories, 10).map(({ tokenId, kind, price }) => [tokenId, kind, price])).toEqual([
      [1, 'listed', '2'], [1, 'sold', '1'], [3, 'minted', undefined], [2, 'minted', '4'], [1, 'minted', '1'],
    ]);
    expect(latestOf(stories, 2)).toHaveLength(2);
    expect(latestOf([], 6)).toEqual([]);
  });

  it.each([
    [30_000, 'Just now'],
    [-5000, 'Just now'], // the clock of the visitor is behind
    [60_000, '1 minute ago'],
    [3 * 3_600_000 + 1, '3 hours ago'],
    [2 * 86_400_000, '2 days ago'],
  ])('%d milliseconds are "%s"', (passed, text) => {
    expect(formatAgo(1_800_000_000_000 - passed, 1_800_000_000_000)).toBe(text);
  });

  it('has a date after a week', () => {
    expect(formatAgo(1_800_000_000_000 - 8 * 86_400_000, 1_800_000_000_000)).toMatch(/January 2027/);
  });
});

describe('the nine known pieces', () => {
  it('each have a whole hash and a picture or an address', () => {
    expect(KNOWN_PIECES.map(({ tokenId }) => tokenId).sort()).toEqual([1, 2, 3, 4, 5, 6, 7, 8, 9]);
    for (const { hash, picture, address } of KNOWN_PIECES) {
      expect(hash).toMatch(/^0x[0-9a-f]{64}$/);
      expect(picture ?? address).toBeTruthy();
    }
  });

  it('have their photo and their own copies in the site, so that nothing waits for IPFS', () => {
    for (const { tokenId, photo, blankPhoto, copies } of KNOWN_PIECES) {
      expect(photo).toMatch(new RegExp(`seals/${tokenId}\\.webp`));
      expect(copies.small).toMatch(new RegExp(`whole/${tokenId}-small\\.webp`));
      expect(copies.large).toMatch(new RegExp(`whole/${tokenId}\\.webp`));
      expect(!!blankPhoto).toBe(tokenId === 1);
    }
  });

  it('show the present price, and the price of the mint only under its name', () => {
    const [piece] = KNOWN_PIECES;
    expect(priceOf(piece)).toMatch(/ SCAI at the mint$/);
    expect(priceOf(piece, { isListed: true, price: '1234.5' })).toBe('1,234.5 SCAI');
    expect(priceOf(piece, { isListed: false, price: '0' })).toBe('Not for sale');
  });
});
