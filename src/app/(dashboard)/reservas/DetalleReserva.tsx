'use client';

/**
 * Todo lo que se sabe de una reserva —o de un viaje inmediato, desde «En
 * curso»—, en un panel lateral.
 *
 * La lista ya trae cada dato de la fila. Al abrirlo se pide además la vista en
 * vivo (`/reservations/:id/live`): los cambios de estado y el recorrido
 * guardado. Mientras el viaje está en marcha se relee cada 15 s, y todo el
 * panel —estado, chofer, dinero— se pinta con lo último que llegó.
 *
 * Las secciones siguen el orden en que se pregunta por un viaje: qué está
 * pasando ahora, cuándo, quién, dónde, con qué, cuánto, cómo se pagó y qué ha
 * pasado.
 */

import { useCallback, useEffect, useState, type ReactNode } from 'react';
import { AlertTriangle, Car, CalendarClock, Copy, Mail, Phone, Radio, X } from 'lucide-react';
import { toast } from 'sonner';
import { adminFetch } from '@/lib/api';
import { formatCurrency, formatDate, formatUrbontId } from '@/lib/utils';
import {
  CONFIRMACION_CONFIG,
  PAGO_CONFIG,
  TIPO_LABEL,
  VEHICULO_LABEL,
  cuandoEs,
  desdeCuando,
  direccionesDeParadas,
  estaEnCurso,
  estadoConfig,
  faseConfig,
  mph,
  senalGps,
  textoAeropuerto,
  textoCabina,
  textoDeHito,
  textoSillas,
  type Reserva,
  type VistaEnVivo,
} from '@/lib/reservas';
import MapaEnVivo from './MapaEnVivo';

/** Cada cuánto se relee el viaje abierto mientras está en marcha. */
const RELECTURA_MS = 15_000;

function Seccion({ titulo, children }: { titulo: string; children: ReactNode }) {
  return (
    <section className="border-t border-gray-100 pt-4 first:border-t-0 first:pt-0">
      <p className="text-[11px] font-semibold uppercase tracking-wider text-gray-400 mb-3">{titulo}</p>
      <div className="space-y-2">{children}</div>
    </section>
  );
}

function Fila({ etiqueta, valor }: { etiqueta: string; valor: ReactNode }) {
  return (
    <div className="flex items-start justify-between gap-4 text-sm">
      <span className="text-gray-400 shrink-0">{etiqueta}</span>
      <span className="text-gray-800 text-right break-words min-w-0">{valor}</span>
    </div>
  );
}

function Contacto({ telefono, correo }: { telefono?: string | null; correo?: string | null }) {
  if (!telefono && !correo) return null;
  return (
    <div className="flex flex-wrap items-center gap-x-3 gap-y-0.5 text-xs text-gray-500 mt-0.5">
      {telefono && (
        <span className="flex items-center gap-1"><Phone className="w-3 h-3 text-gray-300" />{telefono}</span>
      )}
      {correo && (
        <span className="flex items-center gap-1"><Mail className="w-3 h-3 text-gray-300" />{correo}</span>
      )}
    </div>
  );
}

/** Un objeto JSON suelto (condiciones de la tarifa por hora, extras) como filas. */
function DatosSueltos({ datos }: { datos: unknown }) {
  if (!datos || typeof datos !== 'object') return null;
  const entradas = Object.entries(datos as Record<string, unknown>).filter(([, v]) => v !== null && v !== undefined && v !== '');
  if (!entradas.length) return null;
  return (
    <>
      {entradas.map(([k, v]) => (
        <Fila
          key={k}
          etiqueta={k.replace(/_/g, ' ')}
          valor={typeof v === 'object' ? <code className="text-[11px]">{JSON.stringify(v)}</code> : String(v)}
        />
      ))}
    </>
  );
}

const dinero = (n: number | null | undefined) => (n === null || n === undefined ? '—' : formatCurrency(n));

/** «45 min», «2 h 05 min». */
function duracionMin(min: number) {
  const m = Math.max(0, Math.round(min));
  return m < 60 ? `${m} min` : `${Math.floor(m / 60)} h ${String(m % 60).padStart(2, '0')} min`;
}

/**
 * La vista en vivo del viaje: se pide al abrir y, con el viaje en marcha, cada
 * 15 s mientras la pestaña está a la vista.
 */
function useVistaEnVivo(inicial: Reserva) {
  const [vivo, setVivo] = useState<VistaEnVivo | null>(null);
  const [error, setError] = useState(false);
  const status = vivo?.reservation.status ?? inicial.status;
  const pedir = inicial.hasDriver || estaEnCurso(inicial.status);

  const leer = useCallback(() => {
    adminFetch(`/reservations/${inicial.id}/live`)
      .then((v: VistaEnVivo) => { setVivo(v); setError(false); })
      .catch(() => setError(true));
  }, [inicial.id]);

  useEffect(() => { if (pedir) leer(); }, [pedir, leer]);

  useEffect(() => {
    if (!estaEnCurso(status)) return;
    const id = setInterval(() => { if (document.visibilityState === 'visible') leer(); }, RELECTURA_MS);
    const alVolver = () => { if (document.visibilityState === 'visible') leer(); };
    document.addEventListener('visibilitychange', alVolver);
    return () => { clearInterval(id); document.removeEventListener('visibilitychange', alVolver); };
  }, [status, leer]);

  return { vivo, error };
}

/** Un reloj que avanza cada 5 s, para la edad del GPS y el «desde hace». */
function useAhora(activo: boolean) {
  const [ahora, setAhora] = useState(() => Date.now());
  useEffect(() => {
    if (!activo) return;
    const id = setInterval(() => setAhora(Date.now()), 5_000);
    return () => clearInterval(id);
  }, [activo]);
  return ahora;
}

export default function DetalleReserva({ reserva: inicial, onClose }: { reserva: Reserva; onClose: () => void }) {
  const { vivo, error: errorVivo } = useVistaEnVivo(inicial);
  const r = vivo?.reservation ?? inicial;
  const enCurso = estaEnCurso(r.status);
  const ahora = useAhora(enCurso);
  const [encuadre, setEncuadre] = useState(0);
  const recorrido = vivo?.recorrido ?? [];
  const hitos = vivo?.hitos ?? [];
  const inmediato = r.tipo === 'inmediato';
  const fase = faseConfig(r.status);
  const desde = desdeCuando(r, ahora);
  const senal = senalGps(r.driverLocation, ahora);
  const velocidad = mph(r.driverLocation?.speed);
  const monto = r.enVivo?.monto;
  const usoHora = r.enVivo?.porHora;

  const st = estadoConfig(r.status);
  const cuando = cuandoEs(r.scheduledAt, r.status);
  const confirmacion = CONFIRMACION_CONFIG[r.confirmation];
  const pago = r.paymentStatus ? PAGO_CONFIG[r.paymentStatus] : null;
  const paradas = direccionesDeParadas(r.stops);
  const sillas = textoSillas(r.childSeats);
  const aeropuerto = textoAeropuerto(r.airportDetails);
  const cabina = textoCabina(r.ridePreferences);

  const copiar = (texto: string) => {
    navigator.clipboard.writeText(texto).then(
      () => toast.success('Copiado'),
      () => toast.error('No se pudo copiar'),
    );
  };

  return (
    <>
      <div className="fixed inset-0 bg-black/20 z-40 backdrop-blur-[1px]" onClick={onClose} />
      <div className="fixed right-0 top-0 h-full w-[520px] max-w-full bg-white z-50 shadow-2xl flex flex-col overflow-hidden">
        <div className="flex items-center justify-between p-5 border-b border-gray-100 shrink-0">
          <div className="flex items-center gap-3 min-w-0">
            <div className="w-11 h-11 rounded-2xl flex items-center justify-center shrink-0 bg-(--brand-pale)">
              {enCurso ? <Radio className="w-5 h-5 text-(--brand)" /> : <CalendarClock className="w-5 h-5 text-(--brand)" />}
            </div>
            <div className="min-w-0">
              <div className="flex items-center gap-2 flex-wrap">
                <h2 className="text-base font-bold text-gray-900 leading-tight">{inmediato ? 'Viaje' : 'Reserva'}</h2>
                <span className={`badge-sm ${st.class}`}>{st.label}</span>
                <span className="badge-sm bg-gray-50 text-gray-600 border-gray-200">{TIPO_LABEL[r.tipo]}</span>
              </div>
              <p className="text-xs text-gray-400 mt-0.5 font-mono">{formatUrbontId(r.id)}</p>
            </div>
          </div>
          <button onClick={onClose} className="p-1.5 rounded-lg text-gray-400 hover:text-gray-600 hover:bg-gray-100 transition-colors">
            <X className="w-5 h-5" />
          </button>
        </div>

        <div className="flex-1 overflow-y-auto px-5 py-5 space-y-5">
          {r.status === 'cancelled' && (
            <div className="bg-red-50 border border-red-100 rounded-xl p-3 text-sm text-red-700">
              <span className="font-medium">Cancelada</span>
              {r.cancelReason ? `: ${String(r.cancelReason).replace(/_/g, ' ')}` : ''}
              {r.cancellationFee ? ` · cargo de ${dinero(r.cancellationFee)}` : ''}
            </div>
          )}
          {r.confirmation === 'alarma' && r.status !== 'cancelled' && r.status !== 'completed' && (
            <div className="bg-red-50 border border-red-100 rounded-xl p-3 text-sm text-red-700 flex items-start gap-2">
              <AlertTriangle className="w-4 h-4 mt-0.5 shrink-0" />
              <span>El chofer no confirmó a tiempo: se abrió una alarma y la reserva se ofreció a otros.</span>
            </div>
          )}

          {enCurso && (
            <Seccion titulo="En vivo">
              <div className="flex items-center justify-between gap-2 flex-wrap">
                <div className="flex items-center gap-2">
                  <span className={`badge-sm ${fase.class}`}>{fase.label}</span>
                  {desde && <span className="text-xs text-gray-500">desde hace {desde}</span>}
                </div>
                <span className={`text-xs flex items-center gap-1 ${senal.perdida ? 'text-red-600 font-medium' : 'text-gray-500'}`}>
                  <span className={`w-1.5 h-1.5 rounded-full ${senal.perdida ? 'bg-red-500' : 'bg-emerald-500 animate-pulse'}`} />
                  {senal.texto}{!senal.perdida && velocidad !== null ? ` · ${velocidad} mph` : ''}
                </span>
              </div>
              <MapaEnVivo
                reserva={r}
                recorrido={recorrido}
                ahora={ahora}
                version={encuadre}
                onEncuadrar={() => setEncuadre((v) => v + 1)}
              />
              {errorVivo && (
                <p className="text-[11px] text-amber-700">No se pudo releer el viaje; se muestra lo último que llegó.</p>
              )}

              {monto && (
                <div className="rounded-lg bg-gray-50 border border-gray-100 p-3 space-y-1.5">
                  <Fila etiqueta="Tarifa reservada" valor={dinero(monto.tarifa)} />
                  {monto.descuento > 0 && <Fila etiqueta="Descuento de campaña" valor={`−${dinero(monto.descuento)}`} />}
                  {(monto.espera > 0 || r.status === 'driver_arrived') && (
                    <Fila
                      etiqueta={r.status === 'driver_arrived' ? 'Espera (corriendo)' : 'Espera'}
                      valor={`${dinero(monto.espera)}${monto.minutosDeEspera ? ` · ${monto.minutosDeEspera} min` : ''}`}
                    />
                  )}
                  {monto.extraPorHora > 0 && <Fila etiqueta="Extra por hora (medido)" valor={dinero(monto.extraPorHora)} />}
                  <Fila etiqueta="Impuesto" valor={dinero(monto.impuesto)} />
                  <Fila etiqueta="Va en" valor={<strong className="text-base">{dinero(monto.vaEn)}</strong>} />
                  <p className="text-[10px] text-gray-400 pt-0.5">
                    Estimado al momento, sin propina. La cifra final se calcula al terminar el viaje.
                  </p>
                </div>
              )}

              {usoHora && (
                <div className="rounded-lg bg-gray-50 border border-gray-100 p-3 space-y-1.5">
                  <p className="text-[11px] font-medium text-gray-500">Uso del bloque por hora</p>
                  {usoHora.elapsed_minutes !== null && <Fila etiqueta="Transcurrido" valor={duracionMin(usoHora.elapsed_minutes)} />}
                  {usoHora.remaining_minutes !== null && <Fila etiqueta="Queda" valor={duracionMin(usoHora.remaining_minutes)} />}
                  {!!usoHora.overtime_minutes && (
                    <Fila etiqueta="Tiempo extra" valor={`${duracionMin(usoHora.overtime_minutes)} · ${dinero(usoHora.overtime_charge)}`} />
                  )}
                  {usoHora.miles_used !== null && (
                    <Fila etiqueta="Millas" valor={`${usoHora.miles_used} de ${usoHora.included_miles ?? '—'} incluidas`} />
                  )}
                  {!!usoHora.extra_miles && (
                    <Fila etiqueta="Millas extra" valor={`${usoHora.extra_miles} · ${dinero(usoHora.extra_miles_charge)}`} />
                  )}
                  {usoHora.gps_quality === 'degraded' && (
                    <p className="text-[11px] text-amber-700">El GPS del servicio tuvo cortes: las millas pueden quedarse cortas.</p>
                  )}
                </div>
              )}
            </Seccion>
          )}

          {!enCurso && recorrido.length > 0 && (
            <Seccion titulo="Recorrido">
              <MapaEnVivo
                reserva={r}
                recorrido={recorrido}
                ahora={ahora}
                version={encuadre}
                onEncuadrar={() => setEncuadre((v) => v + 1)}
              />
            </Seccion>
          )}

          <Seccion titulo="Cuándo">
            {inmediato ? (
              <Fila etiqueta="Pedido" valor={formatDate(r.createdAt)} />
            ) : (
              <>
                <Fila etiqueta="Hora en Miami" valor={r.scheduledAt ? formatDate(r.scheduledAt) : 'Sin fecha'} />
                {!enCurso && (
                  <Fila
                    etiqueta="Falta"
                    valor={
                      <span className={cuando.urgente ? 'text-red-600 font-medium' : ''}>
                        {cuando.texto}{cuando.urgente && !cuando.futuro ? ' · vencida' : ''}
                      </span>
                    }
                  />
                )}
                <Fila etiqueta="Reservada" valor={formatDate(r.createdAt)} />
              </>
            )}
          </Seccion>

          <Seccion titulo="Quién">
            <div>
              <p className="text-sm font-medium text-gray-800">{r.passengerName || 'Pasajero sin nombre'}</p>
              <p className="text-[11px] text-gray-400">Pasajero que reserva</p>
              <Contacto telefono={r.passengerPhone} correo={r.passengerEmail} />
            </div>
            {r.guestName && (
              <div>
                <p className="text-sm font-medium text-gray-800">{r.guestName}</p>
                <p className="text-[11px] text-gray-400">Huésped que viaja</p>
              </div>
            )}
            <div>
              <p className="text-sm font-medium text-gray-800 flex items-center gap-1.5">
                <Car className="w-3.5 h-3.5 text-gray-400" />
                {r.driverName || (r.hasDriver ? 'Chofer sin nombre' : 'Sin chofer asignado')}
              </p>
              <p className="text-[11px] text-gray-400">Chofer</p>
              <Contacto telefono={r.driverPhone} correo={r.driverEmail} />
            </div>
            {(r.dispatchedByValet || r.valetName || r.valetBookingRef) && (
              <div>
                <p className="text-sm font-medium text-gray-800">{r.valetName || 'Valet'}</p>
                <p className="text-[11px] text-gray-400">
                  Valet que la creó{r.valetBookingRef ? ` · ref. ${r.valetBookingRef}` : ''}
                </p>
                <Contacto telefono={r.valetPhone} />
              </div>
            )}
          </Seccion>

          <Seccion titulo="Ruta">
            <div className="space-y-1">
              <div className="flex items-start gap-1.5 text-xs">
                <div className="w-2 h-2 rounded-full bg-emerald-500 shrink-0 mt-0.5" />
                <span className="text-gray-600 leading-relaxed">{r.pickupAddress || '—'}</span>
              </div>
              {paradas.map((parada, i) => (
                <div key={`${parada}-${i}`}>
                  <div className="ml-2 w-px h-3 bg-gray-200" />
                  <div className="flex items-start gap-1.5 text-xs">
                    <div className="w-2 h-2 rounded-full bg-amber-400 shrink-0 mt-0.5" />
                    <span className="text-gray-600 leading-relaxed">{parada}</span>
                  </div>
                </div>
              ))}
              <div className="ml-2 w-px h-3 bg-gray-200" />
              <div className="flex items-start gap-1.5 text-xs">
                <div className="w-2 h-2 rounded-full bg-red-400 shrink-0 mt-0.5" />
                <span className="text-gray-600 leading-relaxed">{r.dropoffAddress || '—'}</span>
              </div>
            </div>
            {r.distanceMiles !== null && <Fila etiqueta="Distancia" valor={`${r.distanceMiles.toFixed(1)} mi`} />}
            {r.durationMinutes !== null && <Fila etiqueta="Duración estimada" valor={`${r.durationMinutes} min`} />}
          </Seccion>

          <Seccion titulo="Servicio">
            <Fila etiqueta="Vehículo" valor={r.vehicleType ? (VEHICULO_LABEL[r.vehicleType] ?? r.vehicleType) : '—'} />
            {r.passengers !== null && <Fila etiqueta="Pasajeros" valor={r.passengers} />}
            {r.luggage !== null && <Fila etiqueta="Equipaje" valor={r.luggage} />}
            {sillas && <Fila etiqueta="Sillas infantiles" valor={sillas} />}
            {aeropuerto && <Fila etiqueta="Aeropuerto" valor={aeropuerto} />}
            {r.accessibility && <Fila etiqueta="Accesibilidad" valor="Requiere vehículo accesible" />}
            {cabina && <Fila etiqueta="Cabina" valor={cabina} />}
            {r.notes && <Fila etiqueta="Notas" valor={r.notes} />}
          </Seccion>

          {r.tipo === 'por_hora' && (
            <Seccion titulo="Servicio por hora">
              <Fila etiqueta="Horas contratadas" valor={r.hourlyHours ?? '—'} />
              {r.hourlyExtrasStatus && <Fila etiqueta="Cobro del extra" valor={r.hourlyExtrasStatus} />}
              <DatosSueltos datos={r.hourlyTerms} />
              {!!r.hourlyExtras && <p className="text-[11px] font-medium text-gray-400 pt-1">Extras al terminar</p>}
              <DatosSueltos datos={r.hourlyExtras} />
            </Seccion>
          )}

          {!inmediato && <Seccion titulo="Confirmación del chofer">
            <div className="flex items-center gap-2">
              <span className={`badge-sm ${confirmacion.class}`}>{confirmacion.label}</span>
            </div>
            {r.driverConfirmRequestedAt && <Fila etiqueta="Se le pidió" valor={formatDate(r.driverConfirmRequestedAt)} />}
            {r.driverConfirmedAt && <Fila etiqueta="Confirmó" valor={formatDate(r.driverConfirmedAt)} />}
            {r.unconfirmedAlarmAt && <Fila etiqueta="Saltó la alarma" valor={formatDate(r.unconfirmedAlarmAt)} />}
          </Seccion>}

          <Seccion titulo="Dinero">
            <Fila etiqueta="Tarifa" valor={dinero(r.fare)} />
            {r.tax !== null && <Fila etiqueta="Impuesto" valor={dinero(r.tax)} />}
            {r.totalWithTax !== null && <Fila etiqueta="Total con impuesto" valor={dinero(r.totalWithTax)} />}
            {!!r.valetSurcharge && <Fila etiqueta="Recargo del valet" valor={dinero(r.valetSurcharge)} />}
            {!!r.promoDiscount && <Fila etiqueta="Descuento promo" valor={`−${dinero(r.promoDiscount)}`} />}
            {!!r.campaignDiscount && <Fila etiqueta="Descuento de campaña" valor={`−${dinero(r.campaignDiscount)}`} />}
            {!!r.waitFee && <Fila etiqueta="Espera cobrada" valor={dinero(r.waitFee)} />}
            {!!r.tip && <Fila etiqueta="Propina" valor={dinero(r.tip)} />}
            {r.lockedFare !== null && <Fila etiqueta="Tarifa fijada al reservar" valor={dinero(r.lockedFare)} />}
            {!!r.surgeMultiplier && r.surgeMultiplier !== 1 && <Fila etiqueta="Recargo por demanda" valor={`×${r.surgeMultiplier}`} />}
            {!!r.cancellationFee && <Fila etiqueta="Cargo por cancelar" valor={dinero(r.cancellationFee)} />}
            {r.totalPrice !== null && <Fila etiqueta="Total del viaje" valor={<strong>{dinero(r.totalPrice)}</strong>} />}
          </Seccion>

          <Seccion titulo="Pago">
            <div className="flex items-center gap-2 flex-wrap">
              {pago
                ? <span className={`badge-sm ${pago.class}`}>{pago.label}</span>
                : <span className="text-sm text-gray-400">{r.paymentStatus ?? 'Sin estado de pago'}</span>}
            </div>
            {r.paymentMethod && <Fila etiqueta="Método" valor={r.paymentMethod} />}
            {r.paymentIntentId && <Fila etiqueta="Cobro en el procesador" valor={<code className="text-[11px]">{r.paymentIntentId}</code>} />}
          </Seccion>

          <Seccion titulo="Cronología">
            <Fila etiqueta="Creada" valor={formatDate(r.createdAt)} />
            {r.acceptedAt && <Fila etiqueta="Aceptada por el chofer" valor={formatDate(r.acceptedAt)} />}
            {r.waitStartedAt && <Fila etiqueta="Chofer llegó" valor={formatDate(r.waitStartedAt)} />}
            {r.startedAt && <Fila etiqueta="Iniciada" valor={formatDate(r.startedAt)} />}
            {r.completedAt && <Fila etiqueta="Completada" valor={formatDate(r.completedAt)} />}
            {r.cancelledAt && <Fila etiqueta="Cancelada" valor={formatDate(r.cancelledAt)} />}
          </Seccion>

          {hitos.length > 0 && (
            <Seccion titulo="Cambios de estado">
              <ol className="space-y-1.5">
                {hitos.map((h, i) => (
                  <li key={`${h.at}-${i}`} className="flex items-start justify-between gap-3 text-xs">
                    <span className="text-gray-700">{textoDeHito(h)}</span>
                    <span className="text-gray-400 shrink-0">{formatDate(h.at)}</span>
                  </li>
                ))}
              </ol>
            </Seccion>
          )}

          <Seccion titulo="Identificadores">
            <div className="flex items-center justify-between gap-3 text-xs">
              <code className="text-gray-500 break-all">{r.id}</code>
              <button onClick={() => copiar(r.id)} className="btn-outline text-[11px] px-2 py-1 flex items-center gap-1 shrink-0">
                <Copy className="w-3 h-3" /> Copiar
              </button>
            </div>
            <p className="text-[11px] text-gray-400">
              Búscala en Viajes con <span className="font-mono">{formatUrbontId(r.id)}</span> para ver el reparto del dinero.
            </p>
          </Seccion>
        </div>
      </div>
    </>
  );
}
