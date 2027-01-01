import { isDrawnInSoftware } from './isDrawnInSoftware';

const isPossible = () => typeof Worker !== 'undefined' && typeof OffscreenCanvas !== 'undefined' && 'transferControlToOffscreen' in HTMLCanvasElement.prototype;

let canDraw;
/** Whether this device has a graphics processor for the seals. The answer comes at once and only needs work the first time. */
export function canDrawSeals() {
  if (canDraw === undefined) {
    const context = isPossible() && document.createElement('canvas').getContext('webgl2', { failIfMajorPerformanceCaveat: true });
    canDraw = !!context && !isDrawnInSoftware(context);
    context?.getExtension?.('WEBGL_lose_context')?.loseContext();
  }
  return canDraw;
}

const sizeOf = ({ clientWidth, clientHeight }) => ({ width: clientWidth, height: clientHeight, ratio: Math.min(window.devicePixelRatio, 1.5) });

/** A worker that builds a scene for a new canvas. `heard` holds what it says until somebody listens. */
function openScene(kind, size) {
  const canvas = Object.assign(document.createElement('canvas'), { className: 'absolute inset-0 w-full h-full transition-opacity duration-300' });
  const worker = new Worker(new URL('./worker.js', import.meta.url), { type: 'module' });
  const heard = [];
  worker.onmessage = ({ data }) => heard.push(data);
  worker.onerror = () => heard.push('failed');
  const offscreen = canvas.transferControlToOffscreen();
  worker.postMessage(['start', { canvas: offscreen, kind, ...size }], [offscreen]);
  return { kind, canvas, worker, heard };
}

let prepared = null;
/** Builds a scene that fills the window, before the page that will show it is there. */
export function prepareScene(kind) {
  if (isPossible()) prepared = openScene(kind, sizeOf(document.documentElement));
}

const ORDERS = [
  'run', 'setStill', 'look', 'arrange', 'go', 'add', 'remove', 'move', 'hold', 'drag', 'letGo', 'turnOver', 'clearPicture', 'setRelief',
  'setHash', 'setBack', 'strike',
];

/**
 * Starts a scene in a worker and puts its canvas into a box of the page. `kind` is "single" or "hall". `onReady` gets an
 * object that passes orders on to it (see createScene in scene.js). `onFail` is called if this device cannot draw it, now
 * or later. Returns a function that ends everything.
 */
export function startScene(box, kind, { onReady, onFail }) {
  if (!isPossible()) {
    onFail();
    return () => {};
  }
  const { canvas, worker, heard } = prepared?.kind === kind ? prepared : openScene(kind, sizeOf(box));
  if (prepared?.canvas === canvas) prepared = null;
  box.append(canvas);
  const waiting = { picture: [], shown: [] }; // the worker answers in the order of the questions

  const stop = () => {
    worker.onmessage = null;
    worker.onerror = null;
    worker.postMessage(['dispose']);
    setTimeout(() => worker.terminate(), 1000); // if it is still busy with its start
    canvas.remove();
  };
  const fail = () => {
    stop();
    onFail();
  };
  const send = (action, ...values) => worker.postMessage([action, ...values]);

  const hear = (answer) => {
    if (answer === 'failed') fail();
    waiting[answer]?.shift()?.();
    if (answer === 'ready') {
      onReady({
        ...Object.fromEntries(ORDERS.map((action) => [action, (...values) => send(action, ...values)])),
        resize: () => send('resize', sizeOf(box)),
        /** Puts everything in its place at once. Resolves when a finished picture of it is on the canvas. */
        show: () => new Promise((resolve) => {
          waiting.shown.push(resolve);
          send('show');
        }),
        /** Resolves when the picture is on the seal. Without `light` it shines in its strongest colour. */
        async setPicture(id, picture, light) {
          const bitmap = await createImageBitmap(picture);
          await new Promise((resolve) => {
            waiting.picture.push(resolve);
            worker.postMessage(['setPicture', id, bitmap, light], [bitmap]);
          });
        },
      });
    }
  };
  worker.onerror = fail;
  worker.onmessage = ({ data }) => hear(data);
  heard.forEach(hear);
  return stop;
}
