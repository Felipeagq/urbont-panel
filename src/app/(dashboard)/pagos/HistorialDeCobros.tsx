'use client';

/**
 * Historial de cobros a choferes: cada vez que un chofer le pagó a URBONT lo que
 * cobró en mano, o URBONT le pagó su parte de un cargo que cobró otro.
 */

import { useEffect, useState } from 'react';
import { adminFetch } from '@/lib/api';
import { formatCurrency, formatDate } from '@/lib/utils';
import { etiquetaMetodoDeSaldo } from '@/lib/porCobrar';
import { Skeleton } from '@/components/ui/skeleton';
import { toast } from 'sonner';
import { AlertTriangle, FileText } from 'lucide-react';
import { documentoReciboDeCobro, type DatosReciboDeCobro } from '@/lib/recibosDeChofer';
import BotonRecibo from './BotonRecibo';

interface Cobro {
  id: string;
  driver: { name: string } | null;
  amountCents: number;
  method: string;
  reference: string | null;
  note: string | null;
  hasDocument: boolean;
  createdBy: string;
  createdAt: string;
  entries: number;
}

export default function HistorialDeCobros() {
  const [historial, setHistorial] = useState<Cobro[] | null>(null);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    adminFetch('/receivables/history')
      .then((h) => setHistorial(Array.isArray(h?.settlements) ? h.settlements : []))
      .catch((e: unknown) => setError(e instanceof Error ? e.message : 'No se pudo cargar el historial de cobros.'));
  }, []);

  const abrirComprobante = async (id: string) => {
    try {
      const { url } = await adminFetch(`/receivables/history/${id}/document`);
      window.open(url, '_blank', 'noopener');
    } catch (e) {
      toast.error(e instanceof Error ? e.message : 'No se pudo abrir el comprobante');
    }
  };

  if (error) {
    return (
      <div className="m-6 flex items-start gap-2 rounded-lg bg-red-50 border border-red-100 p-3 text-[13px] text-red-700">
        <AlertTriangle className="w-4 h-4 mt-0.5 shrink-0" /><span>{error}</span>
      </div>
    );
  }
  if (!historial) return <div className="p-6 space-y-3">{[0, 1, 2].map((i) => <Skeleton key={i} className="h-10 w-full" />)}</div>;

  return (
    <section className="p-6 space-y-2">
      {historial.length === 0 ? (
        <div className="rounded-xl border border-gray-100 bg-white p-5 text-center text-[13px] text-gray-500">Todavía no se ha registrado ningún cobro.</div>
      ) : (
        <div className="rounded-xl border border-gray-100 bg-white overflow-hidden">
          <table className="w-full text-[13px]">
            <thead>
              <tr className="border-b border-gray-100 text-left text-[11px] uppercase tracking-wide text-gray-400">
                <th className="px-5 py-2.5 font-medium">Fecha</th>
                <th className="px-3 py-2.5 font-medium">Chofer</th>
                <th className="px-3 py-2.5 font-medium">Sentido</th>
                <th className="px-3 py-2.5 font-medium text-right">Importe</th>
                <th className="px-3 py-2.5 font-medium">Método</th>
                <th className="px-3 py-2.5 font-medium">Registró</th>
                <th className="px-5 py-2.5" />
              </tr>
            </thead>
            <tbody>
              {historial.map((c) => (
                <tr key={c.id} className="border-b border-gray-50 table-row-hover">
                  <td className="px-5 py-2.5 text-gray-600">{formatDate(c.createdAt)}</td>
                  <td className="px-3 py-2.5 text-gray-900">{c.driver?.name ?? '—'}</td>
                  <td className="px-3 py-2.5 text-gray-600">{c.amountCents >= 0 ? 'El chofer pagó' : 'URBONT pagó'}</td>
                  <td className="px-3 py-2.5 text-right font-medium text-gray-900">{formatCurrency(Math.abs(c.amountCents) / 100)}</td>
                  <td className="px-3 py-2.5 text-gray-600">
                    {etiquetaMetodoDeSaldo(c.method)}{c.reference ? ` · ${c.reference}` : ''}
                  </td>
                  <td className="px-3 py-2.5 text-gray-500">{c.createdBy}</td>
                  <td className="px-5 py-2.5 text-right">
                    <span className="inline-flex items-center gap-3">
                      <BotonRecibo<DatosReciboDeCobro> ruta={`/recibos/cobros/${c.id}`} armar={documentoReciboDeCobro} />
                      {c.hasDocument && (
                        <button onClick={() => void abrirComprobante(c.id)} className="inline-flex items-center gap-1 text-[12px] text-(--brand) hover:underline">
                          <FileText className="w-3.5 h-3.5" /> Comprobante
                        </button>
                      )}
                    </span>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}
    </section>
  );
}
