'use client';

/**
 * Precio de cada tipo de silla infantil, en reserva y en on-demand, el interruptor que permite
 * pedirlas en un viaje inmediato y cuántas sillas admite cada clase de vehículo.
 *
 * Lo paga cada pasajero que pide silla, una sola vez por viaje. Cambia los viajes que se creen
 * después, no los ya creados. Solo el owner (y el admin) puede guardar; el resto la ve.
 */

import { useState } from 'react';
import { adminFetch } from '@/lib/api';
import { Baby, Loader2, RotateCcw, Save } from 'lucide-react';
import { toast } from 'sonner';
import { cn } from '@/lib/utils';
import {
  CLASES_DE_VEHICULO, MODALIDADES, TECHO_DE_SILLAS_POR_VEHICULO, TIPOS_DE_SILLA, borradorDesde, borradorValido, campoInvalido,
  cuerpoDelPut, esDeFabrica, hayCambios, topeInvalido,
  type BorradorDeSillas, type ClaseDeVehiculo, type ConfigDeSillas, type Modalidad, type TipoDeSilla,
} from '@/lib/sillas';

const tarjeta = 'bg-white rounded-xl border border-gray-100 shadow-[0_1px_3px_rgba(0,0,0,0.05)] p-5 space-y-3';
const campo = 'block w-24 border rounded-lg px-3 py-2 text-sm focus:outline-none focus:ring-2 focus:ring-(--brand)/30 disabled:bg-gray-50 disabled:text-gray-400';

export default function ChildSeatsCard({
  config, puedeEditar, onSaved,
}: {
  config: ConfigDeSillas | null;
  puedeEditar: boolean;
  onSaved: (c: ConfigDeSillas) => void;
}) {
  const [borrador, setBorrador] = useState<BorradorDeSillas | null>(config ? borradorDesde(config.prices) : null);
  const [guardando, setGuardando] = useState(false);

  if (!config || !borrador) return null;
  const { max, defaults, prices } = config;
  const techo = config.maxPerVehicle ?? TECHO_DE_SILLAS_POR_VEHICULO;

  const cambios = hayCambios(borrador, prices, max, techo);
  const valido = borradorValido(borrador, max, techo);
  const deFabrica = esDeFabrica(borrador, defaults, max, techo);

  const escribir = (modalidad: Modalidad, tipo: TipoDeSilla, texto: string) =>
    setBorrador({ ...borrador, [modalidad]: { ...borrador[modalidad], [tipo]: texto } });
  const escribirTope = (clase: ClaseDeVehiculo, texto: string) =>
    setBorrador({ ...borrador, maxPorClase: { ...borrador.maxPorClase, [clase]: texto } });

  const guardar = async () => {
    const cuerpo = cuerpoDelPut(borrador, max, techo);
    if (!cuerpo) return;
    setGuardando(true);
    try {
      const r = await adminFetch('/fares/child-seats', { method: 'PUT', body: JSON.stringify(cuerpo) });
      onSaved(r.childSeats as ConfigDeSillas);
      setBorrador(borradorDesde((r.childSeats as ConfigDeSillas).prices));
      toast.success('Sillas guardadas');
    } catch (err) {
      toast.error(err instanceof Error ? err.message : 'No se pudieron guardar las sillas');
    } finally {
      setGuardando(false);
    }
  };

  return (
    <div className={tarjeta} data-testid="tarjeta-sillas">
      <div className="flex items-center gap-2">
        <Baby className="w-4 h-4 text-(--brand)" />
        <h2 className="text-sm font-bold text-gray-900">Sillas infantiles</h2>
      </div>
      <p className="text-xs text-gray-500 leading-relaxed">
        Lo que paga el pasajero por cada silla, una sola vez por viaje. Cambia los viajes que se creen después, no
        los ya creados. Por defecto ${defaults.reserva.rear_facing.toFixed(2)} cada una, hasta ${max}.
        {puedeEditar ? '' : ' Solo el owner puede cambiarlos.'}
      </p>

      <div className="overflow-x-auto">
        <table className="text-sm">
          <thead>
            <tr className="text-left text-xs text-gray-500">
              <th scope="col" className="font-medium pr-6 pb-2">Tipo de silla</th>
              {MODALIDADES.map((m) => (
                <th key={m.id} scope="col" className="font-medium pr-4 pb-2">
                  {m.etiqueta}
                  <span className="block text-[10px] font-normal text-gray-400">{m.detalle}</span>
                </th>
              ))}
            </tr>
          </thead>
          <tbody>
            {TIPOS_DE_SILLA.map((tipo) => (
              <tr key={tipo.id} className="align-middle">
                <th scope="row" className="text-left font-normal text-gray-800 pr-6 py-1.5">
                  {tipo.etiqueta}
                  <span className="block text-[10px] text-gray-400">{tipo.detalle}</span>
                </th>
                {MODALIDADES.map((m) => (
                  <td key={m.id} className="pr-4 py-1.5">
                    <label className="flex items-center gap-1.5 text-gray-500">
                      <span aria-hidden>$</span>
                      <input
                        type="text"
                        inputMode="decimal"
                        value={borrador[m.id][tipo.id]}
                        onChange={(e) => escribir(m.id, tipo.id, e.target.value)}
                        disabled={!puedeEditar || guardando}
                        aria-label={`${tipo.etiqueta}, ${m.etiqueta} (USD)`}
                        aria-invalid={campoInvalido(borrador[m.id][tipo.id], max)}
                        data-testid={`silla-${m.id}-${tipo.id}`}
                        className={cn(campo, campoInvalido(borrador[m.id][tipo.id], max) ? 'border-red-300' : 'border-gray-200')}
                      />
                    </label>
                  </td>
                ))}
              </tr>
            ))}
          </tbody>
        </table>
      </div>

      <div className="pt-1" data-testid="sillas-por-vehiculo">
        <h3 className="text-xs font-semibold text-gray-900">Máximo de sillas por vehículo</h3>
        <p className="text-[11px] text-gray-500 leading-relaxed mt-0.5">
          Cuántas sillas en total (de los tres tipos) admite cada categoría en un viaje. De fábrica son{' '}
          {defaults.maxPorClase?.sedan ?? 4}, como hasta ahora; 0 significa que esa categoría no admite sillas. Hasta {techo}.
        </p>
        <div className="flex flex-wrap gap-x-6 gap-y-2 mt-2">
          {CLASES_DE_VEHICULO.map((c) => (
            <label key={c.id} className="flex flex-col text-gray-800 text-sm">
              <span>
                {c.etiqueta}
                <span className="block text-[10px] text-gray-400">{c.detalle}</span>
              </span>
              <input
                type="text"
                inputMode="numeric"
                value={borrador.maxPorClase[c.id]}
                onChange={(e) => escribirTope(c.id, e.target.value)}
                disabled={!puedeEditar || guardando}
                aria-label={`Máximo de sillas en ${c.etiqueta}`}
                aria-invalid={topeInvalido(borrador.maxPorClase[c.id], techo)}
                data-testid={`sillas-max-${c.id}`}
                className={cn(campo, 'mt-1', topeInvalido(borrador.maxPorClase[c.id], techo) ? 'border-red-300' : 'border-gray-200')}
              />
            </label>
          ))}
        </div>
      </div>

      <label className="flex items-start gap-2.5 text-xs text-gray-700 pt-1">
        <input
          type="checkbox"
          checked={borrador.onDemandEnabled}
          onChange={(e) => setBorrador({ ...borrador, onDemandEnabled: e.target.checked })}
          disabled={!puedeEditar || guardando}
          data-testid="sillas-ondemand"
          className="mt-0.5 w-4 h-4 accent-(--brand)"
        />
        <span>
          <span className="font-medium">Permitir sillas en viajes inmediatos (on-demand)</span>
          <span className="block text-gray-500 mt-0.5">
            Apagado: solo se piden en reservas con más de 30 min de antelación, como hasta ahora. Encendido: también en
            un viaje inmediato, con los precios de la columna On-demand. Hace falta la versión nueva de la app.
          </span>
        </span>
      </label>

      {puedeEditar && (
        <div className="flex items-center gap-3 flex-wrap pt-1">
          <button
            onClick={guardar}
            disabled={guardando || !cambios || !valido}
            className="btn-primary flex items-center gap-2 text-xs disabled:opacity-50"
            data-testid="guardar-sillas"
          >
            {guardando ? <Loader2 className="w-3.5 h-3.5 animate-spin" /> : <Save className="w-3.5 h-3.5" />}
            Guardar sillas
          </button>
          <button
            onClick={() => setBorrador(borradorDesde(defaults))}
            disabled={guardando || deFabrica}
            className="flex items-center gap-1.5 text-xs text-gray-500 hover:text-gray-800 disabled:opacity-40"
          >
            <RotateCcw className="w-3.5 h-3.5" /> Restaurar valores de fábrica
          </button>
          {!valido && (
            <span className="text-xs text-red-600">
              Cada precio debe ser un número entre 0 y {max}, y cada máximo de sillas un entero entre 0 y {techo}.
            </span>
          )}
        </div>
      )}
    </div>
  );
}
