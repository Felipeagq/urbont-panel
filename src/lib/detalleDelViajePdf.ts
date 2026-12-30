/**
 * «Detalle del viaje» del panel como PDF: lo mismo que enseña el cajón, con el
 * membrete de URBONT (logo, nombre y dirección). jsPDF se carga solo al descargar.
 */
import { EMPRESA, logoComoDataUrl } from './empresa';
import { formatCurrency, formatUrbontId } from './utils';

/** Lo que trae `money` en `GET /api/admin/rides/:id`. */
export interface DineroDelViaje {
  cobradoAlPasajero: number;
  tarifaRecorrido: number;
  bookingFee: number | null;
  recargoAcceso?: number;
  repartoDelRecargo?: 'comision' | 'urbont' | 'chofer';
  impuesto: number;
  comisionValet: number;
  propina: number;
  cargoEspera: number;
  cargoNoShow: number;
  descuentoPromo: number;
  reembolsado: number;
  comisionUrbont: number;
  gananciaChoferViaje: number;
  gananciaChofer: number;
  fuente: 'registrado' | 'estimado';
  transferido: boolean;
  transferId: string | null;
}

export interface DatosDelDetalle {
  id: string;
  estado: string;
  /** Estado del cobro o forma de pago, si hay que decirlo («Reembolsado», «Pagado al chofer · Efectivo»…). */
  etiquetasDePago: string[];
  creado: string;
  cancelacion: string | null;
  pasajero: { nombre: string; telefono?: string | null };
  chofer: { nombre: string; telefono?: string | null };
  recogida: string;
  paradas: string[];
  destino: string;
  reserva: Array<[string, string]>;
  dinero: DineroDelViaje;
}

export type Linea = [etiqueta: string, valor: string];

/** Las mismas líneas y en el mismo orden que el cajón del panel. */
export function lineasDelDinero(m: DineroDelViaje): {
  cobrado: Linea; desglose: Linea[]; reparto: Linea[]; otros: Linea[]; transferencia: string;
} {
  const desglose: Linea[] = [['Tarifa base', formatCurrency(m.tarifaRecorrido)]];
  desglose.push(['Booking fee', m.bookingFee != null ? formatCurrency(m.bookingFee) : 'Sin desglose disponible']);
  if ((m.recargoAcceso ?? 0) > 0) {
    const para = m.repartoDelRecargo === 'urbont' ? 'para Urbont' : m.repartoDelRecargo === 'chofer' ? 'para el chofer' : 'entra en la comisión';
    desglose.push([`Recargo aeropuerto/puerto · ${para}`, formatCurrency(m.recargoAcceso ?? 0)]);
  }
  if (m.cargoEspera > 0) desglose.push(['Cargo por espera', formatCurrency(m.cargoEspera)]);
  if (m.impuesto > 0) desglose.push(['Impuesto', formatCurrency(m.impuesto)]);

  const reparto: Linea[] = [['Urbont', formatCurrency(m.comisionUrbont)]];
  if (m.comisionValet > 0) reparto.push(['Valet', formatCurrency(m.comisionValet)]);
  reparto.push([`Chofer (${m.fuente === 'registrado' ? 'pagado' : 'estimado'})`, formatCurrency(m.gananciaChoferViaje)]);

  const otros: Linea[] = [];
  if (m.propina > 0) {
    otros.push(['Propina · 100% para el chofer', `+${formatCurrency(m.propina)}`]);
    otros.push(['Total recibido por el chofer', formatCurrency(m.gananciaChofer)]);
  }
  if (m.cargoNoShow > 0) otros.push(['Cargo por no presentarse', formatCurrency(m.cargoNoShow)]);
  if (m.descuentoPromo > 0) otros.push(['Descuento promocional', `−${formatCurrency(m.descuentoPromo)}`]);
  if (m.reembolsado > 0) otros.push(['Devuelto al pasajero', `−${formatCurrency(m.reembolsado)}`]);

  return {
    cobrado: ['Cobrado al pasajero', formatCurrency(m.cobradoAlPasajero)],
    desglose,
    reparto,
    otros,
    transferencia: m.transferido
      ? `Transferido al chofer${m.transferId ? ` · ${m.transferId}` : ''}`
      : 'Sin transferir todavía',
  };
}

export const nombreDelArchivo = (id: string): string => `urbont-viaje-${formatUrbontId(id).replace(/^URB-/, '').toLowerCase()}.pdf`;

const NAVY: [number, number, number] = [10, 36, 56];
const GRIS: [number, number, number] = [100, 116, 139];
const SUAVE: [number, number, number] = [148, 163, 184];

export async function descargarDetalleDelViaje(d: DatosDelDetalle, generado = new Date()): Promise<void> {
  const [{ jsPDF }, logo] = await Promise.all([import('jspdf'), logoComoDataUrl()]);
  const doc = new jsPDF({ orientation: 'portrait', unit: 'pt', format: 'letter' });
  const ancho = doc.internal.pageSize.getWidth();
  const alto = doc.internal.pageSize.getHeight();
  const M = 48;
  const derecha = ancho - M;
  let y = 0;

  const texto = (t: string, x: number, yy: number, o: { size?: number; bold?: boolean; color?: [number, number, number]; align?: 'left' | 'right' } = {}) => {
    doc.setFont('helvetica', o.bold ? 'bold' : 'normal');
    doc.setFontSize(o.size ?? 10);
    doc.setTextColor(...(o.color ?? NAVY));
    // Helvetica de jsPDF no trae «−» (U+2212): se escribe con guion normal.
    doc.text(t.replace(/\u2212/g, '-'), x, yy, o.align === 'right' ? { align: 'right' } : undefined);
  };
  const salto = (necesita: number) => {
    if (y + necesita <= alto - 60) return;
    doc.addPage();
    y = M;
  };
  /** Etiqueta a la izquierda, valor a la derecha; el valor largo se parte en líneas. */
  const fila = (etiqueta: string, valor: string, o: { bold?: boolean; sangria?: number } = {}) => {
    const x = M + (o.sangria ?? 0);
    const lineas = doc.splitTextToSize(valor, 300) as string[];
    salto(16 * lineas.length + 4);
    texto(etiqueta, x, y, { size: o.bold ? 11 : 9.5, bold: o.bold, color: o.bold ? NAVY : GRIS });
    lineas.forEach((l, i) => texto(l, derecha, y + i * 13, { size: o.bold ? 11 : 9.5, bold: o.bold, align: 'right' }));
    y += 13 * lineas.length + 6;
  };
  const titulo = (t: string) => {
    salto(40);
    y += 10;
    doc.setDrawColor(226, 232, 240);
    doc.line(M, y, derecha, y);
    y += 18;
    texto(t.toUpperCase(), M, y, { size: 8.5, bold: true, color: SUAVE });
    y += 16;
  };
  /** Texto de ancho completo, partido en líneas. */
  const parrafo = (t: string, o: { size?: number; color?: [number, number, number]; bold?: boolean } = {}) => {
    const lineas = doc.splitTextToSize(t, derecha - M) as string[];
    salto(14 * lineas.length);
    lineas.forEach((l) => { texto(l, M, y, { size: o.size ?? 10, color: o.color, bold: o.bold }); y += 14; });
  };

  // ── Membrete ──
  doc.setFillColor(...NAVY);
  doc.rect(0, 0, ancho, 92, 'F');
  if (logo) {
    // El logo del panel es azul: va sobre una placa blanca para que se lea en la franja.
    doc.setFillColor(255, 255, 255);
    doc.roundedRect(M, 22, 48, 48, 8, 8, 'F');
    doc.addImage(logo, 'PNG', M + 4, 26, 40, 40);
  }
  const xMarca = logo ? M + 62 : M;
  texto(EMPRESA.nombre, xMarca, 44, { size: 18, bold: true, color: [255, 255, 255] });
  texto(EMPRESA.direccion, xMarca, 62, { size: 10, color: [168, 220, 244] });
  texto('Detalle del viaje', derecha, 44, { size: 13, bold: true, color: [255, 255, 255], align: 'right' });
  texto(formatUrbontId(d.id), derecha, 62, { size: 10, color: [168, 220, 244], align: 'right' });
  y = 124;

  // ── Estado ──
  texto([d.estado, ...d.etiquetasDePago].join(' · '), M, y, { size: 12, bold: true });
  texto(d.creado, derecha, y, { size: 10, color: GRIS, align: 'right' });
  y += 20;
  if (d.cancelacion) {
    parrafo(d.cancelacion, { size: 10, color: [185, 28, 28] });
  }

  // ── Personas y ruta ──
  titulo('Viaje');
  fila('Pasajero', [d.pasajero.nombre || '—', d.pasajero.telefono].filter(Boolean).join(' · '));
  fila('Chofer', [d.chofer.nombre || 'Sin asignar', d.chofer.telefono].filter(Boolean).join(' · '));
  fila('Recogida', d.recogida || '—');
  d.paradas.forEach((p, i) => fila(`Parada ${i + 1}`, p));
  fila('Destino', d.destino || '—');
  d.reserva.forEach(([e, v]) => fila(e, v));

  // ── Dinero ──
  const l = lineasDelDinero(d.dinero);
  titulo('Distribución del dinero');
  fila(l.cobrado[0], l.cobrado[1], { bold: true });
  l.desglose.forEach(([e, v]) => fila(e, v, { sangria: 12 }));

  titulo('Reparto del viaje');
  l.reparto.forEach(([e, v]) => fila(e, v));
  l.otros.forEach(([e, v]) => fila(e, v));
  y += 4;
  parrafo(l.transferencia, { size: 9.5, color: GRIS });

  // ── Pie en cada página: quién emite el documento ──
  const paginas = doc.getNumberOfPages();
  const cuando = new Intl.DateTimeFormat('en-US', {
    year: 'numeric', month: 'short', day: 'numeric', hour: '2-digit', minute: '2-digit', timeZone: 'America/New_York',
  }).format(generado);
  for (let p = 1; p <= paginas; p++) {
    doc.setPage(p);
    doc.setDrawColor(226, 232, 240);
    doc.line(M, alto - 44, derecha, alto - 44);
    texto(`${EMPRESA.nombre} · ${EMPRESA.direccion}`, M, alto - 28, { size: 8.5, bold: true });
    texto(`Generado ${cuando} · Página ${p} de ${paginas}`, derecha, alto - 28, { size: 8.5, color: GRIS, align: 'right' });
  }

  const blob = doc.output('blob');
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = nombreDelArchivo(d.id);
  document.body.appendChild(a);
  a.click();
  a.remove();
  setTimeout(() => URL.revokeObjectURL(url), 1000);
}
