/**
 * Hasta qué distancia de la recogida se avisa a los choferes (tarjeta «Radio de despacho» de Tarifas).
 * El servidor (`GET /fares` → `dispatchRadii` y `PUT /fares/dispatch-radii`) valida y guarda; aquí vive
 * lo que no necesita pantalla: el borrador (texto, para poder escribir «7,» a medias), su validación,
 * si hay cambios y el cuerpo del PUT.
 *
 * Todo en kilómetros, como el servidor.
 */

export type ClaveDeRadio = 'reservaKm' | 'oleada2Km' | 'oleada3Km' | 'pushKm';

export interface RadiosDeDespacho {
  reservaKm: number;
  oleada2Km: number;
  oleada3Km: number;
  pushKm: number;
}

export interface LimitesDeRadio {
  minKm: number;
  maxKm: number;
}

/** Lo que `GET /fares` devuelve en `dispatchRadii`. */
export interface ConfigDeRadios {
  radii: RadiosDeDespacho;
  defaults: RadiosDeDespacho;
  limits: LimitesDeRadio;
}

export const CAMPOS_DE_RADIO: readonly { id: ClaveDeRadio; etiqueta: string; detalle: string }[] = [
  {
    id: 'reservaKm', etiqueta: 'Reservas',
    detalle: 'A qué choferes se les ofrece una reserva (más de 30 min de antelación) y quién la ve abierta en su lista.',
  },
  {
    id: 'oleada2Km', etiqueta: 'Viaje inmediato · 2.ª oleada',
    detalle: 'A los 5 s: choferes hasta este radio, además de los 3 mejores que ya recibieron el viaje al inicio.',
  },
  {
    id: 'oleada3Km', etiqueta: 'Viaje inmediato · 3.ª oleada',
    detalle: 'A los 10 s: choferes hasta este radio. A los 15 s el aviso sale a toda la zona de la ciudad, sin importar la distancia.',
  },
  {
    id: 'pushKm', etiqueta: 'Notificación push',
    detalle: 'Solo cuenta con un GPS de los últimos 10 min. Con el GPS viejo o sin él, el aviso sale igual.',
  },
];

export type BorradorDeRadios = Record<ClaveDeRadio, string>;

const CLAVES = CAMPOS_DE_RADIO.map((c) => c.id);

export const borradorDeRadios = (r: RadiosDeDespacho): BorradorDeRadios => ({
  reservaKm: String(r.reservaKm), oleada2Km: String(r.oleada2Km), oleada3Km: String(r.oleada3Km), pushKm: String(r.pushKm),
});

/** Kilómetros escritos («7», «7,5», «7.25») entre el mínimo y el máximo, a décimas. `null` si no vale (vacío incluido). */
export function leerKm(texto: string, l: LimitesDeRadio): number | null {
  const t = texto.trim().replace(',', '.');
  if (t === '') return null;
  const n = Number(t);
  if (!Number.isFinite(n)) return null;
  const r = Math.round(n * 10) / 10;
  return r >= l.minKm && r <= l.maxKm ? r : null;
}

/** El campo que no vale, para marcarlo en rojo. */
export const radioInvalido = (texto: string, l: LimitesDeRadio): boolean => leerKm(texto, l) === null;

/** Los radios del borrador, o un mensaje de qué está mal. */
export function leerBorrador(b: BorradorDeRadios, l: LimitesDeRadio): { radios: RadiosDeDespacho } | { error: string } {
  const radios: Partial<RadiosDeDespacho> = {};
  for (const clave of CLAVES) {
    const km = leerKm(b[clave], l);
    if (km === null) return { error: `Cada radio es un número de ${l.minKm} a ${l.maxKm} km.` };
    radios[clave] = km;
  }
  const r = radios as RadiosDeDespacho;
  if (r.oleada3Km < r.oleada2Km) return { error: 'El radio de la 3.ª oleada no puede ser menor que el de la 2.ª.' };
  return { radios: r };
}

export const mismosRadios = (a: RadiosDeDespacho, b: RadiosDeDespacho): boolean => CLAVES.every((c) => a[c] === b[c]);

/** Millas aproximadas de unos kilómetros, para quien piensa en millas: «≈ 9.3 mi». */
export const aMillas = (km: number): string => `≈ ${(km * 0.621371).toFixed(1)} mi`;
