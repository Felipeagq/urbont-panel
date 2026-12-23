import { describe, expect, it } from 'vitest';
import {
  borradorDeCuenta, celdaCsv, csvDe, cuerpoDeCuenta, einValido, etiquetaDePeriodo, nombreDeReporte,
  puedeEditarEmpresas, puedeVerDatosFiscales, puedeVerEmpresas, quienAsume, rebateDe, tablaContable,
  type ReporteContable,
} from './corporateAccounts';

describe('permisos (cosméticos: el servidor es la barrera)', () => {
  it('ven owner, operations y finance; registran owner y operations', () => {
    expect(['owner', 'operations', 'finance'].every(puedeVerEmpresas)).toBe(true);
    expect(puedeVerEmpresas('analyst')).toBe(false);
    expect(puedeEditarEmpresas('operations')).toBe(true);
    expect(puedeEditarEmpresas('finance')).toBe(false);
  });

  it('los datos fiscales, sólo owner y finance', () => {
    expect(puedeVerDatosFiscales('owner')).toBe(true);
    expect(puedeVerDatosFiscales('finance')).toBe(true);
    expect(puedeVerDatosFiscales('operations')).toBe(false);
    expect(puedeVerDatosFiscales(null)).toBe(false);
  });
});

describe('formulario de la empresa', () => {
  it('vacíos a null; el EIN vacío no se manda (no se cambia)', () => {
    const b = { ...borradorDeCuenta(null), legalName: ' Ocean LLC ', email: ' ', phone: '305 555 0100' };
    const cuerpo = cuerpoDeCuenta(b);
    expect(cuerpo).toMatchObject({ legalName: 'Ocean LLC', email: null, phone: '305 555 0100', dba: null });
    expect('ein' in cuerpo).toBe(false);
    expect(cuerpoDeCuenta({ ...b, ein: '12-3456789' }).ein).toBe('12-3456789');
  });

  it('el EIN: 9 dígitos, con o sin guion, nunca 00', () => {
    expect(einValido('12-3456789')).toBe(true);
    expect(einValido('123456789')).toBe(true);
    expect(einValido('12345678')).toBe(false);
    expect(einValido('00-1234567')).toBe(false);
  });
});

describe('quién asume el descuento', () => {
  it('mismo criterio que el servidor', () => {
    expect(quienAsume('0')).toBe('urbont');
    expect(quienAsume(30)).toBe('shared');
    expect(quienAsume('100')).toBe('company');
    expect(quienAsume('')).toBe('urbont');
  });

  it('al elegir, el %: compartido conserva el que había o propone 50', () => {
    expect(rebateDe('urbont', '30')).toBe('0');
    expect(rebateDe('company', '30')).toBe('100');
    expect(rebateDe('shared', '30')).toBe('30');
    expect(rebateDe('shared', '0')).toBe('50');
  });
});

const REPORTE: ReporteContable = {
  groupBy: 'month', from: '2026-01-01', to: '2026-12-31',
  rows: [
    { accountId: 'a1', legalName: 'Ocean Hospitality LLC', displayName: 'Hotel Ocean', einLast4: '6789', period: '2026-12',
      rides: 2, fare: 200, discounts: 40, revenue: 160, tax: 11.2, charged: 171.2, driverPayouts: 140, urbontRetained: 20, companyOwes: 40, margin: 14.44 },
    { accountId: null, legalName: null, displayName: null, einLast4: null, period: '2026-11',
      rides: 1, fare: 50, discounts: 10, revenue: 40, tax: 2.8, charged: 42.8, driverPayouts: 35, urbontRetained: 5, companyOwes: 0, margin: 3 },
  ],
  totals: { rides: 3, fare: 250, discounts: 50, revenue: 200, tax: 14, charged: 214, driverPayouts: 175, urbontRetained: 25, companyOwes: 40, margin: 17.44 },
};

describe('reporte contable', () => {
  it('la tabla: encabezados en inglés, una fila por empresa y período y el total', () => {
    const t = tablaContable(REPORTE);
    expect(t.encabezados[0]).toBe('Period');
    expect(t.encabezados).toContain('Sales Tax Collected');
    expect(t.encabezados).toContain('Billable to Company');
    expect(t.filas[0].slice(0, 5)).toEqual(['Dec 2026', 'Ocean Hospitality LLC', 'Hotel Ocean', '6789', 2]);
    expect(t.filas[1][1]).toBe('Urbont promotions (no company)');
    expect(t.total[0]).toBe('TOTAL');
    expect(t.total[t.encabezados.indexOf('Total Paid')]).toBe(214);
    expect(t.total[t.encabezados.indexOf('Legal Company Name')]).toBeNull();
  });

  it('el CSV lleva BOM, comillas donde hace falta y una línea por fila', () => {
    const csv = csvDe(tablaContable(REPORTE));
    expect(csv.startsWith('\uFEFFPeriod,')).toBe(true);
    expect(csv.trim().split('\r\n')).toHaveLength(4);
    expect(celdaCsv('Ocean, LLC')).toBe('"Ocean, LLC"');
    expect(celdaCsv('Dice "hola"')).toBe('"Dice ""hola"""');
    expect(celdaCsv(171.2)).toBe('171.2');
    expect(celdaCsv(null)).toBe('');
  });

  it('un texto que empieza como fórmula no se ejecuta al abrirlo en Excel', () => {
    expect(celdaCsv('=HYPERLINK("http://x")')).toBe('"\'=HYPERLINK(""http://x"")"');
    expect(celdaCsv('+1 305')).toBe("'+1 305");
    expect(celdaCsv('@SUM(A1)')).toBe("'@SUM(A1)");
    expect(celdaCsv(-5)).toBe('-5');
  });

  it('períodos y nombre del archivo', () => {
    expect(etiquetaDePeriodo('2026-01')).toBe('Jan 2026');
    expect(etiquetaDePeriodo('2026')).toBe('2026');
    expect(nombreDeReporte(REPORTE)).toBe('urbont-corporate-report-monthly-2026-01-01_2026-12-31');
    expect(nombreDeReporte({ groupBy: 'year', from: null, to: null }, 'Hotel Ocean & Spa')).toBe('urbont-corporate-report-annual-hotel-ocean-spa');
  });
});
