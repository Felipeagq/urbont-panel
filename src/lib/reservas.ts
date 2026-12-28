/**
 * Lo que el módulo «Reservas» sabe hacer con los datos, sin pantalla.
 *
 * Vive aparte de la página para poder probarlo: qué cuenta como «urgente», cómo
 * se dice «en 2 d 3 h», y cómo se busca. Son las tres cosas que, mal hechas, un
 * dispatcher no nota hasta que una reserva se le escapa.
 */

import { normalizarIdBusqueda, parseServerDate } from './utils';

export type EstadoDeConfirmacion = 'confirmada' | 'alarma' | 'pendiente' | 'sin_pedir';
export type TipoDeReserva = 'programada' | 'por_hora' | 'inmediato';

/** Lo que devuelve `GET /api/admin/reservations`, tal como lo arma el backend. */
export interface Reserva {
  id: string;
  status: string;
  bookingType: string | null;
  tipo: TipoDeReserva;
  scheduledAt: string | null;
  createdAt: string | null;
  acceptedAt: string | null;
  startedAt: string | null;
  completedAt: string | null;
  cancelledAt: string | null;
  cancelReason: string | null;

  pickupAddress: string | null;
  dropoffAddress: string | null;
  stops: unknown;
  pickupLat?: number | null;
  pickupLng?: number | null;
  dropoffLat?: number | null;
  dropoffLng?: number | null;
  distanceMiles: number | null;
  durationMinutes: number | null;

  vehicleType: string | null;
  passengers: number | null;
  luggage: number | null;
  childSeats: unknown;
  /** Llegada o salida, aerolínea, terminal y puerta que dio el pasajero. */
  airportDetails?: unknown;
  notes: string | null;
  guestName: string | null;
  ridePreferences: unknown;
  accessibility: boolean | null;

  passengerId: string | null;
  passengerName: string | null;
  passengerPhone: string | null;
  passengerEmail: string | null;

  driverId: string | null;
  driverName: string | null;
  driverPhone: string | null;
  driverEmail: string | null;
  hasDriver: boolean;
  /** Dónde va el carro. Solo con el viaje en marcha. */
  driverLocation?: PosicionDelChofer | null;

  dispatchedByValet: boolean;
  valetBookingRef: string | null;
  valetName: string | null;
  valetPhone: string | null;
  valetSurcharge: number | null;

  fare: number | null;
  tax: number | null;
  totalWithTax: number | null;
  tip: number | null;
  promoDiscount: number | null;
  totalPrice: number | null;
  cancellationFee: number | null;
  lockedFare: number | null;
  surgeMultiplier: number | null;
  waitStartedAt?: string | null;
  waitFee?: number | null;
  campaignDiscount?: number | null;
  paymentStatus: string | null;
  paymentMethod: string | null;
  paymentIntentId: string | null;

  hourlyHours: number | null;
  hourlyTerms: unknown;
  hourlyExtras: unknown;
  hourlyExtrasStatus: string | null;

  confirmation: EstadoDeConfirmacion;
  driverConfirmRequestedAt: string | null;
  driverConfirmedAt: string | null;
  unconfirmedAlarmAt: string | null;

  /** Solo en los viajes en marcha: lo calcula el backend en cada lectura. */
  enVivo?: EnVivo;
}

export interface PosicionDelChofer {
  lat: number;
  lng: number;
  heading: number | null;
  /** m/s, como la da el GPS del teléfono. */
  speed: number | null;
  updatedAt: string | null;
}

/** Cuánto va el viaje (`services/viajesEnCurso.ts` en el backend). */
export interface MontoEnCurso {
  tarifa: number;
  impuesto: number;
  descuento: number;
  minutosDeEspera: number;
  espera: number;
  extraPorHora: number;
  vaEn: number;
}

/** El contador del servicio por hora (`usoEnVivo` en el backend). */
export interface UsoPorHora {
  booked_hours: number | null;
  starts_at: string | null;
  ends_at: string | null;
  elapsed_minutes: number | null;
  remaining_minutes: number | null;
  overtime_minutes: number | null;
  overtime_charge: number | null;
  miles_used: number | null;
  included_miles: number | null;
  remaining_miles: number | null;
  extra_miles: number | null;
  extra_miles_charge: number | null;
  estimated_extras: number | null;
  gps_quality: 'good' | 'degraded' | null;
}

export interface EnVivo {
  monto: MontoEnCurso;
  porHora: UsoPorHora | null;
  calculadoEn: string;
}

/** Un cambio de estado del viaje (`ride_logs`). */
export interface Hito {
  from: string | null;
  to: string;
  by: string | null;
  lat: number | null;
  lng: number | null;
  at: string;
}

export interface PuntoDeRecorrido {
  lat: number;
  lng: number;
  status: string;
  at: string;
}

/** `GET /api/admin/reservations/:id/live`. */
export interface VistaEnVivo {
  reservation: Reserva;
  hitos: Hito[];
  recorrido: PuntoDeRecorrido[];
}

export const TIPO_LABEL: Record<TipoDeReserva, string> = {
  programada: 'Programada',
  por_hora: 'Por hora',
  inmediato: 'Inmediato',
};

/**
 * Los estados de un viaje. Incluye `scheduled` —el de la reserva que todavía no
 * salió— que el módulo de Viajes no traduce y dejaba como texto crudo.
 */
export const ESTADO_CONFIG: Record<string, { label: string; class: string }> = {
  scheduled:      { label: 'Programada',      class: 'bg-violet-50 text-violet-700 border-violet-200' },
  searching:      { label: 'Buscando',        class: 'bg-amber-50 text-amber-700 border-amber-200' },
  confirmed:      { label: 'Confirmada',      class: 'bg-sky-50 text-sky-700 border-sky-200' },
  driver_arrived: { label: 'Chofer llegó',    class: 'bg-sky-50 text-sky-700 border-sky-200' },
  in_progress:    { label: 'En curso',        class: 'bg-blue-50 text-blue-700 border-blue-200' },
  completed:      { label: 'Completada',      class: 'bg-emerald-50 text-emerald-700 border-emerald-200' },
  cancelled:      { label: 'Cancelada',       class: 'bg-red-50 text-red-700 border-red-200' },
};

export function estadoConfig(status: string) {
  return ESTADO_CONFIG[status] ?? { label: status, class: 'bg-gray-50 text-gray-600 border-gray-200' };
}

export const CONFIRMACION_CONFIG: Record<EstadoDeConfirmacion, { label: string; class: string }> = {
  confirmada: { label: 'Chofer confirmó',     class: 'bg-emerald-50 text-emerald-700 border-emerald-200' },
  alarma:     { label: 'Sin confirmar · alarma', class: 'bg-red-50 text-red-700 border-red-200' },
  pendiente:  { label: 'Esperando confirmación', class: 'bg-amber-50 text-amber-700 border-amber-200' },
  sin_pedir:  { label: 'Aún no se pide',      class: 'bg-gray-50 text-gray-500 border-gray-200' },
};

export const PAGO_CONFIG: Record<string, { label: string; class: string }> = {
  paid:      { label: 'Pagado',       class: 'bg-emerald-50 text-emerald-700 border-emerald-200' },
  pending:   { label: 'Pago pendiente', class: 'bg-amber-50 text-amber-700 border-amber-200' },
  refunded:  { label: 'Reembolsado',  class: 'bg-amber-50 text-amber-700 border-amber-200' },
  failed:    { label: 'Cobro falló',  class: 'bg-red-50 text-red-700 border-red-200' },
};

export const VEHICULO_LABEL: Record<string, string> = {
  businessClass: 'Standard (Sedan)',
  suv: 'Premier (SUV)',
  van: 'Executive Van',
  concierge: 'Concierge',
  valet: 'Valet',
};

/** Estados en los que la reserva ya no va a ocurrir o ya ocurrió. */
const TERMINADOS = new Set(['completed', 'cancelled']);

/**
 * Ya está ocurriendo: el chofer llegó o lleva al pasajero. Pasada la hora,
 * no es una reserva vencida.
 */
const OCURRIENDO = new Set(['driver_arrived', 'in_progress']);

/** Con menos de esto por delante, y sin terminar, una reserva se marca urgente. */
export const UMBRAL_URGENTE_MIN = 120;

export interface CuandoEs {
  /** «en 2 d 3 h», «hace 40 min», «sin fecha». */
  texto: string;
  /** Todavía no ha llegado su hora. */
  futuro: boolean;
  /** Falta poco, o ya pasó la hora, y no ha terminado ni se ha cancelado. */
  urgente: boolean;
}

/**
 * Cuánto falta para la reserva, o cuánto hace que debió empezar.
 *
 * `urgente` incluye las **vencidas**: una reserva cuya hora pasó y que sigue
 * sin completarse ni cancelarse es la que más atención necesita, y es la que se
 * perdería si «urgente» sólo mirara hacia delante.
 */
export function cuandoEs(
  scheduledAt: string | null | undefined,
  status: string,
  ahora: number = Date.now(),
): CuandoEs {
  if (!scheduledAt) return { texto: 'sin fecha', futuro: false, urgente: false };

  const t = parseServerDate(scheduledAt).getTime();
  if (Number.isNaN(t)) return { texto: 'sin fecha', futuro: false, urgente: false };

  const min = Math.round((t - ahora) / 60_000);
  const futuro = min > 0;
  const abs = Math.abs(min);

  const d = Math.floor(abs / 1440);
  const h = Math.floor((abs % 1440) / 60);
  const m = abs % 60;

  let medida: string;
  if (abs < 1) medida = 'ahora';
  else if (d > 0) medida = h > 0 ? `${d} d ${h} h` : `${d} d`;
  else if (h > 0) medida = m > 0 && h < 6 ? `${h} h ${m} min` : `${h} h`;
  else medida = `${m} min`;

  const texto = abs < 1 ? 'ahora' : futuro ? `en ${medida}` : `hace ${medida}`;
  const urgente = !TERMINADOS.has(status) && !OCURRIENDO.has(status) && min <= UMBRAL_URGENTE_MIN;

  return { texto, futuro, urgente };
}

export function direccionesDeParadas(stops: unknown): string[] {
  if (!Array.isArray(stops)) return [];
  return stops
    .map((s) => {
      if (typeof s === 'string') return s;
      if (s && typeof s === 'object' && 'address' in s) return String((s as { address?: unknown }).address || '');
      return '';
    })
    .filter(Boolean);
}

/** «Llegada · American Airlines · Terminal D · Puerta 6 · 3 pasajeros · 2 maletas», o `null` si no hay datos. */
export function textoAeropuerto(raw: unknown): string | null {
  if (!raw || typeof raw !== 'object' || Array.isArray(raw)) return null;
  const o = raw as Record<string, unknown>;
  if (o.direction !== 'arrival' && o.direction !== 'departure') return null;
  const texto = (v: unknown) => (typeof v === 'string' && v.trim() ? v.trim() : null);
  const con = (valor: string | null, yaLoTrae: RegExp, rotulo: string) =>
    valor ? (yaLoTrae.test(valor) ? valor : `${rotulo} ${valor}`) : null;
  const aerolinea = o.airline && typeof o.airline === 'object' ? texto((o.airline as { name?: unknown }).name) : null;
  return [
    o.direction === 'arrival' ? 'Llegada' : 'Salida',
    aerolinea,
    con(texto(o.terminal), /terminal|concourse|north|central|south/i, 'Terminal'),
    con(texto(o.door), /door|puerta/i, 'Puerta'),
    con(texto(o.gate), /gate|puerta/i, 'Gate'),
    cantidad(o.passengers, 1, 10, 'pasajero', 'pasajeros'),
    cantidad(o.luggage, 0, 10, 'maleta', 'maletas'),
  ].filter(Boolean).join(' · ');
}

/** «3 pasajeros» si es un entero en rango; `null` si no (cero maletas sí cuenta: «0 maletas»). */
function cantidad(v: unknown, min: number, max: number, uno: string, varios: string): string | null {
  if (typeof v !== 'number' || !Number.isInteger(v) || v < min || v > max) return null;
  return `${v} ${v === 1 ? uno : varios}`;
}

export function textoSillas(raw: unknown): string | null {
  if (!raw || typeof raw !== 'object') return null;
  const o = raw as Record<string, unknown>;
  const partes = [
    ['rear_facing', 'a contramarcha'],
    ['forward_facing', 'en el sentido de la marcha'],
    ['booster', 'elevador'],
  ].flatMap(([clave, etiqueta]) => {
    const n = Number(o[clave] ?? 0);
    return n > 0 ? [`${n} ${etiqueta}`] : [];
  });
  return partes.length ? partes.join(' · ') : null;
}

const CABINA: Record<string, string> = {
  Cool: 'Fría', Neutral: 'Neutra', Warm: 'Cálida',
  Jazz: 'Jazz', Classical: 'Clásica', Pop: 'Pop', Silence: 'Silencio',
  Chatty: 'Con conversación', Active: 'Activa', Minimal: 'Mínima', Quiet: 'En silencio', Silent: 'En silencio',
};

export function textoCabina(raw: unknown): string | null {
  if (!raw || typeof raw !== 'object') return null;
  const o = raw as Record<string, unknown>;
  const partes = [o.temp, o.music, o.conversation]
    .filter((v): v is string => typeof v === 'string' && v.length > 0)
    .map((v) => CABINA[v] ?? v);
  return partes.length ? partes.join(' · ') : null;
}

export interface Filtros {
  busqueda: string;
  estado: string;
  tipo: string;
}

/**
 * Filtra la lista, sin tocar el servidor.
 *
 * La búsqueda mira a todos los que aparecen en una reserva —pasajero, huésped,
 * chofer, valet— y las direcciones, porque quien llama por teléfono suele dar
 * el nombre de quien viaja, que no siempre es quien reservó. Con el ID a la
 * vista, buscar «URB-B50D-4430» vale igual que pegar el UUID entero.
 */
export function filtrarReservas(lista: Reserva[], f: Filtros): Reserva[] {
  const q = f.busqueda.trim().toLowerCase();
  const qId = normalizarIdBusqueda(f.busqueda);

  return lista.filter((r) => {
    if (f.estado !== 'all' && r.status !== f.estado) return false;
    if (f.tipo !== 'all' && r.tipo !== f.tipo) return false;
    if (!q) return true;

    if (qId.length >= 3 && normalizarIdBusqueda(r.id).startsWith(qId)) return true;

    return [
      r.passengerName, r.guestName, r.driverName, r.valetName, r.valetBookingRef,
      r.passengerPhone, r.driverPhone, r.pickupAddress, r.dropoffAddress,
    ].some((campo) => campo?.toLowerCase().includes(q));
  });
}

/** Cuántas reservas hay en cada estado, más el total bajo `all`. */
export function contarPorEstado(lista: Reserva[]): Record<string, number> {
  const cuentas: Record<string, number> = { all: lista.length };
  for (const r of lista) cuentas[r.status] = (cuentas[r.status] || 0) + 1;
  return cuentas;
}


// ── En curso ─────────────────────────────────────────────────────────────────

/** Lo que está en marcha: va a la recogida, espera o lleva al pasajero. */
export const ESTADOS_EN_CURSO = ['confirmed', 'driver_arrived', 'in_progress'] as const;

export function estaEnCurso(status: string): boolean {
  return (ESTADOS_EN_CURSO as readonly string[]).includes(status);
}

/** Cada estado en marcha, dicho como lo diría quien despacha. */
export const FASE_CONFIG: Record<string, { label: string; class: string }> = {
  confirmed:      { label: 'En camino a recoger',   class: 'bg-sky-50 text-sky-700 border-sky-200' },
  driver_arrived: { label: 'Esperando al pasajero', class: 'bg-amber-50 text-amber-700 border-amber-200' },
  in_progress:    { label: 'En viaje',              class: 'bg-blue-50 text-blue-700 border-blue-200' },
};

export function faseConfig(status: string) {
  return FASE_CONFIG[status] ?? estadoConfig(status);
}

/** «45 s», «12 min», «1 h 05 min». */
export function duracion(ms: number): string {
  const s = Math.max(0, Math.floor(ms / 1000));
  if (s < 60) return `${s} s`;
  const min = Math.floor(s / 60);
  if (min < 60) return `${min} min`;
  const h = Math.floor(min / 60);
  return `${h} h ${String(min % 60).padStart(2, '0')} min`;
}

/**
 * Desde cuándo está en la fase en la que está: en viaje desde que subió el
 * pasajero, esperando desde que llegó el chofer, en camino desde que aceptó.
 */
export function desdeCuando(r: Pick<Reserva, 'status' | 'startedAt' | 'acceptedAt' | 'waitStartedAt'>, ahora = Date.now()): string | null {
  const desde = r.status === 'in_progress' ? r.startedAt
    : r.status === 'driver_arrived' ? r.waitStartedAt
      : r.status === 'confirmed' ? r.acceptedAt : null;
  if (!desde) return null;
  const t = parseServerDate(desde).getTime();
  return Number.isNaN(t) ? null : duracion(ahora - t);
}

/** Pasado esto sin un punto nuevo, se da la señal del GPS por perdida. */
export const SENAL_PERDIDA_MS = 2 * 60_000;

export interface Senal {
  texto: string;
  perdida: boolean;
}

/** Cuánto hace del último punto GPS del chofer. */
export function senalGps(pos: PosicionDelChofer | null | undefined, ahora = Date.now()): Senal {
  if (!pos?.updatedAt) return { texto: 'Sin GPS', perdida: true };
  const t = parseServerDate(pos.updatedAt).getTime();
  if (Number.isNaN(t)) return { texto: 'Sin GPS', perdida: true };
  const hace = ahora - t;
  const perdida = hace > SENAL_PERDIDA_MS;
  return { texto: `${perdida ? 'Sin señal desde hace' : 'GPS hace'} ${duracion(hace)}`, perdida };
}

/** La velocidad del GPS (m/s) en mph, o null si no hay o es basura. */
export function mph(speed: number | null | undefined): number | null {
  if (typeof speed !== 'number' || !Number.isFinite(speed) || speed < 0) return null;
  return Math.round(speed * 2.23694);
}

export interface Tramo {
  /** Hacia la recogida, o con el pasajero a bordo. */
  conPasajero: boolean;
  path: { lat: number; lng: number }[];
}

/**
 * El recorrido partido en tramos para pintarlo de dos colores: hacia la
 * recogida y con el pasajero. Cada tramo empieza donde acabó el anterior, para
 * que la línea no se corte.
 */
export function tramosDelRecorrido(puntos: PuntoDeRecorrido[]): Tramo[] {
  const tramos: Tramo[] = [];
  for (const p of puntos) {
    if (!Number.isFinite(p.lat) || !Number.isFinite(p.lng)) continue;
    const conPasajero = p.status === 'in_progress';
    const ultimo = tramos[tramos.length - 1];
    const punto = { lat: p.lat, lng: p.lng };
    if (ultimo && ultimo.conPasajero === conPasajero) ultimo.path.push(punto);
    else tramos.push({ conPasajero, path: ultimo ? [ultimo.path[ultimo.path.length - 1], punto] : [punto] });
  }
  return tramos;
}

const HITO_LABEL: Record<string, string> = {
  scheduled: 'Reserva aceptada',
  searching: 'Buscando chofer',
  confirmed: 'Chofer en camino',
  driver_arrived: 'Chofer llegó a la recogida',
  in_progress: 'Pasajero a bordo',
  completed: 'Viaje completado',
  cancelled: 'Viaje cancelado',
};

const QUIEN_LABEL: Record<string, string> = {
  driver: 'chofer', passenger: 'pasajero', admin: 'panel', system: 'sistema', valet: 'valet',
};

/** «Chofer en camino · chofer». */
export function textoDeHito(h: Pick<Hito, 'to' | 'by'>): string {
  const que = HITO_LABEL[h.to] ?? estadoConfig(h.to).label;
  const quien = h.by ? QUIEN_LABEL[h.by] ?? h.by : null;
  return quien ? `${que} · ${quien}` : que;
}
