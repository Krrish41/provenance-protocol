import { useSyncExternalStore } from 'react';

const query = window.matchMedia('(prefers-reduced-motion: reduce)');
const subscribe = (listener) => {
  query.addEventListener('change', listener);
  return () => query.removeEventListener('change', listener);
};

/** Whether the visitor has asked the system for less movement. */
export const useReducedMotion = () => useSyncExternalStore(subscribe, () => query.matches);
