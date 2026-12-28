/**
 * A qué módulos del panel entra cada rol. El servidor manda la matriz (`/auth/access` para el menú
 * de quien está dentro, `/auth/role-access` para la pestaña «Permisos por rol»); aquí vive lo que
 * no necesita pantalla: qué módulo es una ruta, qué hacer si el servidor es una versión vieja que
 * no responde, y los cambios de la matriz que se edita.
 *
 * Mientras el servidor no conteste, vale la tabla de siempre (`NAV_ITEMS[].roles`): el panel nuevo
 * con una API vieja se comporta exactamente como antes.
 */
import { tieneRol } from './roles';

export type GrupoDeModulo = 'main' | 'ops' | 'admin';
/** Rol → ids de los módulos a los que entra. */
export type Matriz = Record<string, string[]>;

export interface ModuloDeAcceso {
  id: string;
  label: string;
  group: GrupoDeModulo;
  /** Solo owner y admin; no se edita. */
  fixed: boolean;
  defaultRoles: string[];
}

/** Qué hace el servidor con la matriz: nada, solo registrar lo que bloquearía, o bloquear. */
export type ModoDeAcceso = 'off' | 'log' | 'on';

export const MODOS: readonly { id: ModoDeAcceso; titulo: string; detalle: string }[] = [
  { id: 'off', titulo: 'Solo el panel', detalle: 'El panel oculta módulos y pantallas. La API no bloquea nada.' },
  { id: 'log', titulo: 'Probar', detalle: 'La API registra en sus logs lo que bloquearía, pero deja pasar todo. Úsalo unos días antes de bloquear.' },
  { id: 'on', titulo: 'Bloquear', detalle: 'La API responde 403 si un rol llama a un módulo sin permiso, aunque escriba la URL o use otra herramienta.' },
];

export interface RespuestaDeAccesos {
  roles: string[];
  modules: ModuloDeAcceso[];
  matrix: Matriz;
  defaults: Matriz;
  /** ¿Quien mira puede guardar? Solo el owner. */
  editable: boolean;
  mode: ModoDeAcceso;
}

/** Lo mínimo que se necesita de un ítem del menú. */
export interface ItemDeMenu {
  name: string;
  href: string;
  roles: readonly string[];
}

export const GRUPOS: readonly { id: GrupoDeModulo; label: string }[] = [
  { id: 'main', label: 'General' },
  { id: 'ops', label: 'Operaciones' },
  { id: 'admin', label: 'Administración' },
];

/** El módulo al que pertenece una ruta del panel: el ítem del menú de `href` más largo que la contiene. */
export function moduloDeRuta(ruta: string, items: readonly ItemDeMenu[]): string | null {
  const limpia = '/' + ruta.split('?')[0].replace(/^\/+/, '').replace(/\/+$/, '');
  let mejor: ItemDeMenu | null = null;
  for (const it of items) {
    const coincide = it.href === '/' ? limpia === '/' : limpia === it.href || limpia.startsWith(it.href + '/');
    if (coincide && (!mejor || it.href.length > mejor.href.length)) mejor = it;
  }
  return mejor ? mejor.name : null;
}

/**
 * Los módulos de quien está dentro. Con la respuesta del servidor, esa; sin ella (API vieja, o
 * todavía cargando), la tabla de siempre.
 */
export function modulosPermitidos(items: readonly ItemDeMenu[], rol: string | null | undefined, delServidor: readonly string[] | null | undefined): string[] {
  if (Array.isArray(delServidor)) return [...delServidor];
  return items.filter((i) => tieneRol(i.roles, rol)).map((i) => i.name);
}

/**
 * ¿Puede ver esta ruta? Solo se niega cuando el servidor ya dijo qué módulos tiene (`delServidor`)
 * y la ruta es de uno que no está; sin respuesta del servidor, o en una ruta que no es de ningún
 * módulo, se deja entrar como siempre (el servidor sigue siendo quien protege los datos).
 */
export function puedeEntrar(ruta: string, items: readonly ItemDeMenu[], delServidor: readonly string[] | null | undefined): boolean {
  if (!Array.isArray(delServidor)) return true;
  const modulo = moduloDeRuta(ruta, items);
  return modulo === null || delServidor.includes(modulo);
}

/** La ruta del primer módulo del menú al que sí entra, o null si no tiene ninguno. */
export function primeraRutaPermitida(items: readonly ItemDeMenu[], permitidos: readonly string[]): string | null {
  return items.find((i) => permitidos.includes(i.name))?.href ?? null;
}

// ── La matriz que se edita ──────────────────────────────────────────────────

export type MotivoDeBloqueo = 'owner' | 'fijo' | 'solo-lectura';

/** Por qué una casilla no se puede cambiar, o null si sí. */
export function motivoDeBloqueo(modulo: Pick<ModuloDeAcceso, 'fixed'>, rol: string, editable: boolean): MotivoDeBloqueo | null {
  if (rol === 'owner') return 'owner';
  if (modulo.fixed) return 'fijo';
  if (!editable) return 'solo-lectura';
  return null;
}

export const tieneAcceso = (matriz: Matriz, rol: string, modulo: string): boolean => (matriz[rol] ?? []).includes(modulo);

/** Una copia de la matriz con la casilla cambiada. Respeta el orden del catálogo. */
export function alternar(matriz: Matriz, modulos: readonly ModuloDeAcceso[], rol: string, modulo: string): Matriz {
  const actuales = new Set(matriz[rol] ?? []);
  if (actuales.has(modulo)) actuales.delete(modulo); else actuales.add(modulo);
  return { ...matriz, [rol]: modulos.map((m) => m.id).filter((id) => actuales.has(id)) };
}

/** Devuelve un rol a los valores de fábrica. */
export const restaurarRol = (matriz: Matriz, defaults: Matriz, rol: string): Matriz => ({ ...matriz, [rol]: [...(defaults[rol] ?? [])] });

const mismosModulos = (a: readonly string[] = [], b: readonly string[] = []): boolean => a.length === b.length && a.every((x) => b.includes(x));

/** ¿Un rol ya está como de fábrica? */
export const esPorDefecto = (matriz: Matriz, defaults: Matriz, rol: string): boolean => mismosModulos(matriz[rol], defaults[rol]);

/** Los roles cuya lista cambió respecto a lo guardado. */
export function rolesCambiados(original: Matriz, editada: Matriz, roles: readonly string[]): string[] {
  return roles.filter((r) => r !== 'owner' && !mismosModulos(original[r], editada[r]));
}

/** Lo que se manda al guardar: solo los roles que cambiaron. Vacío si no hay nada que guardar. */
export function cambiosParaGuardar(original: Matriz, editada: Matriz, roles: readonly string[]): Matriz {
  const salida: Matriz = {};
  for (const r of rolesCambiados(original, editada, roles)) salida[r] = [...(editada[r] ?? [])];
  return salida;
}

/** Los módulos por grupo, en el orden del menú. */
export function agruparModulos(modulos: readonly ModuloDeAcceso[]): { id: GrupoDeModulo; label: string; modulos: ModuloDeAcceso[] }[] {
  return GRUPOS.map((g) => ({ ...g, modulos: modulos.filter((m) => m.group === g.id) })).filter((g) => g.modulos.length > 0);
}

/**
 * El cuerpo del PUT: la matriz con solo los roles que cambiaron y/o el modo si cambió. `null` si no
 * hay nada que guardar.
 */
export function cuerpoParaGuardar(
  original: { matrix: Matriz; roles: readonly string[]; mode: ModoDeAcceso },
  editada: Matriz,
  modoEditado: ModoDeAcceso,
): { matrix?: Matriz; mode?: ModoDeAcceso } | null {
  const matrix = cambiosParaGuardar(original.matrix, editada, original.roles);
  const cuerpo: { matrix?: Matriz; mode?: ModoDeAcceso } = {};
  if (Object.keys(matrix).length > 0) cuerpo.matrix = matrix;
  if (modoEditado !== original.mode) cuerpo.mode = modoEditado;
  return cuerpo.matrix || cuerpo.mode ? cuerpo : null;
}
