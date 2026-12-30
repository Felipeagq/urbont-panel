import { describe, expect, it } from 'vitest';
import {
  etiquetaDeApunte, etiquetaMetodoDeSaldo, sentidoDelSaldo, textoDelBotonDeSaldo, textoDelSaldo, totales,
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
