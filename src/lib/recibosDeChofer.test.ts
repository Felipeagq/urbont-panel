import { writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { beforeAll, describe, expect, it } from 'vitest';
import { documentoEstadoDeCuenta, documentoReciboDeCobro, documentoReciboDePago } from './recibosDeChofer';
import { dibujarDocumento, type DocumentoUrbont } from './reciboPdf';
import { prepararPdfEnNode } from './pdfEnNode.pruebas';

beforeAll(prepararPdfEnNode);

const persona = { id: 'p1', nombre: 'Luis Gómez', email: 'luis@example.com', phone: null };
const guardar = async (d: DocumentoUrbont, nombre: string) => {
  const doc = await dibujarDocumento(d);
  if (process.env.RECIBO_OUT) writeFileSync(join(process.env.RECIBO_OUT, `${nombre}.pdf`), Buffer.from(doc.output('arraybuffer')));
  return doc;
};

describe('recibos del chofer', () => {
  it('recibo de un pago: total, viajes y el ajuste si lo pagado no cuadra con los viajes', async () => {
    const d = documentoReciboDePago({
      pago: { id: '0a1b2c3d-0000-0000-0000-000000000000', payeeId: 'p1', payeeType: 'driver', amountCents: 25000, method: 'zelle', reference: 'ZL-778812',
        notes: null, periodStart: '2026-12-21T05:00:00Z', periodEnd: '2026-12-28T04:59:59.999Z', paidAt: '2026-12-29T16:00:00Z', createdBy: 'ricardo@urbont.com' },
      persona,
      viajes: [
        { rideId: 'r1', fecha: '2026-12-22T15:00:00Z', origen: 'Miami International Airport', destino: 'Fontainebleau Miami Beach', totalCents: 12000, conceptos: ['ride', 'tip'] },
        { rideId: 'r2', fecha: '2026-12-24T20:00:00Z', origen: 'Brickell City Centre', destino: 'Port of Miami, Terminal B', totalCents: 13100, conceptos: ['ride'] },
      ],
      ajusteCents: -100,
    }, 'es', new Date('2026-12-30T15:00:00Z'));
    expect(d.banda.importe).toBe('$250.00');
    expect(d.numero).toEqual(['Pago n.º', 'PAG-0A1B-2C3D']);
    const tabla = d.bloques.find((b) => b.tipo === 'tabla');
    expect(tabla && tabla.tipo === 'tabla' && tabla.filas.at(-1)?.celdas).toEqual(['', 'Ajuste (penalidades o redondeo)', '', '−$1.00']);
    expect((await guardar(d, 'pago')).getNumberOfPages()).toBe(1);
  });

  it('recibo de un cobro: lo que el chofer le pagó a URBONT, viaje por viaje', async () => {
    const d = documentoReciboDeCobro({
      cobro: { id: '9e8d7c6b-0000-0000-0000-000000000000', driverId: 'p1', amountCents: 3820, method: 'cash', reference: null, note: null, createdBy: 'ricardo@urbont.com', createdAt: '2026-12-29T16:00:00Z' },
      persona,
      apuntes: [
        { id: 'e1', kind: 'ride', amountCents: 2300, rideId: 'r1', debtKind: null, collectedAmount: 110, collectedVia: 'cash', taxAmount: 7.2, when: '2026-12-23T15:00:00Z', pickup: 'MIA', dropoff: 'Brickell' },
        { id: 'e2', kind: 'ride', amountCents: 1520, rideId: 'r2', debtKind: null, collectedAmount: 72, collectedVia: 'transfer', taxAmount: 4.7, when: '2026-12-26T15:00:00Z', pickup: 'Wynwood', dropoff: 'Coral Gables' },
      ],
    }, 'en', new Date('2026-12-30T15:00:00Z'));
    expect(d.banda).toMatchObject({ etiqueta: 'Paid to URBONT', importe: '$38.20' });
    expect((await guardar(d, 'cobro')).getNumberOfPages()).toBe(1);
  });

  it('estado de cuenta: suma el período y pasa de página con muchos viajes', async () => {
    const viajes = Array.from({ length: 40 }, (_, i) => ({
      rideId: `r${i}`, fecha: new Date(Date.UTC(2026, 11, 1 + (i % 29), 15)).toISOString(), estado: 'completed',
      pickup: 'Miami International Airport', dropoff: `Hotel ${i}, Miami Beach`, paymentMethod: i % 3 ? 'card' : 'cash',
      collectedVia: i % 3 ? null : 'cash', cobrado: 100, propina: i % 4 ? 0 : 10, paraElChofer: 85 + (i % 4 ? 0 : 10), paraUrbont: 15, impuesto: 6,
    }));
    const d = documentoEstadoDeCuenta({
      persona, desde: '2026-12-01T05:00:00.000Z', hasta: '2026-12-31T05:00:00.000Z', viajes,
      pagos: [{ id: 'x', amountCents: 250000, method: 'zelle', reference: 'ZL-1', paidAt: '2026-12-15T16:00:00Z' }], cobros: [],
    }, 'es', new Date('2026-12-30T15:00:00Z'));
    expect(d.numero[1]).toBe('1 dic 2026 – 30 dic 2026');
    expect(d.banda).toMatchObject({ importe: '$3,500.00', estado: '40 viajes' });
    expect((await guardar(d, 'estado')).getNumberOfPages()).toBeGreaterThan(1);
  });
});
