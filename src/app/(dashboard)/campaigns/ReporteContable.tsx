'use client';

/**
 * Reporte contable por empresa: mensual o anual, para el contador y para una
 * eventual auditoría del IRS.
 *
 * Las cifras las calcula el servidor (`GET /corporate-accounts/report`), con la
 * misma cuenta que los reportes de campañas. Aquí sólo se filtran, se muestran
 * y se exportan a Excel, CSV o PDF. Las fechas son días de Nueva York.
 */

import { useCallback, useEffect, useState } from 'react';
import { adminFetch } from '@/lib/api';
import { usd } from '@/lib/campaigns';
import {
  etiquetaDePeriodo, nombreDeReporte,
  type Agrupacion, type CuentaEnLista, type ReporteContable as Reporte,
} from '@/lib/corporateAccounts';
import { AlertTriangle, Download, FileSpreadsheet, FileText, Loader2 } from 'lucide-react';
import { toast } from 'sonner';

/** Del 1 de enero al día de hoy, en el formato de los `<input type="date">`. */
function esteAnio(): { from: string; to: string } {
  const hoy = new Date();
  const p = (n: number) => String(n).padStart(2, '0');
  return { from: `${hoy.getFullYear()}-01-01`, to: `${hoy.getFullYear()}-${p(hoy.getMonth() + 1)}-${p(hoy.getDate())}` };
}

export default function ReporteContable() {
  const [groupBy, setGroupBy] = useState<Agrupacion>('month');
  const [{ from, to }, setRango] = useState(esteAnio);
  const [cuenta, setCuenta] = useState('');
  const [cuentas, setCuentas] = useState<CuentaEnLista[]>([]);
  const [reporte, setReporte] = useState<Reporte | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [cargando, setCargando] = useState(false);
  const [exportando, setExportando] = useState<string | null>(null);

  useEffect(() => {
    adminFetch('/corporate-accounts').then((r) => setCuentas(r.accounts)).catch(() => setCuentas([]));
  }, []);

  const cargar = useCallback(() => {
    const p = new URLSearchParams({ groupBy });
    if (from) p.set('from', from);
    if (to) p.set('to', to);
    if (cuenta) p.set('accountId', cuenta);
    setCargando(true);
    adminFetch(`/corporate-accounts/report?${p}`)
      .then((r) => { setReporte(r as Reporte); setError(null); })
      .catch((e) => setError(e instanceof Error ? e.message : 'No se pudo cargar el reporte'))
      .finally(() => setCargando(false));
  }, [groupBy, from, to, cuenta]);

  useEffect(() => { cargar(); }, [cargar]);

  const empresa = cuentas.find((c) => c.id === cuenta)?.displayName ?? null;

  async function exportar(formato: 'csv' | 'xlsx' | 'pdf') {
    if (!reporte) return;
    setExportando(formato);
    try {
      const m = await import('@/lib/exportarReporte');
      const nombre = nombreDeReporte(reporte, empresa);
      if (formato === 'csv') m.exportarCsv(reporte, nombre);
      else if (formato === 'xlsx') await m.exportarExcel(reporte, nombre, empresa);
      else await m.exportarPdf(reporte, nombre, empresa);
    } catch (e) {
      toast.error(e instanceof Error ? e.message : 'No se pudo exportar');
    } finally {
      setExportando(null);
    }
  }

  const control = 'rounded-lg border border-gray-200 px-2.5 py-1.5 text-[12px]';
  const t = reporte?.totals;

  return (
    <div className="space-y-4">
      <div className="flex flex-wrap items-center gap-2 text-[12px] text-gray-500">
        <div className="flex gap-1 rounded-lg bg-gray-100 p-1">
          {([['month', 'Mensual'], ['year', 'Anual']] as const).map(([k, l]) => (
            <button key={k} onClick={() => setGroupBy(k)}
              className={`rounded-md px-3 py-1 font-medium ${groupBy === k ? 'bg-white text-gray-900 shadow-sm' : 'text-gray-500'}`}>{l}</button>
          ))}
        </div>
        Desde <input type="date" value={from} onChange={(e) => setRango((r) => ({ ...r, from: e.target.value }))} className={control} />
        hasta <input type="date" value={to} onChange={(e) => setRango((r) => ({ ...r, to: e.target.value }))} className={control} />
        <select value={cuenta} onChange={(e) => setCuenta(e.target.value)} className={control}>
          <option value="">Todas las empresas</option>
          {cuentas.map((c) => <option key={c.id} value={c.id}>{c.displayName}</option>)}
        </select>
        {cargando && <Loader2 className="h-4 w-4 animate-spin text-gray-400" />}
        <div className="ml-auto flex gap-1">
          <BotonExportar onClick={() => exportar('xlsx')} ocupado={exportando === 'xlsx'} disabled={!reporte}>
            <FileSpreadsheet className="h-3.5 w-3.5" /> Excel
          </BotonExportar>
          <BotonExportar onClick={() => exportar('csv')} ocupado={exportando === 'csv'} disabled={!reporte}>
            <Download className="h-3.5 w-3.5" /> CSV
          </BotonExportar>
          <BotonExportar onClick={() => exportar('pdf')} ocupado={exportando === 'pdf'} disabled={!reporte}>
            <FileText className="h-3.5 w-3.5" /> PDF
          </BotonExportar>
        </div>
      </div>

      {error && (
        <div className="flex items-start gap-2 rounded-lg border border-red-100 bg-red-50 px-3 py-2.5 text-[13px] text-red-700">
          <AlertTriangle className="mt-0.5 h-4 w-4 shrink-0" /> {error}
        </div>
      )}

      {t && (
        <div className="grid grid-cols-2 gap-2 sm:grid-cols-4 lg:grid-cols-7">
          {([
            ['Viajes', String(t.rides)],
            ['Valor original', usd(t.fare)],
            ['Descuentos', usd(t.discounts)],
            ['Total pagado', usd(t.charged)],
            ['Impuestos', usd(t.tax)],
            ['Comisión Urbont', usd(t.urbontRetained)],
            ['Pagos a choferes', usd(t.driverPayouts)],
          ] as const).map(([k, v]) => (
            <div key={k} className="rounded-lg border border-gray-100 bg-gray-50/60 px-3 py-2">
              <div className="text-[11px] text-gray-500">{k}</div>
              <div className="text-[15px] font-semibold tabular-nums text-gray-900">{v}</div>
            </div>
          ))}
        </div>
      )}
      {t && t.companyOwes > 0 && (
        <p className="text-[12px] text-gray-600">
          Por facturar a las empresas (la parte del descuento que asumen): <strong className="tabular-nums">{usd(t.companyOwes)}</strong>
        </p>
      )}

      {reporte && (
        <div className="overflow-x-auto rounded-xl border border-gray-100 bg-white shadow-[0_1px_3px_rgba(0,0,0,0.05)]">
          <table className="w-full text-[12px]">
            <thead className="bg-gray-50 text-left text-gray-500">
              <tr>
                <th className="px-4 py-2.5">Período</th><th>Empresa</th><th className="text-right">Viajes</th>
                <th className="text-right">Valor original</th><th className="text-right">Descuentos</th>
                <th className="text-right">Total pagado</th><th className="text-right">Impuestos</th>
                <th className="text-right">Comisión Urbont</th><th className="text-right">Choferes</th>
                <th className="px-4 text-right">A facturar</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-gray-100 tabular-nums">
              {reporte.rows.map((f, i) => (
                <tr key={`${f.accountId}-${f.period}-${i}`}>
                  <td className="px-4 py-2.5 whitespace-nowrap">{etiquetaDePeriodo(f.period)}</td>
                  <td className="py-2.5">
                    <div className="font-medium text-gray-900">{f.displayName ?? <span className="text-gray-500">Promociones de Urbont <span className="text-gray-400">(sin empresa)</span></span>}</div>
                    {f.einLast4 && <div className="font-mono text-[11px] text-gray-400">EIN **-***{f.einLast4}</div>}
                  </td>
                  <td className="py-2.5 text-right">{f.rides}</td>
                  <td className="py-2.5 text-right">{usd(f.fare)}</td>
                  <td className="py-2.5 text-right">{usd(f.discounts)}</td>
                  <td className="py-2.5 text-right">{usd(f.charged)}</td>
                  <td className="py-2.5 text-right">{usd(f.tax)}</td>
                  <td className="py-2.5 text-right">{usd(f.urbontRetained)}</td>
                  <td className="py-2.5 text-right">{usd(f.driverPayouts)}</td>
                  <td className="px-4 py-2.5 text-right">{usd(f.companyOwes)}</td>
                </tr>
              ))}
              {reporte.rows.length === 0 && (
                <tr><td colSpan={10} className="py-10 text-center text-gray-400">No hay viajes con código corporativo en estas fechas.</td></tr>
              )}
            </tbody>
          </table>
        </div>
      )}
      <p className="text-[11px] leading-relaxed text-gray-400">
        Sólo cuentan los viajes realizados y no reembolsados. «Total pagado» incluye el impuesto; «Comisión Urbont» es lo cobrado sin impuesto menos lo pagado a choferes.
        Los archivos exportados van en inglés, para el contador.
      </p>
    </div>
  );
}

function BotonExportar({ onClick, ocupado, disabled, children }: {
  onClick: () => void; ocupado: boolean; disabled?: boolean; children: React.ReactNode;
}) {
  return (
    <button onClick={onClick} disabled={disabled || ocupado} className="btn-outline flex items-center gap-1.5 text-xs disabled:opacity-50">
      {ocupado ? <Loader2 className="h-3.5 w-3.5 animate-spin" /> : null}{children}
    </button>
  );
}
