'use client';

import React, { createContext, useCallback, useContext, useState, useEffect } from 'react';
import { useRouter } from 'next/navigation';
import { getToken, getUser, setToken, setUser, removeToken, removeUser, type AdminUser, adminFetch } from '@/lib/api';

interface AuthContextType {
  user: AdminUser | null;
  /**
   * Los módulos a los que entra el rol de quien está dentro, según el servidor. `null` mientras no
   * contesta o si es una API vieja que no lo sabe: en ese caso el menú usa la tabla de siempre.
   */
  modules: string[] | null;
  /** Vuelve a pedirle al servidor los módulos (tras guardar la matriz). */
  refreshAccess: () => Promise<void>;
  isLoading: boolean;
  login: (token: string, user: AdminUser) => void;
  logout: () => Promise<void>;
}

/** Cada cuánto se renueva lo que el owner cambia en «Permisos por rol», además de al volver a la pestaña. */
const REFRESCO_DE_ACCESOS_MS = 5 * 60 * 1000;

const AuthContext = createContext<AuthContextType | undefined>(undefined);

export function AuthProvider({ children }: { children: React.ReactNode }) {
  const [user, setUserState] = useState<AdminUser | null>(null);
  const [isLoading, setIsLoading] = useState(true);
  const [modules, setModules] = useState<string[] | null>(null);
  const router = useRouter();

  const refreshAccess = useCallback(async () => {
    try {
      const r = await adminFetch('/auth/access');
      if (Array.isArray(r?.modules)) setModules(r.modules as string[]);
    } catch {
      // API vieja, sin red o error: se conserva lo último (o `null` → la tabla de siempre). Nunca
      // se quita acceso por no poder preguntar.
    }
  }, []);

  useEffect(() => {
    const initAuth = () => {
      const token = getToken();
      const storedUser = getUser();
      
      if (token && storedUser) {
        setUserState(storedUser);
      } else {
        removeToken();
        removeUser();
      }
      setIsLoading(false);
    };

    initAuth();
  }, []);

  const hayUsuario = user !== null;
  useEffect(() => {
    if (!hayUsuario) { setModules(null); return; }
    void refreshAccess();
    const cada = setInterval(() => { void refreshAccess(); }, REFRESCO_DE_ACCESOS_MS);
    const alVolver = () => { if (document.visibilityState === 'visible') void refreshAccess(); };
    document.addEventListener('visibilitychange', alVolver);
    return () => { clearInterval(cada); document.removeEventListener('visibilitychange', alVolver); };
  }, [hayUsuario, refreshAccess]);

  const login = (token: string, newUser: AdminUser) => {
    setToken(token);
    setUser(newUser);
    setUserState(newUser);
    router.push('/');
  };

  const logout = async () => {
    try {
      await adminFetch('/auth/logout', { method: 'POST' });
    } catch (err) {
      console.error('Logout error', err);
    } finally {
      removeToken();
      removeUser();
      setUserState(null);
      router.push('/login');
    }
  };

  return (
    <AuthContext.Provider value={{ user, modules, refreshAccess, isLoading, login, logout }}>
      {children}
    </AuthContext.Provider>
  );
}

export function useAuth() {
  const context = useContext(AuthContext);
  if (context === undefined) {
    throw new Error('useAuth must be used within an AuthProvider');
  }
  return context;
}
