'use client';

/**
 * «Por cobrar» — lo que cada chofer le debe a URBONT por los viajes que cobró
 * en mano («Pago al finalizar»: efectivo, transferencia o el Tap to Pay de su
 * app). El monto es lo que le queda a URBONT: comisión + impuesto.
 *
 * Va aparte de «Pagar a mano» a propósito: aquel libro nace de cobros con
 * tarjeta en el procesador; éste, de dinero que nunca pasó por ninguno.
 *
 * Las mismas reglas que «Pagar a mano»:
 *  1. **El importe no se escribe.** Se salda todo lo pendiente del chofer, y el
 *     servidor lo vuelve a sumar y rechaza el cobro si cambió (`BALANCE_CHANGED`).
 *  2. **Registrar es solo del owner.** `finance` ve saldos e historial.
 *  3. **Esto no mueve dinero.** Solo deja constancia de que ya ocurrió.
 */

import { useCallback, useEffect, useState } from 'react';
import { adminFetch } from '@/lib/api';
import { formatCurrency, formatDate } from '@/lib/utils';
import { useAuth } from '@/contexts/AuthContext';
import { tienePermisosDeOwner } from '@/lib/roles';
import {
  FORMAS_DE_COBRO, METODOS_DE_SALDO, etiquetaDeApunte, etiquetaDeDeuda, etiquetaMetodoDeSaldo,
  sentidoDelSaldo, textoDelBotonDeSaldo, textoDelSaldo, totales,
} from '@/lib/porCobrar';
import { Skeleton } from '@/components/ui/skeleton';
import { toast } from 'sonner';
import { AlertTriangle, Car, ChevronDown, ChevronRight, FileText, FileUp, Loader2, RefreshCw, UserX, X } from 'lucide-react';

interface Persona { name: string; email: string | null; phone: string | null }
interface Saldo {
  driverId: string;
  saldoCents: number;
  apuntes: number;
  viajes: number;
  desde: string | null;
  hasta: string | null;
  driver: Persona;
}
interface Apunte {
  id: string;
  kind: string;
  amountCents: number;
  rideId: string;
  debtKind: string | null;
  collectedAmount: number | null;
  collectedVia: string | null;
  when: string;
  pickup: string | null;
  dropoff: string | null;
}
interface Cobro {
  id: string;
  driver: Persona | null;
  amountCents: number;
  method: string;
  reference: string | null;
  note: string | null;
  hasDocument: boolean;
  createdBy: string;
  createdAt: string;
  entries: number;
}
interface Deuda {
  id: string;
  kind: string;
  amount: number;
  status: string;
  createdAt: string;
  passenger: Persona | null;
  driver: Persona | null;
}

async function subirComprobante(driverId: string, archivo: File): Promise<string> {
  const permiso = await adminFetch(`/receivables/${driverId}/receipt-url`, {
    method: 'POST',
    body: JSON.stringify({ mimeType: archivo.type }),
  }) as { uploadUrl: string; path: string; headers: Record<string, string> };
  if (archivo.size > 10 * 1024 * 1024) throw new Error('El comprobante no puede pasar de 10 MB.');
  // Va directo al almacenamiento con la URL firmada, sin el token de admin.
  const res = await fetch(permiso.uploadUrl, { method: 'PUT', headers: permiso.headers, body: archivo });
  if (!res.ok) throw new Error('No se pudo subir el comprobante.');
  return permiso.path;
}

export default function PorCobrar() {
  const { user } = useAuth();
  const esOwner = tienePermisosDeOwner(user?.role);
  const [saldos, setSaldos] = useState<Saldo[]>([]);
  const [historial, setHistorial] = useState<Cobro[]>([]);
  const [deudas, setDeudas] = useState<Deuda[]>([]);
  const [cargando, setCargando] = useState(true);
  const [actualizando, setActualizando] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const cargar = useCallback(async () => {
    setActualizando(true);
    setError(null);
    try {
      const [s, h, d] = await Promise.all([
        adminFetch('/receivables'),
        // El historial y las deudas no bloquean los saldos si fallan.
        adminFetch('/receivables/history').catch(() => ({ settlements: [] })),
        adminFetch('/receivables/passenger-debts?status=pending').catch(() => ({ debts: [] })),
      ]);
      setSaldos(Array.isArray(s?.balances) ? s.balances : []);
      setHistorial(Array.isArray(h?.settlements) ? h.settlements : []);
      setDeudas(Array.isArray(d?.debts) ? d.debts : []);
    } catch (e) {
      setError(e instanceof Error ? e.message : 'No se pudo cargar «Por cobrar».');
    } finally {
      setCargando(false);
      setActualizando(false);
    }
  }, []);
  useEffect(() => { void cargar(); }, [cargar]);

  if (cargando) return <div className="p-6 space-y-3">{[0, 1, 2].map((i) => <Skeleton key={i} className="h-16 w-full" />)}</div>;

  const { nosDebenCents, debemosCents } = totales(saldos);

  const abrirComprobante = async (id: string) => {
    try {
      const { url } = await adminFetch(`/receivables/history/${id}/document`);
      window.open(url, '_blank', 'noopener');
    } catch (e) {
      toast.error(e instanceof Error ? e.message : 'No se pudo abrir el comprobante');
    }
  };

  const perdonar = async (d: Deuda) => {
    if (!window.confirm(`¿Perdonar ${formatCurrency(d.amount)} (${etiquetaDeDeuda(d.kind)}) a ${d.passenger?.name ?? 'este pasajero'}? Ya no se le sumará a su próximo viaje.`)) return;
    try {
      await adminFetch(`/receivables/passenger-debts/${d.id}/waive`, { method: 'POST' });
      toast.success('Deuda perdonada');
      await cargar();
    } catch (e) {
      toast.error(e instanceof Error ? e.message : 'No se pudo perdonar la deuda');
    }
  };

  return (
    <div className="p-6 space-y-6">
      {error && (
        <div className="flex items-start gap-2 rounded-lg bg-red-50 border border-red-100 p-3 text-[13px] text-red-700">
          <AlertTriangle className="w-4 h-4 mt-0.5 shrink-0" />
          <span>{error}</span>
        </div>
      )}

      <div className="flex flex-wrap items-center gap-4">
        <div className="rounded-xl border border-gray-100 bg-white px-5 py-4">
          <div className="text-[11px] uppercase tracking-wide text-gray-400">Los choferes le deben a URBONT</div>
          <div className="text-2xl font-semibold text-gray-900">{formatCurrency(nosDebenCents / 100)}</div>
          <div className="text-[12px] text-gray-500">Comisión + impuesto de los viajes con «Pago al finalizar»</div>
        </div>
        {debemosCents > 0 && (
          <div className="rounded-xl border border-gray-100 bg-white px-5 py-4">
            <div className="text-[11px] uppercase tracking-wide text-gray-400">URBONT les debe</div>
            <div className="text-2xl font-semibold text-gray-900">{formatCurrency(debemosCents / 100)}</div>
            <div className="text-[12px] text-gray-500">Su parte de cargos que cobró otro chofer</div>
          </div>
        )}
        <button
          onClick={() => void cargar()}
          className="ml-auto flex items-center gap-1.5 text-[13px] text-gray-500 hover:text-gray-700"
        >
          <RefreshCw className={`w-3.5 h-3.5 ${actualizando ? 'animate-spin' : ''}`} /> Actualizar
        </button>
      </div>

      {saldos.length === 0 ? (
        <div className="rounded-xl border border-gray-100 bg-white p-8 text-center text-[13px] text-gray-500">
          Ningún chofer tiene nada pendiente con URBONT.
        </div>
      ) : (
        <div className="space-y-3">
          {saldos.map((s) => <FilaDeChofer key={s.driverId} saldo={s} esOwner={esOwner} onCambio={cargar} />)}
        </div>
      )}

      {/* Deudas de pasajeros sin tarjeta: se suman a su siguiente viaje con «Pago al finalizar». */}
      <section className="space-y-2">
        <h3 className="text-[13px] font-semibold text-gray-900">Cargos pendientes de pasajeros</h3>
        <p className="text-[12px] text-gray-500">
          No-show, cancelación tardía o limpieza de un viaje sin tarjeta. Se suman al total de su próximo viaje con
          «Pago al finalizar»; cuando el chofer lo cobra, pasa a su saldo de arriba.
        </p>
        {deudas.length === 0 ? (
          <div className="rounded-xl border border-gray-100 bg-white p-5 text-center text-[13px] text-gray-500">No hay cargos pendientes.</div>
        ) : (
          <div className="rounded-xl border border-gray-100 bg-white divide-y divide-gray-50">
            {deudas.map((d) => (
              <div key={d.id} className="flex items-center gap-3 px-5 py-3 text-[13px]">
                <UserX className="w-4 h-4 text-gray-400 shrink-0" />
                <div className="min-w-0">
                  <div className="font-medium text-gray-900 truncate">{d.passenger?.name ?? '—'}</div>
                  <div className="text-[12px] text-gray-500">
                    {etiquetaDeDeuda(d.kind)} · {formatDate(d.createdAt)}{d.driver ? ` · chofer ${d.driver.name}` : ''}
                  </div>
                </div>
                <div className="ml-auto font-semibold text-gray-900">{formatCurrency(d.amount)}</div>
                {esOwner && (
                  <button onClick={() => void perdonar(d)} className="ml-3 rounded-lg border border-gray-200 px-3 py-1.5 text-[12px] font-medium text-gray-600 hover:bg-gray-50">
                    Perdonar
                  </button>
                )}
              </div>
            ))}
          </div>
        )}
      </section>

      <section className="space-y-2">
        <h3 className="text-[13px] font-semibold text-gray-900">Historial de cobros</h3>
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
                      {c.hasDocument && (
                        <button onClick={() => void abrirComprobante(c.id)} className="inline-flex items-center gap-1 text-[12px] text-(--brand) hover:underline">
                          <FileText className="w-3.5 h-3.5" /> Comprobante
                        </button>
                      )}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </section>
    </div>
  );
}

// ── Un chofer ───────────────────────────────────────────────────────────────

function FilaDeChofer({ saldo, esOwner, onCambio }: { saldo: Saldo; esOwner: boolean; onCambio: () => Promise<void> }) {
  const [abierto, setAbierto] = useState(false);
  const [apuntes, setApuntes] = useState<Apunte[] | null>(null);
  const [dialogo, setDialogo] = useState(false);
  const leDebemos = sentidoDelSaldo(saldo.saldoCents) === 'leDebemos';

  const desplegar = async () => {
    const siguiente = !abierto;
    setAbierto(siguiente);
    if (siguiente && apuntes === null) {
      try {
        const r = await adminFetch(`/receivables/${saldo.driverId}/entries`);
        setApuntes(Array.isArray(r?.entries) ? r.entries : []);
      } catch (e) {
        toast.error(e instanceof Error ? e.message : 'No se pudo cargar el detalle');
        setApuntes([]);
      }
    }
  };

  return (
    <div className="rounded-xl border border-gray-100 bg-white">
      <div className="flex items-center gap-3 px-5 py-4">
        <button onClick={() => void desplegar()} className="flex items-center gap-3 min-w-0 text-left" aria-expanded={abierto}>
          {abierto ? <ChevronDown className="w-4 h-4 text-gray-400 shrink-0" /> : <ChevronRight className="w-4 h-4 text-gray-400 shrink-0" />}
          <Car className="w-4 h-4 text-gray-400 shrink-0" />
          <div className="min-w-0">
            <div className="text-[14px] font-medium text-gray-900 truncate">{saldo.driver?.name ?? saldo.driverId}</div>
            <div className="text-[12px] text-gray-500">
              {saldo.viajes} viaje{saldo.viajes === 1 ? '' : 's'}
              {saldo.desde ? ` · desde ${formatDate(saldo.desde)}` : ''}
            </div>
          </div>
        </button>

        <div className="ml-auto text-right">
          <div className={`text-[16px] font-semibold ${leDebemos ? 'text-amber-700' : 'text-gray-900'}`}>
            {formatCurrency(Math.abs(saldo.saldoCents) / 100)}
          </div>
          <div className="text-[12px] text-gray-500">{textoDelSaldo(saldo.saldoCents)}</div>
        </div>

        {esOwner && (
          <button
            onClick={() => setDialogo(true)}
            className="ml-3 shrink-0 rounded-lg bg-(--brand) px-3.5 py-2 text-[13px] font-medium text-white"
          >
            {textoDelBotonDeSaldo(saldo.saldoCents)}
          </button>
        )}
      </div>

      {abierto && (
        <div className="border-t border-gray-50 px-5 py-3">
          {apuntes === null ? (
            <div className="flex items-center gap-2 text-[12px] text-gray-500"><Loader2 className="w-3.5 h-3.5 animate-spin" /> Cargando…</div>
          ) : apuntes.length === 0 ? (
            <div className="text-[12px] text-gray-500">Sin detalle.</div>
          ) : (
            <table className="w-full text-[12.5px]">
              <thead>
                <tr className="text-left text-[11px] uppercase tracking-wide text-gray-400">
                  <th className="py-1.5 font-medium">Fecha</th>
                  <th className="py-1.5 font-medium">Viaje</th>
                  <th className="py-1.5 font-medium">Concepto</th>
                  <th className="py-1.5 font-medium text-right">Cobró al pasajero</th>
                  <th className="py-1.5 font-medium">Cómo</th>
                  <th className="py-1.5 font-medium text-right">Para URBONT</th>
                </tr>
              </thead>
              <tbody>
                {apuntes.map((a) => (
                  <tr key={a.id} className="border-t border-gray-50">
                    <td className="py-1.5 text-gray-600 whitespace-nowrap">{formatDate(a.when)}</td>
                    <td className="py-1.5 text-gray-600 max-w-[16rem] truncate" title={[a.pickup, a.dropoff].filter(Boolean).join(' → ')}>
                      {a.pickup ?? a.rideId.slice(0, 8)}
                    </td>
                    <td className="py-1.5 text-gray-600">{etiquetaDeApunte(a.kind, a.debtKind)}</td>
                    <td className="py-1.5 text-right text-gray-600">
                      {a.kind === 'ride' && a.collectedAmount != null ? formatCurrency(a.collectedAmount) : '—'}
                    </td>
                    <td className="py-1.5 text-gray-600">{a.kind === 'ride' && a.collectedVia ? (FORMAS_DE_COBRO[a.collectedVia] ?? a.collectedVia) : ''}</td>
                    <td className={`py-1.5 text-right font-medium ${a.amountCents < 0 ? 'text-amber-700' : 'text-gray-900'}`}>
                      {a.amountCents < 0 ? '−' : ''}{formatCurrency(Math.abs(a.amountCents) / 100)}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          )}
        </div>
      )}

      {dialogo && (
        <DialogoDeCobro
          saldo={saldo}
          onClose={() => setDialogo(false)}
          onHecho={async () => { setDialogo(false); setApuntes(null); setAbierto(false); await onCambio(); }}
          onDesactualizado={onCambio}
        />
      )}
    </div>
  );
}

// ── Registrar el cobro ──────────────────────────────────────────────────────

function DialogoDeCobro({
  saldo, onClose, onHecho, onDesactualizado,
}: {
  saldo: Saldo;
  onClose: () => void;
  onHecho: () => Promise<void>;
  onDesactualizado: () => Promise<void>;
}) {
  const leDebemos = sentidoDelSaldo(saldo.saldoCents) === 'leDebemos';
  const [metodo, setMetodo] = useState<string>('zelle');
  const [referencia, setReferencia] = useState('');
  const [nota, setNota] = useState('');
  const [archivo, setArchivo] = useState<File | null>(null);
  const [enviando, setEnviando] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const registrar = async () => {
    setEnviando(true);
    setError(null);
    try {
      // El comprobante va antes: si fallara después, quedaría un cobro sin justificante.
      const documentPath = archivo ? await subirComprobante(saldo.driverId, archivo) : undefined;
      await adminFetch(`/receivables/${saldo.driverId}/settle`, {
        method: 'POST',
        body: JSON.stringify({
          method: metodo,
          reference: referencia.trim() || undefined,
          note: nota.trim() || undefined,
          documentPath,
          // Se salda lo que se vio: si el saldo cambió, el servidor lo rechaza.
          expectedCents: saldo.saldoCents,
        }),
      });
    } catch (e) {
      setError(e instanceof Error ? e.message : 'No se pudo registrar.');
      setEnviando(false);
      void onDesactualizado();
      return;
    }
    // Ya quedó registrado: nada de lo que sigue debe ofrecer reintentar.
    toast.success(leDebemos ? 'Pago al chofer registrado' : 'Cobro registrado');
    await onHecho();
  };

  return (
    <div className="fixed inset-0 z-[70] flex items-center justify-center bg-black/40 p-4 backdrop-blur-[1px]">
      <div role="dialog" aria-modal="true" className="w-[30rem] max-w-full rounded-2xl bg-white shadow-xl">
        <div className="flex items-center justify-between border-b border-gray-100 px-5 py-4">
          <h3 className="text-[15px] font-semibold text-gray-900">{textoDelBotonDeSaldo(saldo.saldoCents)}</h3>
          <button onClick={onClose} disabled={enviando} aria-label="Cerrar" className="text-gray-400 hover:text-gray-600"><X className="w-4 h-4" /></button>
        </div>
        <div className="space-y-4 px-5 py-4 text-[13px]">
          <div className="rounded-xl bg-gray-50 px-4 py-3">
            <div className="text-[12px] text-gray-500">
              {leDebemos ? `URBONT le paga a ${saldo.driver?.name ?? 'este chofer'}` : `${saldo.driver?.name ?? 'Este chofer'} le paga a URBONT`}
            </div>
            <div className="text-2xl font-semibold text-gray-900">{formatCurrency(Math.abs(saldo.saldoCents) / 100)}</div>
            <div className="text-[12px] text-gray-500">Todo lo pendiente: {saldo.apuntes} apunte{saldo.apuntes === 1 ? '' : 's'} de {saldo.viajes} viaje{saldo.viajes === 1 ? '' : 's'}.</div>
          </div>

          <label className="block">
            <span className="text-[12px] font-medium text-gray-700">Cómo se pagó</span>
            <select value={metodo} onChange={(e) => setMetodo(e.target.value)} className="mt-1 w-full rounded-lg border border-gray-200 px-3 py-2">
              {METODOS_DE_SALDO.map((m) => <option key={m.id} value={m.id}>{m.label}</option>)}
            </select>
          </label>
          <label className="block">
            <span className="text-[12px] font-medium text-gray-700">Referencia (opcional)</span>
            <input value={referencia} onChange={(e) => setReferencia(e.target.value)} maxLength={200} className="mt-1 w-full rounded-lg border border-gray-200 px-3 py-2" placeholder="Número de confirmación" />
          </label>
          <label className="block">
            <span className="text-[12px] font-medium text-gray-700">Nota (opcional)</span>
            <textarea value={nota} onChange={(e) => setNota(e.target.value)} maxLength={1000} rows={2} className="mt-1 w-full rounded-lg border border-gray-200 px-3 py-2" />
          </label>
          <label className="flex items-center gap-2 cursor-pointer text-gray-600">
            <FileUp className="w-4 h-4" />
            <span>{archivo ? archivo.name : 'Adjuntar comprobante (PDF o imagen, opcional)'}</span>
            <input type="file" accept="application/pdf,image/png,image/jpeg,image/webp" className="hidden" onChange={(e) => setArchivo(e.target.files?.[0] ?? null)} />
          </label>

          {error && (
            <div className="flex items-start gap-2 rounded-lg bg-red-50 border border-red-100 p-3 text-[12.5px] text-red-700">
              <AlertTriangle className="w-4 h-4 mt-0.5 shrink-0" /><span>{error}</span>
            </div>
          )}
          <p className="text-[12px] text-gray-400">Esto no mueve dinero: solo deja constancia de que ya se pagó.</p>
        </div>
        <div className="flex justify-end gap-2 border-t border-gray-100 px-5 py-3">
          <button onClick={onClose} disabled={enviando} className="rounded-lg px-3.5 py-2 text-[13px] text-gray-600 hover:bg-gray-50">Cancelar</button>
          <button onClick={() => void registrar()} disabled={enviando} className="flex items-center gap-1.5 rounded-lg bg-(--brand) px-3.5 py-2 text-[13px] font-medium text-white disabled:opacity-60">
            {enviando && <Loader2 className="w-3.5 h-3.5 animate-spin" />} Registrar
          </button>
        </div>
      </div>
    </div>
  );
}
