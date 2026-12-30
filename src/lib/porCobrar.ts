/**
 * «Por cobrar»: lo que cada chofer le debe a URBONT por los viajes que cobró en
 * mano («Pago al finalizar»). Es el reverso de «Pagar a choferes».
 *
 * El saldo de un chofer es la suma de sus apuntes pendientes:
 *  - positivo: el chofer le debe a URBONT (comisión + impuesto de sus viajes);
 *  - negativo: URBONT le debe al chofer (su parte de un no-show o una limpieza
 *    que cobró otro chofer en el siguiente viaje del pasajero).
 *
 * El importe que se salda lo calcula el servidor; el panel nunca lo envía.
 */

export type Sentido = 'nosDebe' | 'leDebemos' | 'cero';

export function sentidoDelSaldo(cents: number): Sentido {
  if (cents > 0) return 'nosDebe';
  if (cents < 0) return 'leDebemos';
  return 'cero';
}

/** La frase junto al importe de cada chofer. */
export function textoDelSaldo(cents: number): string {
  switch (sentidoDelSaldo(cents)) {
    case 'nosDebe': return 'Le debe a URBONT';
    case 'leDebemos': return 'URBONT le debe';
    default: return 'Al día';
  }
}

/** El botón y la pregunta del diálogo, según quién le paga a quién. */
export function textoDelBotonDeSaldo(cents: number): string {
  return sentidoDelSaldo(cents) === 'leDebemos' ? 'Registrar pago al chofer' : 'Registrar cobro';
}

/** Cómo le pagó el pasajero al chofer (lo marca el chofer al terminar). */
export const FORMAS_DE_COBRO: Record<string, string> = {
  cash: 'Efectivo',
  transfer: 'Transferencia',
  tap_external: 'Tap to Pay (app del chofer)',
  other: 'Otro',
};

/** Cómo se saldó la cuenta entre el chofer y URBONT. */
export const METODOS_DE_SALDO: { id: 'cash' | 'zelle' | 'ach' | 'other'; label: string }[] = [
  { id: 'zelle', label: 'Zelle' },
  { id: 'ach', label: 'Transferencia bancaria (ACH)' },
  { id: 'cash', label: 'Efectivo' },
  { id: 'other', label: 'Otro' },
];

export const etiquetaMetodoDeSaldo = (id: string): string =>
  METODOS_DE_SALDO.find((m) => m.id === id)?.label ?? id;

const TIPOS_DE_DEUDA: Record<string, string> = {
  no_show: 'No-show',
  late_cancel: 'Cancelación tardía',
  cleaning: 'Limpieza',
};
export const etiquetaDeDeuda = (kind: string | null | undefined): string =>
  (kind && TIPOS_DE_DEUDA[kind]) || 'Cargo';

/** Qué es cada línea del detalle de un chofer. */
export function etiquetaDeApunte(kind: string, debtKind?: string | null): string {
  switch (kind) {
    case 'ride': return 'Parte de URBONT del viaje';
    case 'hourly_extra': return 'Parte de URBONT de las horas extra';
    case 'debt_collected': return `Cobró un cargo pendiente del pasajero (${etiquetaDeDeuda(debtKind)})`;
    case 'debt_share': return `Su parte de un cargo que cobró otro chofer (${etiquetaDeDeuda(debtKind)})`;
    default: return kind;
  }
}

/** Total de lo que los choferes deben y de lo que URBONT debe, por separado. */
export function totales(saldos: { saldoCents: number }[]): { nosDebenCents: number; debemosCents: number } {
  let nosDebenCents = 0;
  let debemosCents = 0;
  for (const s of saldos) {
    if (s.saldoCents > 0) nosDebenCents += s.saldoCents;
    else debemosCents -= s.saldoCents;
  }
  return { nosDebenCents, debemosCents };
}

// ── El desglose de un chofer, viaje por viaje ───────────────────────────────

/** Un apunte pendiente tal como lo manda `GET /receivables/:driverId/entries`. */
export interface ApunteDelDetalle {
  id: string;
  kind: string;
  amountCents: number;
  rideId: string;
  debtKind: string | null;
  /** Lo que el chofer le cobró al pasajero en ese viaje, en dólares. */
  collectedAmount: number | null;
  collectedVia: string | null;
  /** Impuesto del viaje, en dólares. No llega de un servidor anterior. */
  taxAmount?: number | null;
  when: string;
  /** Cuándo se apuntó. Es la fecha por la que corta el saldo semanal. */
  createdAt?: string;
  pickup: string | null;
  dropoff: string | null;
}

/** Una fila del desglose: un viaje que cobró el chofer, o su parte de un cargo que cobró otro. */
export interface ViajeDelDetalle {
  clave: string;
  rideId: string;
  when: string;
  pickup: string | null;
  dropoff: string | null;
  /** `propio`: lo cobró él. `parteDeOtro`: un cargo suyo que cobró otro chofer. */
  tipo: 'propio' | 'parteDeOtro';
  via: string | null;
  cobradoCents: number | null;
  impuestoCents: number | null;
  /** Comisión de URBONT sin el impuesto. `null` si no se sabe el impuesto. */
  comisionCents: number | null;
  /** Parte de URBONT de las horas extra. */
  extrasCents: number;
  /** Cargos anteriores del pasajero (no-show, limpieza…) que cobró en este viaje. */
  cargosCents: number;
  cargos: string[];
  /** Con cuánto se queda el chofer de lo que cobró. */
  quedaChoferCents: number | null;
  /** Lo que este viaje suma a su saldo con URBONT (negativo: URBONT le debe). */
  urbontCents: number;
}

export interface TotalesDelDetalle {
  cobradoCents: number;
  impuestoCents: number;
  comisionCents: number;
  extrasCents: number;
  cargosCents: number;
  quedaChoferCents: number;
  urbontCents: number;
}

const aCents = (dolares: number | null | undefined): number | null =>
  dolares == null || !Number.isFinite(Number(dolares)) ? null : Math.round(Number(dolares) * 100);

/**
 * Junta los apuntes por viaje. Un viaje cobrado puede tener varios apuntes (la
 * parte del viaje, la de las horas extra y los cargos anteriores del pasajero),
 * y aquí se ven en una sola fila con todo el reparto.
 */
export function viajesDelDetalle(apuntes: ApunteDelDetalle[]): { viajes: ViajeDelDetalle[]; totales: TotalesDelDetalle } {
  const porClave = new Map<string, ViajeDelDetalle>();
  const delViaje = new Map<string, number>();
  for (const a of apuntes) {
    const tipo = a.kind === 'debt_share' ? 'parteDeOtro' : 'propio';
    const clave = `${a.rideId}:${tipo}`;
    let v = porClave.get(clave);
    if (!v) {
      v = {
        clave, rideId: a.rideId, when: a.when, pickup: a.pickup, dropoff: a.dropoff, tipo,
        via: tipo === 'propio' ? a.collectedVia : null,
        cobradoCents: tipo === 'propio' ? aCents(a.collectedAmount) : null,
        impuestoCents: null, comisionCents: null, extrasCents: 0, cargosCents: 0, cargos: [],
        quedaChoferCents: null, urbontCents: 0,
      };
      porClave.set(clave, v);
    }
    v.urbontCents += a.amountCents;
    if (a.kind === 'ride') {
      delViaje.set(clave, (delViaje.get(clave) ?? 0) + a.amountCents);
      const imp = aCents(a.taxAmount);
      if (imp != null) v.impuestoCents = Math.min(imp, delViaje.get(clave) ?? 0);
    } else if (a.kind === 'hourly_extra') {
      v.extrasCents += a.amountCents;
    } else if (a.kind === 'debt_collected') {
      v.cargosCents += a.amountCents;
      v.cargos.push(etiquetaDeDeuda(a.debtKind));
    } else if (a.kind === 'debt_share') {
      v.cargos.push(etiquetaDeDeuda(a.debtKind));
    }
  }
  const viajes = [...porClave.values()].sort((x, y) => x.when.localeCompare(y.when));
  for (const v of viajes) {
    const parteViaje = delViaje.get(v.clave) ?? 0;
    if (v.impuestoCents != null) v.comisionCents = parteViaje - v.impuestoCents;
    if (v.cobradoCents != null) v.quedaChoferCents = v.cobradoCents - v.urbontCents;
  }
  const totales: TotalesDelDetalle = {
    cobradoCents: 0, impuestoCents: 0, comisionCents: 0, extrasCents: 0, cargosCents: 0, quedaChoferCents: 0, urbontCents: 0,
  };
  for (const v of viajes) {
    totales.cobradoCents += v.cobradoCents ?? 0;
    totales.impuestoCents += v.impuestoCents ?? 0;
    totales.comisionCents += v.comisionCents ?? 0;
    totales.extrasCents += v.extrasCents;
    totales.cargosCents += v.cargosCents;
    totales.quedaChoferCents += v.quedaChoferCents ?? 0;
    totales.urbontCents += v.urbontCents;
  }
  return { viajes, totales };
}
