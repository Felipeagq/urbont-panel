'use client';

/**
 * «Cobrar a choferes» — lo que cada chofer le debe a URBONT por los viajes que cobró
 * en mano («Pago al finalizar»: efectivo, transferencia o el Tap to Pay de su
 * app). El monto es lo que le queda a URBONT: comisión + impuesto.
 *
 * Va aparte de «Pagar a choferes» a propósito: aquel libro nace de cobros con
 * tarjeta en el procesador; éste, de dinero que nunca pasó por ninguno.
 *
 * Las mismas reglas que «Pagar a choferes»:
 *  1. **El importe no se escribe.** Se salda todo lo pendiente del chofer, o su
 *     semana más vieja (lunes a domingo, Miami, con `upTo`), y el servidor lo
 *     vuelve a sumar y rechaza el cobro si cambió (`BALANCE_CHANGED`).
 *  2. **Registrar es solo del owner.** `finance` ve saldos e historial.
 *  3. **Esto no mueve dinero.** Solo deja constancia de que ya ocurrió.
 */

import { useCallback, useEffect, useState } from 'react';
import { adminFetch } from '@/lib/api';
import { formatCurrency, formatDate } from '@/lib/utils';
import { useAuth } from '@/contexts/AuthContext';
import { tienePermisosDeOwner } from '@/lib/roles';
import {
  FORMAS_DE_COBRO, METODOS_DE_SALDO, etiquetaDeDeuda,
  sentidoDelSaldo, textoDelBotonDeSaldo, textoDelSaldo, totales, viajesDelDetalle, type ApunteDelDetalle,
} from '@/lib/porCobrar';
import { semanasDeCobro, type SemanaDeCobro } from '@/lib/semanasDePago';
import { Skeleton } from '@/components/ui/skeleton';
import { toast } from 'sonner';
import { AlertTriangle, Car, ChevronDown, ChevronRight, FileUp, Loader2, RefreshCw, UserX, X } from 'lucide-react';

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
type Apunte = ApunteDelDetalle;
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
  const [deudas, setDeudas] = useState<Deuda[]>([]);
  const [cargando, setCargando] = useState(true);
  const [actualizando, setActualizando] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const cargar = useCallback(async () => {
    setActualizando(true);
    setError(null);
    try {
      const [s, d] = await Promise.all([
        adminFetch('/receivables'),
        // Las deudas no bloquean los saldos si fallan.
        adminFetch('/receivables/passenger-debts?status=pending').catch(() => ({ debts: [] })),
      ]);
      setSaldos(Array.isArray(s?.balances) ? s.balances : []);
      setDeudas(Array.isArray(d?.debts) ? d.debts : []);
    } catch (e) {
      setError(e instanceof Error ? e.message : 'No se pudo cargar «Cobrar a choferes».');
    } finally {
      setCargando(false);
      setActualizando(false);
    }
  }, []);
  useEffect(() => { void cargar(); }, [cargar]);

  if (cargando) return <div className="p-6 space-y-3">{[0, 1, 2].map((i) => <Skeleton key={i} className="h-16 w-full" />)}</div>;

  const { nosDebenCents, debemosCents } = totales(saldos);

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

    </div>
  );
}

// ── Un chofer ───────────────────────────────────────────────────────────────

function FilaDeChofer({ saldo, esOwner, onCambio }: { saldo: Saldo; esOwner: boolean; onCambio: () => Promise<void> }) {
  const [abierto, setAbierto] = useState(false);
  const [apuntes, setApuntes] = useState<Apunte[] | null>(null);
  // Qué se registra: todo (sin semana) o la semana más vieja.
  const [dialogo, setDialogo] = useState<null | { semana?: SemanaDeCobro }>(null);
  const leDebemos = sentidoDelSaldo(saldo.saldoCents) === 'leDebemos';
  const semanas = apuntes ? semanasDeCobro(apuntes) : null;
  const variasSemanas = !!semanas && semanas.length > 1;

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
      {/* Toda la fila abre el desglose; el botón de registrar va aparte. */}
      <div
        className="flex items-center gap-3 px-5 py-4 cursor-pointer hover:bg-gray-50/60 rounded-xl"
        onClick={() => void desplegar()}
      >
        <button onClick={(e) => { e.stopPropagation(); void desplegar(); }} className="flex items-center gap-3 min-w-0 text-left" aria-expanded={abierto}>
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
            onClick={(e) => { e.stopPropagation(); setDialogo({}); }}
            className="ml-3 shrink-0 rounded-lg bg-(--brand) px-3.5 py-2 text-[13px] font-medium text-white"
          >
            {variasSemanas ? (leDebemos ? 'Pagar todo' : 'Cobrar todo') : textoDelBotonDeSaldo(saldo.saldoCents)}
          </button>
        )}
      </div>

      {abierto && (
        <div className="border-t border-gray-50 px-5 py-3">
          {semanas === null ? (
            <div className="flex items-center gap-2 text-[12px] text-gray-500"><Loader2 className="w-3.5 h-3.5 animate-spin" /> Cargando…</div>
          ) : semanas.length === 0 ? (
            <div className="text-[12px] text-gray-500">Sin detalle.</div>
          ) : (
            <div className="space-y-2">
              {semanas.map((s, i) => (
                <SemanaDeChofer
                  key={s.clave}
                  semana={s}
                  abiertaDeEntrada={semanas.length === 1}
                  // Se salda en orden: solo la más vieja tiene botón, y solo si hay más de una.
                  boton={esOwner && variasSemanas && i === 0 && s.totalCents !== 0 ? (
                    <button
                      onClick={() => setDialogo({ semana: s })}
                      className="shrink-0 rounded-lg border border-(--brand) px-3 py-1.5 text-[12px] font-medium text-(--brand) hover:bg-(--brand)/5"
                    >
                      {s.totalCents < 0 ? 'Pagar semana' : 'Cobrar semana'}
                    </button>
                  ) : null}
                />
              ))}
              {variasSemanas && (
                <p className="text-[11px] text-gray-400">
                  Las semanas se saldan en orden, empezando por la más vieja. «{leDebemos ? 'Pagar' : 'Cobrar'} todo» salda todas a la vez.
                </p>
              )}
            </div>
          )}
        </div>
      )}

      {dialogo && (
        <DialogoDeCobro
          saldo={saldo}
          semana={dialogo.semana}
          onClose={() => setDialogo(null)}
          onHecho={async () => { setDialogo(null); setApuntes(null); setAbierto(false); await onCambio(); }}
          onDesactualizado={onCambio}
        />
      )}
    </div>
  );
}

// ── Una semana del chofer ───────────────────────────────────────────────────

function SemanaDeChofer({
  semana: s, abiertaDeEntrada, boton,
}: {
  semana: SemanaDeCobro; abiertaDeEntrada: boolean; boton: React.ReactNode;
}) {
  const [abierta, setAbierta] = useState(abiertaDeEntrada);
  const lineas = viajesDelDetalle(s.apuntes).viajes.length;
  return (
    <div className="rounded-lg border border-gray-100">
      <div className="flex items-center gap-3 px-3 py-2.5 cursor-pointer hover:bg-gray-50/60" onClick={() => setAbierta((v) => !v)}>
        {abierta ? <ChevronDown className="w-3.5 h-3.5 text-gray-400 shrink-0" /> : <ChevronRight className="w-3.5 h-3.5 text-gray-400 shrink-0" />}
        <div className="min-w-0">
          <div className="text-[13px] font-medium text-gray-900">Semana del {s.etiqueta}</div>
          <div className="text-[11px] text-gray-500">{lineas} {lineas === 1 ? 'viaje' : 'viajes'}</div>
        </div>
        <div className="ml-auto text-right">
          <div className={`text-[14px] font-semibold ${s.totalCents < 0 ? 'text-amber-700' : 'text-gray-900'}`}>
            {formatCurrency(Math.abs(s.totalCents) / 100)}
          </div>
          <div className="text-[11px] text-gray-500">{textoDelSaldo(s.totalCents)}</div>
        </div>
        <div onClick={(e) => e.stopPropagation()}>{boton}</div>
      </div>
      {abierta && (
        <div className="border-t border-gray-50 px-3 py-2">
          <DesgloseDeViajes apuntes={s.apuntes} />
        </div>
      )}
    </div>
  );
}

// ── El desglose, viaje por viaje ────────────────────────────────────────────

const plata = (cents: number | null) => (cents == null ? '—' : `${cents < 0 ? '−' : ''}${formatCurrency(Math.abs(cents) / 100)}`);

function DesgloseDeViajes({ apuntes }: { apuntes: Apunte[] }) {
  const { viajes, totales: t } = viajesDelDetalle(apuntes);
  return (
    <div className="overflow-x-auto">
      <table className="w-full text-[12.5px]">
        <thead>
          <tr className="text-left text-[11px] uppercase tracking-wide text-gray-400">
            <th className="py-1.5 pr-3 font-medium">Fecha</th>
            <th className="py-1.5 pr-3 font-medium">Recorrido</th>
            <th className="py-1.5 pr-3 font-medium">Cómo pagó</th>
            <th className="py-1.5 pr-3 font-medium text-right">Cobró</th>
            <th className="py-1.5 pr-3 font-medium text-right">Impuesto</th>
            <th className="py-1.5 pr-3 font-medium text-right">Comisión</th>
            <th className="py-1.5 pr-3 font-medium text-right">Extras y cargos</th>
            <th className="py-1.5 pr-3 font-medium text-right">Se queda el chofer</th>
            <th className="py-1.5 font-medium text-right">Para URBONT</th>
          </tr>
        </thead>
        <tbody>
          {viajes.map((v) => (
            <tr key={v.clave} className="border-t border-gray-50 align-top">
              <td className="py-2 pr-3 text-gray-600 whitespace-nowrap">{formatDate(v.when)}</td>
              <td className="py-2 pr-3 text-gray-700 max-w-[18rem]">
                {v.tipo === 'parteDeOtro' ? (
                  <span className="text-amber-700">Su parte de un cargo que cobró otro chofer ({v.cargos.join(', ')})</span>
                ) : (
                  <>
                    <div className="truncate" title={v.pickup ?? undefined}>{v.pickup ?? v.rideId.slice(0, 8)}</div>
                    {v.dropoff && <div className="truncate text-gray-400" title={v.dropoff}>→ {v.dropoff}</div>}
                    {v.cargos.length > 0 && <div className="text-[11px] text-gray-500">Incluye cargo anterior: {v.cargos.join(', ')}</div>}
                  </>
                )}
              </td>
              <td className="py-2 pr-3 text-gray-600">{v.via ? (FORMAS_DE_COBRO[v.via] ?? v.via) : '—'}</td>
              <td className="py-2 pr-3 text-right text-gray-700">{plata(v.cobradoCents)}</td>
              <td className="py-2 pr-3 text-right text-gray-600">{plata(v.impuestoCents)}</td>
              <td className="py-2 pr-3 text-right text-gray-600">{plata(v.comisionCents)}</td>
              <td className="py-2 pr-3 text-right text-gray-600">{v.extrasCents + v.cargosCents ? plata(v.extrasCents + v.cargosCents) : '—'}</td>
              <td className="py-2 pr-3 text-right text-gray-700">{plata(v.quedaChoferCents)}</td>
              <td className={`py-2 text-right font-medium ${v.urbontCents < 0 ? 'text-amber-700' : 'text-gray-900'}`}>{plata(v.urbontCents)}</td>
            </tr>
          ))}
          <tr className="border-t border-gray-200 font-semibold text-gray-900">
            <td className="py-2 pr-3" colSpan={3}>Total · {viajes.length} {viajes.length === 1 ? 'línea' : 'líneas'}</td>
            <td className="py-2 pr-3 text-right">{plata(t.cobradoCents)}</td>
            <td className="py-2 pr-3 text-right">{plata(t.impuestoCents)}</td>
            <td className="py-2 pr-3 text-right">{plata(t.comisionCents)}</td>
            <td className="py-2 pr-3 text-right">{plata(t.extrasCents + t.cargosCents)}</td>
            <td className="py-2 pr-3 text-right">{plata(t.quedaChoferCents)}</td>
            <td className="py-2 text-right">{plata(t.urbontCents)}</td>
          </tr>
        </tbody>
      </table>
    </div>
  );
}

// ── Registrar el cobro ──────────────────────────────────────────────────────

function DialogoDeCobro({
  saldo, semana, onClose, onHecho, onDesactualizado,
}: {
  saldo: Saldo;
  /** Si se salda una sola semana. Sin ella, se salda todo lo pendiente. */
  semana?: SemanaDeCobro;
  onClose: () => void;
  onHecho: () => Promise<void>;
  onDesactualizado: () => Promise<void>;
}) {
  const importeCents = semana ? semana.totalCents : saldo.saldoCents;
  const leDebemos = sentidoDelSaldo(importeCents) === 'leDebemos';
  const lineas = semana ? viajesDelDetalle(semana.apuntes).viajes.length : saldo.viajes;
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
          expectedCents: importeCents,
          // Una semana: lo apuntado hasta su domingo a medianoche en Miami.
          ...(semana ? { upTo: semana.fin } : {}),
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
          <h3 className="text-[15px] font-semibold text-gray-900">{textoDelBotonDeSaldo(importeCents)}</h3>
          <button onClick={onClose} disabled={enviando} aria-label="Cerrar" className="text-gray-400 hover:text-gray-600"><X className="w-4 h-4" /></button>
        </div>
        <div className="space-y-4 px-5 py-4 text-[13px]">
          <div className="rounded-xl bg-gray-50 px-4 py-3">
            <div className="text-[12px] text-gray-500">
              {leDebemos ? `URBONT le paga a ${saldo.driver?.name ?? 'este chofer'}` : `${saldo.driver?.name ?? 'Este chofer'} le paga a URBONT`}
            </div>
            <div className="text-2xl font-semibold text-gray-900">{formatCurrency(Math.abs(importeCents) / 100)}</div>
            <div className="text-[12px] text-gray-500">
              {semana ? `Semana del ${semana.etiqueta}` : 'Todo lo pendiente'}: {lineas} viaje{lineas === 1 ? '' : 's'}.
            </div>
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
