'use client';

/**
 * Reportes de rentabilidad.
 *
 *  · `ReporteDeCampana`: una campaña, con sus viajes. Los que quedaron bajo el
 *    mínimo van marcados.
 *  · `ReportePorEmpresa`: todas las campañas agrupadas por empresa y evento.
 *
 * Sólo cuentan los cobros que llegaron a ser un viaje y no se reembolsaron. Las
 * fechas son días de Nueva York, igual que en el servidor.
 */

import { useEffect, useState } from 'react';
import { adminFetch } from '@/lib/api';
import { pct, usd, type Campana, type Resumen } from '@/lib/campaigns';
import { AlertTriangle, Loader2, X } from 'lucide-react';

function Rango({ from, to, onFrom, onTo }: { from: string; to: string; onFrom: (v: string) => void; onTo: (v: string) => void }) {
  const clase = 'rounded-lg border border-gray-200 px-2.5 py-1.5 text-[12px]';
  return (
    <div className="flex items-center gap-2 text-[12px] text-gray-500">
      Desde <input type="date" value={from} onChange={(e) => onFrom(e.target.value)} className={clase} />
      hasta <input type="date" value={to} onChange={(e) => onTo(e.target.value)} className={clase} />
    </div>
  );
}

const consulta = (from: string, to: string) => {
  const p = new URLSearchParams();
  if (from) p.set('from', from);
  if (to) p.set('to', to);
  const s = p.toString();
  return s ? `?${s}` : '';
};

export function Totales({ t }: { t: Resumen }) {
  const items: Array<[string, string, string?]> = [
    ['Viajes', String(t.rides)],
    ['Descuentos', usd(t.discounts)],
    ['Ingresos (sin impuesto)', usd(t.revenue)],
    ['Pagos a choferes', usd(t.driverPayouts)],
    ['Margen', usd(t.margin), t.margin < 0 ? 'text-red-700' : 'text-emerald-700'],
    ['Margen %', pct(t.marginPct)],
    ['Bajo el mínimo', String(t.belowMin), t.belowMin > 0 ? 'text-amber-700' : undefined],
    ['Reembolsados', String(t.refunded)],
  ];
  return (
    <div className="grid grid-cols-2 gap-2 sm:grid-cols-4">
      {items.map(([k, v, c]) => (
        <div key={k} className="rounded-lg border border-gray-100 bg-gray-50/60 px-3 py-2">
          <div className="text-[11px] text-gray-500">{k}</div>
          <div className={`text-[15px] font-semibold tabular-nums ${c ?? 'text-gray-900'}`}>{v}</div>
        </div>
      ))}
    </div>
  );
}

interface ViajeDelReporte {
  rideId: string; createdAt: string; fare: number; discount: number; charged: number;
  driverPayout: number; margin: number; retentionPct: number; belowMin: boolean;
}

export function ReporteDeCampana({ campana, onClose }: { campana: Campana; onClose: () => void }) {
  const [from, setFrom] = useState('');
  const [to, setTo] = useState('');
  const [datos, setDatos] = useState<{ totals: Resumen; rides: ViajeDelReporte[] } | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [cargando, setCargando] = useState(true);

  useEffect(() => {
    setCargando(true);
    adminFetch(`/campaigns/${campana.id}/report${consulta(from, to)}`)
      .then((r) => { setDatos(r); setError(null); })
      .catch((e) => setError(e instanceof Error ? e.message : 'No se pudo cargar el reporte'))
      .finally(() => setCargando(false));
  }, [campana.id, from, to]);

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => { if (e.key === 'Escape') onClose(); };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [onClose]);

  return (
    <div className="fixed inset-0 z-[70] flex items-center justify-center bg-black/40 p-4 backdrop-blur-[1px]" onClick={onClose}>
      <div role="dialog" aria-modal="true" onClick={(e) => e.stopPropagation()}
        className="flex max-h-[92vh] w-[56rem] max-w-full flex-col overflow-hidden rounded-2xl bg-white shadow-xl">
        <div className="flex flex-wrap items-center gap-3 border-b border-gray-100 px-6 py-4">
          <div className="grow">
            <h2 className="text-[15px] font-semibold text-gray-900">{campana.companyName} · <span className="font-mono">{campana.code}</span></h2>
            {campana.eventName && <p className="text-[12px] text-gray-500">{campana.eventName}</p>}
          </div>
          <Rango from={from} to={to} onFrom={setFrom} onTo={setTo} />
          <button type="button" onClick={onClose} aria-label="Cerrar" className="rounded-lg p-1.5 text-gray-400 hover:bg-gray-100">
            <X className="h-4 w-4" />
          </button>
        </div>
        <div className="space-y-4 overflow-y-auto px-6 py-5">
          {cargando && <Loader2 className="h-5 w-5 animate-spin text-gray-400" />}
          {error && <p className="text-[13px] text-red-600">{error}</p>}
          {datos && (
            <>
              <Totales t={datos.totals} />
              {datos.totals.pending > 0 && (
                <p className="text-[12px] text-gray-500">{datos.totals.pending} cobro(s) de las últimas 2 horas todavía sin viaje.</p>
              )}
              <table className="w-full text-[12px]">
                <thead className="text-left text-gray-500">
                  <tr>
                    <th className="py-2">Fecha</th><th>Viaje</th>
                    <th className="text-right">Tarifa</th><th className="text-right">Descuento</th>
                    <th className="text-right">Cobrado</th><th className="text-right">Chofer</th><th className="text-right">Margen</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-gray-100">
                  {datos.rides.map((v) => (
                    <tr key={v.rideId} className={v.belowMin || v.margin < 0 ? 'bg-amber-50/60' : ''}>
                      <td className="py-1.5">{new Date(v.createdAt).toLocaleString('es-CO', { dateStyle: 'short', timeStyle: 'short' })}</td>
                      <td className="font-mono text-[11px] text-gray-500">{v.rideId.slice(0, 8)}</td>
                      <td className="text-right tabular-nums">{usd(v.fare)}</td>
                      <td className="text-right tabular-nums">−{usd(v.discount)}</td>
                      <td className="text-right tabular-nums">{usd(v.charged)}</td>
                      <td className="text-right tabular-nums">{usd(v.driverPayout)}</td>
                      <td className={`text-right font-medium tabular-nums ${v.margin < 0 ? 'text-red-700' : v.belowMin ? 'text-amber-700' : ''}`}>
                        {(v.belowMin || v.margin < 0) && <AlertTriangle className="mr-1 inline h-3 w-3" />}
                        {usd(v.margin)}
                      </td>
                    </tr>
                  ))}
                  {datos.rides.length === 0 && (
                    <tr><td colSpan={7} className="py-6 text-center text-gray-400">Sin viajes en este periodo.</td></tr>
                  )}
                </tbody>
              </table>
            </>
          )}
        </div>
      </div>
    </div>
  );
}

interface Grupo extends Resumen { kind?: 'corporate' | 'promotion'; companyName: string; eventName: string | null; campaigns: number }

export function ReportePorEmpresa() {
  const [from, setFrom] = useState('');
  const [to, setTo] = useState('');
  const [datos, setDatos] = useState<{ groups: Grupo[]; totals: Resumen } | null>(null);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    adminFetch(`/campaigns/report${consulta(from, to)}`)
      .then((r) => { setDatos(r); setError(null); })
      .catch((e) => setError(e instanceof Error ? e.message : 'No se pudo cargar el reporte'));
  }, [from, to]);

  return (
    <div className="space-y-4">
      <Rango from={from} to={to} onFrom={setFrom} onTo={setTo} />
      {error && <p className="text-[13px] text-red-600">{error}</p>}
      {datos && (
        <>
          <Totales t={datos.totals} />
          <div className="overflow-x-auto rounded-xl border border-gray-100 bg-white">
            <table className="w-full text-[12px]">
              <thead className="bg-gray-50 text-left text-gray-500">
                <tr>
                  <th className="px-3 py-2">Empresa</th><th>Evento</th><th className="text-right">Campañas</th>
                  <th className="text-right">Viajes</th><th className="text-right">Descuentos</th>
                  <th className="text-right">Ingresos</th><th className="text-right">Choferes</th>
                  <th className="text-right">Margen</th><th className="px-3 text-right">Bajo mín.</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-gray-100">
                {datos.groups.map((g) => (
                  <tr key={`${g.kind ?? ''}|${g.companyName}|${g.eventName ?? ''}`}>
                    <td className="px-3 py-2 font-medium text-gray-900">
                      {g.companyName}
                      {g.kind === 'promotion' && <span className="ml-1.5 text-[11px] font-normal text-violet-700">Promoción</span>}
                    </td>
                    <td className="text-gray-500">{g.eventName ?? '—'}</td>
                    <td className="text-right tabular-nums">{g.campaigns}</td>
                    <td className="text-right tabular-nums">{g.rides}</td>
                    <td className="text-right tabular-nums">{usd(g.discounts)}</td>
                    <td className="text-right tabular-nums">{usd(g.revenue)}</td>
                    <td className="text-right tabular-nums">{usd(g.driverPayouts)}</td>
                    <td className={`text-right font-medium tabular-nums ${g.margin < 0 ? 'text-red-700' : 'text-emerald-700'}`}>
                      {usd(g.margin)} <span className="font-normal text-gray-400">({pct(g.marginPct)})</span>
                    </td>
                    <td className={`px-3 text-right tabular-nums ${g.belowMin > 0 ? 'text-amber-700' : ''}`}>{g.belowMin}</td>
                  </tr>
                ))}
                {datos.groups.length === 0 && (
                  <tr><td colSpan={9} className="py-6 text-center text-gray-400">Todavía no hay campañas.</td></tr>
                )}
              </tbody>
            </table>
          </div>
        </>
      )}
    </div>
  );
}
