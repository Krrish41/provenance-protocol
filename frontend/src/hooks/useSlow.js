import { useEffect, useState } from 'react';

/** Becomes true when something takes longer than usual. `key` stands for what is waited for, or null for nothing. */
export function useSlow(key, after = 6000) {
  const [slowKey, setSlowKey] = useState(null);

  useEffect(() => {
    if (key === null) return;
    const timer = setTimeout(() => setSlowKey(key), after);
    return () => clearTimeout(timer);
  }, [key, after]);

  return key !== null && slowKey === key;
}
