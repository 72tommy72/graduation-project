import { createContext, useCallback, useContext, useEffect, useMemo, useRef, useState } from 'react';
import * as client from '../api/client.js';
import { useToast } from '../components/Toasts.jsx';
import { t } from '../i18n/index.jsx';

const AuthContext = createContext(null);

export const useAuth = () => useContext(AuthContext);

export function AuthProvider({ children }) {
  // `exitTo` is where the route guard sends the browser after a deliberate sign-out.
  const [session, setSession] = useState({ user: null, exitTo: null });
  const [status, setStatus] = useState({ restoring: true, error: null });
  const [lastEmail, setLastEmail] = useState(''); // carried between sign-up / password pages
  const toast = useToast();
  const currentUser = useRef(null);
  currentUser.current = session.user;

  const setUser = useCallback((user) => setSession({ user, exitTo: null }), []);

  /** On first load, the httpOnly cookie (if any) brings the session back. */
  const restore = useCallback(async () => {
    setStatus({ restoring: true, error: null });
    try {
      await client.refreshSession();
      setStatus({ restoring: false, error: null });
    } catch (error) {
      // 401/403 just means "not signed in". Anything else is worth showing.
      setStatus({ restoring: false, error: [401, 403].includes(error.status) ? null : error });
    }
  }, []);

  useEffect(() => {
    client.configureApi({
      onUser: setUser,
      onSessionEnd: () => {
        if (!currentUser.current) return; // several requests can fail at once
        currentUser.current = null;
        toast(t('Your session ended. Please log in again.'), 'error');
        setSession({ user: null, exitTo: null });
      },
    });
    restore();
  }, [restore, setUser, toast]);

  /** Forgets the session in the browser. */
  const endSession = useCallback((exitTo = null) => {
    client.forgetToken();
    setSession({ user: null, exitTo });
  }, []);

  const logout = useCallback(async () => {
    try {
      await client.logout();
    } catch (error) {
      // The cookie is still valid if the server was not reached, so stay signed in.
      if (error.status === 0 || error.status >= 500) throw error;
    }
    endSession('/login');
  }, [endSession]);

  const value = useMemo(
    () => ({ ...session, ...status, setUser, restore, login: client.login, logout, endSession, lastEmail, setLastEmail }),
    [session, status, setUser, restore, logout, endSession, lastEmail],
  );

  return <AuthContext.Provider value={value}>{children}</AuthContext.Provider>;
}
