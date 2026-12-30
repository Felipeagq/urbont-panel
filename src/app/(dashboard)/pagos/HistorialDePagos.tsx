'use client';

/**
 * Pagos hechos — el historial de lo que ya se transfirió, con filtros.
 *
 * Antes sólo había «Últimos pagos»: los 20 más recientes, sin forma de ir a otra
 * fecha ni de saber a quién. Aquí se elige el periodo (atajos o fechas a mano), el
 * tipo, el método y la persona, y arriba se ve cuánto suma TODO lo que coincide,
 * no sólo lo que cabe en la página.
 *
 * Los días se interpretan en la zona de operación (Miami), la misma para quien
 * mire desde donde mire: el backend convierte cada día en sus instantes.
 */

import { useCallback, useEffect, useRef, useState } from 'react';
import { adminFetch } from '@/lib/api';
import { formatCurrency, formatDate, idDePersona } from '@/lib/utils';
import {
  ATAJOS, describirRango, problemaDelRango, rangoDelAtajo, type Atajo, type RangoDeDias,
} from '@/lib/rangoDeFechas';
import { Skeleton } from '@/components/ui/skeleton';
import { AlertTriangle, Car, ConciergeBell, Loader2, Search, X } from 'lucide-react';
import { documentoReciboDePago, type DatosReciboDePago } from '@/lib/recibosDeChofer';
import BotonRecibo from './BotonRecibo';

interface PagoHecho {
  id: string;
  payeeId: string;
  payeeType: 'driver' | 'valet';
  nombre: string | null;
  amountCents: number;
  method: string;
  reference: string | null;
  notes: string | null;
  paidAt: string;
  createdBy: string;
}

interface Pagina {
  pagos: PagoHecho[];
  total: number;
  totalCents: number;
  hayMas: boolean;
  busquedaTruncada: boolean;
}

const METODOS: Record<string, string> = { ach: 'ACH', zelle: 'Zelle', cash: 'Efectivo', other: 'Otro' };

const POR_PAGINA = 25;

/** Lo que se ve al abrir: los últimos 30 días, sin más filtros. */
const ATAJO_INICIAL: Exclude<Atajo, 'personalizado'> = '30d';

export default function HistorialDePagos({ version }: { version: number }) {
  const [atajo, setAtajo] = useState<Atajo>(ATAJO_INICIAL);
  const [rango, setRango] = useState<RangoDeDias>(() => rangoDelAtajo(ATAJO_INICIAL));
  const [tipo, setTipo] = useState('');
  const [metodo, setMetodo] = useState('');
  const [busqueda, setBusqueda] = useState('');
  const [busquedaAplicada, setBusquedaAplicada] = useState('');

  const [pagina, setPagina] = useState<Pagina | null>(null);
  const [cargando, setCargando] = useState(true);
  const [cargandoMas, setCargandoMas] = useState(false);
  const [error, setError] = useState<string | null>(null);

  // La búsqueda por persona espera a que se deje de escribir: sin esto, cada
  // letra sería una petición, y la respuesta de «fel» podría llegar después que la
  // de «felipe» y pisarla.
  useEffect(() => {
    const t = setTimeout(() => setBusquedaAplicada(busqueda.trim()), 400);
    return () => clearTimeout(t);
  }, [busqueda]);

  const problema = problemaDelRango(rango);

  // Sólo cuenta la respuesta de la ÚLTIMA petición: si se cambia de filtro con una
  // en vuelo, la vieja no puede llegar tarde y enseñar los datos del filtro anterior.
  const peticion = useRef(0);

  const consulta = useCallback((offset: number): string => {
    const q = new URLSearchParams();
    if (rango.desde) q.set('from', rango.desde);
    if (rango.hasta) q.set('to', rango.hasta);
    if (tipo) q.set('type', tipo);
    if (metodo) q.set('method', metodo);
    if (busquedaAplicada) q.set('q', busquedaAplicada);
    q.set('limit', String(POR_PAGINA));
    q.set('offset', String(offset));
    return `/payouts/search?${q.toString()}`;
  }, [rango, tipo, metodo, busquedaAplicada]);

  useEffect(() => {
    if (problema) return;
    const esta = ++peticion.current;
    setCargando(true);
    setError(null);
    adminFetch(consulta(0))
      .then((r: Pagina) => { if (esta === peticion.current) setPagina(r); })
      .catch((e: unknown) => {
        if (esta !== peticion.current) return;
        setPagina(null);
        setError(e instanceof Error ? e.message : 'No se pudo cargar el historial.');
      })
      .finally(() => { if (esta === peticion.current) setCargando(false); });
    // `version` sube cada vez que se registra un pago: el historial se vuelve a
    // pedir solo, y el pago de ahora aparece sin recargar la página.
  }, [consulta, problema, version]);

  async function cargarMas() {
    if (!pagina) return;
    const esta = peticion.current;
    setCargandoMas(true);
    try {
      const r: Pagina = await adminFetch(consulta(pagina.pagos.length));
      // Si mientras tanto cambió el filtro, estos pagos ya no son de esta lista.
      if (esta !== peticion.current) return;
      setPagina({ ...r, pagos: [...pagina.pagos, ...r.pagos] });
    } catch (e) {
      if (esta === peticion.current) setError(e instanceof Error ? e.message : 'No se pudo cargar más.');
    } finally {
      setCargandoMas(false);
    }
  }

  function elegirAtajo(a: Atajo) {
    setAtajo(a);
    if (a !== 'personalizado') setRango(rangoDelAtajo(a));
  }

  const hayFiltros = atajo !== ATAJO_INICIAL || !!tipo || !!metodo || !!busqueda;

  function limpiar() {
    setAtajo(ATAJO_INICIAL);
    setRango(rangoDelAtajo(ATAJO_INICIAL));
    setTipo('');
    setMetodo('');
    setBusqueda('');
    setBusquedaAplicada('');
  }

  return (
    <div>
      <div className="mb-2 flex items-center justify-between">
        <h3 className="text-[13px] font-medium text-gray-700">Pagos hechos</h3>
        {hayFiltros && (
          <button onClick={limpiar} className="flex items-center gap-1 text-[12px] text-gray-500 hover:text-gray-700">
            <X className="h-3 w-3" /> Limpiar filtros
          </button>
        )}
      </div>

      {/* Filtros */}
      <div className="space-y-3 rounded-xl border border-gray-100 bg-white p-4">
        <div className="flex flex-wrap gap-1.5" role="group" aria-label="Periodo">
          {ATAJOS.map((a) => (
            <button
              key={a.clave}
              onClick={() => elegirAtajo(a.clave)}
              aria-pressed={atajo === a.clave}
              className={`rounded-full border px-3 py-1 text-[12px] transition-colors ${
                atajo === a.clave
                  ? 'border-(--brand) bg-(--brand) text-white'
                  : 'border-gray-200 bg-white text-gray-600 hover:bg-gray-50'
              }`}
            >
              {a.etiqueta}
            </button>
          ))}
        </div>

        {atajo === 'personalizado' && (
          <div className="flex flex-wrap items-end gap-3">
            <label className="text-[12px] text-gray-500">
              Desde
              <input
                type="date"
                value={rango.desde}
                onChange={(e) => setRango((r) => ({ ...r, desde: e.target.value }))}
                className="mt-1 block rounded-lg border border-gray-200 bg-white px-3 py-1.5 text-[13px] text-gray-900"
              />
            </label>
            <label className="text-[12px] text-gray-500">
              Hasta
              <input
                type="date"
                value={rango.hasta}
                onChange={(e) => setRango((r) => ({ ...r, hasta: e.target.value }))}
                className="mt-1 block rounded-lg border border-gray-200 bg-white px-3 py-1.5 text-[13px] text-gray-900"
              />
            </label>
            {problema && <span className="pb-2 text-[12px] text-red-600">{problema}</span>}
          </div>
        )}

        <div className="flex flex-wrap items-center gap-2">
          <div className="relative min-w-[14rem] grow">
            <Search className="pointer-events-none absolute left-3 top-1/2 h-3.5 w-3.5 -translate-y-1/2 text-gray-400" />
            <input
              value={busqueda}
              onChange={(e) => setBusqueda(e.target.value)}
              placeholder="Buscar persona por nombre o correo"
              aria-label="Buscar persona"
              className="block w-full rounded-lg border border-gray-200 bg-white py-1.5 pl-9 pr-3 text-[13px] text-gray-900"
            />
          </div>
          <select
            value={tipo}
            onChange={(e) => setTipo(e.target.value)}
            aria-label="Tipo de persona"
            className="rounded-lg border border-gray-200 bg-white px-3 py-1.5 text-[13px] text-gray-900"
          >
            <option value="">Choferes y valets</option>
            <option value="driver">Sólo choferes</option>
            <option value="valet">Sólo valets</option>
          </select>
          <select
            value={metodo}
            onChange={(e) => setMetodo(e.target.value)}
            aria-label="Método de pago"
            className="rounded-lg border border-gray-200 bg-white px-3 py-1.5 text-[13px] text-gray-900"
          >
            <option value="">Todos los métodos</option>
            {Object.entries(METODOS).map(([v, l]) => <option key={v} value={v}>{l}</option>)}
          </select>
        </div>
      </div>

      {/* Resumen de TODO lo que coincide, no sólo de la página. */}
      {!problema && pagina && !error && (
        <div className="mt-3 flex flex-wrap items-baseline gap-x-3 gap-y-1 text-[13px]">
          <span className="font-semibold text-gray-900">{formatCurrency(pagina.totalCents / 100)}</span>
          <span className="text-gray-500">
            en {pagina.total} pago{pagina.total === 1 ? '' : 's'} · {describirRango(rango)}
          </span>
        </div>
      )}

      {pagina?.busquedaTruncada && (
        <div className="mt-2 flex items-start gap-2 rounded-lg bg-amber-50 px-3 py-2 text-[12px] text-amber-800">
          <AlertTriangle className="mt-0.5 h-3.5 w-3.5 shrink-0" />
          <span>Hay muchas personas que coinciden: se muestran los pagos de las primeras 100. Escribe más del nombre.</span>
        </div>
      )}

      {error && (
        <div role="alert" className="mt-3 flex items-start gap-2 rounded-lg border border-red-100 bg-red-50 px-3 py-2.5 text-[13px] text-red-700">
          <AlertTriangle className="mt-0.5 h-4 w-4 shrink-0" />
          <span>{error}</span>
        </div>
      )}

      {/* Lista */}
      <div className="mt-3">
        {cargando && !pagina ? (
          <div className="space-y-2">{[0, 1, 2].map((i) => <Skeleton key={i} className="h-12 w-full" />)}</div>
        ) : pagina && pagina.pagos.length === 0 && !error ? (
          <div className="rounded-xl border border-gray-100 bg-white p-8 text-center text-[13px] text-gray-500">
            No hay pagos con estos filtros.
          </div>
        ) : pagina && pagina.pagos.length > 0 ? (
          <div className={`rounded-xl border border-gray-100 bg-white divide-y divide-gray-50 transition-opacity ${cargando ? 'opacity-60' : ''}`}>
            {pagina.pagos.map((p) => <FilaDePago key={p.id} pago={p} />)}
          </div>
        ) : null}

        {pagina?.hayMas && (
          <div className="mt-3 text-center">
            <button
              onClick={() => void cargarMas()}
              disabled={cargandoMas}
              className="inline-flex items-center gap-1.5 rounded-lg border border-gray-200 bg-white px-4 py-2 text-[13px] text-gray-700 hover:bg-gray-50 disabled:opacity-60"
            >
              {cargandoMas && <Loader2 className="h-3.5 w-3.5 animate-spin" />}
              Cargar más ({pagina.total - pagina.pagos.length} restantes)
            </button>
          </div>
        )}
      </div>
    </div>
  );
}

function FilaDePago({ pago: p }: { pago: PagoHecho }) {
  return (
    <div className="flex items-center gap-3 px-4 py-2.5 text-[13px]">
      {p.payeeType === 'driver'
        ? <Car className="h-3.5 w-3.5 shrink-0 text-gray-400" />
        : <ConciergeBell className="h-3.5 w-3.5 shrink-0 text-gray-400" />}

      <div className="min-w-0 grow">
        <div className="truncate font-medium text-gray-900">
          {p.nombre ?? idDePersona(null, p.payeeId)}
          <span className="ml-1.5 font-normal text-gray-400">{p.payeeType === 'driver' ? 'chofer' : 'valet'}</span>
        </div>
        <div className="flex flex-wrap items-center gap-x-2 text-[12px] text-gray-500">
          <span>{METODOS[p.method] ?? p.method}</span>
          {p.reference && <span className="font-mono text-gray-400">{p.reference}</span>}
          {p.notes && <span className="truncate text-gray-400" title={p.notes}>«{p.notes}»</span>}
        </div>
      </div>

      <div className="shrink-0 text-right">
        <div className="font-semibold text-gray-900">{formatCurrency(p.amountCents / 100)}</div>
        <div className="text-[12px] text-gray-400">{formatDate(p.paidAt)} · {p.createdBy}</div>
      </div>

      <div className="shrink-0">
        <BotonRecibo<DatosReciboDePago> ruta={`/recibos/pagos/${p.id}`} armar={documentoReciboDePago} />
      </div>
    </div>
  );
}
