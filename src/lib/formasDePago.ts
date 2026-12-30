/**
 * Las dos formas de pago que se encienden y apagan desde Tarifas:
 *
 *  - **Tarjeta**: el pasajero paga en la app al reservar.
 *  - **Pago al finalizar**: el pasajero no paga en la app; el chofer le cobra al
 *    terminar —efectivo, transferencia o el Tap to Pay de su propia app— y le
 *    debe a URBONT su parte (Pagos → Por cobrar). En el servidor es `cash`.
 *
 * Nunca pueden estar las dos apagadas: nadie podría pedir un viaje. El servidor
 * lo impide igual (`NO_PAYMENT_METHOD`); aquí se explica antes de intentarlo.
 */

export type FormaDePago = 'tarjeta' | 'alFinalizar';

export interface EstadoDeFormasDePago {
  /** `null` = aún no se sabe (cargando o el servidor no respondió). */
  tarjeta: boolean | null;
  alFinalizar: boolean | null;
}

/** Si se puede apagar esa forma de pago tal como están las dos. */
export function puedeApagar(cual: FormaDePago, estado: EstadoDeFormasDePago): boolean {
  const otra = cual === 'tarjeta' ? estado.alFinalizar : estado.tarjeta;
  return otra === true;
}

/** Por qué no se puede apagar, para enseñarlo junto al interruptor. */
export function motivoParaNoApagar(cual: FormaDePago, estado: EstadoDeFormasDePago): string | null {
  const actual = cual === 'tarjeta' ? estado.tarjeta : estado.alFinalizar;
  if (actual !== true || puedeApagar(cual, estado)) return null;
  return cual === 'tarjeta'
    ? 'Para apagar la tarjeta, enciende antes «Pago al finalizar»: si no, nadie podría pedir un viaje.'
    : 'Para apagar «Pago al finalizar», enciende antes la tarjeta: si no, nadie podría pedir un viaje.';
}

/** La frase que resume cómo se está cobrando ahora mismo. */
export function resumenDeFormasDePago(estado: EstadoDeFormasDePago): string | null {
  if (estado.tarjeta === null || estado.alFinalizar === null) return null;
  if (estado.tarjeta && estado.alFinalizar) return 'El pasajero elige: pagar con tarjeta en la app o pagarle al chofer al terminar.';
  if (estado.tarjeta) return 'Solo tarjeta: el pasajero paga en la app al reservar.';
  if (estado.alFinalizar) return 'Solo «Pago al finalizar»: el chofer cobra al terminar y le debe a URBONT su parte (Pagos → Por cobrar).';
  return 'Las dos formas de pago están apagadas: nadie puede pedir un viaje.';
}

/** Lo que se pregunta antes de apagar la tarjeta: tiene consecuencias fuera del panel. */
export const AVISO_AL_APAGAR_TARJETA =
  'Con la tarjeta apagada, la app solo ofrece «Pago al finalizar». Las versiones de la app anteriores a esta '
  + 'función solo saben pagar con tarjeta: esos pasajeros no podrán reservar hasta que actualicen. '
  + 'Lo que ya se cobró con tarjeta no se toca. ¿Apagar la tarjeta?';
