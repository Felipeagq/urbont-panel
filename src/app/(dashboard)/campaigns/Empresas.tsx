'use client';

/**
 * Empresas (Corporate Accounts): registro, documentación y verificación.
 *
 *  · La lista muestra el estado de verificación, el contacto y qué documentos
 *    tiene cada empresa.
 *  · La ficha lleva los datos legales, los documentos (subir, abrir, archivar),
 *    la verificación (Pending → Under Review → Approved / Rejected / Suspended)
 *    y sus campañas.
 *
 * Datos fiscales: el EIN se ve enmascarado; completo, y los documentos, sólo
 * para owner y finance, y cada vez que se abren queda registrado en la
 * auditoría. Los botones se esconden según el rol, pero quien decide es el
 * servidor.
 */

import { useCallback, useEffect, useState } from 'react';
import { adminFetch } from '@/lib/api';
import AdjuntarDocumentos, { subirDocumentos } from './AdjuntarDocumentos';
import {
  ACCION_HACIA, COLOR_ESTADO_CUENTA, ETIQUETA_ESTADO_CUENTA,
  borradorDeCuenta, cuerpoDeCuenta, einValido, etiquetaDeDocumento, pideMotivo, puedeEditarEmpresas, puedeVerDatosFiscales,
  resumenDeSubida, tamanoLegible,
  type ArchivoPorSubir, type BorradorCuenta, type Cuenta, type CuentaEnLista, type EstadoCuenta, type FichaDeCuenta,
} from '@/lib/corporateAccounts';
import { ETIQUETA_ESTADO, type EstadoCampana } from '@/lib/campaigns';
import {
  AlertTriangle, Archive, Building2, CheckCircle2, Eye, FileText, Loader2, Lock, Pencil, Plus, RefreshCw, Upload, X,
} from 'lucide-react';
import { toast } from 'sonner';

const mensaje = (e: unknown, porDefecto: string) => (e instanceof Error ? e.message : porDefecto);
const fecha = (iso: string | null) =>
  iso ? new Date(iso).toLocaleDateString('es-CO', { day: '2-digit', month: 'short', year: 'numeric' }) : '—';

export default function Empresas({ rol }: { rol: string | null | undefined }) {
  const puedeEditar = puedeEditarEmpresas(rol);
  const [cuentas, setCuentas] = useState<CuentaEnLista[] | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [cargando, setCargando] = useState(true);
  const [editando, setEditando] = useState<Cuenta | null | 'nueva'>(null);
  const [abierta, setAbierta] = useState<string | null>(null);

  const cargar = useCallback(() => {
    setCargando(true);
    adminFetch('/corporate-accounts')
      .then((r) => { setCuentas(r.accounts); setError(null); })
      .catch((e) => setError(mensaje(e, 'No se pudieron cargar las empresas')))
      .finally(() => setCargando(false));
  }, []);

  useEffect(() => { cargar(); }, [cargar]);

  return (
    <div className="space-y-4">
      <div className="flex flex-wrap items-center gap-2">
        <p className="grow text-[12px] text-gray-500">
          Una empresa tiene que estar <strong>Approved</strong> para activar sus códigos. Si se suspende, sus códigos dejan de aplicarse al momento.
        </p>
        <button onClick={cargar} className="btn-outline flex items-center gap-2 text-xs" disabled={cargando}>
          <RefreshCw className={`h-3.5 w-3.5 ${cargando ? 'animate-spin' : ''}`} /> Actualizar
        </button>
        {puedeEditar && (
          <button onClick={() => setEditando('nueva')} className="btn-primary flex items-center gap-2 text-xs">
            <Plus className="h-3.5 w-3.5" /> Registrar empresa
          </button>
        )}
      </div>

      {error && (
        <div className="flex items-start gap-2 rounded-lg border border-red-100 bg-red-50 px-3 py-2.5 text-[13px] text-red-700">
          <AlertTriangle className="mt-0.5 h-4 w-4 shrink-0" /> {error}
        </div>
      )}

      {cuentas && (
        <div className="overflow-x-auto rounded-xl border border-gray-100 bg-white shadow-[0_1px_3px_rgba(0,0,0,0.05)]">
          <table className="w-full text-[12px]">
            <thead className="bg-gray-50 text-left text-gray-500">
              <tr>
                <th className="px-4 py-2.5">Empresa</th><th>Estado</th><th>Contacto</th>
                <th>Documentos</th><th className="text-right">Campañas</th><th className="px-4 text-right">Acciones</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-gray-100">
              {cuentas.map((c) => (
                <tr key={c.id} className="align-top">
                  <td className="px-4 py-3">
                    <button onClick={() => setAbierta(c.id)} className="text-left font-medium text-gray-900 hover:underline">{c.displayName}</button>
                    {c.dba && <div className="text-gray-500">{c.legalName}</div>}
                    <div className="mt-0.5 font-mono text-[11px] text-gray-400">EIN {c.einMasked ?? '—'}</div>
                  </td>
                  <td className="py-3">
                    <span className={`badge-sm border-transparent ${COLOR_ESTADO_CUENTA[c.status]}`}>{ETIQUETA_ESTADO_CUENTA[c.status]}</span>
                    {c.statusReason && (c.status === 'rejected' || c.status === 'suspended') && (
                      <div className="mt-1 max-w-[14rem] text-[11px] text-gray-500">{c.statusReason}</div>
                    )}
                  </td>
                  <td className="py-3 text-gray-600">
                    <div>{c.representativeName ?? '—'}</div>
                    <div className="text-[11px] text-gray-400">{[c.email, c.phone].filter(Boolean).join(' · ')}</div>
                  </td>
                  <td className="py-3">
                    <div className="flex flex-wrap gap-1">
                      <Marca ok={c.documentKinds.includes('agreement')} texto="Agreement" />
                      <Marca ok={c.documentKinds.includes('w9')} texto="W-9" opcional />
                    </div>
                    <div className="mt-0.5 text-[11px] text-gray-400">{c.documents} en total</div>
                  </td>
                  <td className="py-3 text-right tabular-nums">
                    {c.activeCampaigns}<span className="text-gray-400">/{c.campaigns}</span>
                  </td>
                  <td className="px-4 py-3">
                    <div className="flex justify-end gap-1">
                      <Boton titulo="Ver ficha" onClick={() => setAbierta(c.id)}><Eye className="h-3.5 w-3.5" /></Boton>
                      {puedeEditar && <Boton titulo="Editar" onClick={() => setEditando(c)}><Pencil className="h-3.5 w-3.5" /></Boton>}
                    </div>
                  </td>
                </tr>
              ))}
              {cuentas.length === 0 && (
                <tr><td colSpan={6} className="py-10 text-center text-gray-400">Todavía no hay empresas registradas.</td></tr>
              )}
            </tbody>
          </table>
        </div>
      )}

      {editando && (
        <DialogoDeCuenta
          cuenta={editando === 'nueva' ? null : editando}
          onClose={() => setEditando(null)}
          onGuardada={(c) => {
            setEditando(null);
            toast.success(`${c.displayName} guardada`);
            cargar();
            if (!abierta) setAbierta(c.id);
          }}
        />
      )}
      {abierta && (
        <FichaDeEmpresa
          id={abierta}
          rol={rol}
          onClose={() => setAbierta(null)}
          onEditar={(c) => setEditando(c)}
          onCambio={cargar}
        />
      )}
    </div>
  );
}

function Marca({ ok, texto, opcional }: { ok: boolean; texto: string; opcional?: boolean }) {
  const clase = ok ? 'bg-emerald-50 text-emerald-700' : opcional ? 'bg-gray-50 text-gray-400' : 'bg-amber-50 text-amber-700';
  return <span className={`rounded px-1.5 py-0.5 text-[10px] font-medium ${clase}`}>{ok ? '✓' : '—'} {texto}</span>;
}

function Boton({ titulo, onClick, children, disabled }: { titulo: string; onClick: () => void; children: React.ReactNode; disabled?: boolean }) {
  return (
    <button type="button" title={titulo} aria-label={titulo} onClick={onClick} disabled={disabled}
      className="rounded-md border border-gray-200 p-1.5 text-gray-600 hover:bg-gray-50 hover:text-gray-900 disabled:opacity-40">
      {children}
    </button>
  );
}

function useEscape(onClose: () => void, activo = true) {
  useEffect(() => {
    if (!activo) return;
    const onKey = (e: KeyboardEvent) => { if (e.key === 'Escape') onClose(); };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [onClose, activo]);
}

// ── Registrar / editar ──────────────────────────────────────────────────────

const CAMPOS: Array<{ k: keyof BorradorCuenta; label: string; placeholder?: string; ancho?: boolean; tipo?: string; ayuda?: string }> = [
  { k: 'legalName', label: 'Legal Company Name', placeholder: 'Ocean Hospitality LLC' },
  { k: 'dba', label: 'DBA (si aplica)', placeholder: 'Hotel Ocean' },
  { k: 'ein', label: 'EIN / Federal Tax ID', placeholder: '12-3456789' },
  { k: 'registrationNumber', label: 'Business Registration Number', placeholder: 'Sunbiz L26000012345', ayuda: 'Sunbiz o el registro equivalente del estado.' },
  { k: 'businessAddress', label: 'Business Address', placeholder: '1 Ocean Dr, Miami, FL 33139', ancho: true },
  { k: 'representativeName', label: 'Authorized Representative', placeholder: 'Ana Ruiz' },
  { k: 'representativeTitle', label: 'Cargo del representante', placeholder: 'CFO' },
  { k: 'email', label: 'Corporate Email', placeholder: 'finance@ocean.com', tipo: 'email' },
  { k: 'phone', label: 'Business Phone Number', placeholder: '+1 305 555 0100', tipo: 'tel' },
  { k: 'agreementSignedOn', label: 'Corporate Agreement firmado el', tipo: 'date', ayuda: 'Sube el acuerdo en la ficha de la empresa.' },
];

function DialogoDeCuenta({ cuenta, onClose, onGuardada }: {
  cuenta: Cuenta | null; onClose: () => void; onGuardada: (c: Cuenta) => void;
}) {
  const editando = cuenta !== null;
  const [b, setB] = useState<BorradorCuenta>(() => borradorDeCuenta(cuenta));
  const [guardando, setGuardando] = useState(false);
  const [error, setError] = useState<{ message: string; field?: string } | null>(null);
  // Documentos que se suben justo después de registrar la empresa (solo al crearla; en la
  // ficha se adjuntan igual).
  const [docs, setDocs] = useState<ArchivoPorSubir[]>([]);
  const [subiendoId, setSubiendoId] = useState<string | null>(null);
  const [progreso, setProgreso] = useState('');
  useEscape(onClose, !guardando);

  const einMal = b.ein.trim() !== '' && !einValido(b.ein);

  async function guardar(e: React.FormEvent) {
    e.preventDefault();
    setGuardando(true);
    setError(null);
    try {
      const r = await adminFetch(editando ? `/corporate-accounts/${cuenta!.id}` : '/corporate-accounts', {
        method: editando ? 'PATCH' : 'POST',
        body: JSON.stringify(cuerpoDeCuenta(b)),
      });
      const guardada = r.account as Cuenta;
      // La empresa ya existe: si algún documento falla no se pierde nada, queda para subirlo
      // desde la ficha, que es donde se abre a continuación.
      if (!editando && docs.length > 0) {
        const res = await subirDocumentos(guardada.id, docs, (hechos, total, actual) => {
          setSubiendoId(actual.id);
          setProgreso(`Subiendo ${hechos + 1} de ${total}…`);
        });
        const resumen = resumenDeSubida(res.subidos, res.fallidos);
        if (resumen.ok) toast.success(resumen.texto);
        else toast.error(`${resumen.texto}. La empresa quedó registrada: súbelos desde su ficha.`);
      }
      onGuardada(guardada);
    } catch (err) {
      const data = (err as { data?: { field?: string } }).data;
      setError({ message: mensaje(err, 'No se pudo guardar'), field: data?.field });
    } finally {
      setGuardando(false);
      setSubiendoId(null);
      setProgreso('');
    }
  }

  const clase = (k: string) =>
    `mt-1 block w-full rounded-lg border px-3 py-2 text-[13px] text-gray-900 focus:outline-none focus:ring-2 focus:ring-(--brand)/30 ${
      error?.field === k || (k === 'ein' && einMal) ? 'border-red-300' : 'border-gray-200'
    }`;

  return (
    <div className="fixed inset-0 z-[80] flex items-center justify-center bg-black/40 p-4 backdrop-blur-[1px]">
      <form role="dialog" aria-modal="true" onSubmit={guardar} noValidate
        className="flex max-h-[94vh] w-[44rem] max-w-full flex-col overflow-hidden rounded-2xl bg-white shadow-xl">
        <div className="flex items-center gap-3 border-b border-gray-100 px-6 py-4">
          <Building2 className="h-4 w-4 text-(--brand)" />
          <h2 className="grow text-[15px] font-semibold text-gray-900">{editando ? `Editar ${cuenta!.displayName}` : 'Registrar empresa'}</h2>
          <button type="button" onClick={onClose} disabled={guardando} aria-label="Cerrar"
            className="rounded-lg p-1.5 text-gray-400 hover:bg-gray-100 hover:text-gray-600 disabled:opacity-40">
            <X className="h-4 w-4" />
          </button>
        </div>
        <div className="grid grow grid-cols-1 gap-4 overflow-y-auto px-6 py-5 sm:grid-cols-2">
          {CAMPOS.map(({ k, label, placeholder, ancho, tipo, ayuda }) => (
            <label key={k} className={`block text-[12px] font-medium text-gray-600 ${ancho ? 'sm:col-span-2' : ''}`}>
              {label}
              <input value={b[k]} onChange={(e) => setB((x) => ({ ...x, [k]: e.target.value }))} type={tipo ?? 'text'}
                placeholder={k === 'ein' && editando && cuenta!.hasEin ? `${cuenta!.einMasked} (escribe uno nuevo para cambiarlo)` : placeholder}
                autoFocus={k === 'legalName'} autoComplete="off"
                className={`${clase(k)} ${k === 'ein' ? 'font-mono' : ''}`} />
              {k === 'ein' && (
                <span className="mt-1 flex items-center gap-1 text-[11px] font-normal text-gray-400">
                  <Lock className="h-3 w-3" /> Se guarda cifrado. Sólo owner y finance pueden verlo completo.
                </span>
              )}
              {ayuda && (
                <span className="mt-1 block text-[11px] font-normal text-gray-400">
                  {k === 'agreementSignedOn' && !editando ? 'Adjunta el acuerdo firmado abajo, en Documentos.' : ayuda}
                </span>
              )}
            </label>
          ))}
          <label className="block text-[12px] font-medium text-gray-600 sm:col-span-2">
            Notas internas <span className="font-normal text-gray-400">(opcional)</span>
            <textarea value={b.notes} onChange={(e) => setB((x) => ({ ...x, notes: e.target.value }))} rows={2} maxLength={2000}
              className={`${clase('notes')} resize-none`} />
          </label>
          {!editando && (
            <div className="sm:col-span-2">
              <p className="text-[12px] font-medium text-gray-600">Documentos <span className="font-normal text-gray-400">(opcional)</span></p>
              <p className="mb-2 text-[11px] text-gray-400">W-9, acuerdo firmado, registro… Puedes elegir varios; se suben al registrar la empresa.</p>
              <AdjuntarDocumentos items={docs} onChange={setDocs} subiendoId={subiendoId} disabled={guardando} />
            </div>
          )}
          {error && (
            <div role="alert" className="flex items-start gap-2 rounded-lg border border-red-100 bg-red-50 px-3 py-2.5 text-[13px] text-red-700 sm:col-span-2">
              <AlertTriangle className="mt-0.5 h-4 w-4 shrink-0" /> {error.message}
            </div>
          )}
        </div>
        <div className="flex items-center justify-between gap-3 border-t border-gray-100 bg-gray-50/60 px-6 py-4">
          <span className="text-[11px] text-gray-400">{editando ? 'Los cambios quedan en la auditoría.' : 'Se registra como Pending.'}</span>
          <div className="flex gap-2">
            <button type="button" onClick={onClose} disabled={guardando} className="btn-outline text-[13px]">Cancelar</button>
            <button type="submit" disabled={guardando || !b.legalName.trim() || einMal} className="btn-primary flex items-center gap-2 text-[13px] disabled:opacity-50">
              {guardando && <Loader2 className="h-3.5 w-3.5 animate-spin" />}
              {guardando && progreso ? progreso : editando ? 'Guardar cambios' : docs.length > 0 ? `Registrar y subir ${docs.length}` : 'Registrar'}
            </button>
          </div>
        </div>
      </form>
    </div>
  );
}

// ── Ficha ───────────────────────────────────────────────────────────────────

function FichaDeEmpresa({ id, rol, onClose, onEditar, onCambio }: {
  id: string; rol: string | null | undefined; onClose: () => void; onEditar: (c: Cuenta) => void; onCambio: () => void;
}) {
  const fiscal = puedeVerDatosFiscales(rol);
  const puedeEditar = puedeEditarEmpresas(rol);
  const [ficha, setFicha] = useState<FichaDeCuenta | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [ein, setEin] = useState<string | null>(null);
  const [ocupado, setOcupado] = useState<string | null>(null);
  const [cambiando, setCambiando] = useState<EstadoCuenta | null>(null);
  const [verArchivados, setVerArchivados] = useState(false);
  useEscape(onClose, !cambiando);

  const cargar = useCallback(() => {
    adminFetch(`/corporate-accounts/${id}`)
      .then((r) => { setFicha(r as FichaDeCuenta); setError(null); })
      .catch((e) => setError(mensaje(e, 'No se pudo cargar la empresa')));
  }, [id]);
  useEffect(() => { cargar(); }, [cargar]);

  const refrescar = () => { cargar(); onCambio(); };

  async function verEin() {
    setOcupado('ein');
    try {
      const r = await adminFetch(`/corporate-accounts/${id}/ein`);
      setEin(r.ein);
      // Se vuelve a ocultar solo: no se queda en pantalla.
      setTimeout(() => setEin(null), 30_000);
    } catch (e) {
      toast.error(mensaje(e, 'No se pudo leer el EIN'));
    } finally {
      setOcupado(null);
    }
  }

  async function abrirDocumento(docId: string) {
    setOcupado(docId);
    // La pestaña se abre antes del await: si no, el navegador la bloquea como popup.
    const ventana = window.open('', '_blank');
    try {
      const r = await adminFetch(`/corporate-accounts/${id}/documents/${docId}/url`);
      if (ventana) { ventana.opener = null; ventana.location.href = r.url; } else window.location.href = r.url;
    } catch (e) {
      ventana?.close();
      toast.error(mensaje(e, 'No se pudo abrir el documento'));
    } finally {
      setOcupado(null);
    }
  }

  async function archivar(docId: string, nombre: string) {
    if (!window.confirm(`¿Archivar «${nombre}»? No se borra: queda en el historial de la empresa.`)) return;
    setOcupado(docId);
    try {
      await adminFetch(`/corporate-accounts/${id}/documents/${docId}/archive`, { method: 'POST' });
      toast.success('Documento archivado');
      refrescar();
    } catch (e) {
      toast.error(mensaje(e, 'No se pudo archivar'));
    } finally {
      setOcupado(null);
    }
  }

  async function cambiarEstado(hacia: EstadoCuenta, motivo: string) {
    setOcupado('estado');
    try {
      await adminFetch(`/corporate-accounts/${id}/status`, { method: 'POST', body: JSON.stringify({ status: hacia, reason: motivo || undefined }) });
      toast.success(`Empresa: ${ETIQUETA_ESTADO_CUENTA[hacia]}`);
      setCambiando(null);
      refrescar();
    } catch (e) {
      toast.error(mensaje(e, 'No se pudo cambiar el estado'));
    } finally {
      setOcupado(null);
    }
  }

  const c = ficha?.account;
  const docs = (ficha?.documents ?? []).filter((d) => verArchivados || !d.archivedAt);
  const archivados = (ficha?.documents ?? []).filter((d) => d.archivedAt).length;

  return (
    <div className="fixed inset-0 z-[75] flex justify-end bg-black/30" onClick={onClose}>
      <aside role="dialog" aria-modal="true" onClick={(e) => e.stopPropagation()}
        className="flex h-full w-[40rem] max-w-full flex-col overflow-hidden bg-white shadow-xl">
        <div className="flex items-center gap-3 border-b border-gray-100 px-6 py-4">
          <Building2 className="h-4 w-4 text-(--brand)" />
          <h2 className="grow truncate text-[15px] font-semibold text-gray-900">{c?.displayName ?? 'Empresa'}</h2>
          {c && puedeEditar && (
            <button onClick={() => onEditar(c)} className="btn-outline flex items-center gap-1.5 text-xs"><Pencil className="h-3.5 w-3.5" /> Editar</button>
          )}
          <button type="button" onClick={onClose} aria-label="Cerrar" className="rounded-lg p-1.5 text-gray-400 hover:bg-gray-100 hover:text-gray-600">
            <X className="h-4 w-4" />
          </button>
        </div>

        <div className="grow space-y-6 overflow-y-auto px-6 py-5 text-[13px]">
          {error && <p className="text-red-600">{error}</p>}
          {!ficha && !error && <Loader2 className="h-5 w-5 animate-spin text-gray-400" />}

          {c && ficha && (
            <>
              {/* ── Verificación ── */}
              <section className="space-y-2">
                <div className="flex items-center gap-2">
                  <h3 className="grow text-[12px] font-semibold uppercase tracking-wide text-gray-500">Verificación</h3>
                  <span className={`badge-sm border-transparent ${COLOR_ESTADO_CUENTA[c.status]}`}>{ETIQUETA_ESTADO_CUENTA[c.status]}</span>
                </div>
                {c.statusReason && <p className="text-gray-600">Motivo: {c.statusReason}</p>}
                {c.reviewedBy && <p className="text-[11px] text-gray-400">Último cambio: {c.reviewedBy}, {fecha(c.reviewedAt)}</p>}
                {ficha.missingForApproval.length > 0 && c.status !== 'approved' && (
                  <div className="flex items-start gap-2 rounded-lg border border-amber-200 bg-amber-50 px-3 py-2 text-[12px] text-amber-800">
                    <AlertTriangle className="mt-0.5 h-3.5 w-3.5 shrink-0" />
                    <span>Para aprobarla falta: {ficha.missingForApproval.join(', ')}.</span>
                  </div>
                )}
                {fiscal ? (
                  <div className="flex flex-wrap gap-2">
                    {ficha.nextStatuses.map((e) => (
                      <button key={e} onClick={() => setCambiando(e)} disabled={ocupado === 'estado'}
                        className={`text-xs ${e === 'approved' ? 'btn-primary' : 'btn-outline'} disabled:opacity-50`}>
                        {ACCION_HACIA[e]}
                      </button>
                    ))}
                  </div>
                ) : (
                  <p className="text-[11px] text-gray-400">La verificación la hacen owner y finance.</p>
                )}
              </section>

              {/* ── Datos ── */}
              <section className="space-y-2">
                <h3 className="text-[12px] font-semibold uppercase tracking-wide text-gray-500">Datos de la empresa</h3>
                <dl className="grid grid-cols-[11rem_1fr] gap-x-3 gap-y-1.5">
                  <Dato k="Legal Company Name" v={c.legalName} />
                  <Dato k="DBA" v={c.dba} />
                  <dt className="text-gray-500">EIN / Federal Tax ID</dt>
                  <dd className="flex items-center gap-2 font-mono">
                    {ein ?? c.einMasked ?? '—'}
                    {fiscal && c.hasEin && !ein && (
                      <button onClick={verEin} disabled={ocupado === 'ein'} className="flex items-center gap-1 font-sans text-[11px] text-(--brand) hover:underline disabled:opacity-50">
                        {ocupado === 'ein' ? <Loader2 className="h-3 w-3 animate-spin" /> : <Eye className="h-3 w-3" />} Ver completo
                      </button>
                    )}
                  </dd>
                  <Dato k="Registration Number" v={c.registrationNumber} />
                  <Dato k="Business Address" v={c.businessAddress} />
                  <Dato k="Authorized Representative" v={[c.representativeName, c.representativeTitle].filter(Boolean).join(' · ') || null} />
                  <Dato k="Corporate Email" v={c.email} />
                  <Dato k="Business Phone" v={c.phone} />
                  <Dato k="Agreement firmado" v={c.agreementSignedOn} />
                  <Dato k="Notas" v={c.notes} />
                  <Dato k="Registrada" v={`${c.createdBy}, ${fecha(c.createdAt)}`} />
                </dl>
              </section>

              {/* ── Documentos ── */}
              <section className="space-y-2">
                <div className="flex items-center gap-2">
                  <h3 className="grow text-[12px] font-semibold uppercase tracking-wide text-gray-500">Documentos</h3>
                  {archivados > 0 && (
                    <button onClick={() => setVerArchivados((x) => !x)} className="text-[11px] text-gray-500 hover:underline">
                      {verArchivados ? 'Ocultar archivados' : `Ver archivados (${archivados})`}
                    </button>
                  )}
                </div>
                {!fiscal && (
                  <p className="flex items-center gap-1 text-[11px] text-gray-400"><Lock className="h-3 w-3" /> Sólo owner y finance pueden abrir los documentos.</p>
                )}
                <ul className="divide-y divide-gray-100 rounded-lg border border-gray-100">
                  {docs.map((d) => (
                    <li key={d.id} className={`flex items-center gap-3 px-3 py-2 ${d.archivedAt ? 'opacity-50' : ''}`}>
                      <FileText className="h-4 w-4 shrink-0 text-gray-400" />
                      <div className="min-w-0 grow">
                        <div className="truncate font-medium text-gray-800">{d.fileName}</div>
                        <div className="text-[11px] text-gray-400">
                          {etiquetaDeDocumento(d.kind)} · {tamanoLegible(d.sizeBytes)} · {d.uploadedBy}, {fecha(d.uploadedAt)}
                          {d.archivedAt && ` · archivado por ${d.archivedBy}`}
                        </div>
                      </div>
                      {ocupado === d.id && <Loader2 className="h-4 w-4 animate-spin text-gray-400" />}
                      {fiscal && <Boton titulo="Abrir (enlace de 5 minutos)" onClick={() => abrirDocumento(d.id)}><Eye className="h-3.5 w-3.5" /></Boton>}
                      {fiscal && !d.archivedAt && <Boton titulo="Archivar" onClick={() => archivar(d.id, d.fileName)}><Archive className="h-3.5 w-3.5" /></Boton>}
                    </li>
                  ))}
                  {docs.length === 0 && <li className="px-3 py-4 text-center text-gray-400">Sin documentos.</li>}
                </ul>
                {puedeEditar && <SubirDocumentos cuentaId={id} onSubido={refrescar} />}
              </section>

              {/* ── Campañas ── */}
              <section className="space-y-2">
                <h3 className="text-[12px] font-semibold uppercase tracking-wide text-gray-500">Campañas</h3>
                <ul className="space-y-1">
                  {ficha.campaigns.map((x) => (
                    <li key={x.id} className="flex items-center gap-2">
                      <span className="font-mono">{x.code}</span>
                      <span className="grow text-gray-500">{x.eventName ?? ''}</span>
                      <span className="text-[11px] text-gray-500">{x.discountPct} % · {ETIQUETA_ESTADO[x.status as EstadoCampana] ?? x.status}</span>
                    </li>
                  ))}
                  {ficha.campaigns.length === 0 && <li className="text-gray-400">Sin campañas. Créalas en la pestaña Campañas.</li>}
                </ul>
              </section>
            </>
          )}
        </div>
      </aside>

      {cambiando && c && (
        <ConfirmarEstado
          cuenta={c}
          hacia={cambiando}
          ocupado={ocupado === 'estado'}
          onClose={() => setCambiando(null)}
          onConfirmar={(m) => cambiarEstado(cambiando, m)}
        />
      )}
    </div>
  );
}

function Dato({ k, v }: { k: string; v: string | null }) {
  return (
    <>
      <dt className="text-gray-500">{k}</dt>
      <dd className="whitespace-pre-wrap break-words text-gray-900">{v || '—'}</dd>
    </>
  );
}

function ConfirmarEstado({ cuenta, hacia, ocupado, onClose, onConfirmar }: {
  cuenta: Cuenta; hacia: EstadoCuenta; ocupado: boolean; onClose: () => void; onConfirmar: (motivo: string) => void;
}) {
  const [motivo, setMotivo] = useState('');
  const obligatorio = pideMotivo(hacia);
  const aviso: Partial<Record<EstadoCuenta, string>> = {
    approved: 'Sus campañas se podrán activar.',
    suspended: 'Sus códigos dejan de aplicarse en el próximo cobro. Los viajes ya cobrados no cambian.',
    rejected: 'Sus códigos no se podrán usar ni activar.',
  };
  return (
    <div className="fixed inset-0 z-[90] flex items-center justify-center bg-black/40 p-4" onClick={(e) => e.stopPropagation()}>
      <div role="dialog" aria-modal="true" className="w-[28rem] max-w-full space-y-4 rounded-2xl bg-white p-6 shadow-xl">
        <h2 className="text-[15px] font-semibold text-gray-900">{ACCION_HACIA[hacia]}: {cuenta.displayName}</h2>
        {aviso[hacia] && <p className="text-[13px] text-gray-600">{aviso[hacia]}</p>}
        <textarea value={motivo} onChange={(e) => setMotivo(e.target.value)} rows={3} maxLength={500} autoFocus
          placeholder={obligatorio ? 'Motivo (obligatorio; lo verá el resto del equipo)' : 'Nota (opcional)'}
          className="block w-full resize-none rounded-lg border border-gray-200 px-3 py-2 text-[13px] focus:outline-none focus:ring-2 focus:ring-(--brand)/30" />
        <div className="flex justify-end gap-2">
          <button onClick={onClose} disabled={ocupado} className="btn-outline text-xs">Cancelar</button>
          <button onClick={() => onConfirmar(motivo.trim())} disabled={ocupado || (obligatorio && !motivo.trim())}
            className="btn-primary flex items-center gap-1.5 text-xs disabled:opacity-50">
            {ocupado ? <Loader2 className="h-3.5 w-3.5 animate-spin" /> : <CheckCircle2 className="h-3.5 w-3.5" />} {ACCION_HACIA[hacia]}
          </button>
        </div>
      </div>
    </div>
  );
}

/**
 * Subir documentos a una empresa ya registrada: se eligen varios, cada uno con su tipo, y se
 * suben uno tras otro. Los que fallan se quedan en la lista, con su motivo, para reintentarlos.
 */
function SubirDocumentos({ cuentaId, onSubido }: { cuentaId: string; onSubido: () => void }) {
  const [items, setItems] = useState<ArchivoPorSubir[]>([]);
  const [subiendo, setSubiendo] = useState(false);
  const [subiendoId, setSubiendoId] = useState<string | null>(null);
  const [progreso, setProgreso] = useState('');

  async function subir() {
    if (items.length === 0) return;
    setSubiendo(true);
    setItems(items.map((x) => ({ ...x, error: undefined })));
    const r = await subirDocumentos(cuentaId, items, (hechos, total, actual) => {
      setSubiendoId(actual.id);
      setProgreso(`Subiendo ${hechos + 1} de ${total}…`);
    });
    setSubiendo(false);
    setSubiendoId(null);
    setProgreso('');
    const motivos = new Map(r.fallidos.map((f) => [f.id, f.mensaje]));
    setItems(items.filter((x) => motivos.has(x.id)).map((x) => ({ ...x, error: motivos.get(x.id) })));
    const resumen = resumenDeSubida(r.subidos, r.fallidos);
    if (resumen.ok) toast.success(resumen.texto); else toast.error(resumen.texto);
    if (r.subidos > 0) onSubido();
  }

  return (
    <div className="space-y-2 rounded-lg border border-dashed border-gray-200 p-3">
      <AdjuntarDocumentos items={items} onChange={setItems} subiendoId={subiendoId} disabled={subiendo} />
      {items.length > 0 && (
        <button onClick={subir} disabled={subiendo} className="btn-primary flex items-center gap-1.5 text-xs disabled:opacity-50">
          {subiendo ? <Loader2 className="h-3.5 w-3.5 animate-spin" /> : <Upload className="h-3.5 w-3.5" />}
          {subiendo ? progreso : `Subir ${items.length} ${items.length === 1 ? 'documento' : 'documentos'}`}
        </button>
      )}
    </div>
  );
}
