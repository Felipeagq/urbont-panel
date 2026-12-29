import { describe, expect, it } from 'vitest';
import {
  TECHO_DE_SILLAS_POR_VEHICULO, borradorDesde, borradorValido, campoInvalido, cuerpoDelPut, esDeFabrica, hayCambios, leerPrecio, leerTope,
  topeInvalido, topesDe, type PreciosDeSillas,
} from './sillas';

const MAX = 50;
const fabrica: PreciosDeSillas = {
  reserva: { rear_facing: 5, forward_facing: 5, booster: 5 },
  ondemand: { rear_facing: 5, forward_facing: 5, booster: 5 },
  onDemandEnabled: false,
  maxPorClase: { sedan: 4, suv: 4, van: 4 },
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
  it('manda los seis precios en número, el interruptor y el tope de cada clase', () => {
    const b = borradorDesde(fabrica);
    const editado = { ...b, reserva: { ...b.reserva, rear_facing: '8,5' }, ondemand: { ...b.ondemand, booster: '9.999' }, onDemandEnabled: true };
    expect(cuerpoDelPut(editado, MAX)).toEqual({
      reserva: { rear_facing: 8.5, forward_facing: 5, booster: 5 },
      ondemand: { rear_facing: 5, forward_facing: 5, booster: 10 },
      onDemandEnabled: true,
      maxPorClase: { sedan: 4, suv: 4, van: 4 },
      // Lo que se añadió después; sin tocar, lo de siempre.
      enabled: true,
      tiposActivos: { rear_facing: true, forward_facing: true, booster: true },
      minAdvanceMinutes: 30,
      reparto: { modo: 'comision', choferPct: 100 },
    });
  });

  it('manda los topes por clase como enteros', () => {
    const b = borradorDesde(fabrica);
    const cuerpo = cuerpoDelPut({ ...b, maxPorClase: { sedan: ' 2 ', suv: '6', van: '0' } }, MAX);
    expect(cuerpo?.maxPorClase).toEqual({ sedan: 2, suv: 6, van: 0 });
  });
});

describe('esDeFabrica', () => {
  it('detecta si los campos ya son los de fábrica', () => {
    const b = borradorDesde(fabrica);
    expect(esDeFabrica(b, fabrica, MAX)).toBe(true);
    expect(esDeFabrica({ ...b, reserva: { ...b.reserva, booster: '6' } }, fabrica, MAX)).toBe(false);
  });
});

describe('máximo de sillas por clase de vehículo', () => {
  it.each([['0', 0], ['4', 4], [' 7 ', 7], ['10', 10]])('acepta %j → %j', (texto, esperado) => {
    expect(leerTope(texto)).toBe(esperado);
  });

  it.each([[''], ['  '], ['-1'], ['2.5'], ['2,5'], ['11'], ['abc'], ['1e1'], ['3 sillas']])('rechaza %j', (texto) => {
    expect(leerTope(texto)).toBeNull();
    expect(topeInvalido(texto)).toBe(true);
  });

  it('el techo lo manda el servidor y vale el suyo, no el de reserva', () => {
    expect(leerTope('8', 8)).toBe(8);
    expect(leerTope('9', 8)).toBeNull();
    expect(leerTope(String(TECHO_DE_SILLAS_POR_VEHICULO))).toBe(TECHO_DE_SILLAS_POR_VEHICULO);
  });

  it('el borrador nace de lo guardado, y 4 en cada clase si el servidor no manda el tope', () => {
    const { maxPorClase: _sin, ...vieja } = fabrica;
    expect(borradorDesde(vieja).maxPorClase).toEqual({ sedan: '4', suv: '4', van: '4' });
    expect(borradorDesde({ ...fabrica, maxPorClase: { sedan: 2, suv: 5, van: 0 } }).maxPorClase).toEqual({ sedan: '2', suv: '5', van: '0' });
    expect(topesDe(vieja)).toEqual({ sedan: 4, suv: 4, van: 4 });
  });

  it('cambiar un tope es un cambio; sin tocar, no, aunque el texto lleve espacios', () => {
    const b = borradorDesde(fabrica);
    expect(hayCambios(b, fabrica, MAX)).toBe(false);
    expect(hayCambios({ ...b, maxPorClase: { ...b.maxPorClase, suv: ' 4 ' } }, fabrica, MAX)).toBe(false);
    expect(hayCambios({ ...b, maxPorClase: { ...b.maxPorClase, suv: '3' } }, fabrica, MAX)).toBe(true);
  });

  it('contra un servidor viejo (sin tope) dejar 4 no es un cambio, y cambiarlo sí', () => {
    const { maxPorClase: _sin, ...vieja } = fabrica;
    const b = borradorDesde(vieja);
    expect(hayCambios(b, vieja, MAX)).toBe(false);
    expect(hayCambios({ ...b, maxPorClase: { ...b.maxPorClase, van: '6' } }, vieja, MAX)).toBe(true);
  });

  it('un tope a medias o fuera de rango no deja guardar', () => {
    const b = borradorDesde(fabrica);
    for (const malo of ['', '11', '-1', '2.5', 'x']) {
      const editado = { ...b, maxPorClase: { ...b.maxPorClase, sedan: malo } };
      expect(borradorValido(editado, MAX), malo).toBe(false);
      expect(cuerpoDelPut(editado, MAX), malo).toBeNull();
      expect(hayCambios(editado, fabrica, MAX), malo).toBe(true);
    }
  });

  it('esDeFabrica también mira los topes', () => {
    const b = borradorDesde(fabrica);
    expect(esDeFabrica(b, fabrica, MAX)).toBe(true);
    expect(esDeFabrica({ ...b, maxPorClase: { ...b.maxPorClase, van: '2' } }, fabrica, MAX)).toBe(false);
  });
});
