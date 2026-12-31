import { useEffect, useState } from 'react';

/** Becomes true when the element comes close to the visible part of the page, and stays true. */
export function useInView(ref, margin) {
  const [isInView, setIsInView] = useState(false);

  useEffect(() => {
    if (isInView || !ref.current) return;
    const observer = new IntersectionObserver(([entry]) => {
      if (entry.isIntersecting) setIsInView(true);
    }, { rootMargin: margin });
    observer.observe(ref.current);
    return () => observer.disconnect();
  }, [ref, margin, isInView]);

  return isInView;
}
