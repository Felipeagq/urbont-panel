import { describe, expect, it } from 'vitest';
import { lineasDelDinero, nombreDelArchivo, type DineroDelViaje } from './detalleDelViajePdf';

// El viaje cancelado de la captura: cobrado $118.61 y devuelto $88.96.
const cancelado: DineroDelViaje = {
  cobradoAlPasajero: 118.61, tarifaRecorrido: 78.61, bookingFee: 20, recargoAcceso: 20,
  repartoDelRecargo: 'comision', impuesto: 0, comisionValet: 0, propina: 0, cargoEspera: 0,
  cargoNoShow: 0, descuentoPromo: 0, reembolsado: 88.96, comisionUrbont: 34.65,
  gananciaChoferViaje: 83.96, gananciaChofer: 83.96, fuente: 'estimado', transferido: false, transferId: null,
};

describe('lineasDelDinero', () => {
  it('lleva las mismas líneas que el cajón del panel', () => {
    const l = lineasDelDinero(cancelado);
    expect(l.cobrado).toEqual(['Cobrado al pasajero', '$118.61']);
    expect(l.desglose).toEqual([
      ['Tarifa base', '$78.61'],
      ['Booking fee', '$20.00'],
      ['Recargo aeropuerto/puerto · entra en la comisión', '$20.00'],
    ]);
    expect(l.reparto).toEqual([['Urbont', '$34.65'], ['Chofer (estimado)', '$83.96']]);
    expect(l.otros).toEqual([['Devuelto al pasajero', '−$88.96']]);
    expect(l.transferencia).toBe('Sin transferir todavía');
  });

  it('muestra propina, valet, impuesto y la transferencia cuando los hay', () => {
    const l = lineasDelDinero({
      ...cancelado, reembolsado: 0, impuesto: 5.1, comisionValet: 4, propina: 10,
      gananciaChofer: 93.96, fuente: 'registrado', transferido: true, transferId: 'tr_123',
      bookingFee: null,
    });
    expect(l.desglose).toContainEqual(['Booking fee', 'Sin desglose disponible']);
    expect(l.desglose).toContainEqual(['Impuesto', '$5.10']);
    expect(l.reparto).toContainEqual(['Valet', '$4.00']);
    expect(l.reparto).toContainEqual(['Chofer (pagado)', '$83.96']);
    expect(l.otros).toEqual([
      ['Propina · 100% para el chofer', '+$10.00'],
      ['Total recibido por el chofer', '$93.96'],
    ]);
    expect(l.transferencia).toBe('Transferido al chofer · tr_123');
  });
});

describe('nombreDelArchivo', () => {
  it('usa el código URBONT del viaje', () => {
    expect(nombreDelArchivo('3f2a9c1e-0000-4000-8000-1234567890ab')).toMatch(/^urbont-viaje-[a-z0-9-]+\.pdf$/);
  });
});
