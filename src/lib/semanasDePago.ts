/**
 * El acumulado de una persona, partido por semanas (lunes a domingo, Miami).
 *
 * Pagar y cobrar cortan por la fecha en que se APUNTÓ cada parte, no por la del
 * viaje: es lo que filtra el servidor con `upTo`. Por eso un viaje cuya propina
 * llegó el lunes siguiente sale en dos semanas, cada una con su parte, y el
 * total de cada semana es justo lo que salda el pago de esa semana.
 */

import { agruparPorSemana, type Semana } from './semanas';
import type { ApunteDelDetalle } from './porCobrar';

/** Un viaje de `GET /payouts/:id/pending`. */
export interface ViajePorPagar {
  rideId: string | null;
  fecha: string;
  origen: string | null;
  destino: string | null;
  totalCents: number;
  deduccionCents?: number;
  conceptos: string[];
  /** Cada parte con la fecha en que se apuntó. No llega de un servidor anterior. */
  partes?: { kind: string; amountCents: number; createdAt: string }[];
}

export type SemanaDePago = Omit<Semana<unknown>, 'items'> & { viajes: ViajePorPagar[]; totalCents: number };

interface Pedazo { viaje: ViajePorPagar; orden: number; kinds: string[]; amountCents: number; createdAt: string; llevaDeduccion: boolean }

export function semanasDePago(viajes: ViajePorPagar[]): SemanaDePago[] {
  const pedazos: Pedazo[] = viajes.flatMap((v, orden) => {
    if (!v.partes?.length) {
      return [{ viaje: v, orden, kinds: v.conceptos, amountCents: v.totalCents, createdAt: v.fecha, llevaDeduccion: true }];
    }
    // La penalidad ya va restada de alguna parte; se enseña en la semana de la carrera.
    const conDeduccion = v.partes.find((p) => p.kind === 'ride') ?? [...v.partes].sort((a, b) => a.createdAt.localeCompare(b.createdAt))[0];
    return v.partes.map((p) => ({
      viaje: v, orden, kinds: [p.kind], amountCents: p.amountCents, createdAt: p.createdAt, llevaDeduccion: p === conDeduccion,
    }));
  });

  return agruparPorSemana(pedazos, (p) => p.createdAt).map(({ items, ...semana }) => {
    const porViaje = new Map<number, ViajePorPagar>();
    for (const p of items) {
      const previo = porViaje.get(p.orden);
      const deduccion = p.llevaDeduccion ? p.viaje.deduccionCents : undefined;
      porViaje.set(p.orden, {
        ...p.viaje,
        totalCents: (previo?.totalCents ?? 0) + p.amountCents,
        conceptos: [...new Set([...(previo?.conceptos ?? []), ...p.kinds])],
        deduccionCents: previo?.deduccionCents ?? deduccion,
        partes: undefined,
      });
    }
    const lista = [...porViaje.entries()].sort(([a], [b]) => a - b).map(([, v]) => v);
    return { ...semana, viajes: lista, totalCents: lista.reduce((a, v) => a + v.totalCents, 0) };
  });
}

export type SemanaDeCobro = Omit<Semana<unknown>, 'items'> & { apuntes: ApunteDelDetalle[]; totalCents: number };

/** Lo que debe un chofer, por semanas. Corta por `createdAt`, igual que el saldo con `upTo`. */
export function semanasDeCobro(apuntes: ApunteDelDetalle[]): SemanaDeCobro[] {
  return agruparPorSemana(apuntes, (a) => a.createdAt ?? a.when).map(({ items, ...semana }) => ({
    ...semana,
    apuntes: items,
    totalCents: items.reduce((s, a) => s + a.amountCents, 0),
  }));
}
