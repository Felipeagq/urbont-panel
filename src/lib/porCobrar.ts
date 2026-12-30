/**
 * «Por cobrar»: lo que cada chofer le debe a URBONT por los viajes que cobró en
 * mano («Pago al finalizar»). Es el reverso de «Pagar a mano».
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
