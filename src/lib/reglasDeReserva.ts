/**
 * Anticipación mínima y máxima de una reserva (tarjeta «Reservas» de Tarifas). El servidor
 * (`GET /fares` → `reservationRules` y `PUT /fares/reservation-rules`) valida y guarda; aquí vive lo
 * que no necesita pantalla: el borrador, su validación, si hay cambios y el cuerpo del PUT.
 *
 * La anticipación mínima se escribe en horas y minutos para que nadie tenga que pensar «120»; se
 * guarda en minutos. La máxima, en días; vacía es «sin tope».
 */

export interface ReglasDeReserva {
  minAdvanceMinutes: number;
  maxAdvanceDays: number | null;
}

export interface LimitesDeReserva {
  minAdvanceMinutes: { min: number; max: number };
  maxAdvanceDays: { min: number; max: number };
}

/** Lo que `GET /fares` devuelve en `reservationRules`. */
export interface ConfigDeReglasDeReserva {
  rules: ReglasDeReserva;
  defaults: ReglasDeReserva;
  limits: LimitesDeReserva;
}

export interface BorradorDeReglas {
  horas: string;
  minutos: string;
  /** Vacío = sin tope. */
  dias: string;
}

export function borradorDeReglas(r: ReglasDeReserva): BorradorDeReglas {
  return {
    horas: String(Math.floor(r.minAdvanceMinutes / 60)),
    minutos: String(r.minAdvanceMinutes % 60),
    dias: r.maxAdvanceDays === null ? '' : String(r.maxAdvanceDays),
  };
}

const entero = (t: string): number | null => {
  const s = t.trim();
  if (s === '') return 0;
  return /^\d+$/.test(s) ? Number(s) : null;
};

/** Las reglas del borrador, o un mensaje de qué está mal. */
export function leerBorrador(b: BorradorDeReglas, l: LimitesDeReserva): { reglas: ReglasDeReserva } | { error: string } {
  const h = entero(b.horas);
  const m = entero(b.minutos);
  if (h === null || m === null || m > 59) return { error: 'La anticipación mínima son horas enteras y de 0 a 59 minutos.' };
  const min = h * 60 + m;
  if (min < l.minAdvanceMinutes.min || min > l.minAdvanceMinutes.max) {
    return { error: `La anticipación mínima va de ${textoDeAnticipacion(l.minAdvanceMinutes.min)} a ${textoDeAnticipacion(l.minAdvanceMinutes.max)}.` };
  }
  let dias: number | null = null;
  if (b.dias.trim() !== '') {
    dias = entero(b.dias);
    if (dias === null || dias < l.maxAdvanceDays.min || dias > l.maxAdvanceDays.max) {
      return { error: `La anticipación máxima va de ${l.maxAdvanceDays.min} a ${l.maxAdvanceDays.max} días, o vacía para no poner tope.` };
    }
    if (dias * 1440 <= min) return { error: 'La anticipación máxima tiene que ser mayor que la mínima.' };
  }
  return { reglas: { minAdvanceMinutes: min, maxAdvanceDays: dias } };
}

export const mismasReglas = (a: ReglasDeReserva, b: ReglasDeReserva): boolean =>
  a.minAdvanceMinutes === b.minAdvanceMinutes && a.maxAdvanceDays === b.maxAdvanceDays;

/** «sin mínimo», «30 min», «2 h», «1 h 30 min». */
export function textoDeAnticipacion(min: number): string {
  if (min <= 0) return 'sin mínimo';
  const h = Math.floor(min / 60);
  const m = min % 60;
  if (h === 0) return `${m} min`;
  return m === 0 ? `${h} h` : `${h} h ${m} min`;
}

/** Frase para el pasajero con estas reglas, como ayuda en la tarjeta. */
export function resumenParaElPasajero(r: ReglasDeReserva): string {
  const desde = r.minAdvanceMinutes > 0
    ? `con al menos ${textoDeAnticipacion(r.minAdvanceMinutes)} de anticipación`
    : 'para cualquier hora futura';
  const hasta = r.maxAdvanceDays === null ? 'sin límite de días' : `hasta ${r.maxAdvanceDays} día${r.maxAdvanceDays === 1 ? '' : 's'} antes`;
  return `El pasajero puede reservar ${desde}, ${hasta}. Para antes, pide un viaje «Ahora».`;
}
