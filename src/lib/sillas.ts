/**
 * Precio de cada tipo de silla infantil en reserva y en on-demand, el interruptor que abre las
 * sillas en viajes inmediatos, cuántas sillas admite cada clase de vehículo, el interruptor general,
 * los tipos que se ofrecen, la anticipación de las sillas y de quién es el cargo. El servidor (`/fares` y `PUT /fares/child-seats`) es quien valida y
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
  { id: 'reserva', etiqueta: 'Reserva', detalle: 'Con la anticipación de las sillas (abajo)' },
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

/** De quién es el cargo de las sillas. Ver `MODOS_DE_REPARTO`. */
export type ModoDeReparto = 'comision' | 'urbont' | 'chofer' | 'porcentaje';
export interface RepartoDeSillas { modo: ModoDeReparto; choferPct: number }

export const MODOS_DE_REPARTO: readonly { id: ModoDeReparto; etiqueta: string; detalle: string }[] = [
  { id: 'comision', etiqueta: 'Con la comisión', detalle: 'Entra en el precio del viaje y se reparte como el resto (lo de siempre)' },
  { id: 'urbont', etiqueta: 'Todo para Urbont', detalle: 'El chofer no recibe nada del cargo de sillas' },
  { id: 'chofer', etiqueta: 'Todo para el chofer', detalle: 'El chofer recibe el cargo entero, sin comisión' },
  { id: 'porcentaje', etiqueta: 'Un porcentaje para cada uno', detalle: 'El chofer recibe el % que pongas, Urbont el resto, sin comisión' },
];

/** Lo que rige si el servidor no manda los campos nuevos: los de antes. */
export const ACTIVOS_DE_FABRICA: Record<TipoDeSilla, boolean> = { rear_facing: true, forward_facing: true, booster: true };
export const MINUTOS_DE_FABRICA = 30;
export const MINUTOS_MAX_DE_FABRICA = 10_080;
export const REPARTO_DE_FABRICA: RepartoDeSillas = { modo: 'comision', choferPct: 100 };

export interface PreciosDeSillas {
  reserva: PreciosPorTipo;
  ondemand: PreciosPorTipo;
  onDemandEnabled: boolean;
  /** Opcional: un servidor anterior al tope por clase no lo manda, y entonces rigen 4 en cada clase. */
  maxPorClase?: TopesPorClase;
  /** Opcionales: un servidor anterior no los manda, y entonces rige lo de siempre. */
  enabled?: boolean;
  tiposActivos?: Record<TipoDeSilla, boolean>;
  minAdvanceMinutes?: number;
  reparto?: RepartoDeSillas;
}

/** Lo que `GET /fares` devuelve en `childSeats`. */
export interface ConfigDeSillas {
  prices: PreciosDeSillas;
  defaults: PreciosDeSillas;
  max: number;
  /** El techo del tope por clase. Un servidor anterior no lo manda. */
  maxPerVehicle?: number;
  /** El techo de la anticipación de las sillas, en minutos. Un servidor anterior no lo manda. */
  maxAdvanceMinutes?: number;
}

/** Los campos de la pantalla: texto, para poder escribir «5,» a medias. */
export interface BorradorDeSillas {
  reserva: Record<TipoDeSilla, string>;
  ondemand: Record<TipoDeSilla, string>;
  onDemandEnabled: boolean;
  maxPorClase: Record<ClaseDeVehiculo, string>;
  enabled: boolean;
  tiposActivos: Record<TipoDeSilla, boolean>;
  /** Anticipación de las sillas, en minutos (texto). */
  minAdvance: string;
  modoReparto: ModoDeReparto;
  /** % del chofer con `porcentaje` (texto). */
  choferPct: string;
}

/** Los campos nuevos de unos precios, con lo de siempre si el servidor no los manda. */
export const extrasDe = (p: PreciosDeSillas) => ({
  enabled: p.enabled ?? true,
  tiposActivos: { ...ACTIVOS_DE_FABRICA, ...p.tiposActivos },
  minAdvanceMinutes: p.minAdvanceMinutes ?? MINUTOS_DE_FABRICA,
  reparto: p.reparto ?? REPARTO_DE_FABRICA,
});

const aTexto = (p: PreciosPorTipo): Record<TipoDeSilla, string> => ({
  rear_facing: String(p.rear_facing), forward_facing: String(p.forward_facing), booster: String(p.booster),
});

/** Los topes por clase de unos precios; 4 en cada clase si el servidor no los manda. */
export const topesDe = (p: PreciosDeSillas): TopesPorClase => ({ ...TOPES_DE_FABRICA, ...p.maxPorClase });

export function borradorDesde(precios: PreciosDeSillas): BorradorDeSillas {
  const topes = topesDe(precios);
  const x = extrasDe(precios);
  return {
    reserva: aTexto(precios.reserva), ondemand: aTexto(precios.ondemand), onDemandEnabled: precios.onDemandEnabled,
    maxPorClase: { sedan: String(topes.sedan), suv: String(topes.suv), van: String(topes.van) },
    enabled: x.enabled,
    tiposActivos: { ...x.tiposActivos },
    minAdvance: String(x.minAdvanceMinutes),
    modoReparto: x.reparto.modo,
    choferPct: String(x.reparto.choferPct),
  };
}

/** Minutos de anticipación escritos: entero de 0 al techo. `null` si no vale. */
export function leerMinutos(texto: string, techo: number = MINUTOS_MAX_DE_FABRICA): number | null {
  const t = texto.trim();
  if (!/^\d+$/.test(t)) return null;
  const n = Number(t);
  return n <= techo ? n : null;
}

/** Un porcentaje escrito («60», «33,5») de 0 a 100. `null` si no vale. */
export function leerPorcentaje(texto: string): number | null {
  const t = texto.trim().replace(',', '.');
  if (t === '') return null;
  const n = Number(t);
  if (!Number.isFinite(n) || n < 0 || n > 100) return null;
  return Math.round(n * 100) / 100;
}

/** El reparto del borrador, o `null` si el porcentaje no vale. */
export function repartoDelBorrador(b: BorradorDeSillas): RepartoDeSillas | null {
  if (b.modoReparto !== 'porcentaje') return { modo: b.modoReparto, choferPct: b.modoReparto === 'urbont' ? 0 : 100 };
  const pct = leerPorcentaje(b.choferPct);
  return pct === null ? null : { modo: 'porcentaje', choferPct: pct };
}

/**
 * Cuánto de un cargo de sillas va al chofer y cuánto a Urbont, para la vista previa. Con `comision`
 * se reparte con la comisión de Urbont (`comisionPct`); en los demás modos, sin comisión.
 */
export function vistaPreviaDelReparto(cargo: number, r: RepartoDeSillas, comisionPct: number): { chofer: number; urbont: number } {
  const c = Math.round(cargo * 100);
  const chofer = r.modo === 'comision' ? c - Math.round(c * comisionPct / 100)
    : r.modo === 'chofer' ? c
    : r.modo === 'urbont' ? 0
    : Math.round(c * r.choferPct / 100);
  return { chofer: chofer / 100, urbont: (c - chofer) / 100 };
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
export function borradorValido(
  b: BorradorDeSillas, max: number, techo: number = TECHO_DE_SILLAS_POR_VEHICULO, techoMinutos: number = MINUTOS_MAX_DE_FABRICA,
): boolean {
  return MODALIDADES.every((m) => TIPOS_DE_SILLA.every((t) => leerPrecio(b[m.id][t.id], max) !== null))
    && CLASES_DE_VEHICULO.every((c) => leerTope(b.maxPorClase[c.id], techo) !== null)
    && leerMinutos(b.minAdvance, techoMinutos) !== null
    && repartoDelBorrador(b) !== null;
}

/** El cuerpo del PUT, o `null` si algún campo no vale. */
export function cuerpoDelPut(
  b: BorradorDeSillas, max: number, techo: number = TECHO_DE_SILLAS_POR_VEHICULO, techoMinutos: number = MINUTOS_MAX_DE_FABRICA,
): PreciosDeSillas | null {
  if (!borradorValido(b, max, techo, techoMinutos)) return null;
  const fila = (f: Record<TipoDeSilla, string>): PreciosPorTipo => ({
    rear_facing: leerPrecio(f.rear_facing, max) as number,
    forward_facing: leerPrecio(f.forward_facing, max) as number,
    booster: leerPrecio(f.booster, max) as number,
  });
  const tope = (c: ClaseDeVehiculo) => leerTope(b.maxPorClase[c], techo) as number;
  return {
    reserva: fila(b.reserva), ondemand: fila(b.ondemand), onDemandEnabled: b.onDemandEnabled,
    maxPorClase: { sedan: tope('sedan'), suv: tope('suv'), van: tope('van') },
    enabled: b.enabled,
    tiposActivos: { ...b.tiposActivos },
    minAdvanceMinutes: leerMinutos(b.minAdvance, techoMinutos) as number,
    reparto: repartoDelBorrador(b) as RepartoDeSillas,
  };
}

/** ¿Lo escrito difiere de lo guardado? Compara montos, no texto: «5.0» y «5» son lo mismo. */
export function hayCambios(b: BorradorDeSillas, guardado: PreciosDeSillas, max: number, techo: number = TECHO_DE_SILLAS_POR_VEHICULO): boolean {
  if (b.onDemandEnabled !== guardado.onDemandEnabled) return true;
  const x = extrasDe(guardado);
  if (b.enabled !== x.enabled) return true;
  if (TIPOS_DE_SILLA.some((t) => b.tiposActivos[t.id] !== x.tiposActivos[t.id])) return true;
  if (leerMinutos(b.minAdvance, Number.MAX_SAFE_INTEGER) !== x.minAdvanceMinutes) return true;
  const r = repartoDelBorrador(b);
  if (!r || r.modo !== x.reparto.modo || r.choferPct !== x.reparto.choferPct) return true;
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
