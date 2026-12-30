/**
 * Los documentos de un chofer, con el diseño de los recibos de URBONT:
 *
 *  - **Recibo de pago**: un pago que URBONT ya le hizo, con los viajes que saldó.
 *  - **Recibo de cobro**: lo que el chofer le pagó a URBONT por los viajes que
 *    cobró en mano (o al revés), con el desglose de cada viaje.
 *  - **Estado de cuenta**: sus viajes de un rango de días, con lo que se cobró y
 *    lo que le tocó, más los pagos y cobros de ese rango.
 *
 * Los datos salen de `GET /api/admin/recibos/...`; aquí solo se arman.
 */
import { viajesDelDetalle, type ApunteDelDetalle } from './porCobrar';
import {
  dinero, dineroCents, fechaCorta, fechaLarga, type Bloque, type DocumentoUrbont, type Idioma,
} from './reciboPdf';
import type { ViajePorPagar } from './semanasDePago';

export interface Persona { id: string; nombre: string; email: string | null; phone: string | null }

export interface DatosReciboDePago {
  pago: {
    id: string; payeeId: string; payeeType: 'driver' | 'valet'; amountCents: number; method: string;
    reference: string | null; notes: string | null; periodStart: string | null; periodEnd: string | null;
    paidAt: string; createdBy: string;
  };
  persona: Persona | null;
  viajes: ViajePorPagar[];
  ajusteCents: number;
}

export interface DatosReciboDeCobro {
  cobro: { id: string; driverId: string; amountCents: number; method: string; reference: string | null; note: string | null; createdBy: string; createdAt: string };
  persona: Persona | null;
  apuntes: ApunteDelDetalle[];
}

export interface DatosEstadoDeCuenta {
  persona: Persona | null;
  desde: string;
  hasta: string;
  viajes: Array<{
    rideId: string; fecha: string; estado: string; pickup: string | null; dropoff: string | null;
    paymentMethod: string; collectedVia: string | null; cobrado: number; propina: number; paraElChofer: number; paraUrbont: number; impuesto: number;
  }>;
  pagos: Array<{ id: string; amountCents: number; method: string; reference: string | null; paidAt: string }>;
  cobros: Array<{ id: string; amountCents: number; method: string; reference: string | null; createdAt: string }>;
}

const T = {
  es: {
    gracias: 'Gracias por manejar con Urbont.',
    metodos: { ach: 'Transferencia ACH', zelle: 'Zelle', cash: 'Efectivo', other: 'Otro' } as Record<string, string>,
    vias: { cash: 'Efectivo', transfer: 'Transferencia', tap_external: 'Tarjeta (su terminal)', other: 'Otro' } as Record<string, string>,
    conceptos: { ride: 'Viaje', tip: 'Propina', cleaning: 'Limpieza', hourly_extra: 'Horas extra', cancellation_fee: 'Cancelación', no_show_fee: 'No-show', penalty: 'Penalidad' } as Record<string, string>,
    tarjeta: 'Tarjeta', alFinal: 'Pago al finalizar',
    fecha: 'Fecha', recorrido: 'Recorrido', importe: 'Importe', total: 'Total',
    pago: {
      titulo: 'Recibo de pago', numero: 'Pago n.º', banda: 'Total pagado', estado: 'Pagado',
      detalles: 'Detalles del pago', pagadoA: 'Pagado a', metodo: 'Método', referencia: 'Referencia', periodo: 'Período',
      hasta: (f: string) => `Hasta ${f}`, registro: 'Registró', nota: 'Nota', chofer: 'Chofer', valet: 'Valet',
      viajes: 'Viajes incluidos', conceptos: 'Conceptos', ajuste: 'Ajuste (penalidades o redondeo)', sinViajes: 'Este pago no tiene viajes asociados.',
      archivo: 'recibo-pago',
    },
    cobro: {
      titulo: 'Recibo de cobro', numero: 'Cobro n.º', bandaNos: 'Pagado a URBONT', bandaLe: 'Pagado al chofer', estado: 'Registrado',
      detalles: 'Detalles del cobro', chofer: 'Chofer', metodo: 'Método', referencia: 'Referencia', registro: 'Registró', nota: 'Nota',
      viajes: 'Viajes incluidos', como: 'Cómo pagó', cobro: 'Cobró', paraUrbont: 'Para URBONT', parteDeOtro: 'Su parte de un cargo que cobró otro chofer',
      explicacion: 'Viajes con «Pago al finalizar»: el chofer cobró en mano y le debía a URBONT la comisión y el impuesto.',
      archivo: 'recibo-cobro',
    },
    estado: {
      titulo: 'Estado de cuenta', numero: 'Período', banda: 'Ganado en el período', viajesN: (n: number) => `${n} ${n === 1 ? 'viaje' : 'viajes'}`,
      resumen: 'Resumen', chofer: 'Chofer', correo: 'Correo', cobrado: 'Pagado por los pasajeros', paraChofer: 'Para el chofer',
      propinas: 'De eso, propinas', paraUrbont: 'Para URBONT', pagadoAlChofer: 'URBONT le pagó', pagadoAUrbont: 'Le pagó a URBONT',
      viajes: 'Viajes', pago: 'Pago', cobro: 'Cobrado', suParte: 'Chofer', urbont: 'URBONT', noShow: 'No-show o cancelación',
      pagos: 'Pagos de URBONT al chofer', cobros: 'Cobros al chofer', metodo: 'Método', referencia: 'Referencia',
      sinViajes: 'Sin viajes en este período.', sinPagos: 'Sin pagos en este período.', sinCobros: 'Sin cobros en este período.',
      archivo: 'estado-de-cuenta',
    },
  },
  en: {
    gracias: 'Thank you for driving with Urbont.',
    metodos: { ach: 'ACH transfer', zelle: 'Zelle', cash: 'Cash', other: 'Other' } as Record<string, string>,
    vias: { cash: 'Cash', transfer: 'Bank transfer', tap_external: 'Card (own terminal)', other: 'Other' } as Record<string, string>,
    conceptos: { ride: 'Ride', tip: 'Tip', cleaning: 'Cleaning', hourly_extra: 'Extra hours', cancellation_fee: 'Cancellation', no_show_fee: 'No-show', penalty: 'Penalty' } as Record<string, string>,
    tarjeta: 'Card', alFinal: 'Pay at the end',
    fecha: 'Date', recorrido: 'Route', importe: 'Amount', total: 'Total',
    pago: {
      titulo: 'Payment receipt', numero: 'Payment no.', banda: 'Total paid', estado: 'Paid',
      detalles: 'Payment details', pagadoA: 'Paid to', metodo: 'Method', referencia: 'Reference', periodo: 'Period',
      hasta: (f: string) => `Through ${f}`, registro: 'Recorded by', nota: 'Note', chofer: 'Chauffeur', valet: 'Valet',
      viajes: 'Rides included', conceptos: 'Items', ajuste: 'Adjustment (penalties or rounding)', sinViajes: 'This payment has no rides attached.',
      archivo: 'payment-receipt',
    },
    cobro: {
      titulo: 'Settlement receipt', numero: 'Settlement no.', bandaNos: 'Paid to URBONT', bandaLe: 'Paid to chauffeur', estado: 'Recorded',
      detalles: 'Settlement details', chofer: 'Chauffeur', metodo: 'Method', referencia: 'Reference', registro: 'Recorded by', nota: 'Note',
      viajes: 'Rides included', como: 'Paid with', cobro: 'Collected', paraUrbont: 'URBONT share', parteDeOtro: 'Their share of a fee another chauffeur collected',
      explicacion: '"Pay at the end" rides: the chauffeur collected in person and owed URBONT its commission and the tax.',
      archivo: 'settlement-receipt',
    },
    estado: {
      titulo: 'Statement', numero: 'Period', banda: 'Earned in the period', viajesN: (n: number) => `${n} ${n === 1 ? 'ride' : 'rides'}`,
      resumen: 'Summary', chofer: 'Chauffeur', correo: 'Email', cobrado: 'Paid by passengers', paraChofer: 'Chauffeur share',
      propinas: 'Of which, tips', paraUrbont: 'URBONT share', pagadoAlChofer: 'URBONT paid', pagadoAUrbont: 'Paid to URBONT',
      viajes: 'Rides', pago: 'Payment', cobro: 'Charged', suParte: 'Chauffeur', urbont: 'URBONT', noShow: 'No-show or cancellation',
      pagos: 'Payments from URBONT', cobros: 'Settlements with the chauffeur', metodo: 'Method', referencia: 'Reference',
      sinViajes: 'No rides in this period.', sinPagos: 'No payments in this period.', sinCobros: 'No settlements in this period.',
      archivo: 'statement',
    },
  },
} as const;

/** «PAG-1A2B-3C4D»: corto y legible, como el de los viajes. */
const codigo = (prefijo: string, id: string) => {
  const c = id.replace(/-/g, '').toUpperCase().slice(0, 8);
  return `${prefijo}-${c.slice(0, 4)}-${c.slice(4, 8)}`;
};
const ruta = (a: string | null, b: string | null) => [a, b].filter(Boolean).join('  ›  ') || '—';
const archivo = (base: string, id: string) => `urbont-${base}-${id.replace(/-/g, '').slice(0, 8).toLowerCase()}.pdf`;

// ── Recibo de pago ──────────────────────────────────────────────────────────

export function documentoReciboDePago(r: DatosReciboDePago, idioma: Idioma, emitido = new Date()): DocumentoUrbont {
  const t = T[idioma];
  const p = r.pago;
  const filas: Array<[string, string]> = ([
    [t.pago.pagadoA, r.persona?.nombre ?? '—'],
    [p.payeeType === 'valet' ? t.pago.valet : t.pago.chofer, r.persona?.email ?? ''],
    [t.pago.metodo, t.metodos[p.method] ?? p.method],
    [t.pago.referencia, p.reference ?? ''],
    [t.pago.periodo, p.periodStart && p.periodEnd
      ? `${fechaCorta(p.periodStart, idioma)} – ${fechaCorta(p.periodEnd, idioma)}`
      : p.periodEnd ? t.pago.hasta(fechaCorta(p.periodEnd, idioma)) : ''],
    [t.pago.registro, p.createdBy],
  ] as Array<[string, string]>).filter(([, v]) => v);

  const viajes = r.viajes.map((v) => ({
    celdas: [
      fechaCorta(v.fecha, idioma),
      ruta(v.origen, v.destino),
      v.conceptos.map((c) => t.conceptos[c] ?? c).join(', '),
      dineroCents(v.totalCents),
    ],
  }));
  if (r.ajusteCents) viajes.push({ celdas: ['', t.pago.ajuste, '', dineroCents(r.ajusteCents)] });

  const bloques: Bloque[] = [
    { tipo: 'rutaYDetalles', detalles: { titulo: t.pago.detalles, filas } },
    {
      tipo: 'tabla', titulo: t.pago.viajes, vacio: t.pago.sinViajes,
      columnas: [{ titulo: t.fecha, ancho: 0.15 }, { titulo: t.recorrido, ancho: 0.5 }, { titulo: t.pago.conceptos, ancho: 0.17 }, { titulo: t.importe, ancho: 0.18, derecha: true }],
      filas: viajes,
      total: [t.total, `${r.viajes.length}`, '', dineroCents(p.amountCents)],
    },
  ];
  if (p.notes) bloques.push({ tipo: 'nota', texto: `${t.pago.nota}: ${p.notes}` });

  return {
    idioma, titulo: t.pago.titulo, numero: [t.pago.numero, codigo('PAG', p.id)], emitido,
    banda: { etiqueta: t.pago.banda, importe: dineroCents(p.amountCents), moneda: 'USD', estado: t.pago.estado, fecha: fechaLarga(p.paidAt, idioma) },
    bloques, gracias: t.gracias, archivo: archivo(t.pago.archivo, p.id),
  };
}

// ── Recibo de cobro ─────────────────────────────────────────────────────────

export function documentoReciboDeCobro(r: DatosReciboDeCobro, idioma: Idioma, emitido = new Date()): DocumentoUrbont {
  const t = T[idioma];
  const c = r.cobro;
  const { viajes, totales } = viajesDelDetalle(r.apuntes);
  const filas: Array<[string, string]> = ([
    [t.cobro.chofer, r.persona?.nombre ?? '—'],
    ['', r.persona?.email ?? ''],
    [t.cobro.metodo, t.metodos[c.method] ?? c.method],
    [t.cobro.referencia, c.reference ?? ''],
    [t.cobro.registro, c.createdBy],
  ] as Array<[string, string]>).filter(([, v]) => v);

  const bloques: Bloque[] = [
    { tipo: 'rutaYDetalles', detalles: { titulo: t.cobro.detalles, filas } },
    {
      tipo: 'tabla', titulo: t.cobro.viajes,
      columnas: [
        { titulo: t.fecha, ancho: 0.14 }, { titulo: t.recorrido, ancho: 0.4 }, { titulo: t.cobro.como, ancho: 0.16 },
        { titulo: t.cobro.cobro, ancho: 0.14, derecha: true }, { titulo: t.cobro.paraUrbont, ancho: 0.16, derecha: true },
      ],
      filas: viajes.map((v) => ({
        celdas: [
          fechaCorta(v.when, idioma),
          v.tipo === 'parteDeOtro' ? t.cobro.parteDeOtro : ruta(v.pickup, v.dropoff),
          v.via ? (t.vias[v.via] ?? v.via) : '—',
          v.cobradoCents == null ? '—' : dineroCents(v.cobradoCents),
          dineroCents(v.urbontCents),
        ],
      })),
      total: [t.total, '', '', totales.cobradoCents == null ? '' : dineroCents(totales.cobradoCents), dineroCents(totales.urbontCents)],
    },
    { tipo: 'nota', texto: t.cobro.explicacion },
  ];
  if (c.note) bloques.push({ tipo: 'nota', texto: `${t.cobro.nota}: ${c.note}` });

  return {
    idioma, titulo: t.cobro.titulo, numero: [t.cobro.numero, codigo('COB', c.id)], emitido,
    banda: {
      etiqueta: c.amountCents >= 0 ? t.cobro.bandaNos : t.cobro.bandaLe,
      importe: dineroCents(Math.abs(c.amountCents)), moneda: 'USD', estado: t.cobro.estado, fecha: fechaLarga(c.createdAt, idioma),
    },
    bloques, gracias: t.gracias, archivo: archivo(t.cobro.archivo, c.id),
  };
}

// ── Estado de cuenta ────────────────────────────────────────────────────────

export function documentoEstadoDeCuenta(r: DatosEstadoDeCuenta, idioma: Idioma, emitido = new Date()): DocumentoUrbont {
  const t = T[idioma];
  const e = t.estado;
  // `hasta` es el inicio del día siguiente: el último día es el anterior.
  const ultimo = new Date(new Date(r.hasta).getTime() - 1);
  const periodo = `${fechaCorta(r.desde, idioma)} – ${fechaCorta(ultimo, idioma)}`;
  const suma = (f: (v: DatosEstadoDeCuenta['viajes'][number]) => number) => Math.round(r.viajes.reduce((a, v) => a + f(v), 0) * 100) / 100;
  const cobrado = suma((v) => v.cobrado);
  const paraChofer = suma((v) => v.paraElChofer);
  const propinas = suma((v) => v.propina);
  const paraUrbont = suma((v) => v.paraUrbont);
  const pagado = r.pagos.reduce((a, p) => a + p.amountCents, 0);
  const cobros = r.cobros.reduce((a, c) => a + c.amountCents, 0);

  const formaDelViaje = (v: DatosEstadoDeCuenta['viajes'][number]) =>
    v.paymentMethod === 'cash' ? (v.collectedVia ? (t.vias[v.collectedVia] ?? v.collectedVia) : t.alFinal) : t.tarjeta;

  const bloques: Bloque[] = [
    {
      tipo: 'rutaYDetalles',
      detalles: {
        titulo: e.resumen,
        filas: ([
          [e.chofer, r.persona?.nombre ?? '—'],
          [e.correo, r.persona?.email ?? ''],
          [e.cobrado, dinero(cobrado + propinas)],
          [e.paraChofer, dinero(paraChofer)],
          [e.propinas, propinas ? dinero(propinas) : ''],
          [e.paraUrbont, dinero(paraUrbont)],
          [e.pagadoAlChofer, dineroCents(pagado)],
          [e.pagadoAUrbont, cobros ? dineroCents(cobros) : ''],
        ] as Array<[string, string]>).filter(([, v]) => v),
      },
    },
    {
      tipo: 'tabla', titulo: e.viajes, vacio: e.sinViajes,
      columnas: [
        { titulo: t.fecha, ancho: 0.13 }, { titulo: t.recorrido, ancho: 0.37 }, { titulo: e.pago, ancho: 0.14 },
        { titulo: e.cobro, ancho: 0.12, derecha: true }, { titulo: e.suParte, ancho: 0.12, derecha: true }, { titulo: e.urbont, ancho: 0.12, derecha: true },
      ],
      filas: r.viajes.map((v) => ({
        celdas: [
          fechaCorta(v.fecha, idioma),
          v.estado === 'cancelled' ? `${e.noShow} · ${ruta(v.pickup, null)}` : ruta(v.pickup, v.dropoff),
          formaDelViaje(v),
          dinero(v.cobrado + v.propina),
          dinero(v.paraElChofer),
          dinero(v.paraUrbont),
        ],
      })),
      total: [t.total, e.viajesN(r.viajes.length), '', dinero(cobrado + propinas), dinero(paraChofer), dinero(paraUrbont)],
    },
    {
      tipo: 'tabla', titulo: e.pagos, vacio: e.sinPagos,
      columnas: [{ titulo: t.fecha, ancho: 0.2 }, { titulo: e.metodo, ancho: 0.3 }, { titulo: e.referencia, ancho: 0.3 }, { titulo: t.importe, ancho: 0.2, derecha: true }],
      filas: r.pagos.map((p) => ({ celdas: [fechaCorta(p.paidAt, idioma), t.metodos[p.method] ?? p.method, p.reference ?? '—', dineroCents(p.amountCents)] })),
      total: r.pagos.length ? [t.total, '', '', dineroCents(pagado)] : undefined,
    },
  ];
  if (r.cobros.length) {
    bloques.push({
      tipo: 'tabla', titulo: e.cobros,
      columnas: [{ titulo: t.fecha, ancho: 0.2 }, { titulo: e.metodo, ancho: 0.3 }, { titulo: e.referencia, ancho: 0.3 }, { titulo: t.importe, ancho: 0.2, derecha: true }],
      filas: r.cobros.map((c) => ({ celdas: [fechaCorta(c.createdAt, idioma), t.metodos[c.method] ?? c.method, c.reference ?? '—', dineroCents(c.amountCents)] })),
      total: [t.total, '', '', dineroCents(cobros)],
    });
  }

  return {
    idioma, titulo: e.titulo, numero: [e.numero, periodo], emitido,
    banda: { etiqueta: e.banda, importe: dinero(paraChofer), moneda: 'USD', estado: e.viajesN(r.viajes.length), fecha: periodo },
    bloques, gracias: t.gracias,
    archivo: `urbont-${e.archivo}-${(r.persona?.nombre ?? 'chofer').toLowerCase().normalize('NFD').replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '')}-${r.desde.slice(0, 10)}.pdf`,
  };
}
