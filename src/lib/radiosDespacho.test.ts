import { describe, expect, it } from 'vitest';
import {
  aMillas, borradorDeRadios, leerBorrador, leerKm, mismosRadios, radioInvalido, type LimitesDeRadio, type RadiosDeDespacho,
} from './radiosDespacho';

const L: LimitesDeRadio = { minKm: 1, maxKm: 100 };
const fabrica: RadiosDeDespacho = { reservaKm: 15, oleada2Km: 5, oleada3Km: 15, pushKm: 15 };

describe('leerKm', () => {
  it.each([['5', 5], ['7,5', 7.5], ['7.25', 7.3], [' 15 ', 15], ['1', 1], ['100', 100], ['12.34', 12.3]])('acepta %j → %j', (t, esperado) => {
    expect(leerKm(t, L)).toBe(esperado);
  });

  it.each([[''], ['  '], ['abc'], ['0'], ['0.4'], ['-3'], ['101'], ['1e999'], ['5 km']])('rechaza %j', (t) => {
    expect(leerKm(t, L)).toBeNull();
    expect(radioInvalido(t, L)).toBe(true);
  });
});

describe('borrador', () => {
  it('nace de lo guardado, en texto', () => {
    expect(borradorDeRadios({ reservaKm: 25, oleada2Km: 3.5, oleada3Km: 10, pushKm: 8 })).toEqual({
      reservaKm: '25', oleada2Km: '3.5', oleada3Km: '10', pushKm: '8',
    });
  });

  it('un borrador válido da los radios en número', () => {
    const b = { ...borradorDeRadios(fabrica), reservaKm: '25,5', pushKm: ' 8 ' };
    expect(leerBorrador(b, L)).toEqual({ radios: { reservaKm: 25.5, oleada2Km: 5, oleada3Km: 15, pushKm: 8 } });
  });

  it('un campo a medias o fuera de rango dice qué está mal', () => {
    for (const malo of ['', '0', '101', 'x']) {
      const r = leerBorrador({ ...borradorDeRadios(fabrica), pushKm: malo }, L);
      expect('error' in r, malo).toBe(true);
    }
  });

  it('la 3.ª oleada no puede ser menor que la 2.ª; iguales sí', () => {
    const b = borradorDeRadios(fabrica);
    expect(leerBorrador({ ...b, oleada2Km: '20', oleada3Km: '10' }, L)).toEqual({ error: 'El radio de la 3.ª oleada no puede ser menor que el de la 2.ª.' });
    expect('radios' in leerBorrador({ ...b, oleada2Km: '10', oleada3Km: '10' }, L)).toBe(true);
  });

  it('compara montos, no texto: «15.0» y «15» son lo mismo', () => {
    const leido = leerBorrador({ ...borradorDeRadios(fabrica), reservaKm: '15.0' }, L);
    expect('radios' in leido && mismosRadios(leido.radios, fabrica)).toBe(true);
    expect(mismosRadios({ ...fabrica, pushKm: 8 }, fabrica)).toBe(false);
  });
});

describe('aMillas', () => {
  it('da una aproximación en millas', () => {
    expect(aMillas(15)).toBe('≈ 9.3 mi');
    expect(aMillas(1.6)).toBe('≈ 1.0 mi');
  });
});
