/**
 * Precio de cada tipo de silla infantil en reserva y en on-demand, y el interruptor que abre las
 * sillas en viajes inmediatos. El servidor (`/fares` y `PUT /fares/child-seats`) es quien valida y
 * guarda; aquí vive lo que no necesita pantalla: el borrador de los campos (texto), su validación,
 * si hay algo que guardar y el cuerpo del PUT.
 */

export type Modalidad = 'reserva' | 'ondemand';
export type TipoDeSilla = 'rear_facing' | 'forward_facing' | 'booster';

export const TIPOS_DE_SILLA: readonly { id: TipoDeSilla; etiqueta: string; detalle: string }[] = [
  { id: 'rear_facing', etiqueta: 'A contramarcha', detalle: 'Bebés, de 0 a 12 meses' },
  { id: 'forward_facing', etiqueta: 'En el sentido de la marcha', detalle: 'De 1 a 4 años' },
  { id: 'booster', etiqueta: 'Elevador', detalle: 'De 4 a 12 años' },
];

export const MODALIDADES: readonly { id: Modalidad; etiqueta: string; detalle: string }[] = [
  { id: 'reserva', etiqueta: 'Reserva', detalle: 'Más de 30 min de antelación' },
  { id: 'ondemand', etiqueta: 'On-demand', detalle: 'Viaje inmediato' },
];

export type PreciosPorTipo = Record<TipoDeSilla, number>;

export interface PreciosDeSillas {
  reserva: PreciosPorTipo;
  ondemand: PreciosPorTipo;
  onDemandEnabled: boolean;
}

/** Lo que `GET /fares` devuelve en `childSeats`. */
export interface ConfigDeSillas {
  prices: PreciosDeSillas;
  defaults: PreciosDeSillas;
  max: number;
}

/** Los campos de la pantalla: texto, para poder escribir «5,» a medias. */
export interface BorradorDeSillas {
  reserva: Record<TipoDeSilla, string>;
  ondemand: Record<TipoDeSilla, string>;
  onDemandEnabled: boolean;
}

const aTexto = (p: PreciosPorTipo): Record<TipoDeSilla, string> => ({
  rear_facing: String(p.rear_facing), forward_facing: String(p.forward_facing), booster: String(p.booster),
});

export function borradorDesde(precios: PreciosDeSillas): BorradorDeSillas {
  return { reserva: aTexto(precios.reserva), ondemand: aTexto(precios.ondemand), onDemandEnabled: precios.onDemandEnabled };
}

/** Un monto escrito («5», «5,5», «5.25») entre 0 y el máximo, a centavos. `null` si no vale (vacío incluido). */
export function leerPrecio(texto: string, max: number): number | null {
  const t = texto.trim().replace(',', '.');
  if (t === '') return null;
  const n = Number(t);
  if (!Number.isFinite(n) || n < 0 || n > max) return null;
  return Math.round(n * 100) / 100;
}

/** ¿Cada campo vale? Solo así se puede guardar. */
export function borradorValido(b: BorradorDeSillas, max: number): boolean {
  return MODALIDADES.every((m) => TIPOS_DE_SILLA.every((t) => leerPrecio(b[m.id][t.id], max) !== null));
}

/** El cuerpo del PUT, o `null` si algún campo no vale. */
export function cuerpoDelPut(b: BorradorDeSillas, max: number): PreciosDeSillas | null {
  if (!borradorValido(b, max)) return null;
  const fila = (f: Record<TipoDeSilla, string>): PreciosPorTipo => ({
    rear_facing: leerPrecio(f.rear_facing, max) as number,
    forward_facing: leerPrecio(f.forward_facing, max) as number,
    booster: leerPrecio(f.booster, max) as number,
  });
  return { reserva: fila(b.reserva), ondemand: fila(b.ondemand), onDemandEnabled: b.onDemandEnabled };
}

/** ¿Lo escrito difiere de lo guardado? Compara montos, no texto: «5.0» y «5» son lo mismo. */
export function hayCambios(b: BorradorDeSillas, guardado: PreciosDeSillas, max: number): boolean {
  if (b.onDemandEnabled !== guardado.onDemandEnabled) return true;
  return MODALIDADES.some((m) => TIPOS_DE_SILLA.some((t) => leerPrecio(b[m.id][t.id], max) !== guardado[m.id][t.id]));
}

/** ¿Los campos ya están como de fábrica? */
export function esDeFabrica(b: BorradorDeSillas, defaults: PreciosDeSillas, max: number): boolean {
  return !hayCambios(b, defaults, max);
}

/** El precio de un campo que no vale, para marcarlo en rojo. */
export const campoInvalido = (texto: string, max: number): boolean => leerPrecio(texto, max) === null;
