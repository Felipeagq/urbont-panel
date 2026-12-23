'use client';

import { useState } from 'react';
import { Database, HardDrive, Pencil, Check, X, Loader2 } from 'lucide-react';
import { toast } from 'sonner';
import { adminFetch } from '@/lib/api';
import { filasDeBase, formatMb, hace, usageTone, type Tone, type SpaceUsage } from '@/lib/system-metrics';

const BARRA: Record<Tone, string> = {
  ok: 'bg-emerald-500', warn: 'bg-amber-500', error: 'bg-red-500', neutral: 'bg-gray-300',
};

const TARJETA = 'bg-white rounded-xl border border-gray-100 p-4 shadow-[0_1px_3px_rgba(0,0,0,0.05)]';
const MIN_MB = 100;
const MAX_MB = 10_000_000;

type Clave = 'db_limit_mb' | 'storage_limit_mb';

interface Fila { nombre: string; detalle?: string; mb: number }

/**
 * Cuánto espacio ocupan la base y los archivos de Supabase frente al límite del plan.
 *
 * El límite lo escribe el owner (Postgres no lo sabe) y se guarda en `app_config`; el que
 * viene de fábrica es el del plan Pro. La cifra es aproximada: Supabase puede contar algo más.
 *
 * Es un componente aparte, con su propio estado de edición, para que el refresco de la
 * pantalla cada 15 s no borre un número a medio escribir.
 */
export default function EspacioSupabase({ space, onGuardado }: { space: SpaceUsage | null; onGuardado: () => void }) {
  const [editando, setEditando] = useState<Clave | null>(null);
  const [borrador, setBorrador] = useState('');
  const [guardando, setGuardando] = useState(false);

  // Backend anterior a esta función: no hay nada que mostrar, y no se inventa.
  if (!space) return null;

  const empezar = (clave: Clave, limitMb: number) => {
    setEditando(clave);
    setBorrador(String(Math.round((limitMb / 1024) * 10) / 10));
  };

  const guardar = async () => {
    if (!editando) return;
    const gb = Number(borrador.replace(',', '.'));
    const mb = Math.round(gb * 1024);
    if (!Number.isFinite(gb) || mb < MIN_MB || mb > MAX_MB) {
      toast.error(`El límite debe estar entre ${formatMb(MIN_MB)} y ${formatMb(MAX_MB)}.`);
      return;
    }
    setGuardando(true);
    try {
      await adminFetch(`/config/${editando}`, { method: 'PUT', body: JSON.stringify({ value: mb }) });
      toast.success('Límite actualizado');
      setEditando(null);
      onGuardado();
    } catch (e) {
      toast.error(e instanceof Error ? e.message : 'No se pudo guardar el límite');
    } finally {
      setGuardando(false);
    }
  };

  const tarjeta = (opts: {
    clave: Clave;
    titulo: string;
    icono: typeof Database;
    uso: { usedMb: number; limitMb: number; percent: number } | null;
    error?: string;
    filas: Fila[];
    vacio: string;
    /** Aclaración bajo el desglose: qué cuenta y qué no. */
    nota?: string;
  }) => {
    const Icono = opts.icono;
    const { uso } = opts;
    const tono = usageTone(uso?.percent ?? null);
    const abierta = editando === opts.clave;

    return (
      <div className={TARJETA}>
        <div className="flex items-center justify-between mb-2">
          <p className="text-xs text-gray-500">{opts.titulo}</p>
          <Icono className="w-4 h-4 text-gray-300" />
        </div>

        {!uso ? (
          <>
            <p className="text-xl font-bold text-gray-400">No disponible</p>
            <p className="text-[11px] text-gray-400 mt-0.5 break-words">
              {opts.error ? `No se pudo medir: ${opts.error}` : 'No se pudo medir.'}
            </p>
          </>
        ) : (
          <>
            <p className="text-xl font-bold text-gray-900">{formatMb(uso.usedMb)}</p>
            <p className="text-[11px] text-gray-400 mt-0.5">
              {uso.percent.toFixed(1)}% de {formatMb(uso.limitMb)}
              {uso.percent > 100 && ' · por encima del límite'}
            </p>
            <div className="mt-2 h-1.5 bg-gray-100 rounded-full overflow-hidden">
              <div
                className={`h-full ${BARRA[tono]} rounded-full transition-all duration-700`}
                style={{ width: `${Math.min(100, uso.percent)}%` }}
              />
            </div>

            {opts.filas.length > 0 ? (
              <ul className="mt-3 space-y-1">
                {opts.filas.map((f) => (
                  <li key={f.nombre} className="flex items-baseline justify-between gap-3 text-[11px] text-gray-500">
                    <span className="truncate">
                      {f.nombre}
                      {f.detalle && <span className="text-gray-400"> · {f.detalle}</span>}
                    </span>
                    <span className="tabular-nums text-gray-600 shrink-0">{formatMb(f.mb)}</span>
                  </li>
                ))}
              </ul>
            ) : (
              <p className="mt-3 text-[11px] text-gray-400">{opts.vacio}</p>
            )}
            {opts.nota && <p className="mt-2 text-[10px] leading-snug text-gray-400">{opts.nota}</p>}

            <div className="mt-3 pt-3 border-t border-gray-100">
              {abierta ? (
                <div className="flex items-center gap-2">
                  <label className="text-[11px] text-gray-500" htmlFor={`limite-${opts.clave}`}>Límite (GB)</label>
                  <input
                    id={`limite-${opts.clave}`}
                    value={borrador}
                    onChange={(e) => setBorrador(e.target.value)}
                    onKeyDown={(e) => { if (e.key === 'Enter') guardar(); if (e.key === 'Escape') setEditando(null); }}
                    inputMode="decimal"
                    autoFocus
                    className="w-24 rounded-md border border-gray-200 px-2 py-1 text-xs text-gray-800 focus:outline-none focus:ring-2 focus:ring-emerald-500/30"
                  />
                  <button
                    onClick={guardar}
                    disabled={guardando}
                    aria-label="Guardar límite"
                    className="p-1.5 rounded-md bg-emerald-600 text-white hover:bg-emerald-700 disabled:opacity-50"
                  >
                    {guardando ? <Loader2 className="w-3.5 h-3.5 animate-spin" /> : <Check className="w-3.5 h-3.5" />}
                  </button>
                  <button
                    onClick={() => setEditando(null)}
                    disabled={guardando}
                    aria-label="Cancelar"
                    className="p-1.5 rounded-md border border-gray-200 text-gray-500 hover:bg-gray-50"
                  >
                    <X className="w-3.5 h-3.5" />
                  </button>
                </div>
              ) : (
                <button
                  onClick={() => empezar(opts.clave, uso.limitMb)}
                  className="inline-flex items-center gap-1.5 text-[11px] text-gray-500 hover:text-gray-800"
                >
                  <Pencil className="w-3 h-3" /> Editar límite
                </button>
              )}
            </div>
          </>
        )}
      </div>
    );
  };

  return (
    <div className="space-y-3">
      <div className="flex flex-wrap items-baseline justify-between gap-x-4">
        <h2 className="text-sm font-semibold text-gray-800">Almacenamiento (Supabase)</h2>
        <p className="text-[11px] text-gray-400">
          {space.measuredAt ? `Medido ${hace(space.measuredAt)} · ` : ''}aproximado: la referencia es el panel de Supabase
        </p>
      </div>
      <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
        {tarjeta({
          clave: 'db_limit_mb',
          titulo: 'Base de datos',
          icono: Database,
          uso: space.database,
          error: space.errors.database,
          filas: filasDeBase(space.database),
          vacio: 'Sin tablas en el esquema público.',
          // Solo con el backend nuevo, que es el que mide todas las bases y el WAL.
          nota: space.database?.databaseMb != null
            ? 'Cuenta todas las bases y el WAL, como el Disk de Supabase. No incluye «System» (archivos del servidor), que solo se ve en su panel.'
            : undefined,
        })}
        {tarjeta({
          clave: 'storage_limit_mb',
          titulo: 'Archivos (Storage)',
          icono: HardDrive,
          uso: space.files,
          error: space.errors.files,
          filas: (space.files?.buckets ?? []).map((b) => ({
            nombre: b.name, mb: b.mb, detalle: `${b.files} ${b.files === 1 ? 'archivo' : 'archivos'}`,
          })),
          vacio: 'Todavía no hay archivos.',
        })}
      </div>
    </div>
  );
}
