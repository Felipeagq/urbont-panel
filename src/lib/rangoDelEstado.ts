/**
 * Los rangos de días que ofrece «Estado de cuenta», en días de Miami y como
 * `AAAA-MM-DD`, ambos incluidos. El servidor los convierte a instantes.
 */

export type Preajuste = '7' | '30' | '90' | 'mesPasado';

/** El día de hoy en Miami, `AAAA-MM-DD`. */
export function hoyEnMiami(ahora: Date = new Date()): string {
  // en-CA da el formato AAAA-MM-DD.
  return new Intl.DateTimeFormat('en-CA', {
    timeZone: 'America/New_York', year: 'numeric', month: '2-digit', day: '2-digit',
  }).format(ahora);
}

const aDia = (t: number) => new Date(t).toISOString().slice(0, 10);
const deDia = (d: string) => Date.UTC(Number(d.slice(0, 4)), Number(d.slice(5, 7)) - 1, Number(d.slice(8, 10)));

/** Suma días a un `AAAA-MM-DD`, sin pasar por la hora local. */
export function sumarDias(dia: string, n: number): string {
  return aDia(deDia(dia) + n * 86_400_000);
}

export function rangoPreajustado(p: Preajuste, ahora: Date = new Date()): { from: string; to: string } {
  const hoy = hoyEnMiami(ahora);
  if (p === 'mesPasado') {
    const y = Number(hoy.slice(0, 4));
    const m = Number(hoy.slice(5, 7)); // 1–12, el mes actual
    const primero = aDia(Date.UTC(y, m - 2, 1));
    const ultimo = aDia(Date.UTC(y, m - 1, 0));
    return { from: primero, to: ultimo };
  }
  return { from: sumarDias(hoy, -(Number(p) - 1)), to: hoy };
}

/** Por qué un rango personalizado no sirve, o null si sirve. Igual que el servidor: hasta un año. */
export function problemaDelRango(from: string, to: string): string | null {
  const ok = (d: string) => /^\d{4}-\d{2}-\d{2}$/.test(d) && aDia(deDia(d)) === d;
  if (!ok(from) || !ok(to)) return 'Elige las dos fechas.';
  if (from > to) return '«Desde» no puede ser posterior a «Hasta».';
  if (deDia(to) - deDia(from) > 365 * 86_400_000) return 'El rango no puede pasar de un año.';
  return null;
}
