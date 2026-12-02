import { useEffect, useState } from 'react';
import { useLocation, useNavigate } from 'react-router-dom';

const parse = (hash) => new URLSearchParams(hash.slice(1)).get('token');

/** Reads `#token=…` from an email link and removes it from the address bar at once. */
export function useLinkToken() {
  const { hash, pathname } = useLocation();
  const navigate = useNavigate();
  const [token, setToken] = useState(() => parse(hash));

  useEffect(() => {
    const found = parse(hash);
    if (!found) return;
    setToken(found);
    navigate(pathname, { replace: true });
  }, [hash]); // eslint-disable-line react-hooks/exhaustive-deps

  return token;
}
