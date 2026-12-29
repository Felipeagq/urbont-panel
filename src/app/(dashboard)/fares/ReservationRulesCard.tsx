'use client';

/**
 * Anticipación mínima y máxima de una reserva. Una hora dentro del mínimo no se puede reservar: la
 * app no la ofrece y el servidor la rechaza; el pasajero pide «Ahora» o elige otra hora. Cambia las
 * reservas que se pidan después, no las hechas. Solo el owner puede guardar; el resto la ve.
 */

import { useState } from 'react';
import { CalendarClock, Loader2, RotateCcw, Save } from 'lucide-react';
import { toast } from 'sonner';
import { adminFetch } from '@/lib/api';
import { cn } from '@/lib/utils';
import {
  borradorDeReglas, leerBorrador, mismasReglas, resumenParaElPasajero, textoDeAnticipacion,
  type BorradorDeReglas, type ConfigDeReglasDeReserva,
} from '@/lib/reglasDeReserva';

const tarjeta = 'bg-white rounded-xl border border-gray-100 shadow-[0_1px_3px_rgba(0,0,0,0.05)] p-5 space-y-3';
const campo = 'block w-20 border rounded-lg px-3 py-2 text-sm focus:outline-none focus:ring-2 focus:ring-(--brand)/30 disabled:bg-gray-50 disabled:text-gray-400';

export default function ReservationRulesCard({
  config, puedeEditar, onSaved,
}: {
  config: ConfigDeReglasDeReserva | null;
  puedeEditar: boolean;
  onSaved: (c: ConfigDeReglasDeReserva) => void;
}) {
  const [borrador, setBorrador] = useState<BorradorDeReglas | null>(config ? borradorDeReglas(config.rules) : null);
  const [guardando, setGuardando] = useState(false);

  if (!config || !borrador) return null;
  const { rules, defaults, limits } = config;

  const leido = leerBorrador(borrador, limits);
  const error = 'error' in leido ? leido.error : null;
  const nuevas = 'reglas' in leido ? leido.reglas : null;
  const cambios = nuevas ? !mismasReglas(nuevas, rules) : true;
  const deFabrica = nuevas ? mismasReglas(nuevas, defaults) : false;

  const escribir = (k: keyof BorradorDeReglas, v: string) => setBorrador({ ...borrador, [k]: v });

  const guardar = async () => {
    if (!nuevas) return;
    setGuardando(true);
    try {
      const r = await adminFetch('/fares/reservation-rules', { method: 'PUT', body: JSON.stringify(nuevas) });
      const c = r.reservationRules as ConfigDeReglasDeReserva;
      onSaved(c);
      setBorrador(borradorDeReglas(c.rules));
      toast.success('Reglas de reserva guardadas');
    } catch (err) {
      toast.error(err instanceof Error ? err.message : 'No se pudieron guardar las reglas de reserva');
    } finally {
      setGuardando(false);
    }
  };

  return (
    <div className={tarjeta} data-testid="tarjeta-reservas">
      <div className="flex items-center gap-2">
        <CalendarClock className="w-4 h-4 text-(--brand)" />
        <h2 className="text-sm font-bold text-gray-900">Reservas</h2>
      </div>
      <p className="text-xs text-gray-500 leading-relaxed">
        Con cuánta anticipación se puede reservar. Una hora dentro del mínimo no se deja elegir: el pasajero pide
        «Ahora» o una hora más tarde. Aplica a la app, al valet y al concierge, y a las reservas que se pidan después,
        no a las ya hechas. De fábrica: {textoDeAnticipacion(defaults.minAdvanceMinutes)}, sin tope de días.
        {puedeEditar ? '' : ' Solo el owner puede cambiarlas.'}
      </p>

      <div className="flex flex-wrap gap-x-8 gap-y-3">
        <fieldset className="text-sm">
          <legend className="text-xs font-semibold text-gray-900">Anticipación mínima</legend>
          <div className="flex items-center gap-2 mt-1 text-gray-500">
            <input
              type="text" inputMode="numeric" value={borrador.horas}
              onChange={(e) => escribir('horas', e.target.value)}
              disabled={!puedeEditar || guardando}
              aria-label="Anticipación mínima, horas"
              data-testid="reservas-min-horas"
              className={cn(campo, error ? 'border-red-300' : 'border-gray-200')}
            />
            <span>h</span>
            <input
              type="text" inputMode="numeric" value={borrador.minutos}
              onChange={(e) => escribir('minutos', e.target.value)}
              disabled={!puedeEditar || guardando}
              aria-label="Anticipación mínima, minutos"
              data-testid="reservas-min-minutos"
              className={cn(campo, error ? 'border-red-300' : 'border-gray-200')}
            />
            <span>min</span>
          </div>
          <span className="block text-[11px] text-gray-400 mt-1">0 h 0 min = basta con que la hora sea futura.</span>
        </fieldset>

        <fieldset className="text-sm">
          <legend className="text-xs font-semibold text-gray-900">Anticipación máxima</legend>
          <div className="flex items-center gap-2 mt-1 text-gray-500">
            <input
              type="text" inputMode="numeric" value={borrador.dias} placeholder="Sin tope"
              onChange={(e) => escribir('dias', e.target.value)}
              disabled={!puedeEditar || guardando}
              aria-label="Anticipación máxima, días"
              data-testid="reservas-max-dias"
              className={cn(campo, 'w-24', error ? 'border-red-300' : 'border-gray-200')}
            />
            <span>días</span>
          </div>
          <span className="block text-[11px] text-gray-400 mt-1">
            Vacío = sin tope. De {limits.maxAdvanceDays.min} a {limits.maxAdvanceDays.max} días.
          </span>
        </fieldset>
      </div>

      {nuevas && <p className="text-xs text-gray-700 bg-gray-50 rounded-lg px-3 py-2">{resumenParaElPasajero(nuevas)}</p>}
      {error && <p className="text-xs text-red-600">{error}</p>}
      <p className="text-[11px] text-gray-400 leading-relaxed">
        Las apps que no estén actualizadas no muestran el límite al elegir la hora, pero el servidor lo aplica igual y
        les responde con el motivo.
      </p>

      {puedeEditar && (
        <div className="flex items-center gap-3 flex-wrap pt-1">
          <button
            onClick={guardar}
            disabled={guardando || !cambios || !nuevas}
            className="btn-primary flex items-center gap-2 text-xs disabled:opacity-50"
            data-testid="guardar-reservas"
          >
            {guardando ? <Loader2 className="w-3.5 h-3.5 animate-spin" /> : <Save className="w-3.5 h-3.5" />}
            Guardar reglas de reserva
          </button>
          <button
            onClick={() => setBorrador(borradorDeReglas(defaults))}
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
