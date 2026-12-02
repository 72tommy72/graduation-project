import { api } from '../api/client.js';
import { useAuth } from '../auth/AuthContext.jsx';

/** Saves the health profile ("PATCH" for some fields, "PUT" for all) and updates the user. */
export function useSaveHealth() {
  const { setUser } = useAuth();
  return async (method, body) => {
    const { data } = await api('/users/me/health-profile', { method, body });
    setUser(data.user);
    return data.user;
  };
}
