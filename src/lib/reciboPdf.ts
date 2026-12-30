/**
 * Los documentos de URBONT en PDF, con el diseño de la plantilla de recibo:
 * logo arriba a la izquierda, título a la derecha, franja azul con el total, y
 * debajo los bloques (ruta y detalles, cargos, tablas de viajes, cuadro gris).
 * El pie y el «gracias» van siempre al final.
 *
 * Lo usan el recibo del pasajero, el detalle interno del viaje, el recibo de un
 * pago o un cobro a chofer y el estado de cuenta. Cada uno arma sus bloques; aquí
 * solo se dibujan. Las medidas salen de la plantilla (carta, en puntos).
 *
 * Fuentes: Sora y Poppins (licencia OFL), servidas desde `/recibo`. Si no cargan,
 * el PDF sale igual con Helvetica.
 */
import type { jsPDF as JsPdf } from 'jspdf';
import { EMPRESA, logoComoDataUrl } from './empresa';

export type Idioma = 'es' | 'en';

// ── Textos comunes ──────────────────────────────────────────────────────────

export const TEXTOS = {
  es: {
    emitido: 'Emitido',
    pagina: (p: number, n: number) => `Página ${p} de ${n}`,
    preguntas: ['¿Tienes preguntas sobre este recibo? Escribe a ', ' e incluye el número de recibo.'],
    eslogan: 'URBONT — Premium Chauffeur Service · Miami',
  },
  en: {
    emitido: 'Issued',
    pagina: (p: number, n: number) => `Page ${p} of ${n}`,
    preguntas: ['Questions about this receipt? Write to ', ' and include your receipt number.'],
    eslogan: 'URBONT — Premium Chauffeur Service · Miami',
  },
} as const;

export const CONTACTO = { correo: 'support@urbont.com', web: 'urbont.com', telefono: '+1 561 663 2691', razonSocial: 'Urbont Technologies Inc.' };

const ZONA = 'America/New_York';

/** «15 de enero de 2027» / «January 15, 2027», en hora de Miami. */
export function fechaLarga(f: Date | string, idioma: Idioma): string {
  return new Intl.DateTimeFormat(idioma === 'es' ? 'es-US' : 'en-US', { timeZone: ZONA, year: 'numeric', month: 'long', day: 'numeric' })
    .format(new Date(f));
}

/** «15 ene 2027» / «Jan 15, 2027». */
export function fechaCorta(f: Date | string, idioma: Idioma): string {
  return new Intl.DateTimeFormat(idioma === 'es' ? 'es-US' : 'en-US', { timeZone: ZONA, year: 'numeric', month: 'short', day: 'numeric' })
    .format(new Date(f)).replace('.', '');
}

/** «6:42 p. m.» / «6:42 PM». */
export function hora(f: Date | string, idioma: Idioma): string {
  return new Intl.DateTimeFormat(idioma === 'es' ? 'es-US' : 'en-US', { timeZone: ZONA, hour: 'numeric', minute: '2-digit', hour12: true })
    .format(new Date(f)).replace(/\u202f|\u00a0/g, ' ');
}

/** «$42.60», «−$5.00». */
export const dinero = (n: number): string =>
  `${n < 0 ? '−' : ''}$${Math.abs(n).toLocaleString('en-US', { minimumFractionDigits: 2, maximumFractionDigits: 2 })}`;

export const dineroCents = (c: number): string => dinero(c / 100);

// ── Qué se dibuja ───────────────────────────────────────────────────────────

export interface PuntoDeRuta { etiqueta: string; hora?: string; lugar: string; direccion?: string }
export interface FilaDeCargo { etiqueta: string; nota?: string; valor: string; tenue?: boolean }
export interface ColumnaDeTabla { titulo: string; /** Fracción del ancho; suman 1. */ ancho: number; derecha?: boolean }
export interface FilaDeTabla { celdas: string[]; /** Una línea más pequeña debajo (la ruta, una nota). */ detalle?: string }

export type Bloque =
  | { tipo: 'rutaYDetalles'; ruta?: { titulo: string; puntos: PuntoDeRuta[] }; detalles?: { titulo: string; filas: Array<[string, string]> } }
  | { tipo: 'cargos'; titulo: string; filas: FilaDeCargo[]; total?: [string, string] }
  | { tipo: 'tabla'; titulo: string; columnas: ColumnaDeTabla[]; filas: FilaDeTabla[]; total?: string[]; vacio?: string }
  | { tipo: 'cuadro'; columnas: Array<{ titulo: string; lineas: string[] }> }
  | { tipo: 'nota'; texto: string };

export interface DocumentoUrbont {
  idioma: Idioma;
  titulo: string;
  /** `['Recibo n.º', 'URB-000000']`. */
  numero: [string, string];
  emitido: Date;
  banda: { etiqueta: string; importe: string; moneda?: string; estado?: string; fecha?: string };
  bloques: Bloque[];
  /** La frase de cierre: «Gracias por viajar con Urbont.». */
  gracias: string;
  /** Sin la línea «¿Tienes preguntas…?»: en los documentos internos no aplica. */
  sinPreguntas?: boolean;
  archivo: string;
}

// ── Colores y medidas de la plantilla ───────────────────────────────────────

type Rgb = [number, number, number];
const NAVY: Rgb = [10, 36, 56];
const ORO: Rgb = [212, 160, 85];
const TENUE: Rgb = [90, 107, 121];
const CLARO: Rgb = [201, 211, 218];
const LINEA: Rgb = [221, 227, 231];
const CAJA: Rgb = [233, 238, 240];
const EJE: Rgb = [197, 206, 212];
const ENLACE: Rgb = [26, 90, 127];
const BLANCO: Rgb = [255, 255, 255];

const L = 57.6;
const R = 554.4;
const ANCHO = R - L;
const LIMITE = 688; // por debajo van el «gracias» y el pie
const COL2 = 348;

type Letra = 'sora' | 'reg' | 'med' | 'semi';

// Las fuentes se leen una vez por sesión del panel.
let fuentes: Promise<Record<string, string> | null> | null = null;
function cargarFuentes(): Promise<Record<string, string> | null> {
  fuentes ??= (async () => {
    try {
      const nombres = ['Sora-SemiBold', 'Poppins-Regular', 'Poppins-Medium', 'Poppins-SemiBold'];
      const datos = await Promise.all(nombres.map(async (n) => {
        const r = await fetch(`/recibo/${n}.ttf`);
        if (!r.ok) throw new Error(n);
        const bytes = new Uint8Array(await r.arrayBuffer());
        let bin = '';
        for (let i = 0; i < bytes.length; i += 0x8000) bin += String.fromCharCode(...bytes.subarray(i, i + 0x8000));
        return [n, btoa(bin)] as const;
      }));
      return Object.fromEntries(datos);
    } catch {
      fuentes = null; // se reintenta en la próxima descarga
      return null;
    }
  })();
  return fuentes;
}

/** Dibuja el documento y lo devuelve; `descargarDocumento` lo baja. */
export async function dibujarDocumento(d: DocumentoUrbont): Promise<JsPdf> {
  const [{ jsPDF }, logo, ttf] = await Promise.all([
    import('jspdf'), logoComoDataUrl('/recibo/urbont-wordmark.png'), cargarFuentes(),
  ]);
  const doc = new jsPDF({ orientation: 'portrait', unit: 'pt', format: 'letter' });
  const conFuentes = !!ttf;
  if (ttf) {
    doc.addFileToVFS('Sora-SemiBold.ttf', ttf['Sora-SemiBold']);
    doc.addFont('Sora-SemiBold.ttf', 'Sora', 'normal');
    for (const [archivo, estilo] of [['Poppins-Regular', 'normal'], ['Poppins-Medium', 'medium'], ['Poppins-SemiBold', 'semibold']] as const) {
      doc.addFileToVFS(`${archivo}.ttf`, ttf[archivo]);
      doc.addFont(`${archivo}.ttf`, 'Poppins', estilo);
    }
  }
  const t = TEXTOS[d.idioma];

  const letra = (l: Letra, size: number) => {
    if (conFuentes) {
      if (l === 'sora') doc.setFont('Sora', 'normal');
      else doc.setFont('Poppins', l === 'reg' ? 'normal' : l === 'med' ? 'medium' : 'semibold');
    } else {
      doc.setFont('helvetica', l === 'reg' ? 'normal' : 'bold');
    }
    doc.setFontSize(size);
  };
  // Helvetica de jsPDF no trae «−» ni «•»: si no hay fuentes, se cambian.
  const limpio = (s: string) => (conFuentes ? s : s.replace(/\u2212/g, '-').replace(/\u2022/g, '*'));
  const ancho = (s: string, l: Letra, size: number) => { letra(l, size); return doc.getTextWidth(limpio(s)); };
  const texto = (s: string, x: number, y: number, l: Letra, size: number, color: Rgb, derecha = false) => {
    letra(l, size);
    doc.setTextColor(...color);
    doc.text(limpio(s), x, y, derecha ? { align: 'right' } : undefined);
  };
  const lineas = (s: string, max: number, l: Letra, size: number): string[] => {
    letra(l, size);
    return doc.splitTextToSize(limpio(s), max) as string[];
  };
  const raya = (y: number, color: Rgb = LINEA, grosor = 0.75) => {
    doc.setFillColor(...color);
    doc.rect(L, y, ANCHO, grosor, 'F');
  };

  let y = 0;

  // ── Cabecera de la primera página ──
  if (logo) doc.addImage(logo, 'PNG', 57.75, 36, 126, 19.3);
  else texto('URBONT', L, 54, 'sora', 21, NAVY);
  doc.setFillColor(...ORO);
  doc.rect(57.8, 61.5, 33, 1.5, 'F');
  texto(d.titulo, R, 53.2, 'sora', 21, NAVY, true);
  const parDerecha = (etiqueta: string, valor: string, yy: number) => {
    const w = ancho(valor, 'med', 8.5);
    texto(valor, R, yy, 'med', 8.5, NAVY, true);
    texto(`${etiqueta} `, R - w, yy, 'reg', 8.5, TENUE, true);
  };
  parDerecha(d.numero[0], d.numero[1], 72);
  parDerecha(t.emitido, fechaLarga(d.emitido, d.idioma), 84.8);

  // ── La franja del total, con la esquina cortada en oro ──
  doc.setFillColor(...NAVY);
  doc.rect(L, 108, ANCHO, 78, 'F');
  doc.setFillColor(...BLANCO);
  doc.triangle(R + 0.5, 152, R + 0.5, 186.5, 520.4, 186.5, 'F');
  doc.setDrawColor(...ORO);
  doc.setLineWidth(1);
  doc.line(520.4, 186, R, 152);
  texto(d.banda.etiqueta, 80.6, 133.5, 'reg', 8.5, CLARO);
  texto(d.banda.importe, 80.6, 163.5, 'sora', 29, BLANCO);
  if (d.banda.moneda) texto(d.banda.moneda, 80.6 + ancho(d.banda.importe, 'sora', 29) + 4.5, 163.5, 'med', 10, CLARO);
  if (d.banda.estado) texto(d.banda.estado, 502.6, 151.5, 'semi', 10, ORO, true);
  if (d.banda.fecha) texto(d.banda.fecha, 502.6, d.banda.estado ? 165.8 : 151.5, 'reg', 9, BLANCO, true);

  y = 216;

  // Páginas siguientes: cabecera pequeña.
  const nuevaPagina = () => {
    doc.addPage();
    if (logo) doc.addImage(logo, 'PNG', L, 36, 84, 12.9);
    else texto('URBONT', L, 47, 'sora', 13, NAVY);
    texto(`${d.titulo} · ${d.numero[1]}`, R, 46, 'reg', 8.5, TENUE, true);
    y = 84;
  };
  const cabe = (alto: number) => { if (y + alto > LIMITE) nuevaPagina(); };
  const encabezado = (s: string) => { cabe(40); texto(s, L, y, 'sora', 10.5, NAVY); };

  for (const b of d.bloques) {
    if (b.tipo === 'rutaYDetalles') {
      // Lo que ocupa cada columna, para saltar de página antes si no cabe.
      const anchoRuta = COL2 - 20 - 77;
      const puntos = (b.ruta?.puntos ?? []).map((p) => ({ ...p, l1: lineas(p.lugar, anchoRuta, 'reg', 9.5), l2: p.direccion ? lineas(p.direccion, anchoRuta, 'reg', 9.5) : [] }));
      // Medidas de la plantilla: etiqueta, lugar y dirección a 14.3 pt; el punto
      // siguiente, 25.4 pt bajo la última línea del anterior.
      const altoRuta = 20.2 + puntos.reduce((a, p) => a + 14.3 * (p.l1.length + p.l2.length) + 25.4, 0);
      const altoDetalles = 21 + 16.8 * (b.detalles?.filas.length ?? 0);
      cabe(Math.max(altoRuta, altoDetalles) + 10);
      const y0 = y;
      let fondo = y0;
      if (b.ruta) {
        texto(b.ruta.titulo, L, y0, 'sora', 10.5, NAVY);
        let yy = y0 + 20.2;
        const centros: number[] = [];
        puntos.forEach((p) => {
          centros.push(yy);
          const etiqueta = `${p.etiqueta}${p.hora ? ' · ' : ''}`;
          texto(etiqueta, 77, yy, 'reg', 8.5, TENUE);
          if (p.hora) texto(p.hora, 77 + ancho(etiqueta, 'reg', 8.5), yy, 'med', 8.5, NAVY);
          let ultima = yy;
          for (const l of [...p.l1, ...p.l2]) { ultima += 14.3; texto(l, 77, ultima, 'reg', 9.5, NAVY); }
          fondo = Math.max(fondo, ultima);
          yy = ultima + 25.4;
        });
        // El eje: círculo hueco arriba, lleno abajo, paradas en gris, y la línea que los une.
        centros.forEach((c, i) => {
          if (i < centros.length - 1) { doc.setFillColor(...EJE); doc.rect(61.5, c, 0.75, centros[i + 1] - c - 4.5, 'F'); }
        });
        centros.forEach((c, i) => {
          const ultimo = i === centros.length - 1 && centros.length > 1;
          const parada = i > 0 && !ultimo;
          doc.setLineWidth(parada ? 1 : 1.5);
          doc.setDrawColor(...(parada ? EJE : ORO));
          doc.setFillColor(...(ultimo ? ORO : BLANCO));
          doc.circle(63, c, parada ? 3 : 4.5, 'FD');
        });
      }
      if (b.detalles) {
        // Con ruta, los detalles van a la derecha. Sin ruta, ocupan las dos columnas.
        const filas = b.detalles.filas;
        const mitad = b.ruta ? 0 : Math.ceil(filas.length / 2);
        const columnas: Array<{ x0: number; x1: number; filas: Array<[string, string]> }> = b.ruta
          ? [{ x0: COL2, x1: R, filas }]
          : [{ x0: L, x1: COL2 - 30, filas: filas.slice(0, mitad) }, { x0: COL2, x1: R, filas: filas.slice(mitad) }];
        texto(b.detalles.titulo, b.ruta ? COL2 : L, y0, 'sora', 10.5, NAVY);
        for (const col of columnas) {
          let yy = y0 + 21;
          for (const [e, v] of col.filas) {
            texto(e, col.x0, yy, 'reg', 9, TENUE);
            const max = col.x1 - col.x0 - ancho(e, 'reg', 9) - 10;
            const ls = lineas(v, Math.max(60, max), 'med', 9);
            ls.forEach((l, i) => texto(l, col.x1, yy + i * 12, 'med', 9, NAVY, true));
            fondo = Math.max(fondo, yy + 12 * (ls.length - 1));
            yy += 16.8 + 12 * (ls.length - 1);
          }
        }
      }
      y = fondo + 32;
    } else if (b.tipo === 'cargos') {
      encabezado(b.titulo);
      y += 26.3;
      for (const f of b.filas) {
        cabe(30);
        const color = f.tenue ? TENUE : NAVY;
        texto(f.etiqueta, L, y, 'reg', 9.5, color);
        if (f.nota) texto(f.nota, L + ancho(f.etiqueta, 'reg', 9.5) + 4.3, y, 'reg', 8.5, TENUE);
        texto(f.valor, R, y, 'med', 9.5, color, true);
        raya(y + 7.4);
        y += 22.8;
      }
      if (b.total) {
        cabe(30);
        y += 0.6;
        texto(b.total[0], L, y, 'sora', 13, NAVY);
        texto(b.total[1], R, y, 'sora', 13, NAVY, true);
        y += 19.4;
      }
      y += 6;
    } else if (b.tipo === 'tabla') {
      encabezado(b.titulo);
      const xs: number[] = [];
      let acc = L;
      for (const c of b.columnas) { xs.push(acc); acc += c.ancho * ANCHO; }
      const cabecera = () => {
        y += 20;
        b.columnas.forEach((c, i) => texto(c.titulo, c.derecha ? xs[i] + c.ancho * ANCHO : xs[i], y, 'reg', 7.8, TENUE, c.derecha));
        raya(y + 6);
        y += 6;
      };
      cabecera();
      if (b.filas.length === 0 && b.vacio) {
        y += 18;
        texto(b.vacio, L, y, 'reg', 9, TENUE);
        y += 8;
      }
      for (const f of b.filas) {
        const celdas = f.celdas.map((s, i) => lineas(s, b.columnas[i].ancho * ANCHO - 8, i === 0 ? 'reg' : 'med', 8.8).slice(0, 2));
        const detalle = f.detalle ? lineas(f.detalle, ANCHO * 0.75, 'reg', 7.8).slice(0, 2) : [];
        const alto = 16 + 11 * (Math.max(...celdas.map((c) => c.length)) - 1) + 10.5 * detalle.length + 6;
        if (y + alto > LIMITE) { nuevaPagina(); texto(b.titulo, L, y, 'sora', 10.5, NAVY); cabecera(); }
        const yb = y + 16;
        celdas.forEach((ls, i) => {
          const c = b.columnas[i];
          ls.forEach((l, j) => texto(l, c.derecha ? xs[i] + c.ancho * ANCHO : xs[i], yb + j * 11, i === 0 ? 'reg' : c.derecha ? 'med' : 'reg', 8.8, NAVY, c.derecha));
        });
        const yd = yb + 11 * (Math.max(...celdas.map((c) => c.length)) - 1) + 11.5;
        detalle.forEach((l, j) => texto(l, xs[Math.min(1, xs.length - 1)], yd + j * 10.5, 'reg', 7.8, TENUE));
        y += alto;
        raya(y);
      }
      if (b.total) {
        cabe(28);
        y += 18;
        b.total.forEach((s, i) => {
          if (!s) return;
          const c = b.columnas[i];
          texto(s, c.derecha ? xs[i] + c.ancho * ANCHO : xs[i], y, 'semi', 9.3, NAVY, c.derecha);
        });
        y += 8;
      }
      y += 26;
    } else if (b.tipo === 'cuadro') {
      const n = Math.max(...b.columnas.map((c) => c.lineas.length));
      const alto = 18.8 + 13.5 * n + 13.5;
      cabe(alto + 10);
      y -= 12;
      doc.setFillColor(...CAJA);
      doc.rect(57.8, y, 496.4, alto, 'F');
      b.columnas.forEach((c, i) => {
        const x = i === 0 ? 73.4 : 322;
        texto(c.titulo, x, y + 18.8, 'reg', 8.5, TENUE);
        c.lineas.forEach((l, j) => {
          const [primera] = lineas(l, i === 0 ? 240 : 220, j === 0 ? 'med' : 'reg', 9);
          texto(primera ?? '', x, y + 32.3 + 13.5 * j, j === 0 ? 'med' : 'reg', 9, NAVY);
        });
      });
      y += alto + 30;
    } else if (b.tipo === 'nota') {
      const ls = lineas(b.texto, ANCHO, 'reg', 8.5);
      cabe(12 * ls.length + 6);
      y -= 8;
      ls.forEach((l) => { texto(l, L, y, 'reg', 8.5, TENUE); y += 12; });
      y += 14;
    }
  }

  // ── «Gracias» al final de la última página ──
  // El contenido nunca pasa de LIMITE (688): el cierre siempre cabe en la última página.
  texto(d.gracias, L, 699.8, 'sora', 10.5, NAVY);
  if (!d.sinPreguntas) {
    const [antes, despues] = t.preguntas;
    const w1 = ancho(antes, 'reg', 8.5);
    texto(antes, L, 714, 'reg', 8.5, TENUE);
    texto(CONTACTO.correo, L + w1, 714, 'med', 8.5, ENLACE);
    texto(despues, L + w1 + ancho(CONTACTO.correo, 'med', 8.5), 714, 'reg', 8.5, TENUE);
  }

  // ── Pie en cada página ──
  const paginas = doc.getNumberOfPages();
  for (let p = 1; p <= paginas; p++) {
    doc.setPage(p);
    doc.setFillColor(...ORO);
    doc.rect(57.8, 730.5, 496.4, 0.75, 'F');
    texto(t.eslogan, L, 744.5, 'reg', 7.5, TENUE);
    texto(`${CONTACTO.razonSocial} · ${EMPRESA.direccion}`, L, 758, 'reg', 7.5, TENUE);
    texto(`${CONTACTO.web} · ${CONTACTO.correo}`, R, 744.5, 'reg', 7.5, TENUE, true);
    texto(CONTACTO.telefono, R, 758, 'reg', 7.5, TENUE, true);
    if (paginas > 1) texto(t.pagina(p, paginas), 306, 774, 'reg', 7, TENUE, false);
  }
  return doc;
}

export async function descargarDocumento(d: DocumentoUrbont): Promise<void> {
  const doc = await dibujarDocumento(d);
  const url = URL.createObjectURL(doc.output('blob'));
  const a = document.createElement('a');
  a.href = url;
  a.download = d.archivo;
  document.body.appendChild(a);
  a.click();
  a.remove();
  setTimeout(() => URL.revokeObjectURL(url), 1000);
}
