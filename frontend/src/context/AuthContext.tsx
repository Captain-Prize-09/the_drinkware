import { createContext, useCallback, useContext, useEffect, useState, type ReactNode } from 'react';
import { authApi } from '../services/store';
import type { User } from '../types';

interface AuthState {
  user: User | null;
  loading: boolean;
  login: (email: string, password: string) => Promise<User>;
  register: (input: Record<string, unknown>) => Promise<User>;
  logout: () => Promise<void>;
  refresh: () => Promise<void>;
  can: (permission: string) => boolean;
}

const AuthCtx = createContext<AuthState | null>(null);
export const useAuth = () => {
  const ctx = useContext(AuthCtx);
  if (!ctx) throw new Error('useAuth outside AuthProvider');
  return ctx;
};

export function AuthProvider({ children, onSessionChange }: { children: ReactNode; onSessionChange?: () => void }) {
  const [user, setUser] = useState<User | null>(null);
  const [loading, setLoading] = useState(true);

  const refresh = useCallback(async () => {
    try {
      setUser(await authApi.me());
    } catch {
      setUser(null);
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    void refresh();
  }, [refresh]);

  const value: AuthState = {
    user,
    loading,
    refresh,
    login: async (email, password) => {
      const u = await authApi.login(email, password);
      setUser(u);
      onSessionChange?.();
      return u;
    },
    register: async (input) => {
      const u = await authApi.register(input);
      setUser(u);
      onSessionChange?.();
      return u;
    },
    logout: async () => {
      await authApi.logout().catch(() => undefined);
      setUser(null);
      onSessionChange?.();
    },
    can: (p) => !!user?.permissions.includes(p),
  };
  return <AuthCtx.Provider value={value}>{children}</AuthCtx.Provider>;
}
