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
    ref.current?.focus();
    return () => {
      document.removeEventListener('keydown', handleKey);
      document.body.style.overflow = overflow;
      opener?.focus?.();
    };
  }, []);

  return { ref, role: 'dialog', 'aria-modal': true, tabIndex: -1 };
}
