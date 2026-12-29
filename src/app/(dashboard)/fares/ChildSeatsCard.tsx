'use client';

/**
 * Precio de cada tipo de silla infantil, en reserva y en on-demand, el interruptor que permite
 * pedirlas en un viaje inmediato, cuántas sillas admite cada clase de vehículo, el interruptor
 * general, qué tipos se ofrecen, con cuánta anticipación y de quién es el cargo.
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
  CLASES_DE_VEHICULO, MINUTOS_MAX_DE_FABRICA, MODALIDADES, MODOS_DE_REPARTO, TECHO_DE_SILLAS_POR_VEHICULO, TIPOS_DE_SILLA,
  borradorDesde, borradorValido, campoInvalido, cuerpoDelPut, esDeFabrica, hayCambios, leerMinutos, leerPorcentaje,
  leerPrecio, repartoDelBorrador, topeInvalido, vistaPreviaDelReparto,
  type BorradorDeSillas, type ClaseDeVehiculo, type ConfigDeSillas, type Modalidad, type ModoDeReparto, type TipoDeSilla,
} from '@/lib/sillas';
import { textoDeAnticipacion } from '@/lib/reglasDeReserva';

const tarjeta = 'bg-white rounded-xl border border-gray-100 shadow-[0_1px_3px_rgba(0,0,0,0.05)] p-5 space-y-3';
const campo = 'block w-24 border rounded-lg px-3 py-2 text-sm focus:outline-none focus:ring-2 focus:ring-(--brand)/30 disabled:bg-gray-50 disabled:text-gray-400';

export default function ChildSeatsCard({
  config, puedeEditar, onSaved, comisionPct = null, anticipacionDeReserva = 0,
}: {
  config: ConfigDeSillas | null;
  puedeEditar: boolean;
  onSaved: (c: ConfigDeSillas) => void;
  /** La comisión de Urbont vigente (%), para la vista previa del reparto «con la comisión». */
  comisionPct?: number | null;
  /** La anticipación mínima de una reserva (tarjeta «Reservas»), en minutos, para avisar si choca. */
  anticipacionDeReserva?: number;
}) {
  const [borrador, setBorrador] = useState<BorradorDeSillas | null>(config ? borradorDesde(config.prices) : null);
  const [guardando, setGuardando] = useState(false);

  if (!config || !borrador) return null;
  const { max, defaults, prices } = config;
  const techo = config.maxPerVehicle ?? TECHO_DE_SILLAS_POR_VEHICULO;
  const techoMinutos = config.maxAdvanceMinutes ?? MINUTOS_MAX_DE_FABRICA;

  const cambios = hayCambios(borrador, prices, max, techo);
  const valido = borradorValido(borrador, max, techo, techoMinutos);
  const deFabrica = esDeFabrica(borrador, defaults, max, techo);
  const minutosSillas = leerMinutos(borrador.minAdvance, techoMinutos);
  const reparto = repartoDelBorrador(borrador);
  // Vista previa con el precio de reserva de la primera silla activa (o la de bebé).
  const tipoEjemplo = TIPOS_DE_SILLA.find((t) => borrador.tiposActivos[t.id]) ?? TIPOS_DE_SILLA[0];
  const precioEjemplo = leerPrecio(borrador.reserva[tipoEjemplo.id], max);
  const previa = reparto && precioEjemplo !== null && (reparto.modo !== 'comision' || comisionPct !== null)
    ? vistaPreviaDelReparto(precioEjemplo, reparto, comisionPct ?? 0)
    : null;
  // Las reservas ya piden más margen que las sillas: el mínimo de las sillas no cambiaría nada.
  const sillasSinEfecto = minutosSillas !== null && anticipacionDeReserva > 0 && minutosSillas < anticipacionDeReserva
    && !borrador.onDemandEnabled;
  const desactivado = !puedeEditar || guardando;

  const escribir = (modalidad: Modalidad, tipo: TipoDeSilla, texto: string) =>
    setBorrador({ ...borrador, [modalidad]: { ...borrador[modalidad], [tipo]: texto } });
  const escribirTope = (clase: ClaseDeVehiculo, texto: string) =>
    setBorrador({ ...borrador, maxPorClase: { ...borrador.maxPorClase, [clase]: texto } });

  const guardar = async () => {
    const cuerpo = cuerpoDelPut(borrador, max, techo, techoMinutos);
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

      <label className="flex items-start gap-2.5 text-xs text-gray-700">
        <input
          type="checkbox"
          checked={borrador.enabled}
          onChange={(e) => setBorrador({ ...borrador, enabled: e.target.checked })}
          disabled={desactivado}
          data-testid="sillas-enabled"
          className="mt-0.5 w-4 h-4 accent-(--brand)"
        />
        <span>
          <span className="font-medium">Servicio de sillas infantiles activo</span>
          <span className="block text-gray-500 mt-0.5">
            Apagado, la app no ofrece sillas y el servidor rechaza las que se pidan. Las reservas ya hechas con sillas se
            respetan.
          </span>
        </span>
      </label>
      {!borrador.enabled && (
        <p className="text-xs text-amber-700 bg-amber-50 rounded-lg px-3 py-2">
          Con el servicio apagado nadie puede pedir sillas, aunque los precios sigan guardados.
        </p>
      )}

      <div className="overflow-x-auto">
        <table className="text-sm">
          <thead>
            <tr className="text-left text-xs text-gray-500">
              <th scope="col" className="font-medium pr-4 pb-2">Se ofrece</th>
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
              <tr key={tipo.id} className={cn('align-middle', !borrador.tiposActivos[tipo.id] && 'opacity-50')}>
                <td className="pr-4 py-1.5">
                  <input
                    type="checkbox"
                    checked={borrador.tiposActivos[tipo.id]}
                    onChange={(e) => setBorrador({ ...borrador, tiposActivos: { ...borrador.tiposActivos, [tipo.id]: e.target.checked } })}
                    disabled={desactivado}
                    aria-label={`Ofrecer ${tipo.etiqueta}`}
                    data-testid={`silla-activa-${tipo.id}`}
                    className="w-4 h-4 accent-(--brand)"
                  />
                </td>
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
            Apagado: solo se piden en reservas con la anticipación de abajo. Encendido: también en un viaje inmediato o
            con menos margen, con los precios de la columna On-demand. Hace falta la versión nueva de la app.
          </span>
        </span>
      </label>

      <div className="pt-1" data-testid="sillas-anticipacion">
        <h3 className="text-xs font-semibold text-gray-900">Anticipación mínima para pedir sillas</h3>
        <p className="text-[11px] text-gray-500 leading-relaxed mt-0.5">
          Una reserva tiene que pedirse con más de este margen para llevar sillas (el tiempo que necesita el chofer para
          conseguirlas). De fábrica, {defaults.minAdvanceMinutes ?? 30} min, como hasta ahora.
        </p>
        <label className="flex items-center gap-2 mt-2 text-sm text-gray-500">
          <input
            type="text"
            inputMode="numeric"
            value={borrador.minAdvance}
            onChange={(e) => setBorrador({ ...borrador, minAdvance: e.target.value })}
            disabled={desactivado}
            aria-label="Anticipación mínima para pedir sillas, en minutos"
            aria-invalid={minutosSillas === null}
            data-testid="sillas-min-anticipacion"
            className={cn(campo, minutosSillas === null ? 'border-red-300' : 'border-gray-200')}
          />
          <span>min{minutosSillas !== null && minutosSillas >= 60 ? ` (${textoDeAnticipacion(minutosSillas)})` : ''}</span>
        </label>
        {sillasSinEfecto && (
          <p className="text-[11px] text-amber-700 mt-1">
            Las reservas ya piden al menos {textoDeAnticipacion(anticipacionDeReserva)} (tarjeta «Reservas»): este mínimo
            de las sillas no cambia nada mientras sea menor.
          </p>
        )}
      </div>

      <div className="pt-1" data-testid="sillas-reparto">
        <h3 className="text-xs font-semibold text-gray-900">¿Quién recibe el cargo de las sillas?</h3>
        <p className="text-[11px] text-gray-500 leading-relaxed mt-0.5">
          Se congela en cada viaje al crearlo: cambiarlo no mueve lo que ya se reservó.
        </p>
        <div className="space-y-1.5 mt-2">
          {MODOS_DE_REPARTO.map((m) => (
            <label key={m.id} className="flex items-start gap-2.5 text-xs text-gray-700">
              <input
                type="radio"
                name="reparto-sillas"
                checked={borrador.modoReparto === m.id}
                onChange={() => setBorrador({ ...borrador, modoReparto: m.id as ModoDeReparto })}
                disabled={desactivado}
                data-testid={`sillas-reparto-${m.id}`}
                className="mt-0.5 w-4 h-4 accent-(--brand)"
              />
              <span>
                <span className="font-medium">{m.etiqueta}</span>
                <span className="block text-gray-500">{m.detalle}</span>
              </span>
            </label>
          ))}
        </div>
        {borrador.modoReparto === 'porcentaje' && (
          <label className="flex items-center gap-2 mt-2 ml-6 text-sm text-gray-500">
            <span className="text-xs text-gray-700">Para el chofer</span>
            <input
              type="text"
              inputMode="decimal"
              value={borrador.choferPct}
              onChange={(e) => setBorrador({ ...borrador, choferPct: e.target.value })}
              disabled={desactivado}
              aria-label="Porcentaje del cargo de sillas para el chofer"
              aria-invalid={leerPorcentaje(borrador.choferPct) === null}
              data-testid="sillas-reparto-pct"
              className={cn(campo, leerPorcentaje(borrador.choferPct) === null ? 'border-red-300' : 'border-gray-200')}
            />
            <span>%</span>
          </label>
        )}
        {previa && precioEjemplo !== null && (
          <p className="text-xs text-gray-700 bg-gray-50 rounded-lg px-3 py-2 mt-2" data-testid="sillas-reparto-previa">
            De ${precioEjemplo.toFixed(2)} por una silla {tipoEjemplo.etiqueta.toLowerCase()}: chofer ${previa.chofer.toFixed(2)},
            Urbont ${previa.urbont.toFixed(2)}
            {borrador.modoReparto === 'comision' && comisionPct !== null ? ` (comisión del ${comisionPct} %)` : ''}.
          </p>
        )}
      </div>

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
              Cada precio debe ser un número entre 0 y {max}, cada máximo de sillas un entero entre 0 y {techo}, la
              anticipación entre 0 y {techoMinutos} minutos y el porcentaje del chofer entre 0 y 100.
            </span>
          )}
        </div>
      )}
    </div>
  );
}
