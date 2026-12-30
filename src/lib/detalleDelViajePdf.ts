/**
 * «Detalle del viaje» del panel como PDF: lo mismo que enseña el cajón, con el
 * diseño de los documentos de URBONT (`reciboPdf.ts`). Es interno: lleva el
 * reparto y los teléfonos, así que no se le manda al pasajero; el suyo es
 * `reciboDelViaje.ts`.
 */
import { descargarDocumento, dinero, fechaLarga, type Bloque, type DocumentoUrbont } from './reciboPdf';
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

/** El documento interno, listo para dibujar. */
export function documentoDelDetalle(d: DatosDelDetalle, generado = new Date()): DocumentoUrbont {
  const l = lineasDelDinero(d.dinero);
  const lugar = (s: string) => ({ lugar: s || '—' });
  const bloques: Bloque[] = [
    {
      tipo: 'rutaYDetalles',
      ruta: {
        titulo: 'Recorrido',
        puntos: [
          { etiqueta: 'Recogida', ...lugar(d.recogida) },
          ...d.paradas.map((p, i) => ({ etiqueta: `Parada ${i + 1}`, ...lugar(p) })),
          { etiqueta: 'Destino', ...lugar(d.destino) },
        ],
      },
      detalles: {
        titulo: 'Personas',
        filas: ([
          ['Pasajero', d.pasajero.nombre || '—'],
          ['Teléfono', d.pasajero.telefono ?? ''],
          ['Chofer', d.chofer.nombre || 'Sin asignar'],
          ['Teléfono', d.chofer.telefono ?? ''],
          ...d.reserva,
        ] as Array<[string, string]>).filter(([, v]) => v),
      },
    },
    {
      tipo: 'cargos',
      titulo: 'Distribución del dinero',
      filas: l.desglose.map(([etiqueta, valor]) => ({ etiqueta, valor })),
      total: l.cobrado,
    },
    {
      tipo: 'cargos',
      titulo: 'Reparto del viaje',
      filas: [...l.reparto, ...l.otros].map(([etiqueta, valor]) => ({ etiqueta, valor })),
    },
    { tipo: 'nota', texto: l.transferencia },
  ];
  if (d.cancelacion) bloques.unshift({ tipo: 'nota', texto: d.cancelacion });
  if (d.etiquetasDePago.length) bloques.unshift({ tipo: 'nota', texto: d.etiquetasDePago.join(' · ') });
  return {
    idioma: 'es',
    titulo: 'Detalle del viaje',
    numero: ['Viaje', formatUrbontId(d.id)],
    emitido: generado,
    banda: {
      etiqueta: l.cobrado[0],
      importe: dinero(d.dinero.cobradoAlPasajero),
      moneda: 'USD',
      estado: d.estado,
      fecha: d.creado || fechaLarga(generado, 'es'),
    },
    bloques,
    gracias: 'Documento interno de URBONT.',
    sinPreguntas: true,
    archivo: nombreDelArchivo(d.id),
  };
}

export async function descargarDetalleDelViaje(d: DatosDelDetalle, generado = new Date()): Promise<void> {
  await descargarDocumento(documentoDelDetalle(d, generado));
}
