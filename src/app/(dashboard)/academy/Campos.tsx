'use client';

/**
 * Piezas de formulario de Academy: pares ES/EN, interruptor, listas editables,
 * subida de archivos con avance y selector de imagen con punto focal.
 */

import { useCallback, useRef, useState } from 'react';
import { ArrowDown, ArrowUp, ImagePlus, Loader2, Plus, Trash2, UploadCloud, X } from 'lucide-react';
import { toast } from 'sonner';
import { adminFetch } from '@/lib/api';
import {
  ACEPTA,
  mover,
  posicionDeClic,
  puntoFocal,
  sinElemento,
  conElemento,
  tamanoLegible,
  urlDeMedia,
  subirConAvance,
  type Bi,
  type Imagen,
  type PermisoDeSubida,
} from '@/lib/academy';
import { BOTON_FANTASMA, BOTON_SECUNDARIO, CAMPO, ETIQUETA } from '../car-themes/ui';
import { useAcademy } from './contexto';

export const AREA = `${CAMPO} h-auto min-h-[84px] py-2 leading-relaxed`;

// ── Par de textos ───────────────────────────────────────────────────────────

/**
 * Un texto en inglés y en español, uno al lado del otro. El español puede
 * quedar vacío: la web muestra entonces el inglés.
 */
export function CampoPar({ etiqueta, value, onChange, multilinea, placeholder, ayuda }: {
  etiqueta: string; value: Bi; onChange: (v: Bi) => void; multilinea?: boolean; placeholder?: string; ayuda?: string;
}) {
  const campo = (idioma: 'en' | 'es') => {
    const props = {
      value: value[idioma],
      placeholder: idioma === 'es' && placeholder ? placeholder : undefined,
      onChange: (e: { target: { value: string } }) => onChange({ ...value, [idioma]: e.target.value }),
      'aria-label': `${etiqueta} (${idioma === 'en' ? 'inglés' : 'español'})`,
    };
    return multilinea ? <textarea {...props} className={AREA} /> : <input {...props} className={CAMPO} />;
  };
  return (
    <div>
      <label className={ETIQUETA}>{etiqueta}</label>
      <div className="grid gap-2 sm:grid-cols-2">
        <div><span className="mb-1 block text-[10px] font-semibold text-gray-400">INGLÉS</span>{campo('en')}</div>
        <div><span className="mb-1 block text-[10px] font-semibold text-gray-400">ESPAÑOL</span>{campo('es')}</div>
      </div>
      {ayuda && <p className="mt-1 text-[11px] text-gray-400">{ayuda}</p>}
    </div>
  );
}

export function Interruptor({ checked, onChange, etiqueta }: { checked: boolean; onChange: (v: boolean) => void; etiqueta: string }) {
  return (
    <label className="inline-flex cursor-pointer items-center gap-2 text-[13px] text-gray-700">
      <input type="checkbox" checked={checked} onChange={(e) => onChange(e.target.checked)} className="h-4 w-4 rounded border-gray-300" />
      {etiqueta}
    </label>
  );
}

export function Seccion({ titulo, ayuda, children }: { titulo: string; ayuda?: string; children: React.ReactNode }) {
  return (
    <section className="space-y-3 rounded-2xl border border-gray-200 bg-white p-5">
      <div>
        <h3 className="text-[14px] font-semibold text-gray-900">{titulo}</h3>
        {ayuda && <p className="text-[12px] text-gray-500">{ayuda}</p>}
      </div>
      {children}
    </section>
  );
}

// ── Lista editable ──────────────────────────────────────────────────────────

/** Una lista con subir, bajar, quitar y agregar. `render` pinta el contenido de cada fila. */
export function ListaEditable<T>({ items, onChange, nuevo, render, agregar = 'Agregar', minimo = 0 }: {
  items: T[]; onChange: (v: T[]) => void; nuevo: () => T;
  render: (item: T, i: number, set: (v: T) => void) => React.ReactNode;
  agregar?: string; minimo?: number;
}) {
  return (
    <div className="space-y-2">
      {items.map((item, i) => (
        <div key={i} className="flex gap-2 rounded-xl border border-gray-100 bg-gray-50/60 p-3">
          <div className="min-w-0 flex-1">{render(item, i, (v) => onChange(conElemento(items, i, v)))}</div>
          <div className="flex shrink-0 flex-col gap-1">
            <button type="button" aria-label="Subir" disabled={i === 0} onClick={() => onChange(mover(items, i, -1))} className="rounded p-1 text-gray-400 hover:bg-white hover:text-gray-700 disabled:opacity-30"><ArrowUp className="h-3.5 w-3.5" /></button>
            <button type="button" aria-label="Bajar" disabled={i === items.length - 1} onClick={() => onChange(mover(items, i, 1))} className="rounded p-1 text-gray-400 hover:bg-white hover:text-gray-700 disabled:opacity-30"><ArrowDown className="h-3.5 w-3.5" /></button>
            <button type="button" aria-label="Quitar" disabled={items.length <= minimo} onClick={() => onChange(sinElemento(items, i))} className="rounded p-1 text-red-400 hover:bg-white hover:text-red-600 disabled:opacity-30"><Trash2 className="h-3.5 w-3.5" /></button>
          </div>
        </div>
      ))}
      <button type="button" onClick={() => onChange([...items, nuevo()])} className={BOTON_SECUNDARIO}>
        <Plus className="h-3.5 w-3.5" /> {agregar}
      </button>
    </div>
  );
}

// ── Subida de archivos ──────────────────────────────────────────────────────

/** Pide el permiso, sube directo al almacenamiento y devuelve la ruta (o `null` si falló). */
export function useSubida(kind: 'video' | 'image' | 'pdf') {
  const [progreso, setProgreso] = useState<number | null>(null);
  const subir = useCallback(async (archivo: File): Promise<string | null> => {
    setProgreso(0);
    try {
      const permiso = await adminFetch('/academy/upload-url', {
        method: 'POST', body: JSON.stringify({ kind, mimeType: archivo.type }),
      }) as PermisoDeSubida;
      if (archivo.size > permiso.maxBytes) throw new Error(`El archivo (${tamanoLegible(archivo.size)}) pasa del máximo de ${tamanoLegible(permiso.maxBytes)}.`);
      await subirConAvance(permiso, archivo, setProgreso);
      return permiso.path;
    } catch (e) {
      toast.error(e instanceof Error ? e.message : 'No se pudo subir el archivo.');
      return null;
    } finally {
      setProgreso(null);
    }
  }, [kind]);
  return { subir, progreso, subiendo: progreso !== null };
}

export function BotonSubir({ kind, etiqueta, alSubir, icono }: {
  kind: 'video' | 'image' | 'pdf'; etiqueta: string; alSubir: (path: string, archivo: File) => void; icono?: React.ReactNode;
}) {
  const { subir, progreso, subiendo } = useSubida(kind);
  const entrada = useRef<HTMLInputElement>(null);
  return (
    <>
      <input
        ref={entrada} type="file" accept={ACEPTA[kind]} hidden
        onChange={async (e) => {
          const archivo = e.target.files?.[0];
          if (entrada.current) entrada.current.value = '';
          if (!archivo) return;
          const path = await subir(archivo);
          if (path) alSubir(path, archivo);
        }}
      />
      <button type="button" disabled={subiendo} onClick={() => entrada.current?.click()} className={BOTON_SECUNDARIO}>
        {subiendo ? <Loader2 className="h-3.5 w-3.5 animate-spin" /> : icono ?? <UploadCloud className="h-3.5 w-3.5" />}
        {subiendo ? `Subiendo… ${Math.round((progreso ?? 0) * 100)}%` : etiqueta}
      </button>
    </>
  );
}

// ── Imagen con punto focal ──────────────────────────────────────────────────

/**
 * Una imagen del bucket. Pulsar sobre la vista previa fija el punto que no debe
 * recortarse (la cara, el carro); con `conZoom` también se puede acercar.
 */
export function ImagenCampo({ etiqueta, value, onChange, conZoom, alto = 'h-40' }: {
  etiqueta: string; value: Imagen | null; onChange: (v: Imagen | null) => void; conZoom?: boolean; alto?: string;
}) {
  const { meta } = useAcademy();
  const foco = value ? puntoFocal(value.pos) : { x: 50, y: 50 };
  return (
    <div>
      <label className={ETIQUETA}>{etiqueta}</label>
      {value?.path ? (
        <div className="space-y-2">
          <div
            className={`relative ${alto} w-full max-w-md cursor-crosshair overflow-hidden rounded-xl border border-gray-200 bg-gray-100`}
            onClick={(e) => {
              const r = e.currentTarget.getBoundingClientRect();
              onChange({ ...value, pos: posicionDeClic(e.clientX - r.left, e.clientY - r.top, r.width, r.height) });
            }}
          >
            {/* eslint-disable-next-line @next/next/no-img-element */}
            <img
              src={urlDeMedia(meta.mediaBase, value.path)} alt="" draggable={false}
              className="h-full w-full object-cover" style={{ objectPosition: value.pos, transform: value.zoom ? `scale(${value.zoom})` : undefined, transformOrigin: value.pos }}
            />
            <span className="pointer-events-none absolute h-4 w-4 -translate-x-1/2 -translate-y-1/2 rounded-full border-2 border-white bg-(--brand)/70 shadow" style={{ left: `${foco.x}%`, top: `${foco.y}%` }} />
          </div>
          <p className="text-[11px] text-gray-400">Pulsa la imagen para marcar el punto que no debe recortarse ({value.pos}).</p>
          {conZoom && (
            <label className="flex max-w-md items-center gap-2 text-[12px] text-gray-500">
              Zoom
              <input type="range" min={1} max={2} step={0.05} value={value.zoom ?? 1} onChange={(e) => onChange({ ...value, zoom: Number(e.target.value) })} className="flex-1" />
              {(value.zoom ?? 1).toFixed(2)}×
            </label>
          )}
          <div className="flex flex-wrap gap-2">
            <BotonSubir kind="image" etiqueta="Cambiar imagen" icono={<ImagePlus className="h-3.5 w-3.5" />} alSubir={(path) => onChange({ ...value, path })} />
            <button type="button" onClick={() => onChange(null)} className={BOTON_FANTASMA}><X className="h-3.5 w-3.5" /> Quitar</button>
          </div>
        </div>
      ) : (
        <BotonSubir kind="image" etiqueta="Subir imagen" icono={<ImagePlus className="h-3.5 w-3.5" />} alSubir={(path) => onChange({ path, pos: '50% 50%' })} />
      )}
      <details className="mt-1 text-[11px] text-gray-400">
        <summary className="cursor-pointer">Usar un archivo que ya está subido</summary>
        <input
          className={`${CAMPO} mt-1 max-w-md font-mono text-[12px]`} placeholder="assets/IMG01.jpg" value={value?.path ?? ''}
          onChange={(e) => onChange(e.target.value.trim() ? { path: e.target.value.trim(), pos: value?.pos ?? '50% 50%', zoom: value?.zoom } : null)}
        />
      </details>
    </div>
  );
}
