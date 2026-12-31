import { useMemo } from 'react';

/** Event handlers for a box. The element with the class "tilt" inside it leans towards the mouse, by up to `degrees`. */
export function useTilt(degrees) {
  return useMemo(() => ({
    onPointerMove: ({ currentTarget, clientX, clientY, pointerType }) => {
      if (pointerType !== 'mouse') return;
      const { left, top, width, height } = currentTarget.getBoundingClientRect();
      const [x, y] = [(clientX - left) / width - 0.5, (clientY - top) / height - 0.5];
      const { style } = currentTarget.querySelector('.tilt');
      style.setProperty('--turn-x', `${(-y * 2 * degrees).toFixed(2)}deg`);
      style.setProperty('--turn-y', `${(x * 2 * degrees).toFixed(2)}deg`);
      style.setProperty('--light', `${(x * 60).toFixed(1)}%`);
    },
    onPointerLeave: ({ currentTarget }) => {
      const { style } = currentTarget.querySelector('.tilt');
      for (const name of ['--turn-x', '--turn-y', '--light']) style.removeProperty(name);
    },
  }), [degrees]);
}
