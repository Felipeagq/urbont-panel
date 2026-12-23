'use client';

/**
 * Corporate Accounts & Discounts.
 *
 * Empresas, hoteles y eventos: la empresa se registra con su documentación y se
 * verifica (pestaña Empresas); cada una tiene campañas con un código y un % de
 * descuento, financiado con una retención propia (pestaña Campañas). Una
 * campaña sólo se activa con la empresa aprobada. Las promociones (Navidad, una
 * temporada) son códigos de Urbont sin empresa: se activan sin verificación y el
 * descuento lo asume Urbont. Todas se suspenden con motivo y se
 * reanuda; cancelarla es definitivo. El reporte contable es por empresa y
 * período, exportable a Excel, CSV y PDF.
 *
 * Nada bloquea por el margen: activar una campaña que pierde se avisa y se pide
 * confirmación, pero la decisión es del admin. Bloquear también.
 *
 * El interruptor general está arriba: apagado, ningún código se aplica.
 */

import { useCallback, useEffect, useState } from 'react';
import { useAuth } from '@/contexts/AuthContext';
import { adminFetch } from '@/lib/api';
import {
  COLOR_ESTADO, COLOR_SEMAFORO, ETIQUETA_ESTADO, ETIQUETA_TIPO, etiquetaDeServicios, tipoDe, pct, puedeEditarCampanas, puedeVerCampanas, semaforoDeAdvertencias, usd, vigencia,
  type Advertencia, type Campana, type CampanaConResumen, type TipoDeCampana,
} from '@/lib/campaigns';
import { AlertTriangle, BadgePercent, BarChart3, Ban, Gift, Loader2, Lock, Pause, Pencil, Play, Plus, Power, RefreshCw } from 'lucide-react';
import { toast } from 'sonner';
import DialogoDeCampana from './DialogoDeCampana';
import { ReporteDeCampana, ReportePorEmpresa } from './Reportes';
import Empresas from './Empresas';
import ReporteContable from './ReporteContable';

interface Ajustes { enabled: boolean; taxPct: number; processing: { percent: number; fixedUsd: number }; bookingFee: number }

export default function CampaignsPage() {
  const { user, isLoading: authLoading } = useAuth();
  const puedeEditar = puedeEditarCampanas(user?.role);

  const [tab, setTab] = useState<'empresas' | 'lista' | 'contable' | 'reporte'>('empresas');
  const [campanas, setCampanas] = useState<CampanaConResumen[] | null>(null);
  const [ajustes, setAjustes] = useState<Ajustes | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [cargando, setCargando] = useState(true);

  const [editando, setEditando] = useState<Campana | null | { nueva: TipoDeCampana }>(null);
  const [reporte, setReporte] = useState<Campana | null>(null);
  const [bloqueando, setBloqueando] = useState<Campana | null>(null);
  const [activando, setActivando] = useState<{ campana: Campana; warnings: Advertencia[] } | null>(null);
  const [ocupado, setOcupado] = useState<string | null>(null);

  const cargar = useCallback(() => {
    setCargando(true);
    Promise.all([adminFetch('/campaigns'), adminFetch('/campaigns/settings')])
      .then(([lista, aj]) => { setCampanas(lista.campaigns); setAjustes(aj); setError(null); })
      .catch((e) => setError(e instanceof Error ? e.message : 'No se pudieron cargar las campañas'))
      .finally(() => setCargando(false));
  }, []);

  useEffect(() => { if (puedeVerCampanas(user?.role)) cargar(); }, [user?.role, cargar]);

  if (authLoading) return null;
  if (!puedeVerCampanas(user?.role)) {
    return <p className="p-6 text-sm text-gray-500">No tienes acceso a las cuentas corporativas.</p>;
  }

  async function accion(c: Campana, ruta: string, cuerpo?: unknown) {
    setOcupado(c.id);
    try {
      const r = await adminFetch(`/campaigns/${c.id}/${ruta}`, { method: 'POST', body: cuerpo ? JSON.stringify(cuerpo) : undefined });
      const w = (r.warnings ?? []) as Advertencia[];
      toast.success(`${r.campaign.code}: ${ETIQUETA_ESTADO[r.campaign.status as Campana['status']].toLowerCase()}`);
      w.forEach((x) => toast.warning(x.message));
      cargar();
    } catch (e) {
      toast.error(e instanceof Error ? e.message : 'No se pudo cambiar el estado');
    } finally {
      setOcupado(null);
    }
  }

  /** Antes de activar se miran las advertencias: si hay, se pide confirmación. */
  async function pedirActivar(c: Campana) {
    setOcupado(c.id);
    try {
      const r = await adminFetch(`/campaigns/${c.id}`);
      const w = (r.warnings ?? []) as Advertencia[];
      if (w.length) setActivando({ campana: c, warnings: w });
      else await accion(c, 'activate');
    } catch (e) {
      toast.error(e instanceof Error ? e.message : 'No se pudo revisar la campaña');
    } finally {
      setOcupado(null);
    }
  }

  async function cambiarInterruptor() {
    if (!ajustes) return;
    const nuevo = !ajustes.enabled;
    if (!nuevo && !window.confirm('Al apagarlo, ningún código corporativo se aplica en los cobros nuevos. ¿Apagar?')) return;
    try {
      const r = await adminFetch('/campaigns/settings', { method: 'PUT', body: JSON.stringify({ enabled: nuevo }) });
      setAjustes({ ...ajustes, enabled: r.enabled });
      toast.success(r.enabled ? 'Campañas encendidas' : 'Campañas apagadas');
    } catch (e) {
      toast.error(e instanceof Error ? e.message : 'No se pudo cambiar el interruptor');
    }
  }

  return (
    <div className="space-y-5 p-6">
      <div className="flex flex-wrap items-center gap-3">
        <BadgePercent className="h-5 w-5 text-(--brand)" />
        <h1 className="grow text-lg font-bold text-gray-900">Corporate Accounts & Discounts</h1>
        {tab === 'lista' && (
          <button onClick={cargar} className="btn-outline flex items-center gap-2 text-xs" disabled={cargando}>
            <RefreshCw className={`h-3.5 w-3.5 ${cargando ? 'animate-spin' : ''}`} /> Actualizar
          </button>
        )}
        {puedeEditar && tab === 'lista' && (
          <>
            <button onClick={() => setEditando({ nueva: 'promotion' })} className="btn-outline flex items-center gap-2 text-xs">
              <Gift className="h-3.5 w-3.5" /> Nueva promoción
            </button>
            <button onClick={() => setEditando({ nueva: 'corporate' })} className="btn-primary flex items-center gap-2 text-xs">
              <Plus className="h-3.5 w-3.5" /> Nueva campaña de empresa
            </button>
          </>
        )}
      </div>

      {ajustes && (
        <div className={`flex flex-wrap items-center gap-3 rounded-xl border p-4 ${ajustes.enabled ? 'border-emerald-200 bg-emerald-50' : 'border-amber-200 bg-amber-50'}`}>
          <Power className={`h-4 w-4 ${ajustes.enabled ? 'text-emerald-700' : 'text-amber-700'}`} />
          <div className="grow text-[13px]">
            <p className="font-semibold text-gray-900">
              {ajustes.enabled ? 'Campañas encendidas' : 'Campañas apagadas: ningún código se aplica'}
            </p>
            <p className="text-[12px] text-gray-600">
              Impuesto {pct(ajustes.taxPct)} · procesamiento {pct(ajustes.processing.percent)} + {usd(ajustes.processing.fixedUsd)} · booking {usd(ajustes.bookingFee)}
              {' '}(se editan en Tarifas).
            </p>
          </div>
          {puedeEditar && (
            <button onClick={cambiarInterruptor} className="btn-outline text-xs">
              {ajustes.enabled ? 'Apagar' : 'Encender'}
            </button>
          )}
        </div>
      )}

      <div className="flex gap-1 border-b border-gray-200 text-[13px]">
        {([['empresas', 'Empresas'], ['lista', 'Campañas y códigos'], ['contable', 'Reporte contable'], ['reporte', 'Rentabilidad por evento']] as const).map(([k, label]) => (
          <button key={k} onClick={() => setTab(k)}
            className={`-mb-px border-b-2 px-3 py-2 font-medium ${tab === k ? 'border-(--brand) text-gray-900' : 'border-transparent text-gray-500 hover:text-gray-700'}`}>
            {label}
          </button>
        ))}
      </div>

      {error && (
        <div className="flex items-start gap-2 rounded-lg border border-red-100 bg-red-50 px-3 py-2.5 text-[13px] text-red-700">
          <AlertTriangle className="mt-0.5 h-4 w-4 shrink-0" /> {error}
        </div>
      )}

      {tab === 'empresas' && <Empresas rol={user?.role} />}
      {tab === 'contable' && <ReporteContable />}
      {tab === 'reporte' && <ReportePorEmpresa />}

      {tab === 'lista' && campanas && (
        <div className="overflow-x-auto rounded-xl border border-gray-100 bg-white shadow-[0_1px_3px_rgba(0,0,0,0.05)]">
          <table className="w-full text-[12px]">
            <thead className="bg-gray-50 text-left text-gray-500">
              <tr>
                <th className="px-4 py-2.5">Empresa o promoción</th><th>Código</th><th>Estado</th>
                <th className="text-right">Descuento</th><th className="text-right">Comisión</th><th>Vigencia</th>
                <th className="text-right">Viajes</th><th className="text-right">Margen</th><th className="px-4 text-right">Acciones</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-gray-100">
              {campanas.map((c) => {
                const alerta = c.stats.losses > 0 ? 'rojo' : c.stats.belowMin > 0 ? 'ambar' : null;
                return (
                  <tr key={c.id} className="align-top">
                    <td className="px-4 py-3">
                      <div className="flex items-center gap-1.5 font-medium text-gray-900">
                        {c.companyName}
                        {tipoDe(c) === 'promotion' && (
                          <span className="badge-sm border-transparent bg-violet-50 text-violet-700">{ETIQUETA_TIPO.promotion}</span>
                        )}
                      </div>
                      {c.eventName && <div className="text-gray-500">{c.eventName}</div>}
                      <div className="mt-0.5 text-[11px] text-gray-400">{etiquetaDeServicios(c.serviceTypes)}</div>
                      <div className="text-[11px] text-gray-400">
                        Descuento asumido por {c.companyRebatePct >= 100 ? 'la empresa' : c.companyRebatePct > 0 ? `la empresa (${pct(c.companyRebatePct)}) y Urbont` : 'Urbont'}
                      </div>
                      {tipoDe(c) === 'corporate' && !c.accountId && <div className="mt-0.5 text-[11px] text-amber-700">Sin empresa registrada: no se puede activar</div>}
                      {c.status === 'blocked' && c.blockReason && (
                        <div className="mt-1 flex items-start gap-1 text-red-700"><Lock className="mt-0.5 h-3 w-3" /> {c.blockReason}</div>
                      )}
                    </td>
                    <td className="py-3 font-mono">{c.code}</td>
                    <td className="py-3"><span className={`badge-sm border-transparent ${COLOR_ESTADO[c.status]}`}>{ETIQUETA_ESTADO[c.status]}</span></td>
                    <td className="py-3 text-right tabular-nums">{pct(c.discountPct)}</td>
                    <td className="py-3 text-right tabular-nums">{pct(c.retentionPct)}</td>
                    <td className="py-3 text-gray-500">{vigencia(c)}</td>
                    <td className="py-3 text-right tabular-nums">
                      {c.stats.rides}{c.maxServices ? <span className="text-gray-400">/{c.maxServices}</span> : null}
                    </td>
                    <td className={`py-3 text-right font-medium tabular-nums ${c.stats.margin < 0 ? 'text-red-700' : ''}`}>
                      {usd(c.stats.margin)}
                      {alerta && (
                        <div className={`mt-1 inline-flex items-center gap-1 rounded border px-1.5 py-0.5 text-[10px] font-normal ${COLOR_SEMAFORO[alerta]}`}>
                          <AlertTriangle className="h-3 w-3" />
                          {alerta === 'rojo' ? `${c.stats.losses} con pérdida` : `${c.stats.belowMin} bajo el mínimo`}
                        </div>
                      )}
                    </td>
                    <td className="px-4 py-3">
                      <div className="flex justify-end gap-1">
                        {ocupado === c.id && <Loader2 className="h-4 w-4 animate-spin text-gray-400" />}
                        <Boton titulo="Reporte" onClick={() => setReporte(c)}><BarChart3 className="h-3.5 w-3.5" /></Boton>
                        {puedeEditar && (
                          <>
                            <Boton titulo="Editar" onClick={() => setEditando(c)}><Pencil className="h-3.5 w-3.5" /></Boton>
                            {c.status === 'draft' && (
                              <Boton titulo="Activar" onClick={() => pedirActivar(c)}><Play className="h-3.5 w-3.5" /></Boton>
                            )}
                            {c.status === 'blocked' && (
                              <Boton titulo="Reanudar" onClick={() => accion(c, 'unblock')}><Play className="h-3.5 w-3.5" /></Boton>
                            )}
                            {c.status === 'active' && (
                              <Boton titulo="Suspender (renegociar)" onClick={() => setBloqueando(c)}><Pause className="h-3.5 w-3.5" /></Boton>
                            )}
                            {c.status !== 'inactive' && (
                              <Boton titulo="Cancelar el código" onClick={() => {
                                if (window.confirm(`¿Cancelar ${c.code}? Nadie podrá usarlo y es definitivo: no se puede reactivar. Para un acuerdo nuevo, crea otra campaña.`)) accion(c, 'deactivate');
                              }}><Ban className="h-3.5 w-3.5" /></Boton>
                            )}
                          </>
                        )}
                      </div>
                    </td>
                  </tr>
                );
              })}
              {campanas.length === 0 && (
                <tr><td colSpan={9} className="py-10 text-center text-gray-400">Todavía no hay campañas ni promociones.</td></tr>
              )}
            </tbody>
          </table>
        </div>
      )}

      {editando && ajustes && (
        <DialogoDeCampana
          campana={'nueva' in editando ? null : editando}
          tipoInicial={'nueva' in editando ? editando.nueva : undefined}
          bookingFee={ajustes.bookingFee}
          onClose={() => setEditando(null)}
          onGuardada={(c, w) => {
            setEditando(null);
            toast.success(`${c.code} guardada`);
            w.forEach((x) => toast.warning(x.message));
            cargar();
          }}
        />
      )}
      {reporte && <ReporteDeCampana campana={reporte} onClose={() => setReporte(null)} />}
      {bloqueando && (
        <DialogoDeBloqueo
          campana={bloqueando}
          onClose={() => setBloqueando(null)}
          onBloquear={async (motivo) => { const c = bloqueando; setBloqueando(null); await accion(c, 'block', { reason: motivo }); }}
        />
      )}
      {activando && (
        <ConfirmarActivacion
          campana={activando.campana}
          warnings={activando.warnings}
          onClose={() => setActivando(null)}
          onConfirmar={async () => { const c = activando.campana; setActivando(null); await accion(c, 'activate'); }}
        />
      )}
    </div>
  );
}

function Boton({ titulo, onClick, children }: { titulo: string; onClick: () => void; children: React.ReactNode }) {
  return (
    <button type="button" title={titulo} aria-label={titulo} onClick={onClick}
      className="rounded-md border border-gray-200 p-1.5 text-gray-600 hover:bg-gray-50 hover:text-gray-900">
      {children}
    </button>
  );
}

function Modal({ titulo, onClose, children }: { titulo: string; onClose: () => void; children: React.ReactNode }) {
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => { if (e.key === 'Escape') onClose(); };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [onClose]);
  return (
    <div className="fixed inset-0 z-[80] flex items-center justify-center bg-black/40 p-4">
      <div role="dialog" aria-modal="true" className="w-[28rem] max-w-full space-y-4 rounded-2xl bg-white p-6 shadow-xl">
        <h2 className="text-[15px] font-semibold text-gray-900">{titulo}</h2>
        {children}
      </div>
    </div>
  );
}

function DialogoDeBloqueo({ campana, onClose, onBloquear }: { campana: Campana; onClose: () => void; onBloquear: (motivo: string) => void }) {
  const [motivo, setMotivo] = useState('');
  return (
    <Modal titulo={`Suspender ${campana.code}`} onClose={onClose}>
      <p className="text-[13px] text-gray-600">
        Mientras esté suspendida nadie puede usar el código. Los viajes ya cobrados no cambian. Puedes editarla y reanudarla cuando se renegocie.
      </p>
      <textarea value={motivo} onChange={(e) => setMotivo(e.target.value)} rows={3} maxLength={500} autoFocus
        placeholder="Motivo (lo verá el resto del equipo)"
        className="block w-full resize-none rounded-lg border border-gray-200 px-3 py-2 text-[13px] focus:outline-none focus:ring-2 focus:ring-(--brand)/30" />
      <div className="flex justify-end gap-2">
        <button onClick={onClose} className="btn-outline text-xs">Cancelar</button>
        <button onClick={() => onBloquear(motivo.trim())} disabled={!motivo.trim()} className="btn-primary text-xs disabled:opacity-50">Suspender</button>
      </div>
    </Modal>
  );
}

function ConfirmarActivacion({ campana, warnings, onClose, onConfirmar }: {
  campana: Campana; warnings: Advertencia[]; onClose: () => void; onConfirmar: () => void;
}) {
  const color = COLOR_SEMAFORO[semaforoDeAdvertencias(warnings)];
  return (
    <Modal titulo={`¿Activar ${campana.code}?`} onClose={onClose}>
      <div className={`space-y-1.5 rounded-lg border p-3 text-[13px] ${color}`}>
        {warnings.map((w, i) => (
          <p key={i} className="flex items-start gap-1.5"><AlertTriangle className="mt-0.5 h-3.5 w-3.5 shrink-0" /> {w.message}</p>
        ))}
      </div>
      <p className="text-[12px] text-gray-500">Puedes activarla igual: es tu decisión. Después se puede editar o suspender en cualquier momento.</p>
      <div className="flex justify-end gap-2">
        <button onClick={onClose} className="btn-outline text-xs">Cancelar</button>
        <button onClick={onConfirmar} className="btn-primary text-xs">Activar de todos modos</button>
      </div>
    </Modal>
  );
}
