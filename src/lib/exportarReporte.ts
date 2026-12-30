/**
 * Descarga del reporte contable en CSV, Excel y PDF, en el navegador.
 *
 * Las librerías de Excel y PDF se cargan sólo al exportar (`import()`): pesan y
 * casi nadie las usa en cada visita. Las cifras ya vienen calculadas por el
 * servidor; aquí sólo se les da formato.
 */
import { COLUMNAS_CONTABLES, csvDe, tablaContable, type Celda, type ReporteContable } from './corporateAccounts';
import { EMPRESA, logoComoDataUrl } from './empresa';

function descargar(blob: Blob, nombre: string) {
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = nombre;
  document.body.appendChild(a);
  a.click();
  a.remove();
  setTimeout(() => URL.revokeObjectURL(url), 10_000);
}

const usd = (n: number) => new Intl.NumberFormat('en-US', { style: 'currency', currency: 'USD' }).format(n);

/** El encabezado que va en el Excel y en el PDF: qué es, de cuándo y cuándo se generó. */
function encabezadoDe(r: ReporteContable, empresa: string | null): string[] {
  const rango = r.from || r.to ? `${r.from ?? 'start'} to ${r.to ?? 'today'}` : 'All dates';
  return [
    `Urbont — Corporate Accounts & Discounts — ${r.groupBy === 'year' ? 'Annual' : 'Monthly'} report`,
    `${empresa ? `${empresa} · ` : ''}${rango} (America/New_York) · Generated ${new Date().toLocaleString('en-US')}`,
  ];
}

export function exportarCsv(r: ReporteContable, nombre: string) {
  descargar(new Blob([csvDe(tablaContable(r))], { type: 'text/csv;charset=utf-8' }), `${nombre}.csv`);
}

export async function exportarExcel(r: ReporteContable, nombre: string, empresa: string | null) {
  const { default: writeExcelFile } = await import('write-excel-file/browser');
  const t = tablaContable(r);
  const celda = (v: Celda, i: number, negrita = false) => {
    const col = COLUMNAS_CONTABLES[i];
    if (typeof v === 'number') {
      return { value: v, type: Number, format: col?.dinero ? '[$$-409]#,##0.00' : '#,##0', fontWeight: negrita ? 'bold' as const : undefined };
    }
    return { value: v ?? '', type: String, fontWeight: negrita ? 'bold' as const : undefined };
  };
  const [titulo, sub] = encabezadoDe(r, empresa);
  const datos = [
    [{ value: titulo, type: String, fontWeight: 'bold' as const }],
    [{ value: sub, type: String }],
    [],
    t.encabezados.map((h) => ({ value: h, type: String, fontWeight: 'bold' as const, backgroundColor: '#EEF2F7' })),
    ...t.filas.map((f) => f.map((v, i) => celda(v, i))),
    t.total.map((v, i) => celda(v, i, true)),
  ];
  const blob = await writeExcelFile(datos as never, {
    columns: COLUMNAS_CONTABLES.map((c) => ({ width: c.dinero ? 16 : c.clave === 'legalName' || c.clave === 'displayName' ? 28 : 12 })),
    sheet: 'Report',
  }, { worker: false } as never).toBlob();
  descargar(blob, `${nombre}.xlsx`);
}

export async function exportarPdf(r: ReporteContable, nombre: string, empresa: string | null) {
  const [{ jsPDF }, { autoTable }] = await Promise.all([import('jspdf'), import('jspdf-autotable')]);
  const doc = new jsPDF({ orientation: 'landscape', unit: 'pt', format: 'letter' });
  const [titulo, sub] = encabezadoDe(r, empresa);
  const ancho = doc.internal.pageSize.getWidth();
  // Membrete: logo, y a la derecha quién emite el documento.
  const logo = await logoComoDataUrl();
  const xTexto = logo ? 76 : 36;
  if (logo) doc.addImage(logo, 'PNG', 36, 24, 32, 32);
  doc.setFont('helvetica', 'bold');
  doc.setFontSize(11);
  doc.setTextColor(10, 36, 56);
  doc.text(EMPRESA.nombre, ancho - 36, 36, { align: 'right' });
  doc.setFont('helvetica', 'normal');
  doc.setFontSize(8.5);
  doc.setTextColor(90);
  doc.text(EMPRESA.direccion, ancho - 36, 50, { align: 'right' });
  doc.setTextColor(0);
  doc.setFontSize(13);
  doc.text(titulo, xTexto, 40);
  doc.setFontSize(9);
  doc.setTextColor(90);
  doc.text(sub, xTexto, 56);
  const t = tablaContable(r);
  const texto = (v: Celda, i: number) => {
    if (typeof v !== 'number') return v ?? '';
    return COLUMNAS_CONTABLES[i]?.dinero ? usd(v) : String(v);
  };
  autoTable(doc, {
    startY: 70,
    head: [t.encabezados],
    body: t.filas.map((f) => f.map(texto)),
    foot: [t.total.map(texto)],
    styles: { fontSize: 7, cellPadding: 3 },
    headStyles: { fillColor: [30, 41, 59] },
    footStyles: { fillColor: [241, 245, 249], textColor: [15, 23, 42], fontStyle: 'bold' },
    columnStyles: Object.fromEntries(
      COLUMNAS_CONTABLES.map((c, i) => [i, { halign: c.dinero || c.numero ? 'right' : 'left' }]),
    ),
    didDrawPage: () => {
      const pagina = doc.getNumberOfPages();
      doc.setFontSize(8);
      doc.setTextColor(120);
      doc.text(`Page ${pagina}`, doc.internal.pageSize.getWidth() - 70, doc.internal.pageSize.getHeight() - 20);
      doc.text(`${EMPRESA.nombre} · ${EMPRESA.direccion}`, 36, doc.internal.pageSize.getHeight() - 20);
    },
  });
  descargar(doc.output('blob'), `${nombre}.pdf`);
}
