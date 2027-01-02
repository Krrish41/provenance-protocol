import { useEffect, useState } from 'react';

/** Whether the picture at this address has arrived completely. Shown earlier, it would build up from top to bottom. */
export const useLoaded = (address) => {
  const [loaded, setLoaded] = useState(null);

  useEffect(() => {
    if (!address) return undefined;
    let isWanted = true;
    const show = () => isWanted && setLoaded(address);
    const image = new Image();
    image.src = address;
    image.decode().then(show, show);
    return () => {
      isWanted = false;
    };
  }, [address]);

  return Boolean(address) && loaded === address;
};
