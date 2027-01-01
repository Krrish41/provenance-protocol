// Ideas for the name of an asset, from the colours of its picture. Everything happens in the browser.

/** Shown in the empty field until there is a picture. */
export const EXAMPLE_NAMES = ['Sunset over Vellore', 'First Rain', 'Paper Boats', 'The Last Tram', 'Salt and Light', 'Window Seat'];

const NAMES = {
  red: ['Ember Hour', 'Red Thread', 'Slow Fire', 'Pomegranate', 'Signal Red', 'Brick and Dust'],
  orange: ['Marigold Morning', 'Copper Light', 'Lantern Street', 'Burnt Orange', 'Apricot Sky', 'Rust Season'],
  yellow: ['Mustard Field', 'Brass Hour', 'Late Honey', 'Turmeric', 'Yellow Umbrella', 'Noon'],
  green: ['Monsoon Green', 'Under the Leaves', 'Moss Garden', 'Glasshouse', 'Tea Hills', 'Fern Study'],
  teal: ['Tidal Glass', 'Sea Enamel', 'Cold Current', 'Lagoon', 'Verdigris', 'Below the Pier'],
  blue: ['Blue Hour', 'Deep Water', 'Ink Study', 'Far Harbour', 'Indigo Letter', 'North Window'],
  violet: ['Jacaranda', 'After the Storm', 'Night Orchid', 'Dusk Signal', 'Plum Shadow', 'Ultraviolet'],
  pink: ['Rose Static', 'Bougainvillea', 'Soft Alarm', 'Coral Room', 'Flamingo Hour', 'Sugar Paper'],
  dark: ['Night Shift', 'Lights Out', 'Black Glass', 'Before Dawn', 'The Quiet Room', 'New Moon'],
  light: ['White Noise', 'Chalk', 'Morning Fog', 'Blank Page', 'Salt Flat', 'First Snow'],
  grey: ['Silver Study', 'Concrete Poem', 'Rain Delay', 'Pencil and Smoke', 'Overcast', 'Granite'],
};
// Where each colour ends on the colour wheel, in degrees.
const WHEEL = [[14, 'red'], [44, 'orange'], [68, 'yellow'], [160, 'green'], [195, 'teal'], [252, 'blue'], [290, 'violet'], [345, 'pink'], [360, 'red']];

function colorOf(r, g, b) {
  const [most, least] = [Math.max(r, g, b), Math.min(r, g, b)];
  const range = most - least;
  if (most < 46) return 'dark';
  if (range < 26 || range / most < 0.14) return most > 212 ? 'light' : most < 84 ? 'dark' : 'grey';
  const sixth = most === r ? ((g - b) / range + 6) % 6 : most === g ? (b - r) / range + 2 : (r - g) / range + 4;
  return WHEEL.find(([end]) => sixth * 60 <= end)[1];
}

/** The two colours that a picture has most of. `pixels` is a row of red, green, blue and opacity. */
export function mainColors(pixels) {
  const amounts = {};
  for (let i = 0; i < pixels.length; i += 4) {
    const color = pixels[i + 3] < 128 ? 'light' : colorOf(pixels[i], pixels[i + 1], pixels[i + 2]);
    // A little of a real colour says more about a picture than a large dark or grey background.
    amounts[color] = (amounts[color] ?? 0) + (['dark', 'light', 'grey'].includes(color) ? 1 : 3);
  }
  return Object.keys(amounts).sort((a, b) => amounts[b] - amounts[a]).slice(0, 2);
}

/** Names for these colours, taken in turn and starting somewhere else for every picture. */
export function namesFor(colors, start = 0) {
  const lists = colors.map((color) => NAMES[color]);
  return Array.from({ length: 6 }, (_, i) => lists.map((list) => list[(start + i) % list.length])).flat();
}

export async function suggestNames(file) {
  const bitmap = await createImageBitmap(file);
  const canvas = Object.assign(document.createElement('canvas'), { width: 32, height: 32 });
  const context = canvas.getContext('2d', { willReadFrequently: true });
  context.drawImage(bitmap, 0, 0, 32, 32);
  bitmap.close();
  return namesFor(mainColors(context.getImageData(0, 0, 32, 32).data), file.size);
}
