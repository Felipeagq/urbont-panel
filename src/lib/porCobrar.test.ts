import { describe, expect, it } from 'vitest';
import {
  etiquetaDeApunte, etiquetaMetodoDeSaldo, sentidoDelSaldo, textoDelBotonDeSaldo, textoDelSaldo, totales, viajesDelDetalle,
} from './porCobrar';

describe('por cobrar', () => {
  it('el signo dice quién le debe a quién', () => {
    expect(sentidoDelSaldo(1250)).toBe('nosDebe');
    expect(sentidoDelSaldo(-300)).toBe('leDebemos');
    expect(sentidoDelSaldo(0)).toBe('cero');
    expect(textoDelSaldo(1250)).toBe('Le debe a URBONT');
    expect(textoDelSaldo(-300)).toBe('URBONT le debe');
    expect(textoDelBotonDeSaldo(-300)).toBe('Registrar pago al chofer');
    expect(textoDelBotonDeSaldo(1250)).toBe('Registrar cobro');
  });

  it('suma por separado lo que nos deben y lo que debemos', () => {
    expect(totales([{ saldoCents: 1000 }, { saldoCents: -250 }, { saldoCents: 500 }]))
      .toEqual({ nosDebenCents: 1500, debemosCents: 250 });
    expect(totales([])).toEqual({ nosDebenCents: 0, debemosCents: 0 });
  });

  it('nombra cada apunte y cada método', () => {
    expect(etiquetaDeApunte('ride')).toMatch(/viaje/);
    expect(etiquetaDeApunte('debt_collected', 'no_show')).toMatch(/No-show/);
    expect(etiquetaDeApunte('debt_share', 'cleaning')).toMatch(/Limpieza/);
    expect(etiquetaMetodoDeSaldo('zelle')).toBe('Zelle');
    expect(etiquetaMetodoDeSaldo('raro')).toBe('raro');
  });
});

describe('desglose por viaje', () => {
  const base = { debtKind: null, collectedVia: 'cash', pickup: 'MIA', dropoff: 'Brickell' };
  it('junta los apuntes de un viaje y reparte lo cobrado', () => {
    const { viajes, totales } = viajesDelDetalle([
      // Viaje de $120 en efectivo: URBONT $30 (de ellos $7.32 de impuesto), $6 de horas extra y un no-show de $25.
      { ...base, id: '1', kind: 'ride', amountCents: 3000, rideId: 'r1', collectedAmount: 151, taxAmount: 7.32, when: '2026-12-29T10:00:00Z' },
      { ...base, id: '2', kind: 'hourly_extra', amountCents: 600, rideId: 'r1', collectedAmount: 151, taxAmount: 7.32, when: '2026-12-29T10:00:00Z' },
      { ...base, id: '3', kind: 'debt_collected', debtKind: 'no_show', amountCents: 2500, rideId: 'r1', collectedAmount: 151, taxAmount: 7.32, when: '2026-12-29T10:00:00Z' },
      // Su parte de un cargo que cobró otro chofer: URBONT se la debe.
      { ...base, id: '4', kind: 'debt_share', debtKind: 'cleaning', amountCents: -1500, rideId: 'r9', collectedAmount: 80, collectedVia: 'transfer', when: '2026-12-28T10:00:00Z' },
    ]);
    expect(viajes.map((v) => v.tipo)).toEqual(['parteDeOtro', 'propio']);
    const r1 = viajes[1];
    expect(r1).toMatchObject({
      cobradoCents: 15100, impuestoCents: 732, comisionCents: 2268, extrasCents: 600, cargosCents: 2500,
      urbontCents: 6100, quedaChoferCents: 9000, cargos: ['No-show'],
    });
    expect(viajes[0]).toMatchObject({ cobradoCents: null, quedaChoferCents: null, urbontCents: -1500, cargos: ['Limpieza'] });
    expect(totales).toMatchObject({ cobradoCents: 15100, urbontCents: 4600, quedaChoferCents: 9000, impuestoCents: 732 });
  });

  it('sin el impuesto del servidor no inventa la comisión', () => {
    const { viajes } = viajesDelDetalle([
      { ...base, id: '1', kind: 'ride', amountCents: 3000, rideId: 'r1', collectedAmount: 100, when: '2026-12-29T10:00:00Z' },
    ]);
    expect(viajes[0]).toMatchObject({ impuestoCents: null, comisionCents: null, urbontCents: 3000, quedaChoferCents: 7000 });
  });
});
