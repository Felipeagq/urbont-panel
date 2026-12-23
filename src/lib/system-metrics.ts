import { parseServerDate } from './utils';
/**
 * Lectura de `GET /api/admin/system`.
 *
 * Vive fuera de la página para poder testear el mapeo sin montar React: es
 * justo donde estaban los cuatro indicadores inventados que motivaron la
 * corrección del backend (memoria al 85%, CPU en 0.0%, Redis en verde sin
 * existir, y dos tarjetas sin dato).
 *
 * Regla del módulo: si el backend no manda un dato, acá se propaga `null` para
 * que la UI muestre "—". Nunca un cero de relleno, que se lee como una medición
 * real de un servidor ocioso.
 */

export interface SystemMemory {
  usedMb: number;   // memoria real del contenedor
  limitMb: number;  // límite asignado
  percent: number;  // el que va en la barra
  heapUsedMb?: number;  // diagnóstico de V8, NO capacidad
  heapTotalMb?: number;
}

export interface SpaceTable { name: string; mb: number }
export interface SpaceBucket { name: string; mb: number; files: number }

/** Espacio usado en Supabase frente al límite que el owner fijó (el del plan Pro por defecto). */
export interface DatabaseSpace {
  /** Lo que cuenta contra el límite: todas las bases del servidor + el WAL. */
  usedMb: number;
  limitMb: number;
  percent: number;
  topTables: SpaceTable[];
  /** Solo los manda un backend nuevo. Todas las bases (`postgres` y plantillas), sin el WAL. */
  databaseMb?: number;
  /** El WAL; `null` si el backend no pudo leerlo. */
  walMb?: number | null;
  /** De `databaseMb`, lo que no son las tablas de `topTables` (catálogo, índices, plantillas). */
  otherMb?: number;
}
export interface FilesSpace {
  usedMb: number;
  limitMb: number;
  percent: number;
  buckets: SpaceBucket[];
}
export interface SpaceUsage {
  /** `null` si el backend no pudo medirlo; el motivo va en `errors`. */
  database: DatabaseSpace | null;
  files: FilesSpace | null;
  errors: { database?: string; files?: string };
  /** Cuándo se midió, ISO. La medición se reutiliza hasta 10 min. */
  measuredAt: string | null;
}

export interface SystemCpu {
  /** % del vCPU asignado. `null` en la primera lectura: el cálculo necesita dos muestras. */
  percent: number | null;
  vcpu: number;
}

/** Una fila del detalle: ya llega lista para renderizar, sin lógica por integración. */
export interface IntegrationDetailRow {
  label: string;
  value: string;
}

/**
 * Verificación guardada de una integración externa.
 *
 * `summary` va en la tarjeta; el resto es el contenido del tooltip. En un fallo,
 * `summary` es el motivo real del proveedor ("invalid_grant: Invalid JWT
 * Signature.") — el mensaje que costó días descubrir a mano.
 */
export interface IntegrationInfo {
  status: string;
  summary?: string | null;
  /** Cómo se verificó: método + URL de la comprobación. */
  probe?: string | null;
  latencyMs?: number | null;
  verifiedAt?: string | null;
  details: IntegrationDetailRow[];
}

export interface SystemStats {
  uptime: number;
  uptimeFormatted: string;
  nodeVersion: string;
  environment: string;
  memory: SystemMemory;
  cpu: SystemCpu;
  /** `null` si el backend es anterior a esta función y no manda `storage`. */
  space: SpaceUsage | null;
  apiStatus: Record<string, string>;
  /** Detalle completo de las verificaciones guardadas, por integración. */
  integrations: Record<string, IntegrationInfo>;
  /**
   * Cuándo se ejecutó cada verificación guardada, ISO.
   *
   * Sólo lo traen las integraciones que se comprueban AL ARRANCAR (stripe,
   * google_maps, firebase, twilio): requieren red y verificarlas en cada
   * consulta se factura. Las locales (database, supabase, redis, email) se
   * comprueban en cada llamada, así que su estado es actual por definición y
   * no llevan sello — su ausencia acá es correcta, no un dato faltante.
   */
  verifiedAt: Record<string, string>;
  /**
   * Qué devolvió la comprobación. En fallos, el mensaje del proveedor tal cual.
   * Puede ser `null` cuando no hay nada que reportar (p. ej. no configurado).
   */
  checkDetail: Record<string, string | null>;
}

export type Tone = 'ok' | 'error' | 'warn' | 'neutral';

/**
 * `configured` NO es verde a propósito: significa que la credencial existe pero
 * nadie la verificó. Firebase estuvo días con una clave que Google rechazaba; un
 * check verde habría escondido el problema.
 */
export function statusMeta(value: string | undefined): { label: string; tone: Tone } {
  switch (value) {
    case 'connected':      return { label: 'Conectado', tone: 'ok' };
    case 'disconnected':   return { label: 'Error', tone: 'error' };
    // Ninguna integración lo devuelve ya —o se verifica de verdad, o no está
    // configurada—; se mantiene por si vuelve a aparecer.
    case 'configured':     return { label: 'Configurado · sin verificar', tone: 'warn' };
    case 'not_configured': return { label: 'Sin configurar', tone: 'neutral' };
    case 'none':           return { label: 'Sin proveedor', tone: 'neutral' };
    case undefined:        return { label: 'Sin dato', tone: 'neutral' };
    // `email` devolvía el nombre del proveedor en vez de un estado. Ya no, pero
    // el panel puede desplegarse antes que el backend: se siguen aceptando.
    case 'sendgrid':
    case 'resend':
    case 'smtp':           return { label: value, tone: 'ok' };
    /**
     * Un estado que no conocemos NO se pinta de verde: sería exactamente el
     * problema que esta pantalla vino a arreglar —afirmar que algo funciona sin
     * haberlo comprobado—. Se muestra el valor crudo en gris para que se note
     * que hay algo nuevo que el panel todavía no sabe interpretar.
     */
    default:               return { label: value, tone: 'neutral' };
  }
}

/**
 * Antigüedad de la última comprobación, en texto corto.
 *
 * Importa tanto como el estado: un "Conectado" de hace tres días no dice nada
 * sobre cómo está el servicio ahora.
 */
export function hace(iso: string | null | undefined): string {
  if (!iso) return 'sin verificar';
  const min = Math.floor((Date.now() - parseServerDate(iso).getTime()) / 60000);
  if (!Number.isFinite(min)) return 'sin verificar';
  if (min < 1) return 'recién';
  if (min < 60) return `hace ${min} min`;
  const h = Math.floor(min / 60);
  if (h < 24) return `hace ${h} h`;
  return `hace ${Math.floor(h / 24)} d`;
}

/** Umbrales compartidos por memoria y CPU: verde <70, ámbar 70-85, rojo >85. */
export function usageTone(pct: number | null): Tone {
  if (pct == null) return 'neutral';
  if (pct > 85) return 'error';
  if (pct >= 70) return 'warn';
  return 'ok';
}

export function formatUptime(s: number): string {
  const d = Math.floor(s / 86400);
  const h = Math.floor((s % 86400) / 3600);
  const m = Math.floor((s % 3600) / 60);
  if (d > 0) return `${d}d ${h}h ${m}m`;
  if (h > 0) return `${h}h ${m}m`;
  return `${m}m`;
}

// eslint-disable-next-line @typescript-eslint/no-explicit-any
export function mapSystemStats(s: any): SystemStats {
  return {
    uptime: s?.uptime ?? 0,
    uptimeFormatted: s?.uptimeFormatted ?? '',
    nodeVersion: s?.nodeVersion ?? '',
    environment: s?.environment ?? 'development',
    memory: {
      // Campos nuevos del backend. Se cae a los viejos sólo para no romper si el
      // panel llega a producción antes que el backend corregido.
      usedMb: s?.memory?.usedMb ?? s?.memory?.rss ?? 0,
      limitMb: s?.memory?.limitMb ?? 0,
      percent: s?.memory?.percent ?? 0,
      heapUsedMb: s?.memory?.heapUsedMb ?? s?.memory?.heapUsed,
      heapTotalMb: s?.memory?.heapTotalMb ?? s?.memory?.heapTotal,
    },
    cpu: {
      // `?? null` y NO `?? 0`: sin dato hay que mostrar "—", no un cero que
      // parece una medición real de un servidor ocioso.
      percent: s?.cpu?.percent ?? null,
      vcpu: s?.cpu?.vcpu ?? 0,
    },
    space: mapSpaceUsage(s?.storage),
    apiStatus: s?.apiStatus ?? {},
    integrations: normalizeIntegrations(s?.integrations),
    verifiedAt: s?.verifiedAt ?? {},
    checkDetail: s?.checkDetail ?? {},
  };
}

const num = (v: unknown): number => { const n = Number(v); return Number.isFinite(n) ? n : 0; };

/**
 * El backend manda `storage: { database, storage, errors, measuredAt }`; acá el bloque de
 * archivos se llama `files` para no repetir «storage» dentro de «storage». Sin el campo
 * (backend anterior) devuelve `null` y la pantalla no dibuja la sección.
 */
// eslint-disable-next-line @typescript-eslint/no-explicit-any
export function mapSpaceUsage(raw: any): SpaceUsage | null {
  if (!raw || typeof raw !== 'object') return null;
  const lista = (v: unknown): unknown[] => (Array.isArray(v) ? v : []);
  return {
    database: raw.database && typeof raw.database === 'object' ? {
      usedMb: num(raw.database.usedMb),
      limitMb: num(raw.database.limitMb),
      percent: num(raw.database.percent),
      // eslint-disable-next-line @typescript-eslint/no-explicit-any
      topTables: lista(raw.database.topTables).map((t: any) => ({ name: String(t?.name ?? ''), mb: num(t?.mb) })).filter((t) => t.name),
      // Un backend anterior no los manda: quedan fuera, no en 0, para no dibujar filas inventadas.
      ...(raw.database.databaseMb != null ? { databaseMb: num(raw.database.databaseMb) } : {}),
      ...(raw.database.walMb !== undefined ? { walMb: raw.database.walMb == null ? null : num(raw.database.walMb) } : {}),
      ...(raw.database.otherMb != null ? { otherMb: num(raw.database.otherMb) } : {}),
    } : null,
    files: raw.storage && typeof raw.storage === 'object' ? {
      usedMb: num(raw.storage.usedMb),
      limitMb: num(raw.storage.limitMb),
      percent: num(raw.storage.percent),
      // eslint-disable-next-line @typescript-eslint/no-explicit-any
      buckets: lista(raw.storage.buckets).map((b: any) => ({ name: String(b?.name ?? ''), mb: num(b?.mb), files: num(b?.files) })).filter((b) => b.name),
    } : null,
    errors: {
      database: raw.errors?.database ?? undefined,
      files: raw.errors?.storage ?? undefined,
    },
    measuredAt: typeof raw.measuredAt === 'string' ? raw.measuredAt : null,
  };
}

export interface FilaDeEspacio { nombre: string; detalle?: string; mb: number }

/**
 * Tablas pesadas, y lo que falta para llegar al total: sin estas dos filas la lista sumaba
 * una fracción de lo que dice la tarjeta y parecía que no cuadraba. Con un backend anterior,
 * que no manda esos campos, quedan solo las tablas.
 */
export function filasDeBase(base: DatabaseSpace | null): FilaDeEspacio[] {
  if (!base) return [];
  const filas: FilaDeEspacio[] = base.topTables.map((t) => ({ nombre: t.name, mb: t.mb }));
  if (base.otherMb != null && base.otherMb > 0) {
    filas.push({ nombre: 'Otros', detalle: 'catálogo, índices y plantillas', mb: base.otherMb });
  }
  if (base.walMb != null) filas.push({ nombre: 'WAL', detalle: 'registro de escrituras', mb: base.walMb });
  return filas;
}

/** 1536 → «1.5 GB»; 800 → «800 MB». Un decimal solo en GB. */
export function formatMb(mb: number): string {
  if (!Number.isFinite(mb) || mb < 0) return '—';
  if (mb >= 1024) return `${(mb / 1024).toFixed(1)} GB`;
  return `${Math.round(mb)} MB`;
}

/**
 * Normaliza `integrations` para que la UI pueda recorrer `details` sin
 * comprobar antes: una entrada sin filas queda como array vacío, no undefined.
 */
// eslint-disable-next-line @typescript-eslint/no-explicit-any
function normalizeIntegrations(raw: any): Record<string, IntegrationInfo> {
  if (!raw || typeof raw !== 'object') return {};

  const out: Record<string, IntegrationInfo> = {};
  for (const [key, value] of Object.entries(raw)) {
    if (!value || typeof value !== 'object') continue;
    // eslint-disable-next-line @typescript-eslint/no-explicit-any
    const info = value as any;
    out[key] = {
      status: info.status ?? 'not_configured',
      summary: info.summary ?? null,
      probe: info.probe ?? null,
      latencyMs: info.latencyMs ?? null,
      verifiedAt: info.verifiedAt ?? null,
      details: Array.isArray(info.details)
        // Se descartan las filas incompletas: una etiqueta sin valor en el
        // tooltip se lee como un dato que falta, no como una fila vacía.
        ? info.details.filter(
            // eslint-disable-next-line @typescript-eslint/no-explicit-any
            (d: any) => d && d.label != null && d.value != null,
          ).map(
            // eslint-disable-next-line @typescript-eslint/no-explicit-any
            (d: any) => ({ label: String(d.label), value: String(d.value) }),
          )
        : [],
    };
  }
  return out;
}
