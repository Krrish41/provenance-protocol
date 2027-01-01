import { useEffect, useEffectEvent, useLayoutEffect, useRef } from 'react';
import { aimOf, glided, isBetween, isThere } from '../utils/glide';

const SILENCE = 70; // ms without a scroll event after which the page goes on by itself
const SLOW = 350; // ms between two places after which it also takes along somebody who still scrolls
const PAUSE = 900; // ms after a key or a click that stopped it
const SAME_PRESS = 600; // ms in which a click on a button belongs to the press that stopped the page

/**
 * Leads through a room whose places are places of the page. `track` is the element that gives the page its length: one
 * screen and, for each of the places after the first, `step` screens more. `onPlace` gets every new place from 0 to `last`.
 *
 * The page never stays between two places: when nobody scrolls any more, it glides on to the next one. The wheel in the other
 * direction, a finger, the mouse or a key stop it at any time. With reduced motion it does not move by itself, and there are only whole places.
 *
 * Returns a ref with `to(place)`, `toNearest()` and `by(steps)`. Steps that come while the page is on its way count from where it is going.
 */
export function useWalk(track, { step = 1, last, isStill, onPlace }) {
  const walk = useRef(null);
  const tell = useEffectEvent(onPlace);

  useLayoutEffect(() => {
    let [aim, speed, time] = [null, 0, 0]; // of the glide
    let left = { aim: null, at: -Infinity }; // where it was going when a press stopped it
    let [way, lastY, isHeld] = [0, window.scrollY, false];
    let [frame, asked, timer] = [0, 0, 0];
    let between = null; // since when somebody scrolls between two places

    let [top, unit] = [0, 1]; // where the first place is, and how far it is to the next one
    const read = () => {
      top = track.current.offsetTop;
      unit = (track.current.offsetHeight * step) / (1 + last * step);
      return (window.scrollY - top) / unit;
    };
    const scrollTo = (place) => {
      window.scrollTo({ top: top + place * unit, behavior: 'instant' });
      lastY = window.scrollY;
    };
    const say = (place, isAtOnce) => {
      const within = Math.min(last, Math.max(0, place));
      tell(isStill ? Math.round(within) : within, isAtOnce);
    };

    let place = 0; // the exact one, because the page only scrolls by whole pixels
    const glide = (now) => {
      // Somebody has scrolled meanwhile. Along the way that is added, against it the glide ends.
      const moved = window.scrollY - lastY;
      if (Math.abs(moved) >= 2) {
        if (moved * (aim - place) < 0) {
          halt();
          way = Math.sign(moved);
          lastY = window.scrollY;
          say(read());
          settleIn(SILENCE);
          return;
        }
        place += moved / unit;
        if ((aim - place) * moved < 0) aim = Math.min(last, Math.max(0, aimOf(place, Math.sign(moved))));
      }
      ({ place, speed } = glided(place, speed, aim, Math.min(100, Math.max(0, now - time))));
      time = now;
      const hasArrived = isThere(place, speed, aim);
      if (hasArrived) place = aim;
      scrollTo(place);
      say(place);
      if (hasArrived) aim = null;
      else frame = requestAnimationFrame(glide);
    };
    const halt = () => {
      cancelAnimationFrame(frame);
      left = { aim, at: performance.now() };
      aim = null;
      speed = 0;
    };
    const go = (target) => {
      clearTimeout(timer);
      if (aim === null) place = read();
      if (isStill) {
        scrollTo(target);
        return;
      }
      if (aim === null) {
        lastY = window.scrollY; // a browser can report the last scrolling only after this
        time = performance.now();
        frame = requestAnimationFrame(glide);
      }
      aim = target;
    };
    const settle = () => {
      const from = read();
      if (isStill || isHeld || aim !== null || from <= 0 || from >= last) return;
      const target = aimOf(from, way);
      if (Math.abs(target - from) * unit > 0.6) go(target);
    };
    const settleIn = (milliseconds) => {
      clearTimeout(timer);
      timer = setTimeout(settle, milliseconds);
    };

    walk.current = {
      to: go,
      toNearest: () => go(Math.min(last, Math.max(0, Math.round(read())))),
      by(steps) {
        const from = aim ?? (performance.now() - left.at < SAME_PRESS ? left.aim : null) ?? Math.round(read());
        const target = Math.min(last, Math.max(0, from + steps));
        go(target);
      },
    };

    const onScroll = () => {
      if (aim !== null) return; // the glide sees to it
      const moved = window.scrollY - lastY;
      if (moved) way = Math.sign(moved);
      lastY = window.scrollY;
      asked ||= requestAnimationFrame((now) => {
        asked = 0;
        if (aim !== null) return;
        const here = read();
        say(here);
        // Somebody who scrolls slowly is taken along.
        if (!isBetween(here)) between = null;
        else if (now - (between ??= now) > SLOW) settle();
      });
      settleIn(SILENCE);
    };
    const onWheel = ({ deltaY }) => {
      if (aim !== null && deltaY * (aim - place) >= 0) return; // along the way
      if (aim !== null) halt();
      left.aim = null;
      settleIn(PAUSE);
    };
    const onPress = () => {
      if (aim !== null) halt();
      settleIn(PAUSE);
    };
    const onMouse = ({ type, pointerType, buttons }) => {
      if (pointerType !== 'mouse') return;
      if (type === 'pointerdown') {
        isHeld = true;
        onPress();
      } else if (isHeld && !buttons) {
        isHeld = false;
        settleIn(PAUSE);
      }
    };
    const onTouch = ({ touches }) => {
      isHeld = touches.length > 0;
      if (isHeld) onPress();
      else settleIn(2 * SILENCE);
    };
    const onResize = () => { say(read(), true); settleIn(SILENCE); };

    const listeners = {
      scroll: onScroll, resize: onResize, wheel: onWheel, keydown: onPress, touchstart: onTouch, touchend: onTouch, touchcancel: onTouch,
      pointerdown: onMouse, pointermove: onMouse, pointerup: onMouse, pointercancel: onMouse,
    };
    for (const [name, listener] of Object.entries(listeners)) window.addEventListener(name, listener, { passive: true });
    say(read(), true);
    settleIn(PAUSE);
    return () => {
      cancelAnimationFrame(frame);
      cancelAnimationFrame(asked);
      clearTimeout(timer);
      for (const [name, listener] of Object.entries(listeners)) window.removeEventListener(name, listener);
    };
  }, [track, step, last, isStill]);

  return walk;
}

/** Calls `onStep` with 1 or -1 for the arrow keys to the right and to the left, unless they are needed elsewhere. */
export function useArrowKeys(onStep) {
  const press = useEffectEvent((event) => {
    if (event.altKey || event.ctrlKey || event.metaKey || event.target.closest('input, textarea, select, [role=dialog]')) return;
    if (event.key === 'ArrowRight') onStep(1);
    if (event.key === 'ArrowLeft') onStep(-1);
  });
  useEffect(() => {
    const listener = (event) => press(event);
    window.addEventListener('keydown', listener);
    return () => window.removeEventListener('keydown', listener);
  }, []);
}
