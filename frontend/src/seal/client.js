const isPossible = () => typeof Worker !== 'undefined' && typeof OffscreenCanvas !== 'undefined' && 'transferControlToOffscreen' in HTMLCanvasElement.prototype;

const sizeOf = (box) => ({ width: box.clientWidth, height: box.clientHeight, ratio: Math.min(window.devicePixelRatio, 1.5) });

/**
 * Starts the seal in a worker and puts its canvas into a box of the page. `onReady` gets an object that passes orders on
 * to the scene (see createSeal in scene.js). `onFail` is called if this device cannot draw it, now or later.
 * Returns a function that ends everything.
 */
export function startSeal(box, { onReady, onFail }) {
  if (!isPossible()) {
    onFail();
    return () => {};
  }
  const canvas = Object.assign(document.createElement('canvas'), { className: 'absolute inset-0 w-full h-full transition-opacity duration-300' });
  box.append(canvas);
  const worker = new Worker(new URL('./worker.js', import.meta.url), { type: 'module' });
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

  worker.onerror = fail;
  worker.onmessage = ({ data }) => {
    if (data === 'failed') fail();
    waiting[data]?.shift()?.();
    if (data === 'ready') {
      onReady({
        ...Object.fromEntries(['run', 'setStill', 'move', 'jump', 'hold', 'drag', 'letGo', 'turnOver', 'clearPicture', 'setRelief', 'setHash', 'setBack']
          .map((action) => [action, (...values) => send(action, ...values)])),
        resize: () => send('resize', sizeOf(box)),
        /** Puts the seal in its place at once. Resolves when a finished picture of it is on the canvas. */
        show: () => new Promise((resolve) => {
          waiting.shown.push(resolve);
          send('show');
        }),
        /** Resolves when the picture is on the seal. */
        async setPicture(picture) {
          const bitmap = await createImageBitmap(picture);
          await new Promise((resolve) => {
            waiting.picture.push(resolve);
            worker.postMessage(['setPicture', bitmap], [bitmap]);
          });
        },
      });
    }
  };

  const offscreen = canvas.transferControlToOffscreen();
  worker.postMessage(['start', { canvas: offscreen, ...sizeOf(box) }], [offscreen]);
  return stop;
}
