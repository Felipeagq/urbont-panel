import { describe, expect, it } from 'vitest';
import { semanasDeCobro, semanasDePago, type ViajePorPagar } from './semanasDePago';
import type { ApunteDelDetalle } from './porCobrar';

const viaje = (o: Partial<ViajePorPagar>): ViajePorPagar => ({
  rideId: 'r1', fecha: '2026-12-23T15:00:00Z', origen: 'A', destino: 'B', totalCents: 0, conceptos: ['ride'], ...o,
});

describe('semanasDePago', () => {
  it('corta por la fecha de cada parte: la propina del lunes va a la semana siguiente', () => {
    const semanas = semanasDePago([
      viaje({
        rideId: 'r1', totalCents: 1500, conceptos: ['ride', 'tip'], deduccionCents: 200,
        partes: [
          { kind: 'ride', amountCents: 1000, createdAt: '2026-12-26T20:00:00Z' },
          { kind: 'tip', amountCents: 500, createdAt: '2026-12-28T15:00:00Z' },
        ],
      }),
      viaje({ rideId: 'r2', totalCents: 800, partes: [{ kind: 'ride', amountCents: 800, createdAt: '2026-12-22T15:00:00Z' }] }),
    ]);
    expect(semanas.map((s) => [s.clave, s.totalCents, s.viajes.map((v) => [v.rideId, v.totalCents, v.conceptos, v.deduccionCents])])).toEqual([
      ['2026-12-21', 1800, [['r1', 1000, ['ride'], 200], ['r2', 800, ['ride'], undefined]]],
      ['2026-12-28', 500, [['r1', 500, ['tip'], undefined]]],
    ]);
    expect(semanas[0].fin).toBe('2026-12-28T04:59:59.999Z');
  });

  it('sin partes (servidor anterior) usa la fecha del viaje y su total', () => {
    const [s] = semanasDePago([viaje({ totalCents: 900, fecha: '2026-12-24T15:00:00Z' })]);
    expect([s.clave, s.totalCents, s.viajes.length]).toEqual(['2026-12-21', 900, 1]);
  });
});

describe('semanasDeCobro', () => {
  const apunte = (o: Partial<ApunteDelDetalle>): ApunteDelDetalle => ({
    id: 'e', kind: 'ride', amountCents: 0, rideId: 'r1', debtKind: null, collectedAmount: null,
    collectedVia: null, when: '2026-12-23T15:00:00Z', pickup: null, dropoff: null, ...o,
  });

  it('agrupa por la fecha del apunte y suma cada semana, con lo que URBONT debe restando', () => {
    const semanas = semanasDeCobro([
      apunte({ id: 'a', amountCents: 1200, createdAt: '2026-12-23T15:00:00Z' }),
      apunte({ id: 'b', kind: 'debt_share', amountCents: -300, createdAt: '2026-12-24T15:00:00Z' }),
      // El viaje fue el domingo, pero se apuntó el lunes: cuenta en la semana nueva.
      apunte({ id: 'c', amountCents: 700, when: '2026-12-27T23:00:00Z', createdAt: '2026-12-28T06:00:00Z' }),
    ]);
    expect(semanas.map((s) => [s.clave, s.totalCents, s.apuntes.map((a) => a.id)])).toEqual([
      ['2026-12-21', 900, ['a', 'b']],
      ['2026-12-28', 700, ['c']],
    ]);
  });
});
