import { createContext, useCallback, useContext, useEffect, useMemo, useState } from 'react';
import { api, getToken, setToken } from '../api/client';

const AuthContext = createContext(null);
export const useAuth = () => useContext(AuthContext);

export function AuthProvider({ children }) {
  const [user, setUser] = useState(null);
  const [config, setConfig] = useState({ open_time: '08:00', close_time: '18:00', slot_minutes: 30, short_notice_hours: 24, demo_mode: false,
    departments: [], blocks: [], sections: [], days: [], id_labels: { student: 'Roll Number', faculty: 'Faculty ID', lab_staff: 'Staff ID' } });
  const [booting, setBooting] = useState(true);

  const logout = useCallback(() => {
    setToken(null);
    setUser(null);
  }, []);

  useEffect(() => {
    let alive = true;
    (async () => {
      try { const cfg = await api('/config'); if (alive) setConfig(cfg); } catch { /* backend offline - login page will say so */ }
      if (getToken()) {
        try { const { user: me } = await api('/auth/me'); if (alive) setUser(me); } catch { setToken(null); }
      }
      if (alive) setBooting(false);
    })();
    const onExpired = () => logout();
    window.addEventListener('auth:expired', onExpired);
    return () => { alive = false; window.removeEventListener('auth:expired', onExpired); };
  }, [logout]);

  const login = useCallback(async (role, loginId, password) => {
    const { token, user: me } = await api('/auth/login', { method: 'POST', body: { role, login_id: loginId, password } });
    setToken(token);
    setUser(me);
    return me;
  }, []);

  const value = useMemo(() => ({ user, setUser, config, booting, login, logout }), [user, config, booting, login, logout]);
  return <AuthContext.Provider value={value}>{children}</AuthContext.Provider>;
}
