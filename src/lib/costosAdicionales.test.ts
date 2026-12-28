import { describe, expect, it } from 'vitest';
import {
  borradorDeCosto, borradorVacio, centavosATexto, cuerpoDelBorrador, parsearValor, puedeEditarCostos,
  puedeVerFinanciero, validarBorrador, type Costo,
} from './costosAdicionales';

const HOY = '2026-11-30';
const bueno = (o = {}) => ({ concept: 'Licencias', amount: '125.50', description: 'Plan anual', incurredOn: '2026-11-28', ...o });

describe('permisos (cosméticos: el servidor es la barrera)', () => {
  it('editan The Owner y Administrativo (Finanzas) y nadie más', () => {
    expect(puedeEditarCostos('owner')).toBe(true);
    expect(puedeEditarCostos('finance')).toBe(true);
    // `admin` hereda al owner (ver roles.test.ts); `superadmin` es un rol que no existe.
    expect(puedeEditarCostos('admin')).toBe(true);
    for (const rol of ['analyst', 'developer', 'support', 'operations', '', null, undefined, 'superadmin']) {
      expect(puedeEditarCostos(rol as string | null | undefined), String(rol)).toBe(false);
    }
  });

  it('el Financiero lo ven owner, analyst y finance', () => {
    for (const rol of ['owner', 'analyst', 'finance']) expect(puedeVerFinanciero(rol), rol).toBe(true);
    for (const rol of ['developer', 'support', 'operations', null, undefined]) {
      expect(puedeVerFinanciero(rol as string | null | undefined), String(rol)).toBe(false);
    }
  });

  it('un analyst ve el Financiero pero no edita: es lo que mantiene su restricción', () => {
    expect(puedeVerFinanciero('analyst')).toBe(true);
    expect(puedeEditarCostos('analyst')).toBe(false);
  });
});

describe('parsearValor', () => {
  it('lo escrito → centavos', () => {
    expect(parsearValor('125.50')).toBe(12550);
    expect(parsearValor('125.5')).toBe(12550);
    expect(parsearValor('125')).toBe(12500);
    expect(parsearValor(' $ 0.01 ')).toBe(1);
    expect(parsearValor('19.99')).toBe(1999);
  });

  it('rechaza lo que no es un importe', () => {
    for (const malo of ['', ' ', '0', '0.00', '-5', '12.345', '1,5', '1,250.00', 'doce', '.5', '1e3', '12.', '99999999999999']) {
      expect(parsearValor(malo), malo).toBeNull();
    }
  });
});

describe('centavosATexto', () => {
  it('deja dos decimales y vuelve a ser parseable', () => {
    expect(centavosATexto(12550)).toBe('125.50');
    expect(centavosATexto(5)).toBe('0.05');
    expect(parsearValor(centavosATexto(1999))).toBe(1999);
  });
});

describe('validarBorrador', () => {
  it('un borrador bueno no tiene errores', () => {
    expect(validarBorrador(bueno(), HOY)).toEqual({});
  });

  it('la descripción es opcional', () => {
    expect(validarBorrador(bueno({ description: '' }), HOY)).toEqual({});
  });

  it('dice qué campo falla', () => {
    expect(Object.keys(validarBorrador(bueno({ concept: '  ' }), HOY))).toEqual(['concept']);
    expect(Object.keys(validarBorrador(bueno({ amount: '0' }), HOY))).toEqual(['amount']);
    expect(Object.keys(validarBorrador(bueno({ amount: '12.345' }), HOY))).toEqual(['amount']);
    expect(Object.keys(validarBorrador(bueno({ incurredOn: '' }), HOY))).toEqual(['incurredOn']);
    expect(Object.keys(validarBorrador(bueno({ incurredOn: '2026-12-01' }), HOY))).toEqual(['incurredOn']);
    expect(Object.keys(validarBorrador(bueno({ incurredOn: '2019-12-31' }), HOY))).toEqual(['incurredOn']);
    expect(Object.keys(validarBorrador(bueno({ concept: 'x'.repeat(121) }), HOY))).toEqual(['concept']);
    expect(Object.keys(validarBorrador(bueno({ description: 'x'.repeat(1001) }), HOY))).toEqual(['description']);
  });

  it('puede fallar más de un campo a la vez', () => {
    expect(Object.keys(validarBorrador({ concept: '', amount: '', description: '', incurredOn: '' }, HOY)).sort())
      .toEqual(['amount', 'concept', 'incurredOn']);
  });

  it('hoy sí vale', () => {
    expect(validarBorrador(bueno({ incurredOn: HOY }), HOY)).toEqual({});
  });
});

describe('cuerpoDelBorrador', () => {
  it('recorta espacios y quita el signo de dólar', () => {
    expect(cuerpoDelBorrador(bueno({ concept: '  A  ', amount: ' $125.50 ', description: ' d ' }))).toEqual({
      concept: 'A', description: 'd', amount: '125.50', incurredOn: '2026-11-28',
    });
  });
});

describe('borradores', () => {
  const costo: Costo = {
    id: 'a', concept: 'Licencias', description: 'Plan', amountCents: 12550, currency: 'USD', incurredOn: '2026-11-28',
    createdBy: 'x', createdAt: '2026-11-29T10:00:00.000Z', updatedBy: null, updatedAt: null,
  };

  it('editar parte del costo tal cual está', () => {
    expect(borradorDeCosto(costo)).toEqual({ concept: 'Licencias', amount: '125.50', description: 'Plan', incurredOn: '2026-11-28' });
    expect(validarBorrador(borradorDeCosto(costo), HOY)).toEqual({});
  });

  it('uno nuevo empieza con la fecha de hoy y lo demás vacío', () => {
    expect(borradorVacio(HOY)).toEqual({ concept: '', amount: '', description: '', incurredOn: HOY });
  });
});
