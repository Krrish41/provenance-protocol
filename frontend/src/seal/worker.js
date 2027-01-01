// The seals are drawn here and not on the page, because some browsers need seconds to prepare the graphics processor,
// and the page would stand still for that time. client.js is the other end of the line.
import archivo from '../assets/fonts/archivo.woff2?url';
import redHatMono from '../assets/fonts/red-hat-mono.woff2?url';
import { createScene } from './scene';

let scene = null;

async function start({ canvas, ...options }) {
  // A worker does not know the fonts of the page.
  const fonts = [
    new FontFace('Archivo', `url(${archivo})`, { weight: '100 900', stretch: '62% 125%' }),
    new FontFace('Red Hat Mono', `url(${redHatMono})`, { weight: '300 700' }),
  ];
  await Promise.all(fonts.map((font) => font.load()));
  fonts.forEach((font) => self.fonts.add(font));

  canvas.addEventListener('webglcontextlost', () => postMessage('failed'));
  scene = createScene(canvas, options);
  postMessage(scene ? 'ready' : 'failed');
}

self.onmessage = ({ data: [action, ...values] }) => {
  if (action === 'start') start(...values).catch(() => postMessage('failed'));
  else {
    const result = scene?.[action](...values);
    if (action === 'setPicture') postMessage('picture');
    if (action === 'show') result?.then(() => postMessage('shown'));
  }
};
