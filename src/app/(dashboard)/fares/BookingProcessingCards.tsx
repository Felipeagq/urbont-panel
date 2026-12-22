'use client';

/**
 * Booking fee y costo de procesamiento, editables.
 *
 *  · Booking: el cargo fijo que paga cada viaje y Urbont retiene entero. No es
 *    la «Reserva» de cada clase (esa sólo la pagan los programados). Sólo el
 *    owner puede cambiarlo: lo paga cada pasajero.
 *  · Procesamiento: lo que cobra el procesador de tarjetas por cobro. No cambia
 *    ningún precio; sólo la cuenta del margen de los descuentos corporativos.
 */

import { useState } from 'react';
import { adminFetch } from '@/lib/api';
import { CreditCard, Loader2, Receipt, Save } from 'lucide-react';
import { toast } from 'sonner';

export interface BookingFee { usd: number; default: number; max: number }
export interface ProcessingFee {
  percent: number; fixedUsd: number;
  defaults: { percent: number; fixedUsd: number };
  limits: { porcentajeMax: number; fijoMaxUsd: number };
}

const tarjeta = 'bg-white rounded-xl border border-gray-100 shadow-[0_1px_3px_rgba(0,0,0,0.05)] p-5 space-y-3';
const input = 'block w-32 border border-gray-200 rounded-lg px-3 py-2 text-sm focus:outline-none focus:ring-2 focus:ring-(--brand)/30';

export default function BookingProcessingCards({
  booking, processing, onBooking, onProcessing,
}: {
  booking: BookingFee | null;
  processing: ProcessingFee | null;
  onBooking: (b: BookingFee) => void;
  onProcessing: (p: ProcessingFee) => void;
}) {
  const [bDraft, setBDraft] = useState(booking ? String(booking.usd) : '');
  const [pDraft, setPDraft] = useState(processing ? { percent: String(processing.percent), fixedUsd: String(processing.fixedUsd) } : { percent: '', fixedUsd: '' });
  const [guardandoB, setGuardandoB] = useState(false);
  const [guardandoP, setGuardandoP] = useState(false);

  return (
    <>
      {booking && (
        <div className={tarjeta}>
          <div className="flex items-center gap-2">
            <Receipt className="w-4 h-4 text-(--brand)" />
            <h2 className="text-sm font-bold text-gray-900">Booking fee (cargo fijo por viaje)</h2>
          </div>
          <p className="text-xs text-gray-500 leading-relaxed">
            Lo paga cada viaje y Urbont lo retiene entero; no es la «Reserva» de cada clase. Cambia las cotizaciones nuevas,
            no los viajes ya creados. Por defecto ${booking.default.toFixed(2)}. Sólo el owner puede cambiarlo.
          </p>
          <div className="flex items-end gap-3 flex-wrap">
            <label className="text-xs text-gray-500 space-y-1">
              <span>Booking (USD)</span>
              <input type="number" step="0.25" min="0" max={booking.max} value={bDraft} onChange={(e) => setBDraft(e.target.value)} className={input} />
            </label>
            <button
              onClick={async () => {
                setGuardandoB(true);
                try {
                  const r = await adminFetch('/fares/booking-fee', { method: 'PUT', body: JSON.stringify({ bookingFeeUsd: Number(bDraft) }) });
                  onBooking(r.bookingFee);
                  setBDraft(String(r.bookingFee.usd));
                  toast.success(`Booking guardado: $${r.bookingFee.usd.toFixed(2)}`);
                } catch (err) {
                  toast.error(err instanceof Error ? err.message : 'No se pudo guardar el booking');
                } finally {
                  setGuardandoB(false);
                }
              }}
              disabled={guardandoB || bDraft.trim() === '' || Number(bDraft) === booking.usd}
              className="btn-primary flex items-center gap-2 text-xs disabled:opacity-50"
            >
              {guardandoB ? <Loader2 className="w-3.5 h-3.5 animate-spin" /> : <Save className="w-3.5 h-3.5" />}
              Guardar booking
            </button>
          </div>
        </div>
      )}

      {processing && (
        <div className={tarjeta}>
          <div className="flex items-center gap-2">
            <CreditCard className="w-4 h-4 text-(--brand)" />
            <h2 className="text-sm font-bold text-gray-900">Costo de procesamiento</h2>
          </div>
          <p className="text-xs text-gray-500 leading-relaxed">
            Lo que cobra el procesador de tarjetas por cada cobro. No cambia ningún precio: sólo se usa para calcular el margen de
            los descuentos corporativos. Por defecto {processing.defaults.percent} % + ${processing.defaults.fixedUsd.toFixed(2)} (Stripe, tarjetas de EE. UU.).
          </p>
          <div className="flex items-end gap-3 flex-wrap">
            <label className="text-xs text-gray-500 space-y-1">
              <span>Porcentaje (%)</span>
              <input type="number" step="0.1" min="0" max={processing.limits.porcentajeMax} value={pDraft.percent}
                onChange={(e) => setPDraft((d) => ({ ...d, percent: e.target.value }))} className={input} />
            </label>
            <label className="text-xs text-gray-500 space-y-1">
              <span>Fijo por cobro (USD)</span>
              <input type="number" step="0.05" min="0" max={processing.limits.fijoMaxUsd} value={pDraft.fixedUsd}
                onChange={(e) => setPDraft((d) => ({ ...d, fixedUsd: e.target.value }))} className={input} />
            </label>
            <button
              onClick={async () => {
                setGuardandoP(true);
                try {
                  const r = await adminFetch('/fares/processing-fee', {
                    method: 'PUT',
                    body: JSON.stringify({ percent: Number(pDraft.percent), fixedUsd: Number(pDraft.fixedUsd) }),
                  });
                  onProcessing(r.processingFee);
                  setPDraft({ percent: String(r.processingFee.percent), fixedUsd: String(r.processingFee.fixedUsd) });
                  toast.success(`Procesamiento guardado: ${r.processingFee.percent} % + $${r.processingFee.fixedUsd.toFixed(2)}`);
                } catch (err) {
                  toast.error(err instanceof Error ? err.message : 'No se pudo guardar el procesamiento');
                } finally {
                  setGuardandoP(false);
                }
              }}
              disabled={
                guardandoP || pDraft.percent.trim() === '' || pDraft.fixedUsd.trim() === '' ||
                (Number(pDraft.percent) === processing.percent && Number(pDraft.fixedUsd) === processing.fixedUsd)
              }
              className="btn-primary flex items-center gap-2 text-xs disabled:opacity-50"
            >
              {guardandoP ? <Loader2 className="w-3.5 h-3.5 animate-spin" /> : <Save className="w-3.5 h-3.5" />}
              Guardar procesamiento
            </button>
          </div>
        </div>
      )}
    </>
  );
}
