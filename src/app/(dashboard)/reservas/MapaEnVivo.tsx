'use client';

/**
 * El mapa de un viaje: recogida, paradas, destino, dónde va el carro y el
 * recorrido que ha hecho (hacia la recogida en gris, con el pasajero en azul).
 *
 * Se encuadra solo la primera vez que hay algo que enseñar. Después no se mueve
 * en cada relectura —quien mira el mapa puede estar haciendo zoom—; para volver
 * a verlo entero está el botón «Encuadrar».
 */

import { useEffect, useMemo, useRef } from 'react';
import { APIProvider, AdvancedMarker, Map, useMap } from '@vis.gl/react-google-maps';
import { Crosshair } from 'lucide-react';
import { Skeleton } from '@/components/ui/skeleton';
import { GooglePolyline } from '@/components/GooglePolyline';
import { useGoogleMapsConfig } from '@/lib/useGoogleMapsConfig';
import { senalGps, tramosDelRecorrido, type PuntoDeRecorrido, type Reserva } from '@/lib/reservas';

type LatLng = { lat: number; lng: number };

const valido = (lat: unknown, lng: unknown): boolean =>
  typeof lat === 'number' && typeof lng === 'number' && Number.isFinite(lat) && Number.isFinite(lng) && !(lat === 0 && lng === 0);

function coordenadasDeParadas(stops: unknown): LatLng[] {
  if (!Array.isArray(stops)) return [];
  return stops.flatMap((s) => {
    const o = s as { lat?: unknown; lng?: unknown } | null;
    const lat = Number(o?.lat);
    const lng = Number(o?.lng);
    return o && valido(lat, lng) ? [{ lat, lng }] : [];
  });
}

function Punto({ color, texto }: { color: string; texto: string }) {
  return (
    <div className="flex flex-col items-center">
      <div className="text-[10px] font-medium px-1.5 py-0.5 rounded bg-white/95 shadow whitespace-nowrap text-gray-700 mb-0.5">{texto}</div>
      <div className="w-3.5 h-3.5 rounded-full border-2 border-white shadow" style={{ background: color }} />
    </div>
  );
}

function Carro({ heading, perdida }: { heading: number | null; perdida: boolean }) {
  return (
    <div
      className={`w-8 h-8 rounded-full flex items-center justify-center shadow-lg border-2 border-white ${perdida ? 'bg-gray-400' : 'bg-gray-900'}`}
      title={perdida ? 'Sin señal reciente' : 'Chofer'}
    >
      <svg viewBox="0 0 24 24" className="w-4 h-4" style={{ transform: `rotate(${heading ?? 0}deg)` }}>
        <path d="M12 2 L19 20 L12 16 L5 20 Z" fill="white" />
      </svg>
    </div>
  );
}

function Encuadre({ puntos, version }: { puntos: LatLng[]; version: number }) {
  const map = useMap();
  const hecho = useRef(-1);
  useEffect(() => {
    if (!map || !puntos.length || hecho.current === version) return;
    hecho.current = version;
    if (puntos.length === 1) {
      map.setCenter(puntos[0]);
      map.setZoom(15);
      return;
    }
    const b = new google.maps.LatLngBounds();
    puntos.forEach((p) => b.extend(p));
    map.fitBounds(b, 48);
  }, [map, puntos, version]);
  return null;
}

export default function MapaEnVivo({
  reserva: r,
  recorrido,
  ahora,
  version,
  onEncuadrar,
}: {
  reserva: Reserva;
  recorrido: PuntoDeRecorrido[];
  ahora: number;
  /** Sube para volver a encuadrar. */
  version: number;
  onEncuadrar: () => void;
}) {
  const gmaps = useGoogleMapsConfig();

  const recogida = valido(r.pickupLat, r.pickupLng) ? { lat: r.pickupLat as number, lng: r.pickupLng as number } : null;
  const destino = valido(r.dropoffLat, r.dropoffLng) ? { lat: r.dropoffLat as number, lng: r.dropoffLng as number } : null;
  const paradas = useMemo(() => coordenadasDeParadas(r.stops), [r.stops]);
  const pos = r.driverLocation && valido(r.driverLocation.lat, r.driverLocation.lng) ? r.driverLocation : null;
  const senal = senalGps(pos, ahora);
  const tramos = useMemo(() => tramosDelRecorrido(recorrido), [recorrido]);

  const todos = useMemo(() => {
    const out: LatLng[] = [];
    if (recogida) out.push(recogida);
    out.push(...paradas);
    if (destino) out.push(destino);
    if (pos) out.push({ lat: pos.lat, lng: pos.lng });
    for (const t of tramos) out.push(...t.path);
    return out;
    // Las coordenadas como texto: los objetos cambian en cada relectura.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [JSON.stringify([recogida, destino, paradas, pos?.lat, pos?.lng]), tramos]);

  // El primer encuadre espera a tener algo; luego, solo cuando lo pide el botón.
  const versionEfectiva = todos.length ? version : -1;

  if (gmaps.status === 'loading') return <Skeleton className="h-72 w-full rounded-lg" />;
  if (gmaps.status === 'error') {
    return (
      <div className="h-72 w-full rounded-lg bg-amber-50 border border-amber-200 flex items-center justify-center px-4 text-center">
        <p className="text-xs text-amber-800">No se pudo cargar el mapa. Reintenta recargando la página.</p>
      </div>
    );
  }
  if (!todos.length) {
    return (
      <div className="h-40 w-full rounded-lg bg-gray-50 border border-gray-100 flex items-center justify-center px-4 text-center">
        <p className="text-xs text-gray-500">Este viaje no tiene coordenadas ni posición del chofer para enseñar en el mapa.</p>
      </div>
    );
  }

  return (
    <div className="relative">
      <APIProvider apiKey={gmaps.config.apiKey} libraries={['marker']}>
        <div className="h-72 w-full rounded-lg overflow-hidden" role="img" aria-label="Mapa del viaje con la recogida, el destino, el chofer y el recorrido hecho">
          <Map
            mapId={gmaps.config.mapId}
            defaultCenter={todos[0]}
            defaultZoom={13}
            gestureHandling="greedy"
            mapTypeControl={false}
            streetViewControl={false}
            fullscreenControl
          >
            <Encuadre puntos={todos} version={versionEfectiva} />
            {tramos.map((t, i) => (
              <GooglePolyline
                key={`${i}-${t.conPasajero}`}
                path={t.path}
                strokeColor={t.conPasajero ? '#2563eb' : '#9ca3af'}
                strokeWeight={t.conPasajero ? 5 : 4}
              />
            ))}
            {recogida && <AdvancedMarker position={recogida}><Punto color="#10b981" texto="Recogida" /></AdvancedMarker>}
            {paradas.map((p, i) => (
              <AdvancedMarker key={`parada-${i}`} position={p}><Punto color="#f59e0b" texto={`Parada ${i + 1}`} /></AdvancedMarker>
            ))}
            {destino && <AdvancedMarker position={destino}><Punto color="#ef4444" texto="Destino" /></AdvancedMarker>}
            {pos && (
              <AdvancedMarker position={{ lat: pos.lat, lng: pos.lng }} zIndex={10}>
                <Carro heading={pos.heading} perdida={senal.perdida} />
              </AdvancedMarker>
            )}
          </Map>
        </div>
      </APIProvider>
      <button
        onClick={onEncuadrar}
        className="absolute top-2 left-2 bg-white/95 shadow rounded-md px-2 py-1 text-[11px] text-gray-700 flex items-center gap-1 hover:bg-white"
      >
        <Crosshair className="w-3 h-3" /> Encuadrar
      </button>
      <div className="flex items-center gap-3 mt-2 text-[10px] text-gray-400">
        <span className="flex items-center gap-1"><span className="w-4 h-0.5 bg-gray-400 inline-block" /> hacia la recogida</span>
        <span className="flex items-center gap-1"><span className="w-4 h-1 bg-blue-600 inline-block" /> con el pasajero</span>
        {!recorrido.length && <span>· aún no hay recorrido guardado</span>}
      </div>
    </div>
  );
}
