/**
 * Precio de cada tipo de silla infantil en reserva y en on-demand, el interruptor que abre las
 * sillas en viajes inmediatos y cuántas sillas admite cada clase de vehículo. El servidor (`/fares` y `PUT /fares/child-seats`) es quien valida y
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

/** Las clases de vehículo que tienen su propio tope de sillas (las de la tarifa). */
export type ClaseDeVehiculo = 'sedan' | 'suv' | 'van';

export const CLASES_DE_VEHICULO: readonly { id: ClaseDeVehiculo; etiqueta: string; detalle: string }[] = [
  { id: 'sedan', etiqueta: 'Sedán', detalle: 'Exec. Sedan' },
  { id: 'suv', etiqueta: 'SUV', detalle: 'Exec. SUV' },
  { id: 'van', etiqueta: 'Van', detalle: 'Exec. Group / Sprinter' },
];

/** Cuántas sillas admite cada clase, en total, en un viaje. 0 = esa clase no admite sillas. */
export type TopesPorClase = Record<ClaseDeVehiculo, number>;

/** El tope de siempre: 4 sillas por viaje en cualquier vehículo. Lo que rige si el servidor no manda otro. */
export const SILLAS_POR_VIAJE_DE_FABRICA = 4;
/** Lo más que se puede dar a una clase; el servidor manda el suyo en `maxPerVehicle` y este es por si no lo manda. */
export const TECHO_DE_SILLAS_POR_VEHICULO = 10;

const TOPES_DE_FABRICA: TopesPorClase = {
  sedan: SILLAS_POR_VIAJE_DE_FABRICA, suv: SILLAS_POR_VIAJE_DE_FABRICA, van: SILLAS_POR_VIAJE_DE_FABRICA,
};

export type PreciosPorTipo = Record<TipoDeSilla, number>;

export interface PreciosDeSillas {
  reserva: PreciosPorTipo;
  ondemand: PreciosPorTipo;
  onDemandEnabled: boolean;
  /** Opcional: un servidor anterior al tope por clase no lo manda, y entonces rigen 4 en cada clase. */
  maxPorClase?: TopesPorClase;
}

/** Lo que `GET /fares` devuelve en `childSeats`. */
export interface ConfigDeSillas {
  prices: PreciosDeSillas;
  defaults: PreciosDeSillas;
  max: number;
  /** El techo del tope por clase. Un servidor anterior no lo manda. */
  maxPerVehicle?: number;
}

/** Los campos de la pantalla: texto, para poder escribir «5,» a medias. */
export interface BorradorDeSillas {
  reserva: Record<TipoDeSilla, string>;
  ondemand: Record<TipoDeSilla, string>;
  onDemandEnabled: boolean;
  maxPorClase: Record<ClaseDeVehiculo, string>;
}

const aTexto = (p: PreciosPorTipo): Record<TipoDeSilla, string> => ({
  rear_facing: String(p.rear_facing), forward_facing: String(p.forward_facing), booster: String(p.booster),
});

/** Los topes por clase de unos precios; 4 en cada clase si el servidor no los manda. */
export const topesDe = (p: PreciosDeSillas): TopesPorClase => ({ ...TOPES_DE_FABRICA, ...p.maxPorClase });

export function borradorDesde(precios: PreciosDeSillas): BorradorDeSillas {
  const topes = topesDe(precios);
  return {
    reserva: aTexto(precios.reserva), ondemand: aTexto(precios.ondemand), onDemandEnabled: precios.onDemandEnabled,
    maxPorClase: { sedan: String(topes.sedan), suv: String(topes.suv), van: String(topes.van) },
  };
}

/** Un tope de sillas escrito («2», « 3 ») entero de 0 al techo. `null` si no vale (vacío, decimal o negativo incluidos). */
export function leerTope(texto: string, techo: number = TECHO_DE_SILLAS_POR_VEHICULO): number | null {
  const t = texto.trim();
  if (!/^\d+$/.test(t)) return null;
  const n = Number(t);
  return Number.isInteger(n) && n <= techo ? n : null;
}

/** El borrador de un tope que no vale, para marcarlo en rojo. */
export const topeInvalido = (texto: string, techo: number = TECHO_DE_SILLAS_POR_VEHICULO): boolean => leerTope(texto, techo) === null;

/** Un monto escrito («5», «5,5», «5.25») entre 0 y el máximo, a centavos. `null` si no vale (vacío incluido). */
export function leerPrecio(texto: string, max: number): number | null {
  const t = texto.trim().replace(',', '.');
  if (t === '') return null;
  const n = Number(t);
  if (!Number.isFinite(n) || n < 0 || n > max) return null;
  return Math.round(n * 100) / 100;
}

/** ¿Cada campo vale? Solo así se puede guardar. */
export function borradorValido(b: BorradorDeSillas, max: number, techo: number = TECHO_DE_SILLAS_POR_VEHICULO): boolean {
  return MODALIDADES.every((m) => TIPOS_DE_SILLA.every((t) => leerPrecio(b[m.id][t.id], max) !== null))
    && CLASES_DE_VEHICULO.every((c) => leerTope(b.maxPorClase[c.id], techo) !== null);
}

/** El cuerpo del PUT, o `null` si algún campo no vale. */
export function cuerpoDelPut(b: BorradorDeSillas, max: number, techo: number = TECHO_DE_SILLAS_POR_VEHICULO): PreciosDeSillas | null {
  if (!borradorValido(b, max, techo)) return null;
  const fila = (f: Record<TipoDeSilla, string>): PreciosPorTipo => ({
    rear_facing: leerPrecio(f.rear_facing, max) as number,
    forward_facing: leerPrecio(f.forward_facing, max) as number,
    booster: leerPrecio(f.booster, max) as number,
  });
  const tope = (c: ClaseDeVehiculo) => leerTope(b.maxPorClase[c], techo) as number;
  return {
    reserva: fila(b.reserva), ondemand: fila(b.ondemand), onDemandEnabled: b.onDemandEnabled,
    maxPorClase: { sedan: tope('sedan'), suv: tope('suv'), van: tope('van') },
  };
}

/** ¿Lo escrito difiere de lo guardado? Compara montos, no texto: «5.0» y «5» son lo mismo. */
export function hayCambios(b: BorradorDeSillas, guardado: PreciosDeSillas, max: number, techo: number = TECHO_DE_SILLAS_POR_VEHICULO): boolean {
  if (b.onDemandEnabled !== guardado.onDemandEnabled) return true;
  const topes = topesDe(guardado);
  if (CLASES_DE_VEHICULO.some((c) => leerTope(b.maxPorClase[c.id], techo) !== topes[c.id])) return true;
  return MODALIDADES.some((m) => TIPOS_DE_SILLA.some((t) => leerPrecio(b[m.id][t.id], max) !== guardado[m.id][t.id]));
}

/** ¿Los campos ya están como de fábrica? */
export function esDeFabrica(b: BorradorDeSillas, defaults: PreciosDeSillas, max: number, techo: number = TECHO_DE_SILLAS_POR_VEHICULO): boolean {
  return !hayCambios(b, defaults, max, techo);
}

/** El precio de un campo que no vale, para marcarlo en rojo. */
export const campoInvalido = (texto: string, max: number): boolean => leerPrecio(texto, max) === null;
