'use client';

/**
 * Hasta qué distancia de la recogida se avisa a los choferes: reservas, las oleadas de un viaje
 * inmediato y la notificación push. Cambia los viajes que se pidan después, no los ya creados. Solo el
 * owner puede guardar; el resto la ve.
 */

import { useState } from 'react';
import { Loader2, MapPin, RotateCcw, Save } from 'lucide-react';
import { toast } from 'sonner';
import { adminFetch } from '@/lib/api';
import { cn } from '@/lib/utils';
import {
  CAMPOS_DE_RADIO, aMillas, borradorDeRadios, leerBorrador, leerKm, mismosRadios, radioInvalido,
  type BorradorDeRadios, type ClaveDeRadio, type ConfigDeRadios,
} from '@/lib/radiosDespacho';

const tarjeta = 'bg-white rounded-xl border border-gray-100 shadow-[0_1px_3px_rgba(0,0,0,0.05)] p-5 space-y-3';
const campo = 'block w-24 border rounded-lg px-3 py-2 text-sm focus:outline-none focus:ring-2 focus:ring-(--brand)/30 disabled:bg-gray-50 disabled:text-gray-400';

export default function DispatchRadiiCard({
  config, puedeEditar, onSaved,
}: {
  config: ConfigDeRadios | null;
  puedeEditar: boolean;
  onSaved: (c: ConfigDeRadios) => void;
}) {
  const [borrador, setBorrador] = useState<BorradorDeRadios | null>(config ? borradorDeRadios(config.radii) : null);
  const [guardando, setGuardando] = useState(false);

  if (!config || !borrador) return null;
  const { radii, defaults, limits } = config;

  const leido = leerBorrador(borrador, limits);
  const error = 'error' in leido ? leido.error : null;
  const nuevos = 'radios' in leido ? leido.radios : null;
  const cambios = nuevos ? !mismosRadios(nuevos, radii) : true;
  const deFabrica = nuevos ? mismosRadios(nuevos, defaults) : false;

  const escribir = (k: ClaveDeRadio, v: string) => setBorrador({ ...borrador, [k]: v });

  const guardar = async () => {
    if (!nuevos) return;
    setGuardando(true);
    try {
      const r = await adminFetch('/fares/dispatch-radii', { method: 'PUT', body: JSON.stringify(nuevos) });
      const c = r.dispatchRadii as ConfigDeRadios;
      onSaved(c);
      setBorrador(borradorDeRadios(c.radii));
      toast.success('Radios de despacho guardados');
    } catch (err) {
      toast.error(err instanceof Error ? err.message : 'No se pudieron guardar los radios de despacho');
    } finally {
      setGuardando(false);
    }
  };

  return (
    <div className={tarjeta} data-testid="tarjeta-radios">
      <div className="flex items-center gap-2">
        <MapPin className="w-4 h-4 text-(--brand)" />
        <h2 className="text-sm font-bold text-gray-900">Radio de despacho</h2>
      </div>
      <p className="text-xs text-gray-500 leading-relaxed">
        Hasta qué distancia de la recogida se avisa a los choferes de un viaje, en kilómetros. Un radio más corto avisa a
        menos choferes pero más cercanos; uno más largo, a más. Cambia los viajes que se pidan después, no los ya
        creados. De fábrica: reservas {defaults.reservaKm} km, 2.ª oleada {defaults.oleada2Km} km, 3.ª oleada{' '}
        {defaults.oleada3Km} km y push {defaults.pushKm} km.
        {puedeEditar ? '' : ' Solo el owner puede cambiarlos.'}
      </p>

      <div className="grid gap-x-8 gap-y-4 sm:grid-cols-2">
        {CAMPOS_DE_RADIO.map((c) => {
          const km = leerKm(borrador[c.id], limits);
          return (
            <label key={c.id} className="block text-sm">
              <span className="text-xs font-semibold text-gray-900">{c.etiqueta}</span>
              <span className="mt-1 flex items-center gap-2 text-gray-500">
                <input
                  type="text"
                  inputMode="decimal"
                  value={borrador[c.id]}
                  onChange={(e) => escribir(c.id, e.target.value)}
                  disabled={!puedeEditar || guardando}
                  aria-label={`${c.etiqueta} (km)`}
                  aria-invalid={radioInvalido(borrador[c.id], limits)}
                  data-testid={`radio-${c.id}`}
                  className={cn(campo, radioInvalido(borrador[c.id], limits) ? 'border-red-300' : 'border-gray-200')}
                />
                <span>km</span>
                {km !== null && <span className="text-[11px] text-gray-400">{aMillas(km)}</span>}
              </span>
              <span className="block text-[11px] text-gray-400 mt-1 leading-snug">{c.detalle}</span>
            </label>
          );
        })}
      </div>

      {error && <p className="text-xs text-red-600">{error}</p>}
      <p className="text-[11px] text-gray-400 leading-relaxed">
        Los primeros 3 mejores choferes reciben el viaje inmediato al instante, sin importar la distancia. Si el aviso
        de zona falla, se avisa a todos, como antes.
      </p>

      {puedeEditar && (
        <div className="flex items-center gap-3 flex-wrap pt-1">
          <button
            onClick={guardar}
            disabled={guardando || !cambios || !nuevos}
            className="btn-primary flex items-center gap-2 text-xs disabled:opacity-50"
            data-testid="guardar-radios"
          >
            {guardando ? <Loader2 className="w-3.5 h-3.5 animate-spin" /> : <Save className="w-3.5 h-3.5" />}
            Guardar radios
          </button>
          <button
            onClick={() => setBorrador(borradorDeRadios(defaults))}
            disabled={guardando || deFabrica}
            className="flex items-center gap-1.5 text-xs text-gray-500 hover:text-gray-800 disabled:opacity-40"
          >
            <RotateCcw className="w-3.5 h-3.5" /> Restaurar valores de fábrica
          </button>
        </div>
      )}
    </div>
  );
}
