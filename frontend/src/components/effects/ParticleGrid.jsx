import { useEffect, useRef } from 'react';

const COUNT = 500;
const SPREAD = 100; // the dots fill a cube of this size around the origin
const CAMERA_Z = 50;
const NEAREST = 20; // closer to the camera, a dot would look like a large ball
const DOT_RADIUS = 0.15;
const FRAME_TIME = 1000 / 31; // 30 pictures a second look the same for slow dots and take half the work
const HALF_VIEW = Math.tan(Math.PI / 6); // 60 degree field of view

const between = (min, max) => min + Math.random() * (max - min);

const createDots = () => Array.from({ length: COUNT }, () => ({
  x: between(-SPREAD / 2, SPREAD / 2),
  y: between(-SPREAD / 2, SPREAD / 2),
  z: between(-SPREAD / 2, CAMERA_Z - NEAREST),
  speed: between(0.1, 0.6),
  offset: between(0, 100),
}));

/** 500 slowly floating dots in perspective, drawn on a plain 2D canvas. */
const ParticleGrid = () => {
  const canvasRef = useRef(null);

  useEffect(() => {
    const canvas = canvasRef.current;
    const context = canvas.getContext('2d');
    if (!context) return;

    const dots = createDots();
    const reducedMotion = window.matchMedia('(prefers-reduced-motion: reduce)');
    let frame = 0;
    let lastDraw = 0;

    const draw = (milliseconds) => {
      const { width, height } = canvas;
      const time = milliseconds / 1000;
      context.clearRect(0, 0, width, height);
      context.fillStyle = 'rgb(107, 140, 139)';

      for (const { x, y, z, speed, offset } of dots) {
        const distance = CAMERA_Z - (z + Math.sin(time * speed + offset) * 3);
        const scale = height / 2 / (HALF_VIEW * distance);
        const px = width / 2 + (x + Math.sin(time * speed * 2 + offset) * 3) * scale;
        const py = height / 2 - (y + Math.cos(time * speed * 2 + offset) * 3) * scale;
        const radius = DOT_RADIUS * scale;
        if (px < -radius || px > width + radius || py < -radius || py > height + radius) continue;

        context.beginPath();
        context.arc(px, py, radius, 0, Math.PI * 2);
        context.fill();
      }
    };

    const loop = (milliseconds) => {
      if (milliseconds - lastDraw >= FRAME_TIME) {
        lastDraw = milliseconds;
        draw(milliseconds);
      }
      frame = requestAnimationFrame(loop);
    };

    const start = () => {
      cancelAnimationFrame(frame);
      canvas.width = window.innerWidth;
      canvas.height = window.innerHeight;
      draw(lastDraw); // at once, because changing the size clears the canvas
      if (!reducedMotion.matches) frame = requestAnimationFrame(loop);
    };

    start();
    window.addEventListener('resize', start);
    reducedMotion.addEventListener('change', start);
    return () => {
      cancelAnimationFrame(frame);
      window.removeEventListener('resize', start);
      reducedMotion.removeEventListener('change', start);
    };
  }, []);

  return <canvas ref={canvasRef} aria-hidden="true" className="fixed inset-0 w-full h-full pointer-events-none" />;
};

export default ParticleGrid;
