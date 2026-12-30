import { describe, expect, it } from 'vitest';
import { agruparPorSemana, claveDeSemana, etiquetaDeSemana, limitesDeSemana } from './semanas';

describe('semanas de pago (lunes a domingo, hora de Miami)', () => {
  it('el domingo de noche en Miami sigue siendo la semana que acaba', () => {
    // Domingo 27 dic 2026, 23:30 en Miami = lunes 28 dic, 04:30 UTC.
    expect(claveDeSemana('2026-12-28T04:30:00Z')).toBe('2026-12-21');
    // Lunes 28 dic, 00:30 en Miami = 05:30 UTC: ya es la semana siguiente.
    expect(claveDeSemana('2026-12-28T05:30:00Z')).toBe('2026-12-28');
    expect(claveDeSemana('2026-12-24T15:00:00Z')).toBe('2026-12-21');
  });

  it('el corte es el último milisegundo del domingo en Miami, con o sin horario de verano', () => {
    expect(limitesDeSemana('2026-12-21')).toEqual({
      inicio: '2026-12-21T05:00:00.000Z',
      fin: '2026-12-28T04:59:59.999Z',
    });
    // Julio: Miami va 4 horas detrás de UTC.
    expect(limitesDeSemana('2026-07-06').fin).toBe('2026-07-13T03:59:59.999Z');
    // La semana del cambio de horario (8 mar 2026): empieza en EST y acaba en EDT.
    expect(limitesDeSemana('2026-03-02').fin).toBe('2026-03-09T03:59:59.999Z');
  });

  it('nombra la semana en español', () => {
    expect(etiquetaDeSemana('2026-12-21')).toBe('21 – 27 dic 2026');
    expect(etiquetaDeSemana('2026-12-28')).toBe('28 dic 2026 – 3 ene 2027');
    expect(etiquetaDeSemana('2026-09-28')).toBe('28 sep – 4 oct 2026');
  });

  it('agrupa de la semana más vieja a la más nueva', () => {
    const semanas = agruparPorSemana(
      [{ f: '2026-12-30T15:00:00Z', n: 1 }, { f: '2026-12-23T15:00:00Z', n: 2 }, { f: '2026-12-24T15:00:00Z', n: 3 }],
      (x) => x.f,
    );
    expect(semanas.map((s) => [s.clave, s.items.map((x) => x.n)])).toEqual([
      ['2026-12-21', [2, 3]],
      ['2026-12-28', [1]],
    ]);
    expect(semanas[0].fin).toBe('2026-12-28T04:59:59.999Z');
  });
});
