import { useEffect } from 'react';
import { useLocation, useNavigationType } from 'react-router-dom';

/** A new page starts at its top. After the back button, the browser shows the place where the visitor was. */
const ScrollToTop = () => {
  const { pathname } = useLocation();
  const isBack = useNavigationType() === 'POP';

  useEffect(() => {
    if (!isBack) window.scrollTo(0, 0);
  }, [pathname, isBack]);

  return null;
};

export default ScrollToTop;
