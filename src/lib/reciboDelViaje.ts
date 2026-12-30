/**
 * El recibo de un viaje para el pasajero, en español o en inglés, con el diseño
 * de la plantilla de URBONT. Lo arma el panel desde el detalle del viaje
 * (`GET /api/admin/rides/:id`): los importes salen de `money`, la misma regla
 * con la que se cobró y se repartió.
 */
import type { DineroDelViaje } from './detalleDelViajePdf';
import { dinero, fechaLarga, hora, type Bloque, type DocumentoUrbont, type FilaDeCargo, type Idioma } from './reciboPdf';
import { formatUrbontId } from './utils';

/** Lo que el detalle trae para el recibo: tarjeta, correo del pasajero y coche. */
export interface DatosDeRecibo {
  card: { brandName?: string; last4?: string; wallet?: string | null } | null;
  passengerEmail: string | null;
  vehicle: { make?: unknown; model?: unknown; year?: unknown; color?: unknown; plate?: unknown } | null;
}

const T = {
  es: {
    titulo: 'Recibo', numero: 'Recibo n.º', banda: 'Total pagado',
    estados: { pagado: 'Pagado', pendiente: 'Pendiente', reembolsado: 'Reembolsado', cancelado: 'Cancelado', parcial: 'Reembolso parcial' },
    tuViaje: 'Tu viaje', recogida: 'Recogida', parada: 'Parada', destino: 'Destino',
    detalles: 'Detalles del viaje', chofer: 'Chofer', vehiculo: 'Vehículo', clase: 'Clase', distancia: 'Distancia',
    duracion: 'Duración', idViaje: 'ID del viaje',
    cargos: 'Cargos', tarifa: 'Tarifa del viaje', reserva: 'Cargo de reserva', espera: 'Tiempo de espera',
    acceso: 'Recargo de aeropuerto o puerto', noShow: 'Cargo por no presentarse', cancelacion: 'Cargo por cancelación',
    descuento: 'Descuento', otros: 'Otros cargos', ajuste: 'Ajuste', subtotal: 'Subtotal', impuestos: 'Impuestos',
    propina: 'Propina para tu chofer', anteriores: 'Extras y cargos anteriores', reembolsado: 'Reembolsado', total: 'Total',
    facturadoA: 'Facturado a', metodo: 'Método de pago', gracias: 'Gracias por viajar con Urbont.',
    alChofer: 'Pagado al chofer', alFinal: 'Pago al finalizar', tarjeta: 'Tarjeta',
    vias: { cash: 'Efectivo', transfer: 'Transferencia', tap_external: 'Tarjeta (terminal del chofer)', other: 'Otro' } as Record<string, string>,
    archivo: 'recibo',
  },
  en: {
    titulo: 'Receipt', numero: 'Receipt no.', banda: 'Total paid',
    estados: { pagado: 'Paid', pendiente: 'Pending', reembolsado: 'Refunded', cancelado: 'Cancelled', parcial: 'Partially refunded' },
    tuViaje: 'Your ride', recogida: 'Pickup', parada: 'Stop', destino: 'Drop-off',
    detalles: 'Ride details', chofer: 'Chauffeur', vehiculo: 'Vehicle', clase: 'Class', distancia: 'Distance',
    duracion: 'Duration', idViaje: 'Ride ID',
    cargos: 'Charges', tarifa: 'Ride fare', reserva: 'Booking fee', espera: 'Wait time',
    acceso: 'Airport or port fee', noShow: 'No-show fee', cancelacion: 'Cancellation fee',
    descuento: 'Discount', otros: 'Other charges', ajuste: 'Adjustment', subtotal: 'Subtotal', impuestos: 'Taxes',
    propina: 'Tip for your chauffeur', anteriores: 'Extras and previous charges', reembolsado: 'Refunded', total: 'Total',
    facturadoA: 'Billed to', metodo: 'Payment method', gracias: 'Thank you for riding with Urbont.',
    alChofer: 'Paid to chauffeur', alFinal: 'Pay at the end', tarjeta: 'Card',
    vias: { cash: 'Cash', transfer: 'Bank transfer', tap_external: "Card (chauffeur's terminal)", other: 'Other' } as Record<string, string>,
    archivo: 'receipt',
  },
} as const;

const num = (v: unknown): number | null => {
  const n = typeof v === 'number' ? v : typeof v === 'string' && v.trim() !== '' ? Number(v) : NaN;
  return Number.isFinite(n) ? n : null;
};
const txt = (v: unknown): string => (typeof v === 'string' ? v.trim() : typeof v === 'number' ? String(v) : '');
const redondo = (n: number) => Math.round(n * 100) / 100;

/** «Visa •••• 0000 · Apple Pay», «Pagado al chofer · Efectivo», «Pago al finalizar». */
export function formaDePago(ride: Record<string, unknown>, recibo: DatosDeRecibo | null, idioma: Idioma): string {
  const t = T[idioma];
  const c = recibo?.card;
  if (c?.last4) {
    const billetera = c.wallet === 'apple_pay' ? 'Apple Pay' : c.wallet === 'google_pay' ? 'Google Pay' : '';
    return `${c.brandName || t.tarjeta} •••• ${c.last4}${billetera ? ` · ${billetera}` : ''}`;
  }
  if (txt(ride.payment_method) === 'cash') {
    const via = txt(ride.collected_via);
    return via ? `${t.alChofer} · ${t.vias[via] ?? via}` : t.alFinal;
  }
  return t.tarjeta;
}

/** Las líneas de «Cargos» y el total. Lo que no cuadra con lo cobrado va en una línea propia. */
export function cargosDelViaje(ride: Record<string, unknown>, m: DineroDelViaje & { descuentoCampana?: number }, idioma: Idioma): {
  filas: FilaDeCargo[]; total: number; reembolsado: number;
} {
  const t = T[idioma];
  const filas: FilaDeCargo[] = [];
  const cancelado = txt(ride.status ?? ride.ride_status) === 'cancelled';
  const subtotal = redondo(m.cobradoAlPasajero - m.impuesto);
  let suma = 0;
  const poner = (etiqueta: string, valor: number, nota?: string) => {
    if (!valor) return;
    filas.push({ etiqueta, valor: dinero(valor), nota });
    suma = redondo(suma + valor);
  };

  if (cancelado) {
    poner(t.noShow, m.cargoNoShow);
    poner(t.cancelacion, num(ride.cancellation_fee) ?? 0);
  } else {
    poner(t.tarifa, m.tarifaRecorrido);
    poner(t.reserva, m.bookingFee ?? 0);
    const minutos = num(ride.wait_minutes);
    poner(t.espera, m.cargoEspera, minutos ? `${Math.round(minutos)} min` : undefined);
    poner(t.acceso, m.recargoAcceso ?? 0);
    poner(t.noShow, m.cargoNoShow);
    poner(t.descuento, -(m.descuentoPromo + (m.descuentoCampana ?? 0)));
  }
  const resto = redondo(subtotal - suma);
  if (Math.abs(resto) >= 0.01) poner(resto > 0 ? t.otros : t.ajuste, resto);

  filas.push({ etiqueta: t.subtotal, valor: dinero(subtotal), tenue: true });
  if (m.impuesto) filas.push({ etiqueta: t.impuestos, valor: dinero(m.impuesto) });

  let total = redondo(m.cobradoAlPasajero);
  // «Pago al finalizar»: el chofer cobró el total, más los extras y los cargos
  // pendientes del pasajero que se sumaron al final.
  const cobrado = txt(ride.payment_method) === 'cash' ? num(ride.collected_amount) : null;
  if (cobrado !== null && cobrado - total >= 0.01) {
    filas.push({ etiqueta: t.anteriores, valor: dinero(redondo(cobrado - total)) });
    total = redondo(cobrado);
  }
  if (m.propina) {
    filas.push({ etiqueta: t.propina, valor: dinero(m.propina) });
    total = redondo(total + m.propina);
  }
  if (m.reembolsado) {
    filas.push({ etiqueta: t.reembolsado, valor: dinero(-m.reembolsado) });
    total = redondo(total - m.reembolsado);
  }
  return { filas, total, reembolsado: m.reembolsado };
}

function direcciones(stops: unknown): string[] {
  if (!Array.isArray(stops)) return [];
  return stops
    .map((s) => (typeof s === 'string' ? s : txt((s as { address?: unknown } | null)?.address)))
    .filter(Boolean);
}

const titulo = (s: string) => s.replace(/_/g, ' ').replace(/\b\w/g, (c) => c.toUpperCase());

/** Separa «Hotel X, 123 Calle, Miami, FL» en el nombre y el resto, como la plantilla. */
function lugarYDireccion(d: string): { lugar: string; direccion?: string } {
  const i = d.indexOf(',');
  if (i <= 0 || i > 60) return { lugar: d };
  return { lugar: d.slice(0, i).trim(), direccion: d.slice(i + 1).trim() || undefined };
}

export function reciboDelViaje(
  ride: Record<string, unknown>,
  m: DineroDelViaje,
  recibo: DatosDeRecibo | null,
  idioma: Idioma,
  emitido = new Date(),
): DocumentoUrbont {
  const t = T[idioma];
  const id = txt(ride.id);
  const estadoDelViaje = txt(ride.status ?? ride.ride_status);
  const { filas, total, reembolsado } = cargosDelViaje(ride, m, idioma);

  const estado = estadoDelViaje === 'cancelled' && total <= 0 ? t.estados.cancelado
    : txt(ride.paymentStatus ?? ride.payment_status) === 'refunded' || (reembolsado > 0 && total <= 0) ? t.estados.reembolsado
      : reembolsado > 0 ? t.estados.parcial
        : txt(ride.payment_method) === 'cash' && !txt(ride.collected_via) ? t.estados.pendiente
          : t.estados.pagado;

  const inicio = txt(ride.started_at) || txt(ride.scheduled_at) || txt(ride.createdAt) || txt(ride.created_at);
  const fin = txt(ride.completedAt) || txt(ride.completed_at) || txt(ride.cancelledAt) || txt(ride.cancelled_at);
  const recogida = txt(ride.pickupAddress) || txt(ride.pickup_address);
  const destino = txt(ride.dropoffAddress) || txt(ride.dropoff_address);

  const puntos = [
    { etiqueta: t.recogida, hora: inicio ? hora(inicio, idioma) : undefined, ...lugarYDireccion(recogida || '—') },
    ...direcciones(ride.stops).map((p, i) => ({ etiqueta: `${t.parada} ${i + 1}`, ...lugarYDireccion(p) })),
    ...(destino ? [{ etiqueta: t.destino, hora: fin && estadoDelViaje === 'completed' ? hora(fin, idioma) : undefined, ...lugarYDireccion(destino) }] : []),
  ];

  const v = recibo?.vehicle;
  const coche = v ? [v.make, v.model].map(txt).filter(Boolean).join(' ') : '';
  const millas = num(ride.distance_miles);
  const minutos = num(ride.duration_minutes);
  const detalles: Array<[string, string]> = ([
    [t.chofer, txt(ride.driverName)],
    [t.vehiculo, coche],
    [t.clase, ride.vehicle_type ? titulo(txt(ride.vehicle_type)) : ''],
    [t.distancia, millas && millas > 0 ? `${millas.toFixed(1)} mi` : ''],
    [t.duracion, minutos && minutos > 0 ? (minutos < 60 ? `${Math.round(minutos)} min` : `${Math.floor(minutos / 60)} h ${Math.round(minutos % 60)} min`) : ''],
    [t.idViaje, id.replace(/-/g, '').slice(0, 8).toUpperCase()],
  ] as Array<[string, string]>).filter(([, valor]) => valor);

  const facturado = [txt(ride.guest_name) || txt(ride.passengerName) || '—', recibo?.passengerEmail ?? ''].filter(Boolean);

  const bloques: Bloque[] = [
    { tipo: 'rutaYDetalles', ruta: { titulo: t.tuViaje, puntos }, detalles: { titulo: t.detalles, filas: detalles } },
    { tipo: 'cargos', titulo: t.cargos, filas, total: [t.total, dinero(total)] },
    { tipo: 'cuadro', columnas: [{ titulo: t.facturadoA, lineas: facturado }, { titulo: t.metodo, lineas: [formaDePago(ride, recibo, idioma)] }] },
  ];

  return {
    idioma,
    titulo: t.titulo,
    numero: [t.numero, formatUrbontId(id)],
    emitido,
    banda: { etiqueta: t.banda, importe: dinero(total), moneda: 'USD', estado, fecha: fechaLarga(fin || inicio || emitido, idioma) },
    bloques,
    gracias: t.gracias,
    archivo: `urbont-${t.archivo}-${formatUrbontId(id).replace(/^URB-/, '').toLowerCase()}.pdf`,
  };
}
