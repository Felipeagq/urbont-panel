'use client';

/**
 * Crear o editar una campaña, con el simulador al lado.
 *
 * El simulador no calcula nada aquí: le pregunta al servidor
 * (`POST /campaigns/simulate`), que usa la misma cuenta con la que cobra. Así lo
 * que se ve es exactamente lo que va a pasar. Se pide al dejar de teclear.
 *
 * Dos tipos: el código de una empresa registrada, o una promoción de Urbont
 * (Navidad, una temporada) sin empresa, cuyo descuento asume Urbont entero.
 *
 * Guardar nunca se bloquea por el margen: si pierde, se avisa y se guarda igual.
 * Bloquear la campaña es una decisión aparte, desde la lista.
 */

import { useEffect, useState } from 'react';
import { adminFetch } from '@/lib/api';
import {
  borradorDeCampana, borradorVacio, COLOR_SEMAFORO, cuerpoDelBorrador, pct, semaforo, tasasDelBorrador, TIPOS_DE_SERVICIO, usd,
  type Advertencia, type Borrador, type Campana, type Desglose, type TipoDeCampana, type TipoDeServicio,
} from '@/lib/campaigns';
import {
  ETIQUETA_ESTADO_CUENTA, OPCIONES_QUIEN_ASUME, quienAsume, rebateDe,
  type CuentaEnLista, type QuienAsume,
} from '@/lib/corporateAccounts';
import { AlertTriangle, Calculator, Loader2, Sparkles, X } from 'lucide-react';

interface Simulacion {
  breakdown: Desglose;
  warnings: Advertencia[];
  referenceWarnings?: Advertencia[];
  taxPct: number;
  processing: { percent: number; fixedUsd: number } | null;
}

/** Los campos de texto del borrador (todos menos la lista de servicios). */
type CampoDeTexto = Exclude<keyof Borrador, 'serviceTypes' | 'kind'>;

const OPCIONES_TIPO: Array<{ id: TipoDeCampana; etiqueta: string; ayuda: string }> = [
  { id: 'corporate', etiqueta: 'De una empresa', ayuda: 'Hotel, compañía o evento con acuerdo. Se activa con la empresa aprobada.' },
  { id: 'promotion', etiqueta: 'Promoción de Urbont', ayuda: 'Navidad, Black Friday, una temporada. Sin empresa: el descuento lo asume Urbont.' },
];

/** Clave estable para `useEffect` (ver abajo). */
const SIN_EMPRESAS: CuentaEnLista[] = [];

const CAMPOS_NUMERO: Array<{ k: CampoDeTexto; label: string; sufijo?: string; prefijo?: string; ayuda?: string }> = [
  { k: 'discountPct', label: 'Descuento', sufijo: '%', ayuda: 'Sobre el recorrido (base + distancia + tiempo). Máx. 90 %.' },
  { k: 'retentionPct', label: 'Comisión de Urbont (retención)', sufijo: '%', ayuda: 'Sustituye a la comisión global en estos viajes. Máx. 50 %.' },
  { k: 'minMarginUsd', label: 'Margen mínimo por viaje', prefijo: '$', ayuda: 'Por debajo, el viaje queda marcado en el reporte.' },
  { k: 'minMarginPct', label: 'Margen mínimo', sufijo: '%', ayuda: 'Sobre la tarifa con descuento. Opcional.' },
  { k: 'maxServices', label: 'Máximo de servicios', ayuda: 'Total de la campaña. Vacío = sin límite.' },
  { k: 'maxPerUser', label: 'Límite por usuario', ayuda: 'Vacío = sin límite.' },
];

export default function DialogoDeCampana({
  campana,
  tipoInicial = 'corporate',
  bookingFee,
  onClose,
  onGuardada,
}: {
  campana: Campana | null;
  /** El tipo de una campaña nueva. */
  tipoInicial?: TipoDeCampana;
  /** El booking vigente, para el simulador. */
  bookingFee: number;
  onClose: () => void;
  onGuardada: (c: Campana, warnings: Advertencia[]) => void;
}) {
  const editando = campana !== null;
  const [b, setB] = useState<Borrador>(() => (campana ? borradorDeCampana(campana) : borradorVacio(tipoInicial)));
  const [guardando, setGuardando] = useState(false);
  const [error, setError] = useState<{ message: string; field?: string } | null>(null);
  const [empresas, setEmpresas] = useState<CuentaEnLista[] | null>(null);
  const [generando, setGenerando] = useState(false);
  // La empresa y el tipo sólo se cambian en borrador (ACCOUNT_LOCKED, KIND_LOCKED).
  const empresaFija = editando && campana!.status !== 'draft';
  const promocion = b.kind === 'promotion';

  useEffect(() => {
    adminFetch('/corporate-accounts')
      .then((r) => setEmpresas(r.accounts as CuentaEnLista[]))
      .catch(() => setEmpresas(SIN_EMPRESAS));
  }, []);

  const empresa = promocion ? null : empresas?.find((x) => x.id === b.accountId) ?? null;
  const quien: QuienAsume = quienAsume(b.companyRebatePct);

  async function generarCodigo() {
    setGenerando(true);
    try {
      const nombre = empresa?.displayName ?? b.companyName;
      const r = await adminFetch(`/campaigns/generate-code?name=${encodeURIComponent(nombre)}`);
      setB((x) => ({ ...x, code: String(r.code) }));
    } catch (err) {
      setError({ message: err instanceof Error ? err.message : 'No se pudo generar el código', field: 'code' });
    } finally {
      setGenerando(false);
    }
  }

  // El simulador: un viaje de ejemplo que el admin puede cambiar.
  const [ride, setRide] = useState('100');
  const [booking, setBooking] = useState(String(bookingFee));
  const [metodo, setMetodo] = useState<'card' | 'cash'>('card');
  const [sim, setSim] = useState<Simulacion | null>(null);
  const [simError, setSimError] = useState<string | null>(null);
  const [simulando, setSimulando] = useState(false);

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => { if (e.key === 'Escape' && !guardando) onClose(); };
    window.addEventListener('keydown', onKey);
    const anterior = document.body.style.overflow;
    document.body.style.overflow = 'hidden';
    return () => { window.removeEventListener('keydown', onKey); document.body.style.overflow = anterior; };
  }, [guardando, onClose]);

  const tasas = tasasDelBorrador(b);
  const claveSim = JSON.stringify([tasas, ride, booking, metodo]);
  useEffect(() => {
    if (!tasas || !(Number(ride) > 0)) { setSim(null); setSimError(null); return; }
    const t = setTimeout(async () => {
      setSimulando(true);
      try {
        const r = await adminFetch('/campaigns/simulate', {
          method: 'POST',
          body: JSON.stringify({ campaign: tasas, ride: Number(ride), bookingFee: booking === '' ? undefined : Number(booking), paymentMethod: metodo }),
        });
        setSim(r as Simulacion);
        setSimError(null);
      } catch (e) {
        setSim(null);
        setSimError(e instanceof Error ? e.message : 'No se pudo simular');
      } finally {
        setSimulando(false);
      }
    }, 350);
    return () => clearTimeout(t);
    // claveSim resume todo lo que cambia la simulación.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [claveSim]);

  const cambiar = (k: CampoDeTexto, v: string) => setB((x) => ({ ...x, [k]: v }));
  // Pasar a promoción quita la empresa y la devolución (el nombre era el de la empresa).
  const cambiarTipo = (kind: TipoDeCampana) => setB((x) => (x.kind === kind ? x : kind === 'promotion'
    ? { ...x, kind, accountId: '', companyRebatePct: '0', companyName: x.accountId ? '' : x.companyName }
    : { ...x, kind }));
  const alternarServicio = (t: TipoDeServicio) => setB((x) => ({
    ...x,
    serviceTypes: x.serviceTypes.includes(t) ? x.serviceTypes.filter((s) => s !== t) : [...x.serviceTypes, t],
  }));

  async function guardar(e: React.FormEvent) {
    e.preventDefault();
    setGuardando(true);
    setError(null);
    try {
      const r = await adminFetch(editando ? `/campaigns/${campana!.id}` : '/campaigns', {
        method: editando ? 'PATCH' : 'POST',
        body: JSON.stringify(cuerpoDelBorrador(b)),
      });
      onGuardada(r.campaign as Campana, (r.warnings ?? []) as Advertencia[]);
    } catch (err) {
      const data = (err as { data?: { field?: string } }).data;
      setError({ message: err instanceof Error ? err.message : 'No se pudo guardar', field: data?.field });
    } finally {
      setGuardando(false);
    }
  }

  const clase = (k: string) =>
    `mt-1 block w-full rounded-lg border px-3 py-2 text-[13px] text-gray-900 focus:outline-none focus:ring-2 focus:ring-(--brand)/30 ${
      error?.field === k ? 'border-red-300' : 'border-gray-200'
    }`;

  const d = sim?.breakdown;
  const color = d ? COLOR_SEMAFORO[semaforo(d)] : 'bg-gray-50 border-gray-200 text-gray-500';

  return (
    <div className="fixed inset-0 z-[70] flex items-center justify-center bg-black/40 p-4 backdrop-blur-[1px]">
      <form
        role="dialog"
        aria-modal="true"
        aria-labelledby="dialogo-campana-titulo"
        onSubmit={guardar}
        noValidate
        className="flex max-h-[94vh] w-[60rem] max-w-full flex-col overflow-hidden rounded-2xl bg-white shadow-xl"
      >
        <div className="flex items-center gap-3 border-b border-gray-100 px-6 py-4">
          <h2 id="dialogo-campana-titulo" className="grow text-[15px] font-semibold text-gray-900">
            {editando ? `Editar ${campana!.code}` : promocion ? 'Nueva promoción' : 'Nueva campaña de empresa'}
          </h2>
          <button type="button" onClick={onClose} disabled={guardando} aria-label="Cerrar"
            className="rounded-lg p-1.5 text-gray-400 hover:bg-gray-100 hover:text-gray-600 disabled:opacity-40">
            <X className="h-4 w-4" />
          </button>
        </div>

        <div className="grid grow grid-cols-1 gap-6 overflow-y-auto px-6 py-5 lg:grid-cols-[1fr_20rem]">
          {/* ── Datos de la campaña ── */}
          <div className="space-y-4">
            <fieldset>
              <legend className="text-[12px] font-medium text-gray-600">Tipo de código</legend>
              <div className="mt-2 grid grid-cols-1 gap-2 sm:grid-cols-2">
                {OPCIONES_TIPO.map((o) => (
                  <label key={o.id} className={`flex items-start gap-2 rounded-lg border px-3 py-2 ${empresaFija ? 'opacity-60' : 'cursor-pointer hover:bg-gray-50'} ${b.kind === o.id ? 'border-(--brand)' : 'border-gray-200'}`}>
                    <input type="radio" name="tipo-de-codigo" checked={b.kind === o.id} disabled={empresaFija}
                      onChange={() => cambiarTipo(o.id)} className="mt-0.5 h-4 w-4 accent-(--brand)" />
                    <span>
                      <span className="block text-[13px] font-medium text-gray-800">{o.etiqueta}</span>
                      <span className="block text-[11px] text-gray-400">{o.ayuda}</span>
                    </span>
                  </label>
                ))}
              </div>
              {empresaFija && <span className="mt-1 block text-[11px] text-gray-400">El tipo sólo se cambia mientras está en borrador.</span>}
            </fieldset>

            <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
              {promocion ? (
                <label className="block text-[12px] font-medium text-gray-600">
                  Nombre de la promoción
                  <input value={b.companyName} onChange={(e) => cambiar('companyName', e.target.value)} maxLength={120}
                    autoFocus placeholder="Navidad 2026" className={clase('companyName')} />
                  <span className="mt-1 block text-[11px] font-normal text-gray-400">Es lo que ve el pasajero al aplicar el código.</span>
                </label>
              ) : (
              <label className="block text-[12px] font-medium text-gray-600">
                Empresa
                <select value={b.accountId} onChange={(e) => cambiar('accountId', e.target.value)} disabled={empresaFija || empresas === null}
                  autoFocus className={clase('accountId')}>
                  <option value="">{empresas === null ? 'Cargando…' : editando && !campana!.accountId ? `Sin empresa (${campana!.companyName})` : 'Elige una empresa registrada'}</option>
                  {(empresas ?? []).map((x) => (
                    <option key={x.id} value={x.id}>{x.displayName} · {ETIQUETA_ESTADO_CUENTA[x.status]}</option>
                  ))}
                </select>
                <span className="mt-1 block text-[11px] font-normal text-gray-400">
                  {empresaFija
                    ? 'La empresa sólo se cambia mientras la campaña está en borrador.'
                    : empresa && empresa.status !== 'approved'
                      ? 'Se puede preparar, pero no activar hasta que la empresa esté aprobada.'
                      : 'Regístrala antes en la pestaña Empresas.'}
                </span>
              </label>
              )}
              <label className="block text-[12px] font-medium text-gray-600">
                {promocion ? 'Detalle' : 'Evento'} <span className="font-normal text-gray-400">(opcional)</span>
                <input value={b.eventName} onChange={(e) => cambiar('eventName', e.target.value)} maxLength={120}
                  placeholder={promocion ? 'Para todos los pasajeros' : 'Convención 2027'} className={clase('eventName')} />
              </label>
              <label className="block text-[12px] font-medium text-gray-600">
                Código
                <div className="flex gap-2">
                  <input value={b.code} onChange={(e) => cambiar('code', e.target.value.toUpperCase())} maxLength={32}
                    placeholder={promocion ? 'NAVIDAD26' : 'OCEAN20'} className={`${clase('code')} font-mono uppercase`} />
                  <button type="button" onClick={generarCodigo} disabled={generando || (!empresa && !b.companyName.trim())}
                    title={promocion ? 'Generar un código con el nombre de la promoción' : 'Generar un código exclusivo para la empresa'}
                    className="mt-1 flex shrink-0 items-center gap-1 rounded-lg border border-gray-200 px-2.5 text-[12px] text-gray-700 hover:bg-gray-50 disabled:opacity-40">
                    {generando ? <Loader2 className="h-3.5 w-3.5 animate-spin" /> : <Sparkles className="h-3.5 w-3.5" />} Generar
                  </button>
                </div>
                <span className="mt-1 block text-[11px] font-normal text-gray-400">3 a 32 letras, números, - o _. Lo teclea el pasajero.</span>
              </label>
              <div />
              <label className="block text-[12px] font-medium text-gray-600">
                Inicio <span className="font-normal text-gray-400">(opcional)</span>
                <input type="datetime-local" value={b.startsAt} onChange={(e) => cambiar('startsAt', e.target.value)} className={clase('startsAt')} />
              </label>
              <label className="block text-[12px] font-medium text-gray-600">
                Expiración <span className="font-normal text-gray-400">(opcional)</span>
                <input type="datetime-local" value={b.expiresAt} onChange={(e) => cambiar('expiresAt', e.target.value)} className={clase('expiresAt')} />
              </label>
            </div>

            <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
              {CAMPOS_NUMERO.map(({ k, label, sufijo, prefijo, ayuda }) => (
                <label key={k} className="block text-[12px] font-medium text-gray-600">
                  {label}
                  <div className="relative">
                    {prefijo && <span className="pointer-events-none absolute left-3 top-1/2 mt-0.5 -translate-y-1/2 text-[13px] text-gray-400">{prefijo}</span>}
                    <input value={b[k]} onChange={(e) => cambiar(k, e.target.value)} inputMode="decimal"
                      className={`${clase(k)} tabular-nums ${prefijo ? 'pl-6' : ''} ${sufijo ? 'pr-8' : ''}`} />
                    {sufijo && <span className="pointer-events-none absolute right-3 top-1/2 mt-0.5 -translate-y-1/2 text-[13px] text-gray-400">{sufijo}</span>}
                  </div>
                  {ayuda && <span className="mt-1 block text-[11px] font-normal text-gray-400">{ayuda}</span>}
                </label>
              ))}
            </div>

            {/* ── Quién asume el costo del descuento ── */}
            {promocion ? (
              <p className="rounded-lg border border-gray-200 bg-gray-50 px-3 py-2 text-[12px] text-gray-600">
                En una promoción el descuento lo asume <span className="font-medium text-gray-800">Urbont</span>: no hay empresa a la que facturarle.
              </p>
            ) : (
            <fieldset>
              <legend className="text-[12px] font-medium text-gray-600">¿Quién asume el costo del descuento?</legend>
              <div className="mt-2 grid grid-cols-1 gap-2 sm:grid-cols-3">
                {OPCIONES_QUIEN_ASUME.map((o) => (
                  <label key={o.id} className={`flex cursor-pointer items-start gap-2 rounded-lg border px-3 py-2 hover:bg-gray-50 ${quien === o.id ? 'border-(--brand)' : 'border-gray-200'}`}>
                    <input type="radio" name="quien-asume" checked={quien === o.id}
                      onChange={() => cambiar('companyRebatePct', rebateDe(o.id, b.companyRebatePct))}
                      className="mt-0.5 h-4 w-4 accent-(--brand)" />
                    <span>
                      <span className="block text-[13px] font-medium text-gray-800">{o.etiqueta}</span>
                      <span className="block text-[11px] text-gray-400">{o.ayuda}</span>
                    </span>
                  </label>
                ))}
              </div>
              {quien === 'shared' && (
                <label className="mt-2 block max-w-[14rem] text-[12px] font-medium text-gray-600">
                  Parte que asume la empresa
                  <div className="relative">
                    <input value={b.companyRebatePct} onChange={(e) => cambiar('companyRebatePct', e.target.value)} inputMode="decimal"
                      className={`${clase('companyRebatePct')} pr-8 tabular-nums`} />
                    <span className="pointer-events-none absolute right-3 top-1/2 mt-0.5 -translate-y-1/2 text-[13px] text-gray-400">%</span>
                  </div>
                  <span className="mt-1 block text-[11px] font-normal text-gray-400">Del descuento. Se le factura a la empresa en el reporte contable.</span>
                </label>
              )}
            </fieldset>
            )}

            {/* ── Servicios en los que vale el código ── */}
            <fieldset>
              <legend className="text-[12px] font-medium text-gray-600">Servicios donde se puede usar</legend>
              <span className="mt-0.5 block text-[11px] text-gray-400">
                El pasajero ve el campo del código en el pago de cada servicio, y el valet al despachar. Si el viaje no es de un servicio marcado, el código se rechaza.
              </span>
              <div className={`mt-2 grid grid-cols-1 gap-2 sm:grid-cols-2 ${error?.field === 'serviceTypes' ? 'rounded-lg ring-1 ring-red-300 p-1' : ''}`}>
                {TIPOS_DE_SERVICIO.map((t) => (
                  <label key={t.id} className="flex cursor-pointer items-start gap-2 rounded-lg border border-gray-200 px-3 py-2 hover:bg-gray-50">
                    <input
                      type="checkbox"
                      checked={b.serviceTypes.includes(t.id)}
                      onChange={() => alternarServicio(t.id)}
                      className="mt-0.5 h-4 w-4 accent-(--brand)"
                    />
                    <span>
                      <span className="block text-[13px] font-medium text-gray-800">{t.etiqueta}</span>
                      <span className="block text-[11px] text-gray-400">{t.ayuda}</span>
                    </span>
                  </label>
                ))}
              </div>
              {b.serviceTypes.length === 0 && (
                <span className="mt-1 block text-[11px] text-red-600">Marca al menos un servicio.</span>
              )}
            </fieldset>

            {error && (
              <div role="alert" className="flex items-start gap-2 rounded-lg border border-red-100 bg-red-50 px-3 py-2.5 text-[13px] text-red-700">
                <AlertTriangle className="mt-0.5 h-4 w-4 shrink-0" />
                <span>{error.message}</span>
              </div>
            )}
          </div>

          {/* ── Simulador ── */}
          <aside className="space-y-3">
            <div className="flex items-center gap-2 text-[13px] font-semibold text-gray-900">
              <Calculator className="h-4 w-4 text-(--brand)" /> Simulador
              {simulando && <Loader2 className="h-3.5 w-3.5 animate-spin text-gray-400" />}
            </div>
            <div className="grid grid-cols-2 gap-2">
              <label className="block text-[11px] font-medium text-gray-500">
                Recorrido (USD)
                <input value={ride} onChange={(e) => setRide(e.target.value)} inputMode="decimal" className={clase('ride')} />
              </label>
              <label className="block text-[11px] font-medium text-gray-500">
                Booking (USD)
                <input value={booking} onChange={(e) => setBooking(e.target.value)} inputMode="decimal" className={clase('bookingFee')} />
              </label>
            </div>
            <div className="flex gap-1 rounded-lg bg-gray-100 p-1 text-[12px]">
              {(['card', 'cash'] as const).map((m) => (
                <button key={m} type="button" onClick={() => setMetodo(m)}
                  className={`flex-1 rounded-md px-2 py-1 font-medium ${metodo === m ? 'bg-white text-gray-900 shadow-sm' : 'text-gray-500'}`}>
                  {m === 'card' ? 'Tarjeta' : 'Efectivo'}
                </button>
              ))}
            </div>

            {!tasas && <p className="text-[12px] text-gray-400">Escribe el descuento y la retención para ver el desglose.</p>}
            {simError && <p className="text-[12px] text-red-600">{simError}</p>}
            {d && (
              <div className={`space-y-1 rounded-xl border p-3 text-[12px] ${color}`}>
                <Fila k="Tarifa original" v={usd(d.fare)} />
                <Fila k={`Descuento (${pct(Number(b.discountPct))} del recorrido)`} v={`−${usd(d.discount)}`} />
                <Fila k="Tarifa con descuento" v={usd(d.discountedFare)} />
                <Fila k={`Impuesto (${pct(sim!.taxPct)})`} v={`+${usd(d.tax)}`} />
                <Fila k="Paga el pasajero" v={usd(d.charged)} fuerte />
                <hr className="my-1 border-current/20" />
                <Fila k={`Chofer (retención ${pct(d.retentionPct)} sobre la original)`} v={usd(d.driverPayout)} />
                {d.valet > 0 && <Fila k="Valet" v={usd(d.valet)} />}
                <Fila k="Urbont antes de procesar" v={usd(d.urbontCommission)} />
                <Fila k={sim!.processing ? `Procesamiento (${pct(sim!.processing.percent)} + ${usd(sim!.processing.fixedUsd)})` : 'Procesamiento (efectivo)'} v={`−${usd(d.processing)}`} />
                {d.rebate > 0 && <Fila k="Lo asume la empresa" v={`+${usd(d.rebate)}`} />}
                <Fila k={`Margen (${pct(d.marginPct)})`} v={usd(d.margin)} fuerte />
              </div>
            )}
            {sim && [...sim.warnings, ...(sim.referenceWarnings ?? [])].map((w, i) => (
              <p key={i} className="flex items-start gap-1.5 text-[12px] text-amber-700">
                <AlertTriangle className="mt-0.5 h-3.5 w-3.5 shrink-0" /> {w.message}
              </p>
            ))}
            <p className="text-[11px] leading-relaxed text-gray-400">
              El impuesto es del estado: el pasajero lo paga aparte y no entra en el margen. El chofer cobra lo mismo con o sin descuento.
            </p>
          </aside>
        </div>

        <div className="flex items-center justify-between gap-3 border-t border-gray-100 bg-gray-50/60 px-6 py-4">
          <span className="text-[11px] text-gray-400">
            {editando ? 'Los viajes ya cobrados conservan sus condiciones.' : 'Se crea en borrador: actívala desde la lista.'}
          </span>
          <div className="flex shrink-0 items-center gap-2">
            <button type="button" onClick={onClose} disabled={guardando}
              className="rounded-lg border border-gray-200 bg-white px-4 py-2 text-[13px] font-medium text-gray-700 hover:bg-gray-50 disabled:opacity-50">
              Cancelar
            </button>
            <button type="submit" disabled={guardando || b.serviceTypes.length === 0 || (promocion ? !b.companyName.trim() : !editando && !b.accountId)} className="btn-primary flex items-center gap-2 text-[13px] disabled:opacity-50">
              {guardando && <Loader2 className="h-3.5 w-3.5 animate-spin" />}
              {editando ? 'Guardar cambios' : 'Crear campaña'}
            </button>
          </div>
        </div>
      </form>
    </div>
  );
}

function Fila({ k, v, fuerte }: { k: string; v: string; fuerte?: boolean }) {
  return (
    <div className={`flex justify-between gap-2 ${fuerte ? 'font-semibold' : ''}`}>
      <span>{k}</span>
      <span className="tabular-nums">{v}</span>
    </div>
  );
}
