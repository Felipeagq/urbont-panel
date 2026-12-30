'use client';

/**
 * «Pagar» — el modal donde quien reparte el dinero deja constancia de una
 * transferencia que ya hizo desde el banco.
 *
 * Mismas tres reglas que la pantalla de la que sale, y aquí se ven a la vista:
 *
 *  1. **El importe no se escribe.** Sale del libro y se enseña grande para que
 *     quien transfiere sepa cuánto poner en el banco.
 *  2. **El número de cuenta no se pinta de entrada.** Se pide con un botón, y esa
 *     consulta queda registrada con el nombre de quien la hizo.
 *  3. **Esto no mueve dinero.** Sólo apunta que ya ocurrió.
 *
 * Si falla el pago o la subida del justificante, el error se ve DENTRO del modal
 * y los datos escritos se conservan: arriba del overlay no se vería, y perder la
 * referencia y el archivo por un fallo de red sería peor que el fallo.
 */

import { useEffect, useState } from 'react';
import { adminFetch } from '@/lib/api';
import { formatCurrency, formatDate, formatUrbontId } from '@/lib/utils';
import { MAX_COPIAS, validarCopia } from '@/lib/correos';
import type { ViajePorPagar } from '@/lib/semanasDePago';
import type { CuentaDeCobro } from './CuentasDeCobro';
import {
  AlertTriangle, Car, Check, CheckCircle2, ConciergeBell, Copy, Eye, FileUp,
  Loader2, Mail, MapPin, Plus, ShieldAlert, ShieldCheck, X,
} from 'lucide-react';

export interface DatosBancarios {
  routingNumber?: string;
  accountNumber?: string;
  zelleEmail?: string;
}

/** Lo que el modal necesita de una fila de «Pendiente de pagar». */
export interface SaldoParaPagar {
  payeeType: 'driver' | 'valet';
  payeeId: string;
  totalCents: number;
  partesPendientes: number;
  desde: string;
  /** La fecha del cobro más reciente del total que se está enseñando. */
  hasta?: string;
  cuenta: CuentaDeCobro;
}

interface ViajesPorPagar {
  viajes: ViajePorPagar[];
  totalCents: number;
}

/** Lo que cada cobro del viaje significa para quien paga. `ride` es la carrera misma y no se rotula. */
const CONCEPTOS: Record<string, string> = {
  tip: 'Propina',
  cleaning: 'Limpieza',
  hourly_extra: 'Horas extra',
  cancellation_fee: 'Cancelación',
  no_show_fee: 'No-show',
};

const METODOS = [
  ['ach', 'Transferencia ACH'],
  ['zelle', 'Zelle'],
  ['cash', 'Efectivo'],
  ['other', 'Otro'],
] as const;

export default function DialogoDePago({
  saldo,
  semana,
  onPagar,
  onClose,
}: {
  saldo: SaldoParaPagar;
  /**
   * Si se paga una sola semana: su nombre y sus viajes, ya calculados. Entonces
   * `saldo.totalCents` es el total de esa semana y no se pide la lista al servidor.
   */
  semana?: { etiqueta: string; viajes: ViajePorPagar[]; totalCents: number };
  /**
   * Sube el justificante y registra el pago. `copiasA` son los correos que, además
   * del cobrador, reciben el aviso. Si algo falla, lanza el error.
   */
  onPagar: (
    method: string,
    reference: string,
    notes: string,
    comprobante: File | null,
    copiasA: string[],
  ) => Promise<void>;
  onClose: () => void;
}) {
  const c = saldo.cuenta;
  const [metodo, setMetodo] = useState<string>(c.method);
  const [referencia, setReferencia] = useState('');
  const [notas, setNotas] = useState('');
  const [comprobante, setComprobante] = useState<File | null>(null);
  const [datos, setDatos] = useState<DatosBancarios | null>(null);
  const [viendo, setViendo] = useState(false);
  const [enviando, setEnviando] = useState(false);
  const [error, setError] = useState<string | null>(null);
  // La lista de viajes es información para quien paga, no un requisito: si no
  // carga, el modal sigue sirviendo para pagar.
  const [lista, setLista] = useState<ViajesPorPagar | null>(
    semana ? { viajes: semana.viajes, totalCents: semana.totalCents } : null,
  );
  const [listaFallo, setListaFallo] = useState(false);

  // A quién le llega el aviso. Se lee aparte de la lista de viajes para que
  // ninguna de las dos dependa de la otra.
  const [destino, setDestino] = useState<{ email: string | null; nombre: string | null } | null>(null);
  const [destinoFallo, setDestinoFallo] = useState(false);
  const [copias, setCopias] = useState<string[]>([]);
  const [agregando, setAgregando] = useState(false);
  const [nuevoCorreo, setNuevoCorreo] = useState('');
  const [errorCorreo, setErrorCorreo] = useState<string | null>(null);

  useEffect(() => {
    let vigente = true;
    adminFetch(`/payouts/${saldo.payeeId}/notify-email`)
      .then((r: { email: string | null; nombre: string | null }) => { if (vigente) setDestino(r); })
      .catch(() => { if (vigente) setDestinoFallo(true); });
    return () => { vigente = false; };
  }, [saldo.payeeId]);

  useEffect(() => {
    if (semana) return;
    let vigente = true;
    adminFetch(`/payouts/${saldo.payeeId}/pending`)
      .then((r: ViajesPorPagar) => { if (vigente) setLista(r && Array.isArray(r.viajes) ? r : null); })
      .catch(() => { if (vigente) setListaFallo(true); });
    return () => { vigente = false; };
  }, [saldo.payeeId, semana]);

  // Escape cierra, salvo mientras se está registrando: cerrar a medias dejaría a
  // quien paga sin saber si el pago llegó a apuntarse.
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => { if (e.key === 'Escape' && !enviando) onClose(); };
    window.addEventListener('keydown', onKey);
    const anterior = document.body.style.overflow;
    document.body.style.overflow = 'hidden';
    return () => {
      window.removeEventListener('keydown', onKey);
      document.body.style.overflow = anterior;
    };
  }, [enviando, onClose]);

  async function verDatos() {
    setViendo(true);
    setError(null);
    try {
      setDatos(await adminFetch(`/payouts/${saldo.payeeId}/bank-details`));
    } catch (e) {
      setError(e instanceof Error ? e.message : 'No se pudieron leer los datos para transferir.');
    } finally {
      setViendo(false);
    }
  }

  /** Añade el correo escrito a la lista. Devuelve la lista nueva, o `null` si no vale. */
  function agregarCorreo(): string[] | null {
    const r = validarCopia(nuevoCorreo, copias, destino?.email);
    if (!r.ok) {
      setErrorCorreo(r.error);
      return null;
    }
    const lista = [...copias, r.correo];
    setCopias(lista);
    setNuevoCorreo('');
    setErrorCorreo(null);
    setAgregando(false);
    return lista;
  }

  async function confirmar() {
    // Un correo escrito y sin añadir no se pierde ni se ignora: se añade ahora, o
    // se avisa de que no vale. Mandar el pago sin la copia que el usuario creía
    // haber puesto sería un fallo silencioso.
    let copiasA = copias;
    if (agregando && nuevoCorreo.trim()) {
      const lista = agregarCorreo();
      if (!lista) return;
      copiasA = lista;
    }

    setEnviando(true);
    setError(null);
    try {
      await onPagar(metodo, referencia.trim(), notas.trim(), comprobante, copiasA);
      onClose();
    } catch (e) {
      setError(e instanceof Error ? e.message : 'No se pudo registrar el pago.');
      setEnviando(false);
    }
  }

  const sinVerificar = c.status !== 'verified';
  // Lo mismo que valida el servidor: aquí solo se explica antes de pulsar.
  const esBancario = metodo === 'ach' || metodo === 'zelle';
  const impedimento = esBancario && sinVerificar
    ? 'Verifica la cuenta antes de registrar el pago.'
    : metodo === 'ach' && !referencia.trim()
      ? 'Escribe el número de confirmación del banco.'
      : null;
  const cuantos = semana ? semana.viajes.length : saldo.partesPendientes;
  const viajes = `${cuantos} viaje${cuantos === 1 ? '' : 's'}`;

  return (
    <div className="fixed inset-0 z-[70] flex items-center justify-center bg-black/40 p-4 backdrop-blur-[1px]">
      {/* El fondo NO cierra el modal: hay una referencia y un archivo escritos, y
          un clic de más no debería tirarlos. */}
      <div
        role="dialog"
        aria-modal="true"
        aria-labelledby="dialogo-de-pago-titulo"
        className="flex max-h-[92vh] w-[34rem] max-w-full flex-col overflow-hidden rounded-2xl bg-white shadow-xl"
      >
        {/* Cabecera */}
        <div className="flex items-start gap-3 border-b border-gray-100 px-6 py-4">
          <div className="mt-0.5 flex h-9 w-9 shrink-0 items-center justify-center rounded-full bg-gray-100 text-gray-500">
            {saldo.payeeType === 'driver' ? <Car className="h-4 w-4" /> : <ConciergeBell className="h-4 w-4" />}
          </div>
          <div className="min-w-0 grow">
            <h2 id="dialogo-de-pago-titulo" className="truncate text-[15px] font-semibold text-gray-900">
              {c.holderName}
            </h2>
            <p className="text-[12px] text-gray-500">
              {saldo.payeeType === 'driver' ? 'Chofer' : 'Valet'} · {viajes} ·{' '}
              {semana ? `semana del ${semana.etiqueta}` : `desde ${formatDate(saldo.desde)}`}
            </p>
          </div>
          <button
            onClick={onClose}
            disabled={enviando}
            aria-label="Cerrar"
            className="rounded-lg p-1.5 text-gray-400 hover:bg-gray-100 hover:text-gray-600 disabled:opacity-40"
          >
            <X className="h-4 w-4" />
          </button>
        </div>

        {/* Cuerpo */}
        <div className="space-y-5 overflow-y-auto px-6 py-5">
          {/* El importe: lo que hay que poner en el banco. */}
          <div className="rounded-xl bg-gray-50 px-5 py-4">
            <div className="text-[11px] uppercase tracking-wide text-gray-400">Importe a transferir</div>
            <div className="text-3xl font-semibold tracking-tight text-gray-900">
              {formatCurrency(saldo.totalCents / 100)}
            </div>
            <div className="text-[12px] text-gray-500">Se marcarán como pagados {viajes}.</div>
          </div>

          {/* De qué viajes sale ese importe. Es la misma cuenta que hará el pago:
              el micro suma las partes pendientes al momento de pagar. */}
          <section>
            <div className="mb-2 flex items-center justify-between">
              <h3 className="text-[12px] font-medium uppercase tracking-wide text-gray-500">
                Viajes que se pagan{lista ? ` (${lista.viajes.length})` : ''}
              </h3>
              {lista && <span className="text-[12px] text-gray-500">{formatCurrency(lista.totalCents / 100)}</span>}
            </div>

            {!lista && !listaFallo && (
              <div className="flex items-center gap-2 rounded-xl border border-gray-100 px-4 py-3 text-[12px] text-gray-400">
                <Loader2 className="h-3.5 w-3.5 animate-spin" /> Cargando viajes…
              </div>
            )}
            {listaFallo && (
              <div className="rounded-xl border border-gray-100 px-4 py-3 text-[12px] text-gray-500">
                No se pudo cargar el detalle de viajes. Puedes pagar igual: el importe sale del libro.
              </div>
            )}
            {lista && lista.viajes.length === 0 && (
              <div className="rounded-xl border border-gray-100 px-4 py-3 text-[12px] text-gray-500">
                No hay viajes pendientes de pago.
              </div>
            )}
            {lista && lista.viajes.length > 0 && (
              <div className="max-h-56 overflow-y-auto rounded-xl border border-gray-100 divide-y divide-gray-50">
                {lista.viajes.map((v, i) => (
                  <FilaDeViaje key={`${v.rideId ?? 'cobro'}-${i}`} viaje={v} />
                ))}
              </div>
            )}
            {lista && lista.totalCents !== saldo.totalCents && (
              <div className="mt-2 flex items-start gap-2 rounded-lg bg-amber-50 px-3 py-2 text-[12px] text-amber-800">
                <AlertTriangle className="mt-0.5 h-3.5 w-3.5 shrink-0" />
                <span>
                  Desde que abriste la pantalla cambió lo pendiente: al confirmar se salda lo que
                  suma esta lista, {formatCurrency(lista.totalCents / 100)}.
                </span>
              </div>
            )}
          </section>

          {/* A dónde. */}
          <section>
            <div className="mb-2 flex items-center justify-between">
              <h3 className="text-[12px] font-medium uppercase tracking-wide text-gray-500">Transferir a</h3>
              {c.status === 'verified' ? (
                <span className="flex items-center gap-1 text-[12px] text-emerald-700">
                  <ShieldCheck className="h-3.5 w-3.5" /> Cuenta verificada
                </span>
              ) : (
                <span className="flex items-center gap-1 text-[12px] text-amber-700">
                  <ShieldAlert className="h-3.5 w-3.5" /> Cuenta sin verificar
                </span>
              )}
            </div>

            <div className="rounded-xl border border-gray-200 px-4 py-3">
              <div className="text-[14px] font-medium text-gray-900">
                {c.method === 'ach' ? (c.bankName ?? 'Banco') : 'Zelle'}{' '}
                <span className="font-normal text-gray-500">{c.pista}</span>
              </div>

              {datos ? (
                <div className="mt-2 space-y-1.5">
                  {datos.zelleEmail
                    ? <DatoCopiable etiqueta="Zelle" valor={datos.zelleEmail} />
                    : (
                      <>
                        <DatoCopiable etiqueta="Routing" valor={datos.routingNumber ?? ''} />
                        <DatoCopiable etiqueta="Cuenta" valor={datos.accountNumber ?? ''} />
                      </>
                    )}
                </div>
              ) : (
                <button
                  onClick={() => void verDatos()}
                  disabled={viendo}
                  className="mt-2 flex items-center gap-1.5 rounded-lg border border-gray-200 bg-white px-3 py-1.5 text-[13px] text-gray-700 hover:bg-gray-50 disabled:opacity-60"
                >
                  {viendo ? <Loader2 className="h-3.5 w-3.5 animate-spin" /> : <Eye className="h-3.5 w-3.5" />}
                  Ver datos para transferir
                </button>
              )}
              {!datos && (
                <p className="mt-1.5 text-[11px] text-gray-400">Queda registrado quién los consultó.</p>
              )}
            </div>

            {sinVerificar && (
              <div className="mt-2 flex items-start gap-2 rounded-lg bg-amber-50 px-3 py-2 text-[12px] text-amber-800">
                <AlertTriangle className="mt-0.5 h-3.5 w-3.5 shrink-0" />
                <span>
                  {c.status === 'rejected'
                    ? 'Esta cuenta fue rechazada. '
                    : 'Nadie ha validado esta cuenta todavía. '}
                  Verifícala en «Cuentas de cobro» antes de transferir.
                </span>
              </div>
            )}
          </section>

          {/* Cómo se pagó. */}
          <section className="space-y-3">
            <h3 className="text-[12px] font-medium uppercase tracking-wide text-gray-500">Cómo lo pagaste</h3>

            <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
              <label className="text-[12px] text-gray-500">
                Método
                <select
                  value={metodo}
                  onChange={(e) => setMetodo(e.target.value)}
                  className="mt-1 block w-full rounded-lg border border-gray-200 bg-white px-3 py-2 text-[13px] text-gray-900"
                >
                  {METODOS.map(([v, l]) => <option key={v} value={v}>{l}</option>)}
                </select>
              </label>

              <label className="text-[12px] text-gray-500">
                Nº de confirmación del banco
                <input
                  value={referencia}
                  onChange={(e) => setReferencia(e.target.value)}
                  placeholder={metodo === 'ach' ? 'Obligatorio' : 'Opcional'}
                  autoFocus
                  className="mt-1 block w-full rounded-lg border border-gray-200 bg-white px-3 py-2 text-[13px] text-gray-900"
                />
              </label>
            </div>

            <label className="block text-[12px] text-gray-500">
              Nota (opcional)
              <input
                value={notas}
                onChange={(e) => setNotas(e.target.value)}
                className="mt-1 block w-full rounded-lg border border-gray-200 bg-white px-3 py-2 text-[13px] text-gray-900"
              />
            </label>

            {/* El justificante del banco. Viaja por correo como enlace firmado que
                caduca, no como adjunto: lleva su número de cuenta. */}
            <div>
              <div className="mb-1 text-[12px] text-gray-500">Comprobante de la transferencia (PDF o imagen)</div>
              <label className="flex cursor-pointer items-center gap-3 rounded-lg border border-dashed border-gray-300 px-4 py-3 text-[13px] text-gray-600 hover:border-gray-400 hover:bg-gray-50">
                <FileUp className="h-4 w-4 shrink-0 text-gray-400" />
                <span className="min-w-0 grow truncate">
                  {comprobante ? comprobante.name : 'Elegir archivo'}
                </span>
                {comprobante && (
                  <button
                    type="button"
                    onClick={(e) => { e.preventDefault(); setComprobante(null); }}
                    className="shrink-0 text-[12px] text-gray-400 hover:text-gray-600"
                  >
                    Quitar
                  </button>
                )}
                <input
                  type="file"
                  accept="application/pdf,image/jpeg,image/png,image/webp"
                  onChange={(e) => setComprobante(e.target.files?.[0] ?? null)}
                  className="sr-only"
                />
              </label>
            </div>
          </section>

          {/* A quién le llega el aviso, y a quién más. */}
          <section>
            <h3 className="mb-2 text-[12px] font-medium uppercase tracking-wide text-gray-500">Aviso por correo</h3>

            <div className="space-y-2 rounded-xl border border-gray-200 px-4 py-3">
              <div className="flex items-center gap-2 text-[13px]">
                <Mail className="h-3.5 w-3.5 shrink-0 text-gray-400" />
                {destino === null && !destinoFallo && <span className="text-gray-400">Buscando su correo…</span>}
                {destinoFallo && (
                  <span className="text-gray-500">No se pudo leer su correo; el aviso saldrá al de su perfil.</span>
                )}
                {destino && destino.email && (
                  <span className="min-w-0 truncate text-gray-900">
                    {destino.nombre && <span className="text-gray-500">{destino.nombre} · </span>}
                    {destino.email}
                  </span>
                )}
                {destino && !destino.email && (
                  <span className="text-amber-700">Su perfil no tiene correo: no recibirá el aviso.</span>
                )}
              </div>

              {copias.map((c) => (
                <div key={c} className="flex items-center gap-2 text-[13px]">
                  <Mail className="h-3.5 w-3.5 shrink-0 text-gray-300" />
                  <span className="min-w-0 grow truncate text-gray-900">{c}</span>
                  <span className="shrink-0 rounded-full bg-gray-100 px-1.5 py-px text-[10px] font-medium text-gray-600">Copia</span>
                  <button
                    type="button"
                    onClick={() => setCopias((v) => v.filter((x) => x !== c))}
                    aria-label={`Quitar ${c}`}
                    className="shrink-0 rounded p-1 text-gray-400 hover:bg-gray-100 hover:text-gray-600"
                  >
                    <X className="h-3.5 w-3.5" />
                  </button>
                </div>
              ))}

              {agregando ? (
                <div>
                  <div className="flex items-center gap-2">
                    <input
                      type="email"
                      value={nuevoCorreo}
                      onChange={(e) => { setNuevoCorreo(e.target.value); setErrorCorreo(null); }}
                      onKeyDown={(e) => {
                        if (e.key === 'Enter') { e.preventDefault(); agregarCorreo(); }
                        // Escape cierra el modal entero; aquí sólo cancela este campo.
                        if (e.key === 'Escape') {
                          e.stopPropagation();
                          setAgregando(false);
                          setNuevoCorreo('');
                          setErrorCorreo(null);
                        }
                      }}
                      placeholder="correo@ejemplo.com"
                      autoFocus
                      aria-label="Otro correo que recibe copia"
                      className="block w-full rounded-lg border border-gray-200 bg-white px-3 py-1.5 text-[13px] text-gray-900"
                    />
                    <button
                      type="button"
                      onClick={() => agregarCorreo()}
                      className="shrink-0 rounded-lg border border-gray-200 bg-white px-3 py-1.5 text-[13px] text-gray-700 hover:bg-gray-50"
                    >
                      Agregar
                    </button>
                  </div>
                  {errorCorreo && <p className="mt-1 text-[12px] text-red-600">{errorCorreo}</p>}
                </div>
              ) : (
                copias.length < MAX_COPIAS && (
                  <button
                    type="button"
                    onClick={() => setAgregando(true)}
                    className="flex items-center gap-1.5 text-[13px] text-(--brand) hover:underline"
                  >
                    <Plus className="h-3.5 w-3.5" /> Agregar otro correo
                  </button>
                )
              )}
            </div>

            <p className="mt-1.5 text-[12px] text-gray-500">
              Al confirmar, reciben el importe{comprobante ? ' y el enlace al comprobante' : ''}.
              {comprobante && copias.length > 0 && ' El comprobante lleva datos bancarios: añade sólo a quien deba verlos.'}
            </p>
          </section>

          {error && (
            <div role="alert" className="flex items-start gap-2 rounded-lg border border-red-100 bg-red-50 px-3 py-2.5 text-[13px] text-red-700">
              <AlertTriangle className="mt-0.5 h-4 w-4 shrink-0" />
              <span>{error}</span>
            </div>
          )}
        </div>

        {/* Pie */}
        <div className="flex items-center justify-between gap-3 border-t border-gray-100 bg-gray-50/60 px-6 py-4">
          <span className={`text-[11px] ${impedimento ? 'text-amber-700' : 'text-gray-400'}`}>
            {impedimento ?? 'Esto no mueve dinero: deja constancia de una transferencia ya hecha.'}
          </span>
          <div className="flex shrink-0 items-center gap-2">
            <button
              onClick={onClose}
              disabled={enviando}
              className="rounded-lg border border-gray-200 bg-white px-4 py-2 text-[13px] font-medium text-gray-700 hover:bg-gray-50 disabled:opacity-50"
            >
              Cancelar
            </button>
            <button
              onClick={() => void confirmar()}
              disabled={enviando || impedimento !== null}
              className="flex items-center gap-1.5 rounded-lg bg-emerald-600 px-4 py-2 text-[13px] font-medium text-white hover:bg-emerald-700 disabled:opacity-60"
            >
              {enviando ? <Loader2 className="h-3.5 w-3.5 animate-spin" /> : <CheckCircle2 className="h-3.5 w-3.5" />}
              Ya transferí {formatCurrency(saldo.totalCents / 100)}
            </button>
          </div>
        </div>
      </div>
    </div>
  );
}

/** Un viaje de la lista: ruta, cuándo fue, qué cobros lo componen y cuánto se le debe. */
export function FilaDeViaje({ viaje: v }: { viaje: ViajePorPagar }) {
  const extras = v.conceptos.filter((c) => c !== 'ride');
  const ruta = v.origen || v.destino ? `${v.origen ?? '—'} → ${v.destino ?? '—'}` : null;

  return (
    <div className="flex items-start gap-3 px-4 py-2.5">
      <MapPin className="mt-0.5 h-3.5 w-3.5 shrink-0 text-gray-300" />
      <div className="min-w-0 grow">
        <div className="truncate text-[13px] text-gray-900" title={ruta ?? undefined}>
          {ruta ?? (v.rideId ? `Viaje ${formatUrbontId(v.rideId)}` : 'Cobro sin viaje')}
        </div>
        <div className="flex flex-wrap items-center gap-x-2 gap-y-0.5 text-[11px] text-gray-400">
          <span>{formatDate(v.fecha)}</span>
          {v.rideId && ruta && <span className="font-mono">{formatUrbontId(v.rideId)}</span>}
          {!!v.deduccionCents && (
            <span className="rounded-full bg-amber-50 px-1.5 py-px text-[10px] font-medium text-amber-700">
              − {formatCurrency(v.deduccionCents / 100)} penalidad
            </span>
          )}
          {extras.map((c) => (
            <span key={c} className="rounded-full bg-gray-100 px-1.5 py-px text-[10px] font-medium text-gray-600">
              + {CONCEPTOS[c] ?? c}
            </span>
          ))}
        </div>
      </div>
      <div className="shrink-0 text-[13px] font-medium text-gray-900">{formatCurrency(v.totalCents / 100)}</div>
    </div>
  );
}

/** Un dato para pegar en el banco, con su botón de copiar. */
function DatoCopiable({ etiqueta, valor }: { etiqueta: string; valor: string }) {
  const [copiado, setCopiado] = useState(false);

  async function copiar() {
    try {
      await navigator.clipboard.writeText(valor);
      setCopiado(true);
      setTimeout(() => setCopiado(false), 1500);
    } catch {
      // Sin permiso del portapapeles el dato sigue a la vista para copiarlo a mano.
    }
  }

  return (
    <div className="flex items-center gap-2 rounded-lg bg-gray-50 px-3 py-1.5">
      <span className="w-14 shrink-0 text-[11px] uppercase tracking-wide text-gray-400">{etiqueta}</span>
      <span className="grow select-all font-mono text-[13px] text-gray-900">{valor}</span>
      <button
        onClick={() => void copiar()}
        aria-label={`Copiar ${etiqueta}`}
        className="shrink-0 rounded p-1 text-gray-400 hover:bg-gray-200 hover:text-gray-600"
      >
        {copiado ? <Check className="h-3.5 w-3.5 text-emerald-600" /> : <Copy className="h-3.5 w-3.5" />}
      </button>
    </div>
  );
}
