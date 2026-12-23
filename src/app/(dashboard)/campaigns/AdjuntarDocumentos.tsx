'use client';

/**
 * Adjuntar varios documentos a una empresa: se eligen (o se arrastran) de una vez, cada uno
 * con su tipo, y se suben uno tras otro. Lo usan el formulario de «Registrar empresa» y la
 * ficha de la empresa.
 *
 * El archivo va directo al almacenamiento con un permiso firmado (no pasa por la API) y
 * después se registra en la empresa. Si uno falla, los demás siguen: el que falló se queda
 * en la lista con su motivo para reintentarlo.
 */

import { useRef, useState } from 'react';
import { adminFetch } from '@/lib/api';
import {
  DOCUMENTO_MAX_MB, MIMES_DE_DOCUMENTO, TIPOS_DE_DOCUMENTO,
  agregarArchivos, tamanoLegible, textoDeRechazados,
  type ArchivoPorSubir, type TipoDeDocumento,
} from '@/lib/corporateAccounts';
import { AlertTriangle, FileText, Loader2, Paperclip, X } from 'lucide-react';
import { toast } from 'sonner';

let contador = 0;
const nuevoId = () => `adj-${Date.now()}-${++contador}`;

export interface ResultadoDeSubida {
  subidos: number;
  /** Los que no subieron, con su motivo. Siguen siendo los mismos objetos de la lista. */
  fallidos: { id: string; nombre: string; mensaje: string }[];
}

/**
 * Sube los documentos de a uno. No lanza: cada fallo se recoge y la tanda sigue con el resto.
 * `onProgreso` avisa antes de empezar con cada uno (para pintar «subiendo 2 de 4»).
 */
export async function subirDocumentos(
  cuentaId: string,
  items: ArchivoPorSubir[],
  onProgreso?: (hechos: number, total: number, actual: ArchivoPorSubir) => void,
): Promise<ResultadoDeSubida> {
  const resultado: ResultadoDeSubida = { subidos: 0, fallidos: [] };
  for (let i = 0; i < items.length; i++) {
    const it = items[i];
    onProgreso?.(i, items.length, it);
    try {
      const permiso = await adminFetch(`/corporate-accounts/${cuentaId}/documents/upload-url`, {
        method: 'POST',
        body: JSON.stringify({ mimeType: it.file.type, size: it.file.size }),
      }) as { uploadUrl: string; path: string; headers: Record<string, string> };
      // Esta petición no lleva el token del panel: la autoriza la URL firmada.
      const res = await fetch(permiso.uploadUrl, { method: 'PUT', headers: permiso.headers, body: it.file });
      if (!res.ok) throw new Error('No se pudo subir el archivo.');
      await adminFetch(`/corporate-accounts/${cuentaId}/documents`, {
        method: 'POST',
        body: JSON.stringify({ kind: it.tipo, fileName: it.file.name, path: permiso.path }),
      });
      resultado.subidos += 1;
    } catch (e) {
      resultado.fallidos.push({
        id: it.id,
        nombre: it.file.name,
        mensaje: e instanceof Error ? e.message : 'No se pudo subir el documento',
      });
    }
  }
  return resultado;
}

export default function AdjuntarDocumentos({ items, onChange, subiendoId, disabled }: {
  items: ArchivoPorSubir[];
  onChange: (items: ArchivoPorSubir[]) => void;
  /** El documento que se está subiendo ahora, para marcarlo en la lista. */
  subiendoId?: string | null;
  disabled?: boolean;
}) {
  const entrada = useRef<HTMLInputElement>(null);
  const [arrastrando, setArrastrando] = useState(false);

  function agregar(archivos: FileList | File[] | null) {
    if (!archivos || disabled) return;
    const r = agregarArchivos(items, Array.from(archivos), nuevoId);
    onChange(r.lista);
    if (r.rechazados.length > 0) toast.error(`No se agregó: ${textoDeRechazados(r.rechazados)}`);
  }

  const cambiarTipo = (id: string, tipo: TipoDeDocumento) =>
    onChange(items.map((x) => (x.id === id ? { ...x, tipo } : x)));
  const quitar = (id: string) => onChange(items.filter((x) => x.id !== id));

  return (
    <div className="space-y-2">
      <div
        onDragOver={(e) => { e.preventDefault(); if (!disabled) setArrastrando(true); }}
        onDragLeave={() => setArrastrando(false)}
        onDrop={(e) => { e.preventDefault(); setArrastrando(false); agregar(e.dataTransfer.files); }}
        className={`flex flex-wrap items-center gap-x-3 gap-y-1 rounded-lg border border-dashed px-3 py-3 text-[12px] ${
          arrastrando ? 'border-(--brand) bg-(--brand)/5' : 'border-gray-200'
        }`}
      >
        <button type="button" onClick={() => entrada.current?.click()} disabled={disabled}
          className="btn-outline flex items-center gap-1.5 text-xs disabled:opacity-50">
          <Paperclip className="h-3.5 w-3.5" /> Elegir archivos
        </button>
        <span className="text-gray-400">o arrástralos aquí · PDF o imagen, hasta {DOCUMENTO_MAX_MB} MB cada uno</span>
        <input ref={entrada} type="file" multiple hidden accept={MIMES_DE_DOCUMENTO.join(',')}
          onChange={(e) => { agregar(e.target.files); e.target.value = ''; }} />
      </div>

      {items.length > 0 && (
        <ul className="divide-y divide-gray-100 rounded-lg border border-gray-100">
          {items.map((it) => (
            <li key={it.id} className="px-3 py-2">
              <div className="flex items-center gap-2">
                {subiendoId === it.id
                  ? <Loader2 className="h-4 w-4 shrink-0 animate-spin text-(--brand)" />
                  : <FileText className="h-4 w-4 shrink-0 text-gray-400" />}
                <div className="min-w-0 grow">
                  <div className="truncate text-[13px] font-medium text-gray-800">{it.file.name}</div>
                  <div className="text-[11px] text-gray-400">{tamanoLegible(it.file.size)}</div>
                </div>
                <select value={it.tipo} onChange={(e) => cambiarTipo(it.id, e.target.value as TipoDeDocumento)}
                  disabled={disabled} aria-label={`Tipo de ${it.file.name}`}
                  className="max-w-[12rem] rounded-lg border border-gray-200 px-2 py-1.5 text-[12px] disabled:opacity-50">
                  {TIPOS_DE_DOCUMENTO.map((t) => <option key={t.id} value={t.id}>{t.etiqueta}</option>)}
                </select>
                <button type="button" onClick={() => quitar(it.id)} disabled={disabled} aria-label={`Quitar ${it.file.name}`}
                  className="rounded-lg p-1.5 text-gray-400 hover:bg-gray-100 hover:text-gray-600 disabled:opacity-40">
                  <X className="h-4 w-4" />
                </button>
              </div>
              {it.error && (
                <p className="mt-1 flex items-start gap-1 pl-6 text-[11px] text-red-600">
                  <AlertTriangle className="mt-0.5 h-3 w-3 shrink-0" /> {it.error}
                </p>
              )}
            </li>
          ))}
        </ul>
      )}
    </div>
  );
}
