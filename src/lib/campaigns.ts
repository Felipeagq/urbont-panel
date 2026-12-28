/**
 * Descuentos corporativos: lo que el panel necesita antes de hablar con la API.
 *
 * La cuenta NO vive aquí: el simulador la pide al servidor (`/campaigns/simulate`),
 * que es el mismo código que cobra. Aquí sólo hay formatos, el color del margen,
 * los permisos (cosméticos: el servidor responde 403) y el borrador del formulario.
 */

import { tieneRol } from './roles';

// ── Quién puede qué ─────────────────────────────────────────────────────────

const ROLES_QUE_EDITAN = ['owner', 'operations'];
const ROLES_QUE_VEN = ['owner', 'operations', 'finance'];

export const puedeEditarCampanas = (rol: string | null | undefined): boolean => tieneRol(ROLES_QUE_EDITAN, rol);
export const puedeVerCampanas = (rol: string | null | undefined): boolean => tieneRol(ROLES_QUE_VEN, rol);

// ── Lo que devuelve la API ──────────────────────────────────────────────────

export type EstadoCampana = 'draft' | 'active' | 'blocked' | 'inactive';

/** Dónde se puede usar un código. El servidor lo comprueba en cada cobro. */
export type TipoDeServicio = 'on_demand' | 'scheduled' | 'hourly' | 'airport' | 'valet';

export const TIPOS_DE_SERVICIO: ReadonlyArray<{ id: TipoDeServicio; etiqueta: string; ayuda: string }> = [
  { id: 'on_demand', etiqueta: 'On demand', ayuda: 'Viaje inmediato desde la app' },
  { id: 'scheduled', etiqueta: 'Reserva', ayuda: 'Viaje programado con fecha y hora' },
  { id: 'hourly', etiqueta: 'Por hora', ayuda: 'Chofer a disposición por horas' },
  { id: 'airport', etiqueta: 'Aeropuerto / puerto', ayuda: 'Viaje desde o hacia el aeropuerto o el puerto' },
  { id: 'valet', etiqueta: 'Valet', ayuda: 'Viaje despachado por el valet de un hotel' },
];

export const TODOS_LOS_SERVICIOS: TipoDeServicio[] = TIPOS_DE_SERVICIO.map((t) => t.id);

/** «Todos» si están todos; si no, los nombres separados por coma. */
export function etiquetaDeServicios(tipos: readonly TipoDeServicio[] | null | undefined): string {
  const lista = tipos && tipos.length ? tipos : TODOS_LOS_SERVICIOS;
  if (TODOS_LOS_SERVICIOS.every((t) => lista.includes(t))) return 'Todos los servicios';
  return TIPOS_DE_SERVICIO.filter((t) => lista.includes(t.id)).map((t) => t.etiqueta).join(', ');
}

/**
 * De quién es el código: de una empresa (se activa con la empresa aprobada) o una
 * promoción de Urbont (Navidad, una temporada), sin empresa ni verificación y con
 * el descuento a cargo de Urbont. En una promoción, `companyName` es su nombre.
 */
export type TipoDeCampana = 'corporate' | 'promotion';

export const ETIQUETA_TIPO: Record<TipoDeCampana, string> = {
  corporate: 'Empresa',
  promotion: 'Promoción',
};

/** Un backend anterior a las promociones no manda el tipo: es de empresa. */
export const tipoDe = (c: { kind?: TipoDeCampana }): TipoDeCampana => c.kind ?? 'corporate';

export interface Campana {
  id: string;
  code: string;
  kind?: TipoDeCampana;
  /** La empresa registrada (Corporate Accounts). `null` en las campañas anteriores. */
  accountId: string | null;
  companyName: string;
  eventName: string | null;
  /** En %, como se teclea. */
  discountPct: number;
  retentionPct: number;
  companyRebatePct: number;
  /** Quién asume el descuento, derivado de companyRebatePct por el servidor. */
  costBearer?: 'urbont' | 'company' | 'shared';
  startsAt: string | null;
  expiresAt: string | null;
  maxServices: number | null;
  maxPerUser: number | null;
  minMarginUsd: number | null;
  minMarginPct: number | null;
  discountBase: 'recorrido';
  serviceTypes: TipoDeServicio[];
  status: EstadoCampana;
  blockReason: string | null;
}

export interface Resumen {
  rides: number;
  fare: number;
  discounts: number;
  revenue: number;
  tax: number;
  charged: number;
  driverPayouts: number;
  urbontRetained: number;
  /** Lo que las empresas le devuelven a Urbont: hay que facturárselo. */
  companyOwes?: number;
  margin: number;
  marginPct: number;
  belowMin: number;
  losses: number;
  refunded: number;
  pending: number;
}

export interface CampanaConResumen extends Campana { stats: Resumen }

export interface Desglose {
  fare: number;
  ride: number;
  discount: number;
  discountedFare: number;
  tax: number;
  charged: number;
  driverPayout: number;
  valet: number;
  urbontCommission: number;
  processing: number;
  rebate: number;
  margin: number;
  marginPct: number;
  retentionPct: number;
  belowMin: boolean;
  loss: boolean;
}

export interface Advertencia { code: string; message: string; ride?: number; margin?: number }

// ── Formatos ────────────────────────────────────────────────────────────────

const FORMATO_USD = new Intl.NumberFormat('en-US', { style: 'currency', currency: 'USD' });

export const usd = (n: number | null | undefined): string => FORMATO_USD.format(Number(n) || 0);
export const pct = (n: number | null | undefined): string =>
  `${(Number(n) || 0).toLocaleString('es-CO', { maximumFractionDigits: 2 })} %`;

/**
 * Los nombres que pidió el cliente: activar, suspender o cancelar el código.
 * En la base siguen siendo `blocked` (suspendida, con motivo, se reanuda) e
 * `inactive` (cancelada: es definitivo).
 */
export const ETIQUETA_ESTADO: Record<EstadoCampana, string> = {
  draft: 'Borrador',
  active: 'Activa',
  blocked: 'Suspendida',
  inactive: 'Cancelada',
};

export const COLOR_ESTADO: Record<EstadoCampana, string> = {
  draft: 'bg-gray-100 text-gray-700',
  active: 'bg-emerald-100 text-emerald-800',
  blocked: 'bg-red-100 text-red-800',
  inactive: 'bg-slate-100 text-slate-500',
};

/** Verde: deja dinero sobre el mínimo. Ámbar: bajo el mínimo. Rojo: pierde. */
export type Semaforo = 'verde' | 'ambar' | 'rojo';

export function semaforo(d: Pick<Desglose, 'loss' | 'belowMin'>): Semaforo {
  if (d.loss) return 'rojo';
  if (d.belowMin) return 'ambar';
  return 'verde';
}

/** El peor color de una lista de advertencias (las de la API). */
export function semaforoDeAdvertencias(w: Advertencia[] | null | undefined): Semaforo {
  if (!w?.length) return 'verde';
  return w.some((x) => x.code === 'LOSS') ? 'rojo' : 'ambar';
}

export const COLOR_SEMAFORO: Record<Semaforo, string> = {
  verde: 'bg-emerald-50 border-emerald-200 text-emerald-800',
  ambar: 'bg-amber-50 border-amber-200 text-amber-800',
  rojo: 'bg-red-50 border-red-200 text-red-800',
};

/** Las fechas de la campaña para la lista: «Sin fechas», «Desde…», «Hasta…» o el rango. */
export function vigencia(c: Pick<Campana, 'startsAt' | 'expiresAt'>): string {
  const f = (iso: string) => new Date(iso).toLocaleDateString('es-CO', { day: '2-digit', month: 'short', year: 'numeric' });
  if (c.startsAt && c.expiresAt) return `${f(c.startsAt)} – ${f(c.expiresAt)}`;
  if (c.startsAt) return `Desde ${f(c.startsAt)}`;
  if (c.expiresAt) return `Hasta ${f(c.expiresAt)}`;
  return 'Sin fechas';
}

// ── El formulario ───────────────────────────────────────────────────────────

/** Todo en texto, como lo tienen los inputs. */
export interface Borrador {
  kind: TipoDeCampana;
  /** La empresa registrada; vacío = sin empresa (una promoción, o una campaña antigua). */
  accountId: string;
  companyName: string;
  eventName: string;
  code: string;
  discountPct: string;
  retentionPct: string;
  companyRebatePct: string;
  startsAt: string;
  expiresAt: string;
  maxServices: string;
  maxPerUser: string;
  minMarginUsd: string;
  minMarginPct: string;
  serviceTypes: TipoDeServicio[];
}

/** El descuento con el que arranca una campaña nueva (lo pidió el cliente). Se edita. */
export const DESCUENTO_INICIAL = 20;

export const borradorVacio = (kind: TipoDeCampana = 'corporate'): Borrador => ({
  kind, accountId: '', companyName: '', eventName: '', code: '', discountPct: String(DESCUENTO_INICIAL), retentionPct: '', companyRebatePct: '0',
  startsAt: '', expiresAt: '', maxServices: '', maxPerUser: '', minMarginUsd: '', minMarginPct: '',
  serviceTypes: [...TODOS_LOS_SERVICIOS],
});

/** ISO → valor de un `<input type="datetime-local">`, en la hora del navegador. */
export function aInputFecha(iso: string | null): string {
  if (!iso) return '';
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return '';
  const p = (n: number) => String(n).padStart(2, '0');
  return `${d.getFullYear()}-${p(d.getMonth() + 1)}-${p(d.getDate())}T${p(d.getHours())}:${p(d.getMinutes())}`;
}

const texto = (n: number | null | undefined) => (n === null || n === undefined ? '' : String(n));

export function borradorDeCampana(c: Campana): Borrador {
  return {
    kind: tipoDe(c),
    accountId: c.accountId ?? '',
    companyName: c.companyName,
    eventName: c.eventName ?? '',
    code: c.code,
    discountPct: texto(c.discountPct),
    retentionPct: texto(c.retentionPct),
    companyRebatePct: texto(c.companyRebatePct),
    startsAt: aInputFecha(c.startsAt),
    expiresAt: aInputFecha(c.expiresAt),
    maxServices: texto(c.maxServices),
    maxPerUser: texto(c.maxPerUser),
    minMarginUsd: texto(c.minMarginUsd),
    minMarginPct: texto(c.minMarginPct),
    serviceTypes: c.serviceTypes?.length ? [...c.serviceTypes] : [...TODOS_LOS_SERVICIOS],
  };
}

/**
 * El cuerpo para la API. Los vacíos van como `null` (sin límite, sin fecha) y
 * las fechas, de la hora local del navegador a ISO. La validación la hace el
 * servidor, que responde con el campo que falla.
 */
export function cuerpoDelBorrador(b: Borrador): Record<string, unknown> {
  const fecha = (s: string) => (s.trim() ? new Date(s).toISOString() : null);
  const vacioANull = (s: string) => (s.trim() === '' ? null : s.trim());
  // Con empresa, el nombre lo pone el servidor (el comercial de la empresa). Una
  // promoción no tiene empresa ni devolución: su nombre se teclea.
  const promocion = b.kind === 'promotion';
  const empresa = !promocion && b.accountId
    ? { accountId: b.accountId }
    : { accountId: null, companyName: b.companyName.trim() };
  return {
    kind: b.kind,
    ...empresa,
    eventName: b.eventName.trim() || null,
    code: b.code.trim().toUpperCase(),
    discountPct: vacioANull(b.discountPct),
    retentionPct: vacioANull(b.retentionPct),
    companyRebatePct: promocion ? 0 : vacioANull(b.companyRebatePct) ?? 0,
    startsAt: fecha(b.startsAt),
    expiresAt: fecha(b.expiresAt),
    maxServices: vacioANull(b.maxServices),
    maxPerUser: vacioANull(b.maxPerUser),
    minMarginUsd: vacioANull(b.minMarginUsd),
    minMarginPct: vacioANull(b.minMarginPct),
    // En el orden de la lista, para que el registro de auditoría no vea cambios falsos.
    serviceTypes: TODOS_LOS_SERVICIOS.filter((t) => b.serviceTypes.includes(t)),
  };
}

/** Lo que el simulador necesita del borrador; `null` si todavía no hay descuento y retención. */
export function tasasDelBorrador(b: Borrador): Record<string, unknown> | null {
  if (b.discountPct.trim() === '' || b.retentionPct.trim() === '') return null;
  const c = cuerpoDelBorrador(b);
  return {
    discountPct: c.discountPct,
    retentionPct: c.retentionPct,
    companyRebatePct: c.companyRebatePct,
    minMarginUsd: c.minMarginUsd,
    minMarginPct: c.minMarginPct,
  };
}
