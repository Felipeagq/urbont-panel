import { describe, expect, it } from 'vitest';
import {
  borradorDesde, borradorValido, campoInvalido, cuerpoDelPut, esDeFabrica, hayCambios, leerPrecio, type PreciosDeSillas,
} from './sillas';

const MAX = 50;
const fabrica: PreciosDeSillas = {
  reserva: { rear_facing: 5, forward_facing: 5, booster: 5 },
  ondemand: { rear_facing: 5, forward_facing: 5, booster: 5 },
  onDemandEnabled: false,
};

describe('leerPrecio', () => {
  it.each([
    ['5', 5], ['5,5', 5.5], ['5.25', 5.25], [' 7 ', 7], ['0', 0], ['3.333', 3.33], ['50', 50],
  ])('acepta %j → %j', (texto, esperado) => {
    expect(leerPrecio(texto, MAX)).toBe(esperado);
  });

  it.each([[''], ['  '], ['abc'], ['-1'], ['50.01'], ['1e999'], ['5 usd']])('rechaza %j', (texto) => {
    expect(leerPrecio(texto, MAX)).toBeNull();
    expect(campoInvalido(texto, MAX)).toBe(true);
  });
});

describe('borrador', () => {
  it('nace de lo guardado, en texto', () => {
    const b = borradorDesde({ ...fabrica, reserva: { rear_facing: 8.5, forward_facing: 6, booster: 4 }, onDemandEnabled: true });
    expect(b.reserva).toEqual({ rear_facing: '8.5', forward_facing: '6', booster: '4' });
    expect(b.onDemandEnabled).toBe(true);
  });

  it('sin tocar no hay cambios, aunque el texto sea distinto del número', () => {
    const b = borradorDesde(fabrica);
    expect(hayCambios(b, fabrica, MAX)).toBe(false);
    expect(hayCambios({ ...b, reserva: { ...b.reserva, booster: '5.0' } }, fabrica, MAX)).toBe(false);
    expect(hayCambios({ ...b, reserva: { ...b.reserva, booster: '5,00' } }, fabrica, MAX)).toBe(false);
  });

  it('cualquier precio o el interruptor distinto es un cambio', () => {
    const b = borradorDesde(fabrica);
    expect(hayCambios({ ...b, ondemand: { ...b.ondemand, rear_facing: '6' } }, fabrica, MAX)).toBe(true);
    expect(hayCambios({ ...b, onDemandEnabled: true }, fabrica, MAX)).toBe(true);
  });

  it('un campo a medias cuenta como cambio y no deja guardar', () => {
    const b = { ...borradorDesde(fabrica), reserva: { rear_facing: '', forward_facing: '5', booster: '5' } };
    expect(hayCambios(b, fabrica, MAX)).toBe(true);
    expect(borradorValido(b, MAX)).toBe(false);
    expect(cuerpoDelPut(b, MAX)).toBeNull();
  });
});

describe('cuerpoDelPut', () => {
  it('manda los seis precios en número y el interruptor', () => {
    const b = borradorDesde(fabrica);
    const editado = { ...b, reserva: { ...b.reserva, rear_facing: '8,5' }, ondemand: { ...b.ondemand, booster: '9.999' }, onDemandEnabled: true };
    expect(cuerpoDelPut(editado, MAX)).toEqual({
      reserva: { rear_facing: 8.5, forward_facing: 5, booster: 5 },
      ondemand: { rear_facing: 5, forward_facing: 5, booster: 10 },
      onDemandEnabled: true,
    });
  });
});

describe('esDeFabrica', () => {
  it('detecta si los campos ya son los de fábrica', () => {
    const b = borradorDesde(fabrica);
    expect(esDeFabrica(b, fabrica, MAX)).toBe(true);
    expect(esDeFabrica({ ...b, reserva: { ...b.reserva, booster: '6' } }, fabrica, MAX)).toBe(false);
  });
});
