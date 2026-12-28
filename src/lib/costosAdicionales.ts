/**
 * Costos adicionales del Financiero: lo que el panel necesita saber antes de hablar con la API.
 *
 * La validación de aquí es un ESPEJO de la del servidor (`urbont-api/server/services/
 * costosAdicionales.ts`), que es la que manda: sirve para avisar al instante, sin esperar
 * a una respuesta. Si las dos se desalinean, la del servidor gana y el panel enseña su mensaje.
 *
 * Los permisos de aquí tampoco son una barrera: esconden un botón. Quien puede escribir lo
 * decide el servidor, que responde 403 a cualquier otro rol por mucho que se llame con curl.
 */

import { tieneRol } from './roles';

// ── Quién puede qué ─────────────────────────────────────────────────────────

/** Apuntar y editar costos: The Owner y Administrativo (el rol «Finanzas»). */
const ROLES_QUE_EDITAN = ['owner', 'finance'];
/** Entrar al módulo Financiero y ver los costos. */
const ROLES_DEL_FINANCIERO = ['owner', 'analyst', 'finance'];

export function puedeEditarCostos(rol: string | null | undefined): boolean {
  return tieneRol(ROLES_QUE_EDITAN, rol);
}

export function puedeVerFinanciero(rol: string | null | undefined): boolean {
  return tieneRol(ROLES_DEL_FINANCIERO, rol);
}

// ── Lo que devuelve la API ──────────────────────────────────────────────────

export interface Costo {
  id: string;
  concept: string;
  description: string;
  amountCents: number;
  currency: string;
  /** `AAAA-MM-DD`: es un día, no un instante. */
  incurredOn: string;
  createdBy: string;
  createdAt: string;
  updatedBy: string | null;
  updatedAt: string | null;
}

export interface RespuestaDeCostos {
  costos: Costo[];
  /** Cuántos costos hay en el periodo (todos, no sólo los que llegaron en la lista). */
  total: number;
  /** Lo que suman TODOS los del periodo, en centavos. */
  totalCents: number;
  /** El periodo tiene más filas de las que caben en la lista. */
  truncado: boolean;
  /** Los conceptos ya usados, para sugerirlos al escribir. */
  conceptos: string[];
}

// ── Valor ───────────────────────────────────────────────────────────────────

export const CONCEPTO_MAX = 120;
export const DESCRIPCION_MAX = 1000;
const VALOR_MAX_CENTAVOS = 100_000_000; // USD 1,000,000.00
export const FECHA_MINIMA = '2020-01-01';

/**
 * Lo que el usuario escribe → centavos, o `null` si no es un importe.
 *
 * Sin comas: `1,5` es un decimal para unos y un millar para otros, y con dinero no se adivina.
 */
export function parsearValor(texto: string): number | null {
  const limpio = texto.trim().replace(/^\$\s*/, '');
  if (!/^\d+(\.\d{1,2})?$/.test(limpio)) return null;
  const [enteros, decimales = ''] = limpio.split('.');
  const cents = Number(enteros) * 100 + Number(decimales.padEnd(2, '0'));
  if (!Number.isSafeInteger(cents) || cents <= 0 || cents > VALOR_MAX_CENTAVOS) return null;
  return cents;
}

/** Centavos → el texto que se pone en el campo al editar: `12550` → `125.50`. */
export function centavosATexto(centavos: number): string {
  return (centavos / 100).toFixed(2);
}

// ── Formulario ──────────────────────────────────────────────────────────────

export interface BorradorDeCosto {
  concept: string;
  amount: string;
  description: string;
  incurredOn: string;
}

export type ErroresDelBorrador = Partial<Record<keyof BorradorDeCosto, string>>;

const DIA = /^\d{4}-\d{2}-\d{2}$/;

/** Los errores del formulario, campo por campo. Vacío = se puede guardar. */
export function validarBorrador(b: BorradorDeCosto, hoy: string): ErroresDelBorrador {
  const errores: ErroresDelBorrador = {};

  const concepto = b.concept.trim();
  if (!concepto) errores.concept = 'Escribe el concepto del costo.';
  else if (concepto.length > CONCEPTO_MAX) errores.concept = `Máximo ${CONCEPTO_MAX} caracteres.`;

  if (parsearValor(b.amount) === null) {
    errores.amount = 'Escribe un valor en dólares mayor que cero, con hasta dos decimales (125.50).';
  }

  if (b.description.trim().length > DESCRIPCION_MAX) {
    errores.description = `Máximo ${DESCRIPCION_MAX} caracteres.`;
  }

  if (!DIA.test(b.incurredOn) || Number.isNaN(Date.parse(`${b.incurredOn}T00:00:00Z`))) {
    errores.incurredOn = 'Elige la fecha del costo.';
  } else if (b.incurredOn < FECHA_MINIMA) {
    errores.incurredOn = `No puede ser anterior a ${FECHA_MINIMA}.`;
  } else if (b.incurredOn > hoy) {
    errores.incurredOn = 'No puede estar en el futuro.';
  }

  return errores;
}

/** El cuerpo que se manda a la API: el valor va como texto, que el servidor convierte a centavos. */
export function cuerpoDelBorrador(b: BorradorDeCosto) {
  return {
    concept: b.concept.trim(),
    description: b.description.trim(),
    amount: b.amount.trim().replace(/^\$\s*/, ''),
    incurredOn: b.incurredOn,
  };
}

export function borradorDeCosto(c: Costo): BorradorDeCosto {
  return {
    concept: c.concept,
    amount: centavosATexto(c.amountCents),
    description: c.description,
    incurredOn: c.incurredOn,
  };
}

export function borradorVacio(hoy: string): BorradorDeCosto {
  return { concept: '', amount: '', description: '', incurredOn: hoy };
}
