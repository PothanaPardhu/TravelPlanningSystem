import { createContext, useCallback, useContext, useEffect, useState } from 'react';
import { api, setAuthToken } from '../services/api.js';

const AuthContext = createContext({
  user: null,
  loading: true,
  trips: [],
  activeTripId: null,
  setActiveTripId: () => {},
  refreshTrips: async () => [],
  login: async () => {},
  register: async () => {},
  logout: async () => {},
  updateUserLocal: () => {},
  healthInfo: null,
});

export function AuthProvider({ children }) {
  const [user, setUser] = useState(null);
  const [loading, setLoading] = useState(true);
  const [trips, setTrips] = useState([]);
  const [activeTripId, setActiveTripId] = useState(null);
  const [healthInfo, setHealthInfo] = useState(null);

  const refreshTrips = useCallback(async () => {
    try {
      const res = await api.listTrips();
      const list = res.trips || [];
      setTrips(list);
      setActiveTripId((prev) => {
        if (prev && list.some((t) => t.id === prev)) return prev;
        return list[0]?.id || null;
      });
      return list;
    } catch {
      return [];
    }
  }, []);

  useEffect(() => {
    let active = true;
    async function bootstrap() {
      try {
        const [health, me] = await Promise.allSettled([api.health(), api.me()]);
        if (active && health.status === 'fulfilled') {
          setHealthInfo(health.value);
        }
        if (active && me.status === 'fulfilled' && me.value?.user) {
          setAuthToken(me.value.token);
          setUser(me.value.user);
          await refreshTrips();
        }
      } finally {
        if (active) setLoading(false);
      }
    }
    bootstrap();
    return () => {
      active = false;
    };
  }, [refreshTrips]);

  const login = useCallback(
    async (email, password) => {
      const res = await api.login({ email, password });
      setAuthToken(res.token);
      setUser(res.user);
      await refreshTrips();
      return res.user;
    },
    [refreshTrips]
  );

  const register = useCallback(
    async (payload) => {
      const res = await api.register(payload);
      setAuthToken(res.token);
      setUser(res.user);
      await refreshTrips();
      return res.user;
    },
    [refreshTrips]
  );

  const logout = useCallback(async () => {
    try {
      await api.logout();
    } catch {
      // ignore
    }
    setAuthToken(null);
    setUser(null);
    setTrips([]);
    setActiveTripId(null);
  }, []);

  const updateUserLocal = useCallback((nextUser) => {
    setUser(nextUser);
  }, []);

  return (
    <AuthContext.Provider
      value={{
        user,
        loading,
        trips,
        activeTripId,
        setActiveTripId,
        refreshTrips,
        login,
        register,
        logout,
        updateUserLocal,
        healthInfo,
      }}
    >
      {children}
    </AuthContext.Provider>
  );
}

export function useAuth() {
  return useContext(AuthContext);
}
