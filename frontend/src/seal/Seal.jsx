import { useEffect, useImperativeHandle, useRef, useState } from 'react';
import { useInView } from '../hooks/useInView';
import { useReducedMotion } from '../hooks/useReducedMotion';
import { startScene } from './client';
import { loadPicture } from './loadPicture';
import SealFlat from './SealFlat';

const ID = 0; // the scene for one seal has it from the start

/**
 * The seal of a token in glass and metal. It turns with the pointer and can be spun by hand. A drawing of it, or its
 * `photo`, stands there until the real one is complete, and stays if the device or the picture does not allow it.
 *
 * `hash` is the transaction that made the token, or null for a smooth edge. With `isNew` its teeth are struck in front of
 * the visitor. The middle shows a `picture`, which shines in the colour `light` or its own strongest one, or the fingerprint of an `address`, whose rings turn while it `isSearching`.
 * `back` is the text on its back: a title and more lines. While `isWaiting`, the drawing stays, because the hash or
 * picture is about to come. Through `ref`, a page can turn it over.
 */
const Seal = ({ ref, photo, hash = null, isNew = false, picture, light, address, isSearching = false, back = '', label, isWaiting = false, onSolid, className = '' }) => {
  const box = useRef(null);

  const [scene, setScene] = useState(null);
  const [shownScene, setShownScene] = useState(null);
  const [drawnPicture, setDrawnPicture] = useState(null);
  const [badPicture, setBadPicture] = useState(null);
  const isNear = useInView(box, '200px');
  const isStill = useReducedMotion();
  const isComplete = !!scene && !isWaiting && (!picture || drawnPicture === picture);
  const isSolid = !!scene && shownScene === scene && (!picture || badPicture !== picture);

  useImperativeHandle(ref, () => ({ turnOver: () => scene?.turnOver(ID) }), [scene]);

  useEffect(() => {
    if (!isNear) return;
    return startScene(box.current, 'single', {
      onReady: setScene,
      onFail: () => setScene(null), // the drawing stays
    });
  }, [isNear]);

  useEffect(() => { scene?.setStill(isStill); }, [scene, isStill]);
  useEffect(() => { scene?.setHash(ID, hash, isNew ? 'strike' : 'done'); }, [scene, hash, isNew]);
  useEffect(() => { if (address) scene?.setRelief(ID, address, isSearching); }, [scene, address, isSearching]);
  useEffect(() => {
    const [title, ...lines] = back.split('\n');
    scene?.setBack(ID, { title, lines });
  }, [scene, back]);

  useEffect(() => {
    if (!scene) return;
    if (!picture) {
      if (!address) scene.clearPicture(ID);
      return;
    }
    let isGone = false;
    const show = async () => {
      const loaded = await loadPicture(picture);
      if (isGone) return;
      await scene.setPicture(ID, loaded, light);
      if (!isGone) setDrawnPicture(picture);
    };
    show().catch(() => { if (!isGone) setBadPicture(picture); }); // back to the drawing, it can show more pictures
    return () => { isGone = true; };
  }, [scene, picture, light, address]);

  // The change from the drawing to the real seal. This stands below all effects that build the seal, so it comes last.
  useEffect(() => {
    if (!isComplete) return;
    let isGone = false;
    scene.show().then(() => { if (!isGone) setShownScene(scene); });
    return () => { isGone = true; };
  }, [scene, isComplete]);

  useEffect(() => { onSolid?.(isSolid); }, [onSolid, isSolid]);

  // It is drawn only while it can be seen.
  useEffect(() => {
    if (!scene) return;
    const element = box.current;
    const seen = new IntersectionObserver(([entry]) => scene.run(entry.isIntersecting));
    const sized = new ResizeObserver(() => scene.resize());
    seen.observe(element);
    sized.observe(element);
    return () => { seen.disconnect(); sized.disconnect(); };
  }, [scene]);

  useEffect(() => {
    if (!scene) return;
    const element = box.current;
    let last = null;
    const look = (event) => {
      if (last || isStill || event.pointerType !== 'mouse') return;
      const { left, top, width, height } = element.getBoundingClientRect();
      const share = (value, size) => Math.max(-1, Math.min(1, value / (size / 2)));
      scene.look(
        share(event.clientX - left - width / 2, window.innerWidth),
        share(event.clientY - top - height / 2, window.innerHeight),
      );
    };
    const down = (event) => {
      if (event.button) return;
      last = event;
      element.setPointerCapture(event.pointerId);
      scene.hold(ID);
    };
    const drag = (event) => {
      if (!last) return;
      const size = Math.min(element.clientWidth, element.clientHeight);
      scene.drag(ID, ((event.clientX - last.clientX) / size) * 3.4, event.timeStamp - last.timeStamp);
      last = event;
    };
    const up = () => { last = null; scene.letGo(ID); };

    window.addEventListener('pointermove', look, { passive: true });
    element.addEventListener('pointerdown', down);
    element.addEventListener('pointermove', drag);
    element.addEventListener('pointerup', up);
    element.addEventListener('pointercancel', up);
    return () => {
      window.removeEventListener('pointermove', look);
      element.removeEventListener('pointerdown', down);
      element.removeEventListener('pointermove', drag);
      element.removeEventListener('pointerup', up);
      element.removeEventListener('pointercancel', up);
    };
  }, [scene, isStill]);

  return (
    <div
      ref={box}
      role={label ? 'img' : undefined}
      aria-label={label}
      aria-hidden={label ? undefined : true}
      className={`select-none ${isSolid ? 'cursor-grab active:cursor-grabbing touch-pan-y' : '[&>canvas]:opacity-0'} ${className}`}
    >
      <SealFlat photo={photo} hash={hash} picture={picture} address={address} light={light} className={`absolute inset-0 w-full h-full ${isSolid ? 'opacity-0 transition-opacity delay-300' : ''}`} />
    </div>
  );
};

export default Seal;
