import { createContext, useCallback, useContext, useEffect, useMemo, useState, type ReactNode } from 'react';
import { useQueryClient } from '@tanstack/react-query';
import { useLocation } from 'react-router-dom';
import { api, setUnauthorizedHandler } from '@/services/api';

export interface CurrentUser {
  id: string;
  name: string;
  email: string;
  role: 'owner' | 'operations' | 'support' | 'designer' | 'production';
  roleName: string;
  title?: string;
  permissions: string[];
}

interface AuthState {
  user: CurrentUser | null;
  loading: boolean;
  login: (email: string, password: string) => Promise<void>;
  logout: () => Promise<void>;
  can: (...perms: string[]) => boolean;
  canAny: (...perms: string[]) => boolean;
}

const AuthContext = createContext<AuthState | null>(null);

export function AuthProvider({ children }: { children: ReactNode }) {
  const [user, setUser] = useState<CurrentUser | null>(null);
  const [loading, setLoading] = useState(true);
  const qc = useQueryClient();
  // The public catalogue (/products) needs no session, so don't ask for one until a staff page is opened.
  const isPublic = useLocation().pathname.startsWith('/products');
  const [checked, setChecked] = useState(false);

  useEffect(() => {
    setUnauthorizedHandler(() => {
      setUser(null);
      qc.clear();
    });
  }, [qc]);

  useEffect(() => {
    if (isPublic || checked) return;
    setChecked(true);
    api.get<CurrentUser>('/auth/me').then(setUser).catch(() => setUser(null)).finally(() => setLoading(false));
  }, [isPublic, checked]);

  const login = useCallback(async (email: string, password: string) => {
    qc.clear();
    setUser(await api.post<CurrentUser>('/auth/login', { email, password }));
  }, [qc]);

  const logout = useCallback(async () => {
    try { await api.post('/auth/logout'); } finally {
      setUser(null);
      qc.clear();
    }
  }, [qc]);

  const value = useMemo<AuthState>(() => {
    const set = new Set(user?.permissions ?? []);
    return {
      user, loading, login, logout,
      can: (...p) => p.every((x) => set.has(x)),
      canAny: (...p) => p.some((x) => set.has(x)),
    };
  }, [user, loading, login, logout]);

  return <AuthContext.Provider value={value}>{children}</AuthContext.Provider>;
}

export function useAuth() {
  const ctx = useContext(AuthContext);
  if (!ctx) throw new Error('useAuth must be used inside AuthProvider');
  return ctx;
}
