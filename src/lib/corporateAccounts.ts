/**
 * Cuentas corporativas (Corporate Accounts & Discounts): lo que el panel
 * necesita antes de hablar con la API.
 *
 * Los permisos de aquí son cosméticos (esconden botones): quien decide es el
 * servidor, que responde 403. Las listas son las mismas que las de
 * `backend/server/services/corporateAccount.ts`.
 */

import { tieneRol } from './roles';

// ── Quién puede qué ─────────────────────────────────────────────────────────

const ROLES_LEER = ['owner', 'operations', 'finance'];
const ROLES_ESCRIBIR = ['owner', 'operations'];
/** Abren documentos fiscales, ven el EIN completo y verifican empresas. */
const ROLES_FISCALES = ['owner', 'finance'];

const tiene = (lista: string[]) => (rol: string | null | undefined): boolean => tieneRol(lista, rol);

export const puedeVerEmpresas = tiene(ROLES_LEER);
export const puedeEditarEmpresas = tiene(ROLES_ESCRIBIR);
export const puedeVerDatosFiscales = tiene(ROLES_FISCALES);

// ── Lo que devuelve la API ──────────────────────────────────────────────────

export type EstadoCuenta = 'pending' | 'under_review' | 'approved' | 'rejected' | 'suspended';

export interface Cuenta {
  id: string;
  legalName: string;
  dba: string | null;
  displayName: string;
  einMasked: string | null;
  hasEin: boolean;
  registrationNumber: string | null;
  businessAddress: string | null;
  representativeName: string | null;
  representativeTitle: string | null;
  email: string | null;
  phone: string | null;
  agreementSignedOn: string | null;
  notes: string | null;
  status: EstadoCuenta;
  statusReason: string | null;
  reviewedBy: string | null;
  reviewedAt: string | null;
  createdBy: string;
  createdAt: string | null;
  updatedBy: string | null;
  updatedAt: string | null;
}

export interface CuentaEnLista extends Cuenta {
  campaigns: number;
  activeCampaigns: number;
  documents: number;
  documentKinds: TipoDeDocumento[];
}

export type TipoDeDocumento = 'w9' | 'agreement' | 'registration' | 'ein_letter' | 'other';

export interface Documento {
  id: string;
  kind: TipoDeDocumento;
  fileName: string;
  mimeType: string;
  sizeBytes: number | null;
  uploadedBy: string;
  uploadedAt: string | null;
  archivedAt: string | null;
  archivedBy: string | null;
}

export interface FichaDeCuenta {
  account: Cuenta;
  documents: Documento[];
  campaigns: Array<{ id: string; code: string; eventName: string | null; status: string; discountPct: number; createdAt: string | null }>;
  nextStatuses: EstadoCuenta[];
  missingForApproval: string[];
}

// ── Etiquetas ───────────────────────────────────────────────────────────────

/** La verificación se muestra con los nombres que pidió el cliente. */
export const ETIQUETA_ESTADO_CUENTA: Record<EstadoCuenta, string> = {
  pending: 'Pending',
  under_review: 'Under Review',
  approved: 'Approved',
  rejected: 'Rejected',
  suspended: 'Suspended',
};

export const COLOR_ESTADO_CUENTA: Record<EstadoCuenta, string> = {
  pending: 'bg-gray-100 text-gray-700',
  under_review: 'bg-sky-100 text-sky-800',
  approved: 'bg-emerald-100 text-emerald-800',
  rejected: 'bg-red-100 text-red-800',
  suspended: 'bg-amber-100 text-amber-800',
};

/** Lo que dice el botón que lleva a cada estado. */
export const ACCION_HACIA: Record<EstadoCuenta, string> = {
  pending: 'Volver a pendiente',
  under_review: 'Pasar a revisión',
  approved: 'Aprobar',
  rejected: 'Rechazar',
  suspended: 'Suspender',
};

/** Rechazar y suspender piden motivo (el servidor también lo exige). */
export const pideMotivo = (e: EstadoCuenta): boolean => e === 'rejected' || e === 'suspended';

export const TIPOS_DE_DOCUMENTO: ReadonlyArray<{ id: TipoDeDocumento; etiqueta: string }> = [
  { id: 'agreement', etiqueta: 'Corporate Agreement' },
  { id: 'w9', etiqueta: 'W-9' },
  { id: 'registration', etiqueta: 'Registro (Sunbiz o equivalente)' },
  { id: 'ein_letter', etiqueta: 'Carta del EIN (IRS CP 575 / 147C)' },
  { id: 'other', etiqueta: 'Otro' },
];

export const etiquetaDeDocumento = (k: string): string =>
  TIPOS_DE_DOCUMENTO.find((t) => t.id === k)?.etiqueta ?? k;

/** Los formatos y el tamaño que acepta el servidor. */
export const MIMES_DE_DOCUMENTO = ['application/pdf', 'image/jpeg', 'image/png', 'image/webp'];
export const DOCUMENTO_MAX_MB = 15;

export function tamanoLegible(bytes: number | null | undefined): string {
  const b = Number(bytes) || 0;
  if (b < 1024) return `${b} B`;
  if (b < 1024 * 1024) return `${Math.round(b / 1024)} KB`;
  return `${(b / 1024 / 1024).toFixed(1)} MB`;
}

// ── Adjuntar varios documentos ──────────────────────────────────────────────

/** Lo mínimo que se necesita de un `File`: así se prueba sin navegador. */
export interface ArchivoLike { name: string; type: string; size: number; lastModified?: number }

/** Un documento elegido y aún por subir, con el tipo que se le asignó. */
export interface ArchivoPorSubir<F extends ArchivoLike = File> {
  id: string;
  file: F;
  tipo: TipoDeDocumento;
  /** Por qué falló la última subida; el documento sigue en la lista para reintentarlo. */
  error?: string;
}

/** Tope por tanda: más que esto es casi seguro un error al elegir, y alarga la espera. */
export const MAX_DOCUMENTOS_POR_TANDA = 10;

/**
 * El tipo más probable según cómo se llama el archivo, para no obligar a elegirlo en cada uno.
 * Es solo una sugerencia: el administrador lo cambia en la fila. Lo que no se reconoce es «Otro».
 */
export function tipoSugerido(nombre: string): TipoDeDocumento {
  const n = nombre.toLowerCase();
  if (/(^|[^a-z0-9])w-?9([^a-z0-9]|$)/.test(n)) return 'w9';
  if (/agreement|acuerdo|contrato|contract/.test(n)) return 'agreement';
  if (/sunbiz|registr|incorporation|articles/.test(n)) return 'registration';
  if (/(^|[^a-z0-9])(ein|cp ?-?575|147c)([^a-z0-9]|$)|irs/.test(n)) return 'ein_letter';
  return 'other';
}

/** `null` si el servidor lo aceptará; si no, el motivo en palabras. */
export function errorDeArchivo(a: Pick<ArchivoLike, 'type' | 'size'>): string | null {
  if (!MIMES_DE_DOCUMENTO.includes(a.type)) return 'tiene que ser PDF o imagen (JPG, PNG, WebP)';
  if (!(a.size > 0)) return 'está vacío';
  if (a.size > DOCUMENTO_MAX_MB * 1024 * 1024) return `pasa de ${DOCUMENTO_MAX_MB} MB`;
  return null;
}

const mismoArchivo = (a: ArchivoLike, b: ArchivoLike) =>
  a.name === b.name && a.size === b.size && (a.lastModified ?? 0) === (b.lastModified ?? 0);

/**
 * Suma archivos elegidos a la lista, sin tocar los que ya estaban. Se queda con los válidos y
 * devuelve aparte los rechazados con su motivo, para decírselo al usuario en vez de callarlos:
 * formato o tamaño que el servidor no acepta, el mismo archivo dos veces, o pasarse del tope.
 */
export function agregarArchivos<F extends ArchivoLike>(
  actuales: ArchivoPorSubir<F>[],
  nuevos: F[],
  nuevoId: () => string,
): { lista: ArchivoPorSubir<F>[]; rechazados: { nombre: string; motivo: string }[] } {
  const lista = [...actuales];
  const rechazados: { nombre: string; motivo: string }[] = [];
  for (const file of nuevos) {
    const motivo = errorDeArchivo(file);
    if (motivo) { rechazados.push({ nombre: file.name, motivo }); continue; }
    if (lista.some((x) => mismoArchivo(x.file, file))) { rechazados.push({ nombre: file.name, motivo: 'ya está en la lista' }); continue; }
    if (lista.length >= MAX_DOCUMENTOS_POR_TANDA) {
      rechazados.push({ nombre: file.name, motivo: `solo caben ${MAX_DOCUMENTOS_POR_TANDA} a la vez` });
      continue;
    }
    lista.push({ id: nuevoId(), file, tipo: tipoSugerido(file.name) });
  }
  return { lista, rechazados };
}

/** «a.pdf (pasa de 15 MB), b.txt (tiene que ser PDF o imagen…)» */
export const textoDeRechazados = (r: { nombre: string; motivo: string }[]): string =>
  r.map((x) => `${x.nombre} (${x.motivo})`).join(', ');

/** Qué decir al terminar una tanda: cuántos subieron y cuáles no. */
export function resumenDeSubida(subidos: number, fallidos: { nombre: string }[]): { ok: boolean; texto: string } {
  const plural = (n: number) => (n === 1 ? 'documento' : 'documentos');
  if (fallidos.length === 0) return { ok: true, texto: `${subidos} ${plural(subidos)} subido${subidos === 1 ? '' : 's'}` };
  const quedan = fallidos.map((f) => f.nombre).join(', ');
  return {
    ok: false,
    texto: subidos > 0
      ? `Subió ${subidos} de ${subidos + fallidos.length}. No se pudo subir: ${quedan}`
      : `No se pudo subir: ${quedan}`,
  };
}

// ── Formulario ──────────────────────────────────────────────────────────────

export interface BorradorCuenta {
  legalName: string;
  dba: string;
  /** Vacío al editar: sólo se manda si se escribe uno nuevo. */
  ein: string;
  registrationNumber: string;
  businessAddress: string;
  representativeName: string;
  representativeTitle: string;
  email: string;
  phone: string;
  agreementSignedOn: string;
  notes: string;
}

export function borradorDeCuenta(c: Cuenta | null): BorradorCuenta {
  return {
    legalName: c?.legalName ?? '',
    dba: c?.dba ?? '',
    ein: '',
    registrationNumber: c?.registrationNumber ?? '',
    businessAddress: c?.businessAddress ?? '',
    representativeName: c?.representativeName ?? '',
    representativeTitle: c?.representativeTitle ?? '',
    email: c?.email ?? '',
    phone: c?.phone ?? '',
    agreementSignedOn: c?.agreementSignedOn ?? '',
    notes: c?.notes ?? '',
  };
}

/**
 * El cuerpo para la API. Los vacíos van como `null` (borran el campo), salvo el
 * EIN: vacío significa «no lo cambies», porque el formulario nunca lo muestra.
 */
export function cuerpoDeCuenta(b: BorradorCuenta): Record<string, string | null> {
  const t = (s: string) => (s.trim() === '' ? null : s.trim());
  const out: Record<string, string | null> = {
    legalName: b.legalName.trim(),
    dba: t(b.dba),
    registrationNumber: t(b.registrationNumber),
    businessAddress: t(b.businessAddress),
    representativeName: t(b.representativeName),
    representativeTitle: t(b.representativeTitle),
    email: t(b.email),
    phone: t(b.phone),
    agreementSignedOn: t(b.agreementSignedOn),
    notes: t(b.notes),
  };
  if (b.ein.trim()) out.ein = b.ein.trim();
  return out;
}

/** El mismo formato que valida el servidor: 9 dígitos, con o sin guion. */
export const einValido = (s: string): boolean => /^\d{2}-?\d{7}$/.test(s.trim()) && !s.trim().startsWith('00');

// ── Quién asume el descuento ────────────────────────────────────────────────

export type QuienAsume = 'urbont' | 'company' | 'shared';

export const OPCIONES_QUIEN_ASUME: ReadonlyArray<{ id: QuienAsume; etiqueta: string; ayuda: string }> = [
  { id: 'urbont', etiqueta: 'Urbont', ayuda: 'Urbont absorbe el descuento' },
  { id: 'company', etiqueta: 'La empresa', ayuda: 'La empresa le devuelve a Urbont todo el descuento' },
  { id: 'shared', etiqueta: 'Compartido', ayuda: 'La empresa devuelve una parte del descuento' },
];

/** El mismo criterio que el servidor (`quienAsume`). */
export function quienAsume(rebatePct: number | string | null | undefined): QuienAsume {
  const n = Number(rebatePct) || 0;
  if (n <= 0) return 'urbont';
  if (n >= 100) return 'company';
  return 'shared';
}

/** El % que devuelve la empresa al elegir una opción. En «compartido» se conserva el que había. */
export function rebateDe(q: QuienAsume, actual: string): string {
  if (q === 'urbont') return '0';
  if (q === 'company') return '100';
  const n = Number(actual);
  return n > 0 && n < 100 ? actual : '50';
}

// ── Reporte contable ────────────────────────────────────────────────────────

export type Agrupacion = 'month' | 'year';

export interface FilaContable {
  accountId: string | null;
  legalName: string | null;
  displayName: string | null;
  einLast4: string | null;
  period: string;
  rides: number;
  fare: number;
  discounts: number;
  revenue: number;
  tax: number;
  charged: number;
  driverPayouts: number;
  urbontRetained: number;
  companyOwes: number;
  margin: number;
}

export interface ReporteContable {
  groupBy: Agrupacion;
  from: string | null;
  to: string | null;
  rows: FilaContable[];
  totals: Omit<FilaContable, 'accountId' | 'legalName' | 'displayName' | 'einLast4' | 'period'>;
}

/**
 * Las columnas de la exportación, en inglés: el archivo es para el contador y
 * para una eventual auditoría del IRS. `dinero` marca las que llevan formato USD.
 */
export const COLUMNAS_CONTABLES: ReadonlyArray<{
  clave: keyof FilaContable; titulo: string; dinero?: boolean; numero?: boolean;
}> = [
  { clave: 'period', titulo: 'Period' },
  { clave: 'legalName', titulo: 'Legal Company Name' },
  { clave: 'displayName', titulo: 'DBA / Trade Name' },
  { clave: 'einLast4', titulo: 'EIN (last 4)' },
  { clave: 'rides', titulo: 'Rides', numero: true },
  { clave: 'fare', titulo: 'Original Service Value', dinero: true },
  { clave: 'discounts', titulo: 'Discounts Granted', dinero: true },
  { clave: 'revenue', titulo: 'Net Fare (excl. tax)', dinero: true },
  { clave: 'tax', titulo: 'Sales Tax Collected', dinero: true },
  { clave: 'charged', titulo: 'Total Paid', dinero: true },
  { clave: 'urbontRetained', titulo: 'Urbont Commission', dinero: true },
  { clave: 'driverPayouts', titulo: 'Driver Payouts', dinero: true },
  { clave: 'companyOwes', titulo: 'Billable to Company', dinero: true },
];

/** «2026-12» → «Dec 2026»; «2026» se queda igual. */
export function etiquetaDePeriodo(p: string): string {
  const m = /^(\d{4})-(\d{2})$/.exec(p);
  if (!m) return p;
  const mes = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'][Number(m[2]) - 1];
  return mes ? `${mes} ${m[1]}` : p;
}

export type Celda = string | number | null;

/**
 * El reporte como tabla: encabezados, una fila por empresa y período, y una
 * fila final de totales. Es lo que se escribe en CSV, Excel y PDF.
 */
export function tablaContable(r: ReporteContable): { encabezados: string[]; filas: Celda[][]; total: Celda[] } {
  const encabezados = COLUMNAS_CONTABLES.map((c) => c.titulo);
  const filas = r.rows.map((f) => COLUMNAS_CONTABLES.map((c) => {
    if (c.clave === 'period') return etiquetaDePeriodo(f.period);
    if (c.clave === 'legalName') return f.legalName ?? 'Urbont promotions (no company)';
    const v = f[c.clave];
    return v === undefined ? null : v;
  }));
  const total = COLUMNAS_CONTABLES.map((c, i) => {
    if (i === 0) return 'TOTAL';
    if (c.dinero || c.numero) return (r.totals as Record<string, number>)[c.clave] ?? 0;
    return null;
  });
  return { encabezados, filas, total };
}

/** Una celda de CSV: entre comillas si hace falta, y sin abrir fórmulas en Excel. */
export function celdaCsv(v: Celda): string {
  if (v === null || v === undefined) return '';
  if (typeof v === 'number') return Number.isFinite(v) ? String(v) : '';
  let s = String(v);
  // Un texto que empieza por =, +, - o @ se abriría como fórmula (inyección CSV).
  if (/^[=+\-@\t\r]/.test(s)) s = `'${s}`;
  return /[",\r\n]/.test(s) ? `"${s.replace(/"/g, '""')}"` : s;
}

/** El CSV completo, con BOM para que Excel lea bien los acentos. */
export function csvDe(t: { encabezados: string[]; filas: Celda[][]; total: Celda[] }): string {
  const lineas = [t.encabezados, ...t.filas, t.total].map((f) => f.map(celdaCsv).join(','));
  return `\uFEFF${lineas.join('\r\n')}\r\n`;
}

/** El nombre del archivo: `urbont-corporate-report-monthly-2026-01-01_2026-12-31`. */
export function nombreDeReporte(r: Pick<ReporteContable, 'groupBy' | 'from' | 'to'>, empresa?: string | null): string {
  const tipo = r.groupBy === 'year' ? 'annual' : 'monthly';
  const rango = r.from || r.to ? `-${r.from ?? 'start'}_${r.to ?? 'today'}` : '';
  const quien = empresa ? `-${empresa.toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '').slice(0, 40)}` : '';
  return `urbont-corporate-report-${tipo}${quien}${rango}`;
}
