import { useLayoutEffect } from 'react';
import { useLocation, useNavigationType } from 'react-router-dom';

/**
 * A new page starts at its top. After the back button, the browser shows the place where the visitor was.
 * It stands before the pages and scrolls at once, because the gallery reads its place in the same moment.
 */
const ScrollToTop = () => {
  const { pathname } = useLocation();
  const isBack = useNavigationType() === 'POP';

  useLayoutEffect(() => {
    if (!isBack) window.scrollTo({ top: 0, behavior: 'instant' });
  }, [pathname, isBack]);

  return null;
};

export default ScrollToTop;
