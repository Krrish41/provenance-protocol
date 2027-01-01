import { useEffect, useRef } from 'react';

/**
 * Marks a place that goes up to the edge of the screen. While it is there, the menu bar has no ground of its own (see .bar
 * in index.css). Without `isWhole` that is only so as long as the page has not been scrolled, with it until the last screen
 * of the place moves up.
 */
const UnderBar = ({ isWhole = false }) => {
  const mark = useRef(null);
  useEffect(() => {
    const { dataset } = document.documentElement;
    const seen = new IntersectionObserver(([entry]) => {
      if (entry.isIntersecting) dataset.underBar = '';
      else delete dataset.underBar;
    }, { rootMargin: '0px 0px -95% 0px' });
    seen.observe(mark.current);
    return () => {
      seen.disconnect();
      delete dataset.underBar;
    };
  }, []);
  return <span ref={mark} aria-hidden="true" className={`absolute inset-x-0 top-0 pointer-events-none ${isWhole ? 'bottom-[calc(100lvh-1rem)]' : 'h-px'}`} />;
};

export default UnderBar;
