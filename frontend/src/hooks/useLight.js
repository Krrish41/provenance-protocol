import { useEffect, useState } from 'react';
import { lightOfPicture, NO_LIGHT } from '../seal/light';
import { loadPicture } from '../seal/loadPicture';

/**
 * The colour in which a picture shines, as a style for the element that takes it on: classes can use var(--light).
 * `known` is the colour if it is clear already.
 */
export function useLight(src, known) {
  const [found, setFound] = useState({}); // { src, light }

  useEffect(() => {
    if (!src || known) return;
    let isGone = false;
    loadPicture(src)
      .then((picture) => { if (!isGone) setFound({ src, light: lightOfPicture(picture) }); })
      .catch(() => {}); // some addresses do not allow to read the colours, then the page keeps its own
    return () => { isGone = true; };
  }, [src, known]);

  const light = known ?? (src && found.src === src ? found.light : NO_LIGHT);
  return { '--light': `rgb(${light.map((value) => Math.round(value * 255)).join(' ')})` };
}
