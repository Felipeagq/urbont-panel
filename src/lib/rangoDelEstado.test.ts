import { describe, expect, it } from 'vitest';
import { hoyEnMiami, problemaDelRango, rangoPreajustado, sumarDias } from './rangoDelEstado';

describe('rangoDelEstado', () => {
  it('el día de hoy es el de Miami, no el de UTC', () => {
    // 1 de enero 03:00 UTC = 31 de diciembre 22:00 en Miami.
    expect(hoyEnMiami(new Date('2027-01-01T03:00:00Z'))).toBe('2026-12-31');
  });

  it('los últimos N días incluyen hoy', () => {
    const ahora = new Date('2026-12-30T15:00:00Z');
    expect(rangoPreajustado('7', ahora)).toEqual({ from: '2026-12-24', to: '2026-12-30' });
    expect(rangoPreajustado('30', ahora)).toEqual({ from: '2026-12-01', to: '2026-12-30' });
  });

  it('el mes pasado va del primero al último día, también en enero', () => {
    expect(rangoPreajustado('mesPasado', new Date('2026-03-10T15:00:00Z'))).toEqual({ from: '2026-02-01', to: '2026-02-28' });
    expect(rangoPreajustado('mesPasado', new Date('2027-01-05T15:00:00Z'))).toEqual({ from: '2026-12-01', to: '2026-12-31' });
  });

  it('sumarDias cruza meses y años', () => {
    expect(sumarDias('2026-12-31', 1)).toBe('2027-01-01');
    expect(sumarDias('2026-03-01', -1)).toBe('2026-02-28');
  });

  it('valida el rango personalizado como el servidor', () => {
    expect(problemaDelRango('2026-12-01', '2026-12-30')).toBeNull();
    expect(problemaDelRango('', '2026-12-30')).toMatch(/fechas/);
    expect(problemaDelRango('2026-02-30', '2026-03-01')).toMatch(/fechas/);
    expect(problemaDelRango('2026-12-30', '2026-12-01')).toMatch(/posterior/);
    expect(problemaDelRango('2025-01-01', '2026-12-30')).toMatch(/año/);
  });
});
