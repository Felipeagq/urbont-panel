'use client';

import { useState } from 'react';
import { Film, Loader2, Pencil, Save, Trash2, X } from 'lucide-react';
import { toast } from 'sonner';
import { adminFetch } from '@/lib/api';
import { urlDeMedia, type Subtitulos, type Video } from '@/lib/academy';
import { BOTON_FANTASMA, BOTON_PRIMARIO, BOTON_SECUNDARIO, CAMPO, ETIQUETA } from '../car-themes/ui';
import { AREA, BotonSubir } from './Campos';
import { useAcademy } from './contexto';

function EditorDeSubtitulos({ idioma, valor, alCambiar }: { idioma: 'en' | 'es'; valor: Subtitulos; alCambiar: (v: Subtitulos) => void }) {
  const [pegado, setPegado] = useState('');
  const [leyendo, setLeyendo] = useState(false);
  const etiqueta = idioma === 'en' ? 'inglés' : 'español';

  const convertir = async () => {
    setLeyendo(true);
    try {
      const r = await adminFetch('/academy/captions/parse', { method: 'POST', body: JSON.stringify({ content: pegado }) }) as { captions: Subtitulos };
      alCambiar(r.captions);
      setPegado('');
      toast.success(`Subtítulos en ${etiqueta}: ${r.captions.filter(([, t]) => t).length} líneas`);
    } catch (e) {
      toast.error(e instanceof Error ? e.message : 'No se pudieron leer los subtítulos.');
    } finally {
      setLeyendo(false);
    }
  };

  return (
    <div className="space-y-2 rounded-xl border border-gray-100 bg-gray-50/60 p-3">
      <div className="flex items-center gap-2">
        <span className={ETIQUETA + ' mb-0'}>Subtítulos en {etiqueta}</span>
        <span className="text-[12px] text-gray-500">{valor.length ? `${valor.filter(([, t]) => t).length} líneas` : 'sin subtítulos'}</span>
        {valor.length > 0 && <button type="button" onClick={() => alCambiar([])} className={`${BOTON_FANTASMA} ml-auto h-8`}><X className="h-3.5 w-3.5" /> Quitar</button>}
      </div>
      <textarea className={`${AREA} font-mono text-[12px]`} placeholder="Pega aquí el contenido de un archivo .vtt o .srt" value={pegado} onChange={(e) => setPegado(e.target.value)} />
      <div className="flex flex-wrap items-center gap-2">
        <label className={`${BOTON_SECUNDARIO} cursor-pointer`}>
          Cargar archivo…
          <input type="file" accept=".vtt,.srt,text/vtt" hidden onChange={async (e) => { const f = e.target.files?.[0]; e.target.value = ''; if (f) setPegado(await f.text()); }} />
        </label>
        <button type="button" disabled={!pegado.trim() || leyendo} onClick={() => void convertir()} className={BOTON_SECUNDARIO}>
          {leyendo && <Loader2 className="h-3.5 w-3.5 animate-spin" />} Convertir y usar
        </button>
      </div>
    </div>
  );
}

function Editor({ video, alCerrar }: { video: Video; alCerrar: () => void }) {
  const { meta, recargar } = useAcademy();
  const [v, setV] = useState({ name: video.name, duration_s: video.duration_s, en: video.captions.en ?? [], es: video.captions.es ?? [] });
  const [guardando, setGuardando] = useState(false);

  const guardar = async () => {
    setGuardando(true);
    try {
      await adminFetch(`/academy/videos/${video.id}`, { method: 'PUT', body: JSON.stringify({ name: v.name, duration_s: v.duration_s, captions: { en: v.en, es: v.es } }) });
      toast.success('Guardado');
      await recargar();
      alCerrar();
    } catch (e) {
      toast.error(e instanceof Error ? e.message : 'No se pudo guardar.');
    } finally {
      setGuardando(false);
    }
  };

  return (
    <div className="space-y-4 rounded-2xl border border-gray-200 bg-white p-5">
      <div className="flex flex-wrap items-center gap-3">
        <h3 className="text-[15px] font-semibold text-gray-900">Editar video</h3>
        <button type="button" onClick={alCerrar} className={`${BOTON_FANTASMA} ml-auto`}>Cancelar</button>
        <button type="button" disabled={guardando || !v.name.trim()} onClick={() => void guardar()} className={BOTON_PRIMARIO}>
          {guardando ? <Loader2 className="h-4 w-4 animate-spin" /> : <Save className="h-4 w-4" />} Guardar
        </button>
      </div>
      <div className="max-w-md">
        <label className={ETIQUETA}>Nombre</label>
        <input className={CAMPO} value={v.name} maxLength={120} onChange={(e) => setV({ ...v, name: e.target.value })} />
      </div>
      <video className="w-full max-w-md rounded-lg bg-black" controls preload="metadata" src={urlDeMedia(meta.mediaBase, video.storage_path)} />
      <EditorDeSubtitulos idioma="en" valor={v.en} alCambiar={(en) => setV({ ...v, en })} />
      <EditorDeSubtitulos idioma="es" valor={v.es} alCambiar={(es) => setV({ ...v, es })} />
    </div>
  );
}

export default function VideosTab() {
  const { videos, recargar } = useAcademy();
  const [editando, setEditando] = useState<Video | null>(null);
  const [ocupado, setOcupado] = useState<string | null>(null);

  const registrar = async (path: string, archivo: File) => {
    try {
      await adminFetch('/academy/videos', { method: 'POST', body: JSON.stringify({ name: archivo.name.replace(/\.[^.]+$/, '').slice(0, 120), path }) });
      toast.success('Video subido. Ábrelo para ponerle nombre y subtítulos.');
      await recargar();
    } catch (e) {
      toast.error(e instanceof Error ? e.message : 'El archivo se subió pero no se pudo registrar.');
    }
  };

  const borrar = async (v: Video) => {
    if (!window.confirm(`¿Borrar el video «${v.name}» y su archivo?`)) return;
    setOcupado(v.id);
    try {
      await adminFetch(`/academy/videos/${v.id}`, { method: 'DELETE' });
      toast.success('Video borrado');
      await recargar();
    } catch (e) {
      toast.error(e instanceof Error ? e.message : 'No se pudo borrar.');
    } finally {
      setOcupado(null);
    }
  };

  return (
    <div className="space-y-4">
      <div className="flex flex-wrap items-center gap-3">
        <p className="text-[13px] text-gray-500">MP4 o WebM. El mismo video se puede usar en varios tutoriales.</p>
        <span className="ml-auto"><BotonSubir kind="video" etiqueta="Subir video" icono={<Film className="h-4 w-4" />} alSubir={(p, f) => void registrar(p, f)} /></span>
      </div>
      {editando && <Editor key={editando.id} video={editando} alCerrar={() => setEditando(null)} />}
      {videos.length === 0 ? (
        <p className="rounded-xl bg-gray-50 p-4 text-[13px] text-gray-500">Todavía no hay videos.</p>
      ) : (
        <ul className="divide-y divide-gray-100 overflow-hidden rounded-2xl border border-gray-200 bg-white">
          {videos.map((v) => (
            <li key={v.id} className="flex flex-wrap items-center gap-3 px-4 py-3">
              <Film className="h-4 w-4 text-gray-400" />
              <div className="min-w-0 flex-1">
                <p className="truncate text-[14px] font-medium text-gray-900">{v.name}</p>
                <p className="truncate text-[12px] text-gray-500">
                  {v.captions.en?.length ? 'subtítulos EN' : 'sin subtítulos EN'} · {v.captions.es?.length ? 'subtítulos ES' : 'sin subtítulos ES'} · {v.uses ? `en ${v.uses} tutorial(es)` : 'sin usar'}
                </p>
              </div>
              <button type="button" aria-label="Editar" onClick={() => setEditando(v)} className="rounded p-1.5 text-gray-500 hover:bg-gray-100"><Pencil className="h-4 w-4" /></button>
              <button type="button" aria-label="Borrar" disabled={ocupado === v.id || !!v.uses} title={v.uses ? 'Está en uso: cámbialo en los tutoriales primero' : undefined} onClick={() => void borrar(v)} className="rounded p-1.5 text-red-400 hover:bg-red-50 disabled:opacity-30"><Trash2 className="h-4 w-4" /></button>
            </li>
          ))}
        </ul>
      )}
    </div>
  );
}
