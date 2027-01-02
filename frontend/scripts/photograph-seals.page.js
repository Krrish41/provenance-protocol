// The part of photograph-seals.mjs that runs in the page. It uses the scene of the site itself.
import { Scene } from 'three';
import '../src/index.css'; // the fonts of the lettering
import { loadPicture } from '../src/seal/loadPicture';
import { createScene } from '../src/seal/scene';
import { KNOWN_PIECES } from '../src/utils/pieces';

// createScene keeps its stage to itself, so this remembers the last one that was filled.
let stage = null;
const { add } = Scene.prototype;
Scene.prototype.add = function remember(...parts) {
  stage = this;
  return add.apply(this, parts);
};

/** The seal of a piece from the front, in the light of the hall, on a transparent ground. Returns a WebP file as base64. */
export async function photograph(tokenId, { size, isBlank, quality }) {
  await Promise.all([document.fonts.load('700 40px "Red Hat Mono"'), document.fonts.load('700 40px Archivo')]);
  const canvas = new OffscreenCanvas(size, size);
  const scene = createScene(canvas, { kind: 'single', width: size, height: size, ratio: 1 });
  if (!scene) throw new Error('This device cannot draw the seals');
  stage.environmentIntensity = 0.5;
  stage.children.find(({ isPointLight }) => isPointLight).intensity = 6;

  const { hash, picture, address, light } = KNOWN_PIECES.find((piece) => piece.tokenId === tokenId);
  scene.setStill(true);
  scene.setHash(0, hash, isBlank ? 'wait' : 'done');
  if (address) scene.setRelief(0, address, false);
  else scene.setPicture(0, await createImageBitmap(await loadPicture(picture)), light);
  await scene.show();

  const file = await canvas.convertToBlob({ type: 'image/webp', quality });
  scene.dispose();
  const bytes = new Uint8Array(await file.arrayBuffer());
  return btoa(Array.from(bytes, (byte) => String.fromCharCode(byte)).join(''));
}
