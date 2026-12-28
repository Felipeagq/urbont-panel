import { describe, expect, it } from 'vitest';
import {
  SENAL_PERDIDA_MS,
  UMBRAL_URGENTE_MIN,
  contarPorEstado,
  desdeCuando,
  duracion,
  estaEnCurso,
  faseConfig,
  mph,
  senalGps,
  textoDeHito,
  tramosDelRecorrido,
  cuandoEs,
  direccionesDeParadas,
  filtrarReservas,
  textoAeropuerto,
  textoCabina,
  textoSillas,
  type Reserva,
} from './reservas';

const AHORA = Date.parse('2026-11-12T12:00:00Z');
const enMin = (min: number) => new Date(AHORA + min * 60_000).toISOString();

describe('cuándo es la reserva', () => {
  it('dice cuánto falta, con la medida justa', () => {
    expect(cuandoEs(enMin(45), 'scheduled', AHORA).texto).toBe('en 45 min');
    expect(cuandoEs(enMin(90), 'scheduled', AHORA).texto).toBe('en 1 h 30 min');
    expect(cuandoEs(enMin(60 * 8), 'scheduled', AHORA).texto).toBe('en 8 h');
    expect(cuandoEs(enMin(60 * 27), 'scheduled', AHORA).texto).toBe('en 1 d 3 h');
    expect(cuandoEs(enMin(60 * 24 * 3), 'scheduled', AHORA).texto).toBe('en 3 d');
  });

  it('y cuánto hace, si ya pasó', () => {
    expect(cuandoEs(enMin(-40), 'completed', AHORA).texto).toBe('hace 40 min');
    expect(cuandoEs(enMin(-60 * 30), 'completed', AHORA).texto).toBe('hace 1 d 6 h');
  });

  it('en el instante exacto dice «ahora»', () => {
    expect(cuandoEs(enMin(0), 'scheduled', AHORA).texto).toBe('ahora');
  });

  it('sin fecha, lo dice: el servicio por hora puede no tenerla', () => {
    expect(cuandoEs(null, 'scheduled', AHORA)).toEqual({ texto: 'sin fecha', futuro: false, urgente: false });
    expect(cuandoEs('no es una fecha', 'scheduled', AHORA).texto).toBe('sin fecha');
  });

  it('distingue futuro de pasado', () => {
    expect(cuandoEs(enMin(30), 'scheduled', AHORA).futuro).toBe(true);
    expect(cuandoEs(enMin(-30), 'scheduled', AHORA).futuro).toBe(false);
  });

  describe('urgente', () => {
    it('lo es cuando falta poco y no ha terminado', () => {
      expect(cuandoEs(enMin(UMBRAL_URGENTE_MIN), 'scheduled', AHORA).urgente).toBe(true);
      expect(cuandoEs(enMin(UMBRAL_URGENTE_MIN + 1), 'scheduled', AHORA).urgente).toBe(false);
    });

    // La que más atención necesita: su hora pasó y nadie la ha completado ni
    // cancelado. Si «urgente» sólo mirara hacia delante, sería la que se pierde.
    it('Y LO ES MÁS AÚN SI YA SE PASÓ DE HORA SIN TERMINAR', () => {
      expect(cuandoEs(enMin(-45), 'scheduled', AHORA).urgente).toBe(true);
      expect(cuandoEs(enMin(-45), 'confirmed', AHORA).urgente).toBe(true);
    });

    it('no lo es si ya terminó o se canceló, por cerca que esté', () => {
      expect(cuandoEs(enMin(-45), 'completed', AHORA).urgente).toBe(false);
      expect(cuandoEs(enMin(20), 'cancelled', AHORA).urgente).toBe(false);
    });
  });
});

describe('las paradas y los datos del servicio', () => {
  it('las paradas pueden ser texto o un objeto con address', () => {
    expect(direccionesDeParadas(['A', { address: 'B' }, { address: '' }, 7])).toEqual(['A', 'B']);
    expect(direccionesDeParadas(null)).toEqual([]);
  });

  it('las sillas se cuentan, y cero no se enseña', () => {
    expect(textoSillas({ rear_facing: 1, booster: 2, forward_facing: 0 })).toBe('1 a contramarcha · 2 elevador');
    expect(textoSillas({ rear_facing: 0 })).toBeNull();
    expect(textoSillas(null)).toBeNull();
  });

  it('la cabina se traduce y lo desconocido se deja tal cual', () => {
    expect(textoCabina({ temp: 'Cool', music: 'Jazz', conversation: 'Quiet' })).toBe('Fría · Jazz · En silencio');
    expect(textoCabina({ temp: 'Tropical' })).toBe('Tropical');
    expect(textoCabina({})).toBeNull();
  });
});

function reserva(parcial: Partial<Reserva>): Reserva {
  return {
    id: '8e2d4a1b-0000-4000-8000-000000000001', status: 'scheduled', bookingType: 'scheduled',
    tipo: 'programada', scheduledAt: null, createdAt: null, acceptedAt: null, startedAt: null,
    completedAt: null, cancelledAt: null, cancelReason: null,
    pickupAddress: null, dropoffAddress: null, stops: [], distanceMiles: null, durationMinutes: null,
    vehicleType: null, passengers: null, luggage: null, childSeats: null, notes: null,
    guestName: null, ridePreferences: null, accessibility: null,
    passengerId: null, passengerName: null, passengerPhone: null, passengerEmail: null,
    driverId: null, driverName: null, driverPhone: null, driverEmail: null, hasDriver: false,
    dispatchedByValet: false, valetBookingRef: null, valetName: null, valetPhone: null, valetSurcharge: null,
    fare: null, tax: null, totalWithTax: null, tip: null, promoDiscount: null, totalPrice: null,
    cancellationFee: null, lockedFare: null, surgeMultiplier: null,
    paymentStatus: null, paymentMethod: null, paymentIntentId: null,
    hourlyHours: null, hourlyTerms: null, hourlyExtras: null, hourlyExtrasStatus: null,
    confirmation: 'sin_pedir', driverConfirmRequestedAt: null, driverConfirmedAt: null, unconfirmedAlarmAt: null,
    ...parcial,
  };
}

const LISTA: Reserva[] = [
  reserva({ id: '11111111-aaaa-4000-8000-000000000001', passengerName: 'Ana Pérez', pickupAddress: 'Aeropuerto MIA', status: 'scheduled' }),
  reserva({ id: '22222222-bbbb-4000-8000-000000000002', guestName: 'Mr. Smith', driverName: 'Carlos Ruiz', status: 'confirmed', tipo: 'por_hora' }),
  reserva({ id: '33333333-cccc-4000-8000-000000000003', valetBookingRef: 'VAL-9931', status: 'cancelled', dropoffAddress: 'Brickell Ave 1000' }),
];

describe('buscar y filtrar', () => {
  const todo = { busqueda: '', estado: 'all', tipo: 'all' };

  it('sin filtros devuelve todo', () => {
    expect(filtrarReservas(LISTA, todo)).toHaveLength(3);
  });

  it('por estado y por tipo', () => {
    expect(filtrarReservas(LISTA, { ...todo, estado: 'cancelled' })).toHaveLength(1);
    expect(filtrarReservas(LISTA, { ...todo, tipo: 'por_hora' }).map((r) => r.driverName)).toEqual(['Carlos Ruiz']);
  });

  // Quien llama por teléfono suele dar el nombre de quien viaja, que no siempre
  // es quien reservó.
  it('LA BÚSQUEDA ENCUENTRA AL HUÉSPED, AL CHOFER, AL VALET Y LAS DIRECCIONES', () => {
    expect(filtrarReservas(LISTA, { ...todo, busqueda: 'smith' })).toHaveLength(1);
    expect(filtrarReservas(LISTA, { ...todo, busqueda: 'carlos' })).toHaveLength(1);
    expect(filtrarReservas(LISTA, { ...todo, busqueda: 'VAL-9931' })).toHaveLength(1);
    expect(filtrarReservas(LISTA, { ...todo, busqueda: 'brickell' })).toHaveLength(1);
    expect(filtrarReservas(LISTA, { ...todo, busqueda: 'aeropuerto' })).toHaveLength(1);
  });

  it('el ID se encuentra tal como se ve en pantalla, con prefijo y guiones', () => {
    expect(filtrarReservas(LISTA, { ...todo, busqueda: '22222222' })).toHaveLength(1);
  });

  it('los filtros se combinan', () => {
    expect(filtrarReservas(LISTA, { busqueda: 'carlos', estado: 'cancelled', tipo: 'all' })).toHaveLength(0);
  });

  it('una búsqueda sin coincidencias no devuelve nada', () => {
    expect(filtrarReservas(LISTA, { ...todo, busqueda: 'zzzz' })).toHaveLength(0);
  });
});

describe('contar por estado', () => {
  it('cuenta cada estado y el total', () => {
    expect(contarPorEstado(LISTA)).toEqual({ all: 3, scheduled: 1, confirmed: 1, cancelled: 1 });
  });
});

describe('textoAeropuerto', () => {
  it('arma la línea con lo que dio el pasajero', () => {
    expect(textoAeropuerto({ role: 'pickup', direction: 'arrival', airline: { name: 'American Airlines' }, terminal: 'D', door: '6', gate: 'D12' }))
      .toBe('Llegada · American Airlines · Terminal D · Puerta 6 · Gate D12');
    expect(textoAeropuerto({ role: 'dropoff', direction: 'departure' })).toBe('Salida');
  });

  it('no repite el rótulo si el texto ya lo trae', () => {
    expect(textoAeropuerto({ direction: 'arrival', terminal: 'Concourse D', door: 'Level 1 — Door D6' }))
      .toBe('Llegada · Concourse D · Level 1 — Door D6');
  });

  it('añade cuántas personas y maletas, en singular y en plural', () => {
    expect(textoAeropuerto({ direction: 'arrival', terminal: 'D', passengers: 5, luggage: 3 }))
      .toBe('Llegada · Terminal D · 5 pasajeros · 3 maletas');
    expect(textoAeropuerto({ direction: 'departure', passengers: 1, luggage: 1 })).toBe('Salida · 1 pasajero · 1 maleta');
    expect(textoAeropuerto({ direction: 'arrival', passengers: 2, luggage: 0 })).toBe('Llegada · 2 pasajeros · 0 maletas');
  });

  it('un grupo que no vale se omite sin tirar el resto', () => {
    expect(textoAeropuerto({ direction: 'arrival', terminal: 'D', passengers: 0, luggage: -1 })).toBe('Llegada · Terminal D');
    expect(textoAeropuerto({ direction: 'arrival', passengers: '3', luggage: 2.5 })).toBe('Llegada');
  });

  it('sin datos o con datos que no valen, null', () => {
    for (const raw of [null, undefined, 'x', 42, [], {}, { direction: 'sideways' }]) {
      expect(textoAeropuerto(raw)).toBeNull();
    }
  });
});

describe('en curso', () => {
  it('va a la recogida, espera o lleva al pasajero', () => {
    for (const st of ['confirmed', 'driver_arrived', 'in_progress']) expect(estaEnCurso(st)).toBe(true);
    for (const st of ['scheduled', 'searching', 'completed', 'cancelled']) expect(estaEnCurso(st)).toBe(false);
    expect(faseConfig('driver_arrived').label).toBe('Esperando al pasajero');
    expect(faseConfig('completed').label).toBe('Completada');
  });

  // Una reserva que ya empezó no está vencida aunque haya pasado su hora.
  it('UNA RESERVA QUE YA ESTÁ OCURRIENDO NO SE MARCA VENCIDA', () => {
    expect(cuandoEs(enMin(-30), 'in_progress', AHORA).urgente).toBe(false);
    expect(cuandoEs(enMin(-30), 'driver_arrived', AHORA).urgente).toBe(false);
    // El chofer que sigue en camino pasada la hora sí es urgente: va tarde.
    expect(cuandoEs(enMin(-30), 'confirmed', AHORA).urgente).toBe(true);
  });

  it('dice la duración con la medida justa', () => {
    expect(duracion(45_000)).toBe('45 s');
    expect(duracion(12 * 60_000 + 30_000)).toBe('12 min');
    expect(duracion(65 * 60_000)).toBe('1 h 05 min');
    expect(duracion(-5)).toBe('0 s');
  });

  it('desde cuándo, según la fase', () => {
    const base = { startedAt: enMin(-20), acceptedAt: enMin(-50), waitStartedAt: enMin(-30) };
    expect(desdeCuando({ ...base, status: 'in_progress' }, AHORA)).toBe('20 min');
    expect(desdeCuando({ ...base, status: 'driver_arrived' }, AHORA)).toBe('30 min');
    expect(desdeCuando({ ...base, status: 'confirmed' }, AHORA)).toBe('50 min');
    expect(desdeCuando({ ...base, status: 'completed' }, AHORA)).toBeNull();
    expect(desdeCuando({ status: 'in_progress', startedAt: null, acceptedAt: null, waitStartedAt: null }, AHORA)).toBeNull();
  });

  it('la señal del GPS se da por perdida pasados 2 minutos', () => {
    const pos = (ms: number) => ({ lat: 1, lng: 1, heading: null, speed: null, updatedAt: new Date(AHORA - ms).toISOString() });
    expect(senalGps(pos(8_000), AHORA)).toEqual({ texto: 'GPS hace 8 s', perdida: false });
    expect(senalGps(pos(SENAL_PERDIDA_MS + 60_000), AHORA)).toEqual({ texto: 'Sin señal desde hace 3 min', perdida: true });
    expect(senalGps(null, AHORA).perdida).toBe(true);
  });

  it('la velocidad del GPS pasa de m/s a mph', () => {
    expect(mph(13.4)).toBe(30);
    expect(mph(0)).toBe(0);
    expect(mph(null)).toBeNull();
    expect(mph(-1)).toBeNull();
  });

  it('el recorrido se parte en tramos sin cortar la línea', () => {
    const p = (lat: number, status: string) => ({ lat, lng: -80, status, at: '' });
    const t = tramosDelRecorrido([p(1, 'confirmed'), p(2, 'confirmed'), p(3, 'driver_arrived'), p(4, 'in_progress'), p(5, 'in_progress'), p(NaN, 'in_progress')]);
    expect(t).toHaveLength(2);
    expect(t[0]).toEqual({ conPasajero: false, path: [1, 2, 3].map((lat) => ({ lat, lng: -80 })) });
    // El tramo con el pasajero arranca donde acabó el anterior.
    expect(t[1]).toEqual({ conPasajero: true, path: [3, 4, 5].map((lat) => ({ lat, lng: -80 })) });
    expect(tramosDelRecorrido([])).toEqual([]);
  });

  it('cada hito dice qué pasó y quién lo hizo', () => {
    expect(textoDeHito({ to: 'driver_arrived', by: 'driver' })).toBe('Chofer llegó a la recogida · chofer');
    expect(textoDeHito({ to: 'in_progress', by: null })).toBe('Pasajero a bordo');
    expect(textoDeHito({ to: 'raro', by: 'x' })).toBe('raro · x');
  });

  it('el filtro de tipo distingue los inmediatos', () => {
    const r = (id: string, tipo: Reserva['tipo']) => ({ id, status: 'in_progress', tipo }) as Reserva;
    const lista = [r('a', 'inmediato'), r('b', 'programada')];
    expect(filtrarReservas(lista, { busqueda: '', estado: 'all', tipo: 'inmediato' }).map((x) => x.id)).toEqual(['a']);
  });
});
