import { useEffect, useRef } from 'react';

const hasMouse = window.matchMedia('(pointer: fine)').matches;
const SPEED = 18; // higher follows the mouse more tightly

/** A ring that glides behind the mouse. It works only while the mouse moves. */
const CursorTrail = () => {
  const ringRef = useRef(null);

  useEffect(() => {
    if (!hasMouse) return;
    const ring = ringRef.current;
    const target = { x: 0, y: 0 };
    let position = null; // unknown before the first move
    let frame = 0;
    let lastTime = 0;

    const step = (time) => {
      const share = 1 - Math.exp(-SPEED * Math.min((time - lastTime) / 1000, 0.05));
      lastTime = time;
      position.x += (target.x - position.x) * share;
      position.y += (target.y - position.y) * share;
      ring.style.transform = `translate(${position.x}px, ${position.y}px)`;
      const isThere = Math.hypot(target.x - position.x, target.y - position.y) < 0.1;
      frame = isThere ? 0 : requestAnimationFrame(step);
    };

    const handleMove = ({ clientX, clientY }) => {
      target.x = clientX - 16;
      target.y = clientY - 16;
      position ??= { ...target };
      ring.dataset.visible = '';
      if (!frame) {
        lastTime = performance.now();
        frame = requestAnimationFrame(step);
      }
    };
    const handleOver = ({ target: element }) => {
      ring.toggleAttribute('data-hovering', element instanceof Element && !!element.closest('button, a, .interactive'));
    };

    window.addEventListener('mousemove', handleMove, { passive: true });
    window.addEventListener('mouseover', handleOver, { passive: true });
    return () => {
      cancelAnimationFrame(frame);
      window.removeEventListener('mousemove', handleMove);
      window.removeEventListener('mouseover', handleOver);
    };
  }, []);

  if (!hasMouse) return null;

  return (
    <div ref={ringRef} aria-hidden="true" className="group/ring fixed top-0 left-0 z-[100] pointer-events-none mix-blend-screen opacity-0 data-visible:opacity-100 transition-opacity duration-200">
      <div className="w-8 h-8 rounded-full border-2 border-[#66FCF1] flex items-center justify-center transition duration-200 group-data-hovering/ring:scale-150 group-data-hovering/ring:bg-[#66FCF1]/20">
        <div className="w-1 h-1 bg-[#66FCF1] rounded-full" />
      </div>
    </div>
  );
};

export default CursorTrail;
