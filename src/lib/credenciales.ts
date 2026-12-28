import { adminFetch } from './api';
import { tienePermisosDeOwner } from './roles';

/**
 * El repositorio de credenciales (solo owner). El servidor es la barrera: pide el
 * rol y, para cualquier secreto, un pase de 5 minutos que se saca con la
 * contraseña del panel. El pase vive solo en memoria, nunca en el navegador.
 */
export const CATEGORIAS = [
  { id: 'code', label: 'Código' },
  { id: 'email', label: 'Correo' },
  { id: 'cloud', label: 'Nube y servidores' },
  { id: 'payments', label: 'Pagos' },
  { id: 'stores', label: 'Tiendas de apps' },
  { id: 'domain', label: 'Dominios' },
  { id: 'social', label: 'Redes sociales' },
  { id: 'other', label: 'Otros' },
] as const;

export const MAX_ADJUNTO_BYTES = 2 * 1024 * 1024;

export interface Credencial {
  id: string;
  platform: string;
  category: string;
  username: string;
  url: string;
  fileCount: number;
  updatedAt: string;
  updatedBy: string;
}

export interface CampoExtra { name: string; value: string }
export interface Adjunto { id: string; name: string; size: number }
export interface Detalle { password: string; notes: string; fields: CampoExtra[]; files: Adjunto[] }

export interface Borrador {
  platform: string;
  category: string;
  username: string;
  url: string;
  /** Al editar, vacía = conservar la que hay. */
  password: string;
  notes: string;
  fields: CampoExtra[];
}

export const borradorVacio = (): Borrador => ({
  platform: '', category: 'other', username: '', url: '', password: '', notes: '', fields: [],
});

/** El owner y el admin (que tiene sus permisos). El servidor vuelve a comprobarlo contra la base. */
export const puedeVerCredenciales = (rol: string | null | undefined): boolean => tienePermisosDeOwner(rol);

export const etiquetaDeCategoria = (id: string): string =>
  CATEGORIAS.find((c) => c.id === id)?.label ?? 'Otros';

const sinTildes = (s: string) => s.normalize('NFD').replace(/[̀-ͯ]/g, '').toLowerCase();

/** Busca en plataforma, usuario, URL y categoría; no distingue tildes ni mayúsculas. */
export function filtrar(lista: Credencial[], busqueda: string, categoria: string): Credencial[] {
  const q = sinTildes(busqueda.trim());
  return lista.filter((c) =>
    (!categoria || c.category === categoria) &&
    (!q || sinTildes(`${c.platform} ${c.username} ${c.url} ${etiquetaDeCategoria(c.category)}`).includes(q)));
}

/**
 * La URL como enlace, solo si es web. Un `javascript:` guardado por error (o a
 * propósito) no puede acabar en un `href`.
 */
export function enlaceSeguro(url: string): string | null {
  const limpia = url.trim();
  if (/^https?:\/\//i.test(limpia)) return limpia;
  return /^[\w-]+(\.[\w-]+)+(\/\S*)?$/.test(limpia) ? `https://${limpia}` : null;
}

export function tiempoRestante(ms: number): string {
  const s = Math.max(0, Math.ceil(ms / 1000));
  return `${Math.floor(s / 60)}:${String(s % 60).padStart(2, '0')}`;
}

export const codigoDeError = (e: unknown): string | undefined =>
  (e as { data?: { errorCode?: string } } | null)?.data?.errorCode;

export function archivoABase64(archivo: Blob): Promise<string> {
  return new Promise((ok, mal) => {
    const lector = new FileReader();
    lector.onload = () => ok(String(lector.result).split(',')[1] ?? '');
    lector.onerror = () => mal(new Error('No se pudo leer el archivo'));
    lector.readAsDataURL(archivo);
  });
}

export const base64ABytes = (b64: string) => Uint8Array.from(atob(b64), (c) => c.charCodeAt(0));

// ── Llamadas ─────────────────────────────────────────────────────────────────

const conCabecera = (pase: string, resto: RequestInit = {}): RequestInit =>
  ({ ...resto, headers: { 'X-Vault-Token': pase } });

export const listarCredenciales = (): Promise<{ credentials: Credencial[] }> => adminFetch('/vault');

export const desbloquear = (password: string): Promise<{ token: string; expiresInSeconds: number }> =>
  adminFetch('/vault/unlock', { method: 'POST', body: JSON.stringify({ password }) });

export const leerSecretos = (pase: string, id: string): Promise<Detalle> =>
  adminFetch(`/vault/${id}/secrets`, conCabecera(pase));

export const guardarCredencial = (pase: string, borrador: Borrador, id?: string) =>
  adminFetch(id ? `/vault/${id}` : '/vault',
    conCabecera(pase, { method: id ? 'PATCH' : 'POST', body: JSON.stringify(borrador) }));

export const eliminarCredencial = (pase: string, id: string) =>
  adminFetch(`/vault/${id}`, conCabecera(pase, { method: 'DELETE' }));

export const subirAdjunto = (pase: string, id: string, name: string, contentBase64: string) =>
  adminFetch(`/vault/${id}/files`,
    conCabecera(pase, { method: 'POST', body: JSON.stringify({ name, contentBase64 }) }));

export const bajarAdjunto = (pase: string, id: string, fileId: string): Promise<{ name: string; contentBase64: string }> =>
  adminFetch(`/vault/${id}/files/${fileId}`, conCabecera(pase));

export const eliminarAdjunto = (pase: string, id: string, fileId: string) =>
  adminFetch(`/vault/${id}/files/${fileId}`, conCabecera(pase, { method: 'DELETE' }));
