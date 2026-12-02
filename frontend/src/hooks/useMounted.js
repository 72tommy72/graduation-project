import { useEffect, useRef } from 'react';

/** `mounted.current` tells async code whether the page is still on screen. */
export function useMounted() {
  const mounted = useRef(false);
  useEffect(() => {
    mounted.current = true;
    return () => {
      mounted.current = false;
    };
  }, []);
  return mounted;
}
