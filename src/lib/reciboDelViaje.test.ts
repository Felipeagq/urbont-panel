import { writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { beforeAll, describe, expect, it } from 'vitest';
import type { DineroDelViaje } from './detalleDelViajePdf';
import { cargosDelViaje, formaDePago, reciboDelViaje } from './reciboDelViaje';
import { dibujarDocumento } from './reciboPdf';
import { prepararPdfEnNode } from './pdfEnNode.pruebas';

beforeAll(prepararPdfEnNode);

const dineroBase: DineroDelViaje = {
  cobradoAlPasajero: 52.54, tarifaRecorrido: 42.6, bookingFee: 2.5, recargoAcceso: 0, impuesto: 3.44, comisionValet: 0,
  propina: 10, cargoEspera: 4, cargoNoShow: 0, descuentoPromo: 0, reembolsado: 0, comisionUrbont: 10.3,
  gananciaChoferViaje: 42.24, gananciaChofer: 52.24, fuente: 'registrado', transferido: true, transferId: null,
};

const viaje = {
  id: '9f1c2d3e-4b5a-6789-abcd-ef0123456789', status: 'completed', paymentStatus: 'captured', payment_method: 'card',
  driverName: 'Chofer N.', passengerName: 'Nombre del pasajero', vehicle_type: 'executive_sedan',
  distance_miles: 14.2, duration_minutes: 33, wait_minutes: 8,
  started_at: '2027-01-15T23:42:00Z', completed_at: '2027-01-16T00:15:00Z',
  pickupAddress: 'Nombre del hotel, entrada principal, Dirección, Miami, FL 00000',
  dropoffAddress: 'Nombre del destino, Dirección, Miami, FL 00000',
};
const recibo = { card: { brandName: 'Visa', last4: '0000', wallet: null }, passengerEmail: 'pasajero@example.com', vehicle: { make: 'Marca', model: 'y modelo' } };

describe('recibo del viaje', () => {
  it('los cargos de la plantilla: subtotal, impuestos, propina y total', () => {
    const { filas, total } = cargosDelViaje(viaje, dineroBase, 'es');
    expect(filas.map((f) => [f.etiqueta, f.valor])).toEqual([
      ['Tarifa del viaje', '$42.60'], ['Cargo de reserva', '$2.50'], ['Tiempo de espera', '$4.00'],
      ['Subtotal', '$49.10'], ['Impuestos', '$3.44'], ['Propina para tu chofer', '$10.00'],
    ]);
    expect(total).toBe(62.54);
  });

  it('lo que no cuadra con lo cobrado sale en su propia línea, no se pierde', () => {
    const { filas } = cargosDelViaje(viaje, { ...dineroBase, cobradoAlPasajero: 55.54 }, 'en');
    expect(filas.find((f) => f.etiqueta === 'Other charges')?.valor).toBe('$3.00');
  });

  it('«Pago al finalizar»: forma de pago y los extras cobrados al final', () => {
    const efectivo = { ...viaje, payment_method: 'cash', collected_via: 'transfer', collected_amount: '60.54' };
    expect(formaDePago(efectivo, null, 'es')).toBe('Pagado al chofer · Transferencia');
    expect(formaDePago({ ...viaje, payment_method: 'cash' }, null, 'en')).toBe('Pay at the end');
    const { filas, total } = cargosDelViaje(efectivo, dineroBase, 'es');
    expect(filas.find((f) => f.etiqueta === 'Extras y cargos anteriores')?.valor).toBe('$8.00');
    expect(total).toBe(70.54);
  });

  it('un reembolso resta del total y cambia el estado', () => {
    const d = reciboDelViaje(viaje, { ...dineroBase, reembolsado: 62.54 }, recibo, 'en');
    expect(d.banda).toMatchObject({ importe: '$0.00', estado: 'Refunded' });
  });

  it('se dibuja en los dos idiomas', async () => {
    for (const idioma of ['es', 'en'] as const) {
      const doc = await dibujarDocumento(reciboDelViaje(viaje, dineroBase, recibo, idioma, new Date('2027-01-16T15:00:00Z')));
      expect(doc.getNumberOfPages()).toBe(1);
      if (process.env.RECIBO_OUT) writeFileSync(join(process.env.RECIBO_OUT, `viaje-${idioma}.pdf`), Buffer.from(doc.output('arraybuffer')));
    }
  });
});

describe('detalle interno del viaje', () => {
  it('se dibuja con el diseño nuevo', async () => {
    const { documentoDelDetalle } = await import('./detalleDelViajePdf');
    const doc = await dibujarDocumento(documentoDelDetalle({
      id: viaje.id, estado: 'Completado', etiquetasDePago: ['Cobrado'], creado: '15 ene 2027, 6:30 p. m.', cancelacion: null,
      pasajero: { nombre: 'Ana', telefono: '+1 305 000 0000' }, chofer: { nombre: 'Luis', telefono: null },
      recogida: 'MIA, Terminal D', paradas: ['Brickell City Centre'], destino: 'Fontainebleau, Miami Beach', reserva: [['Tipo', 'Programado']],
      dinero: dineroBase,
    }, new Date('2027-01-16T15:00:00Z')));
    if (process.env.RECIBO_OUT) writeFileSync(join(process.env.RECIBO_OUT, 'detalle.pdf'), Buffer.from(doc.output('arraybuffer')));
    expect(doc.getNumberOfPages()).toBe(1);
  });
});
