'use client';

export type AdminRole = 'owner' | 'admin' | 'developer' | 'support' | 'operations' | 'analyst' | 'finance';

export interface AdminUser {
  id: string;
  email: string;
  name: string;
  role: AdminRole;
}

const TOKEN_KEY = 'urbont_admin_token';
const USER_KEY = 'urbont_admin_user';

export function getToken(): string | null {
  return localStorage.getItem(TOKEN_KEY);
}

export function setToken(token: string) {
  localStorage.setItem(TOKEN_KEY, token);
}

export function removeToken() {
  localStorage.removeItem(TOKEN_KEY);
}

export function getUser(): AdminUser | null {
  const userStr = localStorage.getItem(USER_KEY);
  if (!userStr) return null;
  try {
    return JSON.parse(userStr) as AdminUser;
  } catch {
    return null;
  }
}

export function setUser(user: AdminUser) {
  localStorage.setItem(USER_KEY, JSON.stringify(user));
}

export function removeUser() {
  localStorage.removeItem(USER_KEY);
}

const API_BASE = '/api/admin';

/**
 * Igual que `adminFetch` pero contra `/api/<ruta>` en vez de `/api/admin/<ruta>`.
 * Algunos endpoints protegidos por el JWT de admin viven fuera del router de
 * admin —`/api/notifications/broadcast` entre ellos— y `adminFetch` les
 * antepondría un `/admin` que no existe.
 */
export async function apiFetch(endpoint: string, options: RequestInit = {}): Promise<any> {
  return adminFetch(endpoint, options, '/api');
}

export async function adminFetch(endpoint: string, options: RequestInit = {}, base: string = API_BASE): Promise<any> {
  const token = getToken();
  
  const headers = new Headers(options.headers);
  headers.set('Content-Type', 'application/json');
  if (token) {
    headers.set('Authorization', `Bearer ${token}`);
  }

  const response = await fetch(`${base}${endpoint}`, {
    ...options,
    headers,
  });

  if (response.status === 401) {
    removeToken();
    removeUser();
    window.location.href = '/login';
    throw new Error('Unauthorized');
  }

  const contentType = response.headers.get('content-type');
  if (contentType && contentType.includes('application/json')) {
    const data = await response.json();
    if (!response.ok) {
      // El backend responde `{ error }`; sólo algunas rutas mandan `message`.
      // Leer únicamente `message` convertía todos los fallos en un «API Error»
      // genérico y tiraba a la basura mensajes que existen para ser leídos, como
      // el 409 de «no puedes desactivar la última zona activa».
      // Se conserva el cuerpo entero (`data`) y el código HTTP (`status`): algunas rutas
      // devuelven algo más que un mensaje, como la lista de problemas de un paquete de
      // carros rechazado. Quien sólo lee `.message` no nota la diferencia.
      const error = new Error(data.error || data.message || 'API Error') as Error & { status?: number; data?: unknown };
      error.status = response.status;
      error.data = data;
      throw error;
    }
    return data;
  }

  if (!response.ok) {
    throw new Error('API Error');
  }

  return response.text();
}
