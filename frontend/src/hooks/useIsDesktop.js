import { useEffect, useState } from 'react';

const QUERY = '(min-width: 1024px)';

/** True on screens as wide as the desktop designs (the `lg` breakpoint). Phones get the phone designs. */
export function useIsDesktop() {
  const [match, setMatch] = useState(() => window.matchMedia(QUERY).matches);
  useEffect(() => {
    const list = window.matchMedia(QUERY);
    const update = () => setMatch(list.matches);
    list.addEventListener('change', update);
    update();
    return () => list.removeEventListener('change', update);
  }, []);
  return match;
}
