import { useEffect, useEffectEvent, useRef } from 'react';

/** Escape closes the dialog, the page behind it does not scroll, and focus moves in and back out. */
export function useDialog(onClose) {
  const ref = useRef(null);
  const close = useEffectEvent(onClose);

  useEffect(() => {
    const opener = document.activeElement;
    const { overflow } = document.body.style;
    const handleKey = (event) => {
      if (event.key === 'Escape') close();
    };

    document.addEventListener('keydown', handleKey);
    document.body.style.overflow = 'hidden';
    // Without "preventScroll" the page behind the dialog moves, and the gallery would stand at another piece afterwards.
    ref.current?.focus({ preventScroll: true });
    return () => {
      document.removeEventListener('keydown', handleKey);
      document.body.style.overflow = overflow;
      opener?.focus?.({ preventScroll: true });
    };
  }, []);

  return { ref, role: 'dialog', 'aria-modal': true, tabIndex: -1 };
}
