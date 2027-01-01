import { useCallback, useEffect, useImperativeHandle, useLayoutEffect, useRef, useState } from 'react';
import { Link } from 'react-router-dom';
import { useReducedMotion } from '../hooks/useReducedMotion';
import { startScene } from './client';
import { PARALLAX, project, pullInto, RADIUS } from './layout';
import { loadPicture } from './loadPicture';
import SealFlat from './SealFlat';
import { VIEW } from './shape';

const TOUR = 3200; // ms for each piece
const NO_PULL = { pullX: 0, pullY: 0, pullZ: 0 };
const share = (value, size) => Math.max(-1, Math.min(1, value / (size / 2)));

/**
 * A dark room with many seals. Over every seal lies a link, so that it can be reached with the mouse, a finger and the
 * keyboard. Drawings of the seals stand in their places until the real ones are complete, and stay if the device cannot
 * draw them.
 *
 * A piece is { id, to, name, price, hash, picture, address, light, back, size, how }. `to` is the address of its page,
 * `light` its colour if that is not the strongest one of the picture, `size` the width of its lettering. With
 * `how: "strike"` its edge is struck when the hash comes or, if it has one already, when the room is ready.
 * `layout(place, aspect)` says where the camera and the seals are. Through `ref`, the page goes to another place. `isOpen`
 * says whether the seals can be clicked. With `hasTour` they light up one after the other while nobody points at one, with
 * `canSpin` they can be turned by hand.
 */
const Hall = ({ ref, pieces, layout, isOpen = true, hasTour = true, canSpin = true, onSolid, className = '' }) => {
  const box = useRef(null);
  const links = useRef(new Map());
  const place = useRef(0);
  const pointer = useRef({ x: 0, y: 0 });
  const guest = useRef(null); // the seal at which the tour is
  const shown = useRef(new Map()); // what the scene knows about each piece
  const [scene, setScene] = useState(null);
  const [isSolid, setIsSolid] = useState(false);
  const [isGone, setIsGone] = useState(false); // the drawings, after the change to the real seals
  const [isFlat, setIsFlat] = useState(false);
  const [hovered, setHovered] = useState(null);
  const [onTour, setOnTour] = useState(pieces[0]?.id);
  const isStill = useReducedMotion();
  const lit = hovered ?? (isOpen && hasTour && !isStill ? onTour : null);

  /** Puts the links, the seals and the camera in their places. */
  const arrange = useCallback((isAtOnce = false) => {
    const { clientWidth: width, clientHeight: height } = box.current;
    if (!height) return;
    const { view, places } = layout(place.current, width / height);
    const seen = { ...view, x: view.x + pointer.current.x * PARALLAX.x, y: view.y - pointer.current.y * PARALLAX.y };
    for (const [id, link] of links.current) {
      const spot = places[id];
      // While the tour is at a seal that is cut by the edge of the screen, it comes into the picture.
      const pull = spot && guest.current === id && pullInto(view, spot, width / height);
      scene?.move(id, pull || NO_PULL);
      const at = spot && project(seen, pull ? { ...spot, x: spot.x + pull.pullX, y: spot.y + pull.pullY, z: spot.z + pull.pullZ } : spot, width / height);
      link.hidden = !at || at.far < 1;
      if (link.hidden) continue;
      const size = 2 * at.radius * height;
      link.style.width = `${size}px`;
      link.style.height = `${size}px`;
      link.style.translate = `${at.left * width - size / 2}px ${at.top * height - size / 2}px`;
      link.style.zIndex = Math.round(200 - at.far * 6);
      // The label lies on the lower edge of its seal and stays on the screen.
      const half = (link.lastElementChild?.offsetWidth ?? 0) / 2 + 12;
      const x = at.left * width;
      link.style.setProperty('--label-x', `${Math.min(width - half, Math.max(half, x)) - x}px`);
    }
    if (!scene) return;
    scene.view(view, isAtOnce);
    for (const [id, values] of Object.entries(places)) scene.move(Number(id), values, isAtOnce);
  }, [layout, scene]);

  useImperativeHandle(ref, () => ({
    go(newPlace) {
      place.current = newPlace;
      arrange();
    },
  }), [arrange]);

  useLayoutEffect(() => { arrange(); }, [arrange, pieces]);

  useEffect(() => startScene(box.current, 'hall', {
    onReady: setScene,
    onFail() {
      setScene(null);
      setIsSolid(false);
      setIsFlat(true);
    },
  }), []);

  useEffect(() => { scene?.setStill(isStill); }, [scene, isStill]);

  // The pieces come into the scene, change and go again.
  useEffect(() => {
    if (!scene) return;
    const known = shown.current;
    if (known.scene !== scene) known.clear();
    const isFirst = known.scene !== scene;
    known.scene = scene;
    for (const id of known.keys()) {
      if (!pieces.some((piece) => piece.id === id)) {
        scene.remove(id);
        known.delete(id);
      }
    }
    const { places } = layout(place.current, box.current.clientWidth / box.current.clientHeight);
    const loading = pieces.map(async (piece) => {
      const { id, hash = null, picture, address, back, size = 2048, how = 'done' } = piece;
      const old = known.get(id);
      known.set(id, piece);
      if (!old) {
        scene.add(id, { widest: size, halo: 2.7, phase: id });
        if (places[id]) scene.move(id, places[id], true);
      }
      if (!old || old.hash !== hash) scene.setHash(id, hash, how === 'strike' && isFirst ? 'wait' : how);
      if (back && old?.back !== back) {
        const [title, ...lines] = back.split('\n');
        scene.setBack(id, { title, lines });
      }
      if (address && old?.address !== address) scene.setRelief(id, address, false);
      if (old && old.picture === picture) return;
      if (!picture) {
        if (!address) scene.clearPicture(id);
        return;
      }
      const loaded = await loadPicture(picture);
      if (known.get(id)?.picture === picture) await scene.setPicture(id, loaded, piece.light);
    });
    arrange(isFirst);
    const loaded = Promise.allSettled(loading); // a seal without its picture stays dark
    if (!isFirst) return;
    // A picture that takes long must not hold up the others.
    Promise.race([loaded, new Promise((resolve) => { setTimeout(resolve, 2500); })])
      .then(() => scene.show())
      .then(() => {
        setIsSolid(true);
        // The drawings go first, they take as long as the class below says.
        setTimeout(() => {
          for (const { id, how, hash } of pieces) if (how === 'strike' && hash) scene.strike(id);
        }, 450);
      });
  }, [scene, pieces, arrange, layout]);

  useEffect(() => { onSolid?.(isSolid); }, [onSolid, isSolid]);
  useEffect(() => {
    if (!isSolid) return;
    const timer = setTimeout(() => setIsGone(true), 600);
    return () => {
      clearTimeout(timer);
      setIsGone(false);
    };
  }, [isSolid]);

  // It is drawn only while it can be seen.
  useEffect(() => {
    const element = box.current;
    const sized = new ResizeObserver(() => {
      scene?.resize();
      arrange(true);
    });
    sized.observe(element);
    if (!scene) return () => sized.disconnect();
    const seen = new IntersectionObserver(([entry]) => scene.run(entry.isIntersecting));
    seen.observe(element);
    return () => { seen.disconnect(); sized.disconnect(); };
  }, [scene, arrange]);

  useEffect(() => {
    if (isStill) return;
    let frame = 0;
    const look = (event) => {
      if (event.pointerType !== 'mouse') return;
      pointer.current = {
        x: share(event.clientX - window.innerWidth / 2, window.innerWidth),
        y: share(event.clientY - window.innerHeight / 2, window.innerHeight),
      };
      frame ||= requestAnimationFrame(() => {
        frame = 0;
        scene?.look(pointer.current.x, pointer.current.y);
        arrange();
      });
    };
    window.addEventListener('pointermove', look, { passive: true });
    return () => {
      cancelAnimationFrame(frame);
      window.removeEventListener('pointermove', look);
    };
  }, [scene, arrange, isStill]);

  // While nobody points at a seal, they light up one after the other.
  const amount = pieces.length;
  useEffect(() => {
    if (isStill || hovered !== null || !isOpen || !hasTour || !amount) return;
    const timer = setInterval(() => {
      if (document.hidden) return;
      setOnTour((id) => {
        const open = pieces.filter(({ to }) => to);
        return open[(open.findIndex((piece) => piece.id === id) + 1) % open.length]?.id;
      });
    }, TOUR);
    return () => clearInterval(timer);
  }, [isStill, hovered, isOpen, hasTour, amount, pieces]);

  useEffect(() => {
    if (!scene || lit === null || lit === undefined) return;
    scene.move(lit, { rise: 1 });
    return () => scene.move(lit, { rise: 0 });
  }, [scene, lit]);

  useEffect(() => {
    guest.current = hovered === null && !isStill ? lit : null;
    arrange();
  }, [hovered, lit, isStill, arrange]);

  /** A seal can be spun by hand. That is not a click. */
  const drag = useRef(null);
  const handlers = (id) => ({
    onPointerEnter: (event) => { if (event.pointerType === 'mouse') setHovered(id); },
    onPointerLeave: () => setHovered(null),
    onFocus: (event) => { if (event.target.matches(':focus-visible')) setHovered(id); },
    onBlur: () => setHovered(null),
    onPointerDown(event) {
      if (event.button || !canSpin) return;
      drag.current = { id, from: event.clientX, last: event.clientX, time: event.timeStamp, hasMoved: false };
      scene?.hold(id);
    },
    onPointerMove(event) {
      const held = drag.current;
      if (held?.id !== id) return;
      if (!held.hasMoved && Math.abs(event.clientX - held.from) < 6) return;
      if (!held.hasMoved) event.currentTarget.setPointerCapture(event.pointerId);
      scene?.drag(id, ((event.clientX - held.last) / event.currentTarget.clientWidth) * 3, event.timeStamp - held.time);
      Object.assign(held, { hasMoved: true, last: event.clientX, time: event.timeStamp });
    },
    onPointerUp: () => scene?.letGo(id),
    onPointerCancel: () => { scene?.letGo(id); drag.current = null; },
    onClick(event) {
      if (drag.current?.hasMoved) event.preventDefault();
      drag.current = null;
    },
  });

  return (
    <div ref={box} className={`isolate select-none ${isSolid ? '' : '[&>canvas]:opacity-0'} ${className}`}>
      <div className={`absolute inset-0 overflow-clip transition-opacity duration-500 ${isOpen ? '' : isSolid ? 'opacity-0' : ''}`} inert={!isOpen}>
        {pieces.map(({ id, to, name, price, hash, picture, address, how }) => {
          const isLit = lit === id;
          const Tag = to ? Link : 'div';
          return (
            <Tag
              key={id}
              ref={(element) => { if (element) links.current.set(id, element); else links.current.delete(id); }}
              {...(to && { to, draggable: false, 'aria-label': `${name}, ${price}`, ...handlers(id) })}
              className={`absolute top-0 left-0 rounded-full touch-pan-y ${!isSolid ? '' : isLit && hovered === null ? 'transition-[translate,width,height] duration-1000 ease-out' : 'transition-[translate] duration-200 ease-out'} ${to ? 'cursor-pointer' : ''} ${isLit ? '!z-[300]' : ''}`}
            >
              {!isGone && (
                <SealFlat
                  hash={how === 'strike' && !isFlat ? null : hash}
                  picture={picture}
                  address={address}
                  hasLetters={false}
                  className={`absolute left-1/2 top-1/2 -translate-1/2 ${isSolid ? 'opacity-0 transition-opacity duration-300 delay-150' : 'transition-[scale]'} ${isLit ? 'scale-107' : ''}`}
                  style={{ width: `${(50 * VIEW) / RADIUS}%`, height: `${(50 * VIEW) / RADIUS}%` }}
                />
              )}
              {to && (
                <span aria-hidden="true" className={`absolute left-[calc(50%+var(--label-x))] top-[82%] portrait:top-[62%] -translate-x-1/2 w-max max-w-64 px-3 py-1.5 rounded-lg bg-deep/85 text-center transition-opacity duration-300 ${isLit ? '' : 'opacity-0'}`}>
                  <span className="block truncate text-base font-bold text-white">{name}</span>
                  <span className="block text-sm">{price}</span>
                </span>
              )}
            </Tag>
          );
        })}
      </div>
    </div>
  );
};

export default Hall;
