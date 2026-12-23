import { describe, expect, it } from 'vitest';
import {
  agregarArchivos, errorDeArchivo, MAX_DOCUMENTOS_POR_TANDA, resumenDeSubida, textoDeRechazados, tipoSugerido,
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

describe('adjuntar varios documentos', () => {
  const MB = 1024 * 1024;
  const pdf = (name: string, size = 1 * MB, lastModified = 1) => ({ name, type: 'application/pdf', size, lastModified });
  let n = 0;
  const id = () => `id${++n}`;

  it('sugiere el tipo por el nombre del archivo y, si no lo reconoce, «Otro»', () => {
    expect(tipoSugerido('W-9 Ocean Hospitality.pdf')).toBe('w9');
    expect(tipoSugerido('w9_firmado.PDF')).toBe('w9');
    expect(tipoSugerido('Corporate Agreement firmado.pdf')).toBe('agreement');
    expect(tipoSugerido('acuerdo-corporativo.pdf')).toBe('agreement');
    expect(tipoSugerido('Sunbiz L26000012345.pdf')).toBe('registration');
    expect(tipoSugerido('CP 575 EIN letter.pdf')).toBe('ein_letter');
    expect(tipoSugerido('foto-fachada.jpg')).toBe('other');
    // «w9» dentro de otra palabra o número no cuenta
    expect(tipoSugerido('IMG_w93022.jpg')).toBe('other');
  });

  it('acepta PDF e imágenes y rechaza lo demás, lo vacío y lo que pasa del límite', () => {
    expect(errorDeArchivo({ type: 'application/pdf', size: 1 * MB })).toBeNull();
    expect(errorDeArchivo({ type: 'image/png', size: 15 * MB })).toBeNull();
    expect(errorDeArchivo({ type: 'text/plain', size: 10 })).toContain('PDF o imagen');
    expect(errorDeArchivo({ type: 'application/pdf', size: 0 })).toContain('vacío');
    expect(errorDeArchivo({ type: 'application/pdf', size: 15 * MB + 1 })).toContain('15 MB');
  });

  it('suma varios a la vez, cada uno con su tipo sugerido, sin tocar los que ya estaban', () => {
    const base = agregarArchivos([], [pdf('w9.pdf')], id).lista;
    const r = agregarArchivos(base, [pdf('acuerdo.pdf'), pdf('otro.pdf')], id);
    expect(r.rechazados).toEqual([]);
    expect(r.lista.map((x) => [x.file.name, x.tipo])).toEqual([['w9.pdf', 'w9'], ['acuerdo.pdf', 'agreement'], ['otro.pdf', 'other']]);
    expect(r.lista[0]).toBe(base[0]);
    expect(new Set(r.lista.map((x) => x.id)).size).toBe(3);
  });

  it('un archivo malo no tumba a los buenos: se rechaza solo ese, con su motivo', () => {
    const r = agregarArchivos([], [pdf('bien.pdf'), { name: 'notas.txt', type: 'text/plain', size: 5 }, pdf('enorme.pdf', 20 * MB)], id);
    expect(r.lista.map((x) => x.file.name)).toEqual(['bien.pdf']);
    expect(r.rechazados.map((x) => x.nombre)).toEqual(['notas.txt', 'enorme.pdf']);
    expect(textoDeRechazados(r.rechazados)).toContain('notas.txt (tiene que ser PDF o imagen');
  });

  it('el mismo archivo elegido dos veces no se duplica, pero uno distinto con el mismo nombre sí entra', () => {
    const una = agregarArchivos([], [pdf('w9.pdf')], id);
    const otra = agregarArchivos(una.lista, [pdf('w9.pdf'), pdf('w9.pdf', 2 * MB)], id);
    expect(otra.rechazados).toEqual([{ nombre: 'w9.pdf', motivo: 'ya está en la lista' }]);
    expect(otra.lista).toHaveLength(2);
  });

  it(`pone un tope de ${MAX_DOCUMENTOS_POR_TANDA} por tanda y avisa de los que no caben`, () => {
    const muchos = Array.from({ length: MAX_DOCUMENTOS_POR_TANDA + 2 }, (_, i) => pdf(`d${i}.pdf`, MB, i));
    const r = agregarArchivos([], muchos, id);
    expect(r.lista).toHaveLength(MAX_DOCUMENTOS_POR_TANDA);
    expect(r.rechazados).toHaveLength(2);
    expect(r.rechazados[0].motivo).toContain(String(MAX_DOCUMENTOS_POR_TANDA));
  });

  it('el resumen dice cuántos subieron y cuáles no', () => {
    expect(resumenDeSubida(1, [])).toEqual({ ok: true, texto: '1 documento subido' });
    expect(resumenDeSubida(3, [])).toEqual({ ok: true, texto: '3 documentos subidos' });
    expect(resumenDeSubida(2, [{ nombre: 'a.pdf' }])).toEqual({ ok: false, texto: 'Subió 2 de 3. No se pudo subir: a.pdf' });
    expect(resumenDeSubida(0, [{ nombre: 'a.pdf' }, { nombre: 'b.pdf' }])).toEqual({ ok: false, texto: 'No se pudo subir: a.pdf, b.pdf' });
  });
});
