// The light that a picture gives: its strongest colour, as bright as a lamp.

const HUES = 24;
/** Where there is no colour: the enamel of an empty seal. */
export const NO_LIGHT = [0.42, 0.62, 0.64];
/** Of a seal that shows the fingerprint of an address. */
export const RELIEF_LIGHT = [0.2, 0.95, 0.9];
const MOONLIGHT = [0.8, 0.9, 1]; // of a picture in black and white

/** `pixels` is a row of red, green, blue and opacity. Returns [red, green, blue], each from 0 to 1. */
export function lightOf(pixels) {
  const hues = Array.from({ length: HUES }, () => [0, 0, 0, 0]); // the sum of the colours and their weight
  let all = 0;
  for (let i = 0; i < pixels.length; i += 4) {
    const [r, g, b] = [pixels[i] / 255, pixels[i + 1] / 255, pixels[i + 2] / 255];
    const [most, least] = [Math.max(r, g, b), Math.min(r, g, b)];
    const range = most - least;
    all += most;
    if (range < 0.06) continue;
    const sixth = most === r ? ((g - b) / range + 6) % 6 : most === g ? (b - r) / range + 2 : (r - g) / range + 4;
    const weight = (range * most) ** 3; // strong and bright colours count, a dark background hardly does
    const sum = hues[Math.floor((sixth / 6) * HUES) % HUES];
    [r, g, b, 1].forEach((value, part) => { sum[part] += value * weight; });
  }
  // A colour is a little wider than one part of the wheel.
  const near = hues.map((_, i) => [hues[(i + HUES - 1) % HUES], hues[i], hues[(i + 1) % HUES]].reduce((a, b) => a.map((value, part) => value + b[part])));
  const [r, g, b, weight] = near.reduce((best, hue) => (hue[3] > best[3] ? hue : best));
  if (!all || weight / all < 0.0002) return MOONLIGHT;
  const color = [r, g, b].map((value) => value / weight);
  const [most, least] = [Math.max(...color), Math.min(...color)];
  // Stronger than in the picture, where dark and grey places make it dull.
  return color.map((value) => 0.1 + 0.9 * ((value - least) / (most - least)) ** 0.8);
}

/** The light of a picture that is loaded already. Works on the page and in a worker. */
export function lightOfPicture(picture) {
  const canvas = typeof document === 'undefined' ? new OffscreenCanvas(40, 40) : Object.assign(document.createElement('canvas'), { width: 40, height: 40 });
  const context = canvas.getContext('2d', { willReadFrequently: true });
  context.drawImage(picture, 0, 0, 40, 40);
  return lightOf(context.getImageData(0, 0, 40, 40).data);
}
