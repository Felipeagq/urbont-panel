/**
 * Semanas de pago: de lunes a domingo, en hora de Miami.
 *
 * «Pagar a choferes» y «Cobrar a choferes» acumulan desde el último pago; aquí
 * ese acumulado se parte por semanas para verlo y para saldar una a la vez. El
 * corte de cada semana es el último milisegundo del domingo en Miami, y es el
 * mismo instante que se manda como `upTo` al saldarla: así el total que se ve
 * es exactamente lo que se salda.
 */

const ZONA = 'America/New_York';

const partesEnMiami = (instante: number) => {
  const p = Object.fromEntries(
    new Intl.DateTimeFormat('en-US', {
      timeZone: ZONA, year: 'numeric', month: '2-digit', day: '2-digit',
      hour: '2-digit', minute: '2-digit', second: '2-digit', hourCycle: 'h23', weekday: 'short',
    }).formatToParts(new Date(instante)).map((x) => [x.type, x.value]),
  );
  return {
    y: Number(p.year), m: Number(p.month), d: Number(p.day),
    h: Number(p.hour), mi: Number(p.minute), s: Number(p.second),
    dia: ['Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat', 'Sun'].indexOf(String(p.weekday)),
  };
};

/** El instante (ms UTC) en que empieza ese día en Miami. Respeta el cambio de horario. */
function medianocheEnMiami(y: number, m: number, d: number): number {
  let t = Date.UTC(y, m - 1, d, 5); // Miami va 4 o 5 horas detrás de UTC
  for (let i = 0; i < 2; i++) {
    const p = partesEnMiami(t);
    const comoUtc = Date.UTC(p.y, p.m - 1, p.d, p.h, p.mi, p.s);
    t += Date.UTC(y, m - 1, d) - comoUtc;
  }
  return t;
}

const clave = (y: number, m: number, d: number) =>
  `${y}-${String(m).padStart(2, '0')}-${String(d).padStart(2, '0')}`;

/** El lunes (en Miami) de la semana de esa fecha, como `AAAA-MM-DD`. */
export function claveDeSemana(fecha: string | Date): string {
  const p = partesEnMiami(new Date(fecha).getTime());
  const lunes = new Date(Date.UTC(p.y, p.m - 1, p.d - p.dia));
  return clave(lunes.getUTCFullYear(), lunes.getUTCMonth() + 1, lunes.getUTCDate());
}

/** Dónde empieza y dónde acaba la semana que empieza ese lunes. `fin` es el último ms del domingo. */
export function limitesDeSemana(lunes: string): { inicio: string; fin: string } {
  const [y, m, d] = lunes.split('-').map(Number);
  const siguiente = new Date(Date.UTC(y, m - 1, d + 7));
  return {
    inicio: new Date(medianocheEnMiami(y, m, d)).toISOString(),
    fin: new Date(medianocheEnMiami(siguiente.getUTCFullYear(), siguiente.getUTCMonth() + 1, siguiente.getUTCDate()) - 1).toISOString(),
  };
}

const MESES = ['ene', 'feb', 'mar', 'abr', 'may', 'jun', 'jul', 'ago', 'sep', 'oct', 'nov', 'dic'];

/** «22 – 28 dic 2026», o «29 dic 2026 – 4 ene 2027» si cruza de mes o de año. */
export function etiquetaDeSemana(lunes: string): string {
  const [y, m, d] = lunes.split('-').map(Number);
  const dom = new Date(Date.UTC(y, m - 1, d + 6));
  const [y2, m2, d2] = [dom.getUTCFullYear(), dom.getUTCMonth() + 1, dom.getUTCDate()];
  if (y === y2 && m === m2) return `${d} – ${d2} ${MESES[m - 1]} ${y}`;
  if (y === y2) return `${d} ${MESES[m - 1]} – ${d2} ${MESES[m2 - 1]} ${y}`;
  return `${d} ${MESES[m - 1]} ${y} – ${d2} ${MESES[m2 - 1]} ${y2}`;
}

export interface Semana<T> {
  /** El lunes, `AAAA-MM-DD`. */
  clave: string;
  etiqueta: string;
  inicio: string;
  /** El último ms del domingo en Miami: el `upTo` para saldar esta semana. */
  fin: string;
  items: T[];
}

/** Agrupa por semana, de la más vieja a la más nueva. */
export function agruparPorSemana<T>(items: T[], fechaDe: (item: T) => string): Semana<T>[] {
  const grupos = new Map<string, T[]>();
  for (const it of items) {
    const k = claveDeSemana(fechaDe(it));
    grupos.set(k, [...(grupos.get(k) ?? []), it]);
  }
  return [...grupos.entries()]
    .sort(([a], [b]) => a.localeCompare(b))
    .map(([k, lista]) => ({ clave: k, etiqueta: etiquetaDeSemana(k), ...limitesDeSemana(k), items: lista }));
}
