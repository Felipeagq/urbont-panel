'use client';

import { useState } from 'react';
import { ArrowLeft, Loader2, Save } from 'lucide-react';
import { toast } from 'sonner';
import { adminFetch } from '@/lib/api';
import {
  aSegundos,
  deSegundos,
  par,
  urlDeMedia,
  type Capitulo,
  type Tutorial,
} from '@/lib/academy';
import { BOTON_FANTASMA, BOTON_PRIMARIO, CAMPO, ETIQUETA } from '../car-themes/ui';
import BloquesEditor from './BloquesEditor';
import { CampoPar, ImagenCampo, Interruptor, ListaEditable, Seccion } from './Campos';
import { useAcademy } from './contexto';

export type TutorialEnEdicion = Omit<Tutorial, 'id' | 'visible' | 'updated_at'> & { id?: string };

const COLORES_ICONO: Record<string, string> = {
  tap: 'Celular con cobro', route: 'Ruta', key: 'Código', doc: 'Documento', jacket: 'Saco', door: 'Puerta',
  shield: 'Escudo', water: 'Agua', tissues: 'Pañuelos', sanitizer: 'Desinfectante', charger: 'Cargador', umbrella: 'Paraguas',
};

export default function TutorialEditor({ inicial, alCerrar }: { inicial: TutorialEnEdicion; alCerrar: (recargar: boolean) => void }) {
  const { meta, categorias, videos, recargar } = useAcademy();
  const [t, setT] = useState<TutorialEnEdicion>(inicial);
  const [guardando, setGuardando] = useState(false);
  const [conRegla, setConRegla] = useState(!!inicial.golden);
  const set = (cambio: Partial<TutorialEnEdicion>) => setT((x) => ({ ...x, ...cambio }));
  const bibliotecas = categorias.filter((c) => c.kind === 'library');
  const nuevo = !t.id;

  const guardar = async () => {
    setGuardando(true);
    try {
      const cuerpo = { ...t, golden: conRegla ? t.golden : null };
      await adminFetch(nuevo ? '/academy/tutorials' : `/academy/tutorials/${t.id}`, { method: nuevo ? 'POST' : 'PUT', body: JSON.stringify(cuerpo) });
      toast.success(nuevo ? 'Tutorial creado (oculto). Publícalo cuando esté listo.' : 'Guardado');
      await recargar();
      alCerrar(true);
    } catch (e) {
      toast.error(e instanceof Error ? e.message : 'No se pudo guardar.');
    } finally {
      setGuardando(false);
    }
  };

  const videoDe = (id: string | null) => videos.find((v) => v.id === id);
  const selectorDeVideo = (etiqueta: string, valor: string | null, alCambiar: (v: string | null) => void) => {
    const v = videoDe(valor);
    return (
      <div>
        <label className={ETIQUETA}>{etiqueta}</label>
        <select className={CAMPO} value={valor ?? ''} onChange={(e) => alCambiar(e.target.value || null)}>
          <option value="">— sin video —</option>
          {videos.map((x) => <option key={x.id} value={x.id}>{x.name}</option>)}
        </select>
        {v && <video className="mt-2 w-full max-w-xs rounded-lg bg-black" controls preload="metadata" src={urlDeMedia(meta.mediaBase, v.storage_path)} />}
      </div>
    );
  };

  return (
    <div className="space-y-5">
      <div className="flex flex-wrap items-center gap-3">
        <button type="button" onClick={() => alCerrar(false)} className={BOTON_FANTASMA}><ArrowLeft className="h-4 w-4" /> Volver</button>
        <h2 className="text-lg font-semibold text-gray-900">{nuevo ? 'Nuevo tutorial' : (t.title.en || 'Tutorial')}</h2>
        <button type="button" disabled={guardando} onClick={() => void guardar()} className={`${BOTON_PRIMARIO} ml-auto`}>
          {guardando ? <Loader2 className="h-4 w-4 animate-spin" /> : <Save className="h-4 w-4" />} Guardar
        </button>
      </div>

      <Seccion titulo="Datos" ayuda="El español puede quedar vacío: la web muestra entonces el inglés.">
        <div className="grid gap-3 sm:grid-cols-2">
          <div>
            <label className={ETIQUETA}>Categoría</label>
            <select className={CAMPO} value={t.category_id} onChange={(e) => set({ category_id: e.target.value })}>
              <option value="">— elige —</option>
              {bibliotecas.map((c) => <option key={c.id} value={c.id}>{c.name.en || c.slug}</option>)}
            </select>
          </div>
          <div>
            <label className={ETIQUETA}>Dirección (slug)</label>
            <input className={`${CAMPO} font-mono text-[12px]`} placeholder="se arma sola con el título" value={t.slug} onChange={(e) => set({ slug: e.target.value.trim().toLowerCase() })} />
          </div>
        </div>
        <CampoPar etiqueta="Título" value={t.title} onChange={(title) => set({ title })} />
        <CampoPar etiqueta="Frase corta" value={t.phrase} onChange={(phrase) => set({ phrase })} ayuda="Sale bajo el título en la lista." />
        <div className="max-w-xs">
          <label className={ETIQUETA}>Ícono</label>
          <select className={CAMPO} value={t.icon} onChange={(e) => set({ icon: e.target.value })}>
            {meta.icons.map((i) => <option key={i} value={i}>{COLORES_ICONO[i] ?? i}</option>)}
          </select>
        </div>
        <ImagenCampo etiqueta="Portada" value={t.cover} onChange={(cover) => set({ cover })} conZoom />
      </Seccion>

      <Seccion titulo="Video" ayuda="Se eligen de la pestaña Videos. Sin español se usa el inglés; sin ninguno, la página dice «Video en producción».">
        <div className="grid gap-3 sm:grid-cols-2">
          {selectorDeVideo('Video en inglés', t.video_en, (video_en) => set({ video_en }))}
          {selectorDeVideo('Video en español', t.video_es, (video_es) => set({ video_es }))}
        </div>
        <CampoPar etiqueta="Título del video" value={t.video_title} onChange={(video_title) => set({ video_title })} />
        <div className="flex flex-wrap items-end gap-4">
          <div>
            <label className={ETIQUETA}>Empieza en (m:ss)</label>
            <input className={`${CAMPO} w-28`} key={t.id ?? 'nuevo'} defaultValue={deSegundos(t.video_start)} onBlur={(e) => { const s = aSegundos(e.target.value); if (s !== null) set({ video_start: s }); else e.target.value = deSegundos(t.video_start); }} />
          </div>
          <Interruptor checked={t.video_tbc} onChange={(video_tbc) => set({ video_tbc })} etiqueta="Video por confirmar" />
        </div>
        <div>
          <label className={ETIQUETA}>Capítulos</label>
          <ListaEditable<Capitulo>
            items={t.chapters} onChange={(chapters) => set({ chapters })} nuevo={() => ({ t: 0, label: '', title: par() })} agregar="Agregar capítulo"
            render={(c, _i, s) => (
              <div className="space-y-2">
                <div className="flex flex-wrap gap-3">
                  <div>
                    <label className={ETIQUETA}>Minuto (m:ss)</label>
                    <input className={`${CAMPO} w-24`} defaultValue={deSegundos(c.t)} onBlur={(e) => { const x = aSegundos(e.target.value); if (x !== null) s({ ...c, t: x, label: deSegundos(x) }); else e.target.value = deSegundos(c.t); }} />
                  </div>
                  <div>
                    <label className={ETIQUETA}>Pestaña (0, 1…)</label>
                    <input className={`${CAMPO} w-24`} inputMode="numeric" defaultValue={c.tab ?? ''} placeholder="—" onBlur={(e) => { const n = e.target.value.trim(); s({ ...c, tab: n === '' ? undefined : Number(n) }); }} />
                  </div>
                  <div>
                    <label className={ETIQUETA}>Salta al título</label>
                    <input className={`${CAMPO} w-44 font-mono text-[12px]`} defaultValue={c.to ?? ''} placeholder="ancla del título" onBlur={(e) => s({ ...c, to: e.target.value.trim() || undefined })} />
                  </div>
                </div>
                <CampoPar etiqueta="Título del capítulo" value={c.title} onChange={(title) => s({ ...c, title })} />
              </div>
            )}
          />
        </div>
      </Seccion>

      <Seccion titulo="Instrucciones" ayuda="Se muestran junto al video. Cada bloque lleva su inglés y su español juntos.">
        <BloquesEditor value={t.blocks} onChange={(blocks) => set({ blocks })} />
      </Seccion>

      <Seccion titulo="Regla de oro" ayuda="Una franja destacada al final del tutorial. Opcional.">
        <Interruptor checked={conRegla} onChange={(v) => { setConRegla(v); if (v && !t.golden) set({ golden: { kicker: par('The golden rule', 'La regla de oro'), title: par(), text: par() } }); }} etiqueta="Este tutorial tiene regla de oro" />
        {conRegla && t.golden && (
          <div className="space-y-2">
            <CampoPar etiqueta="Rótulo" value={t.golden.kicker} onChange={(kicker) => set({ golden: { ...t.golden!, kicker } })} />
            <CampoPar etiqueta="Frase" value={t.golden.title} onChange={(title) => set({ golden: { ...t.golden!, title } })} ayuda="Encierra entre asteriscos lo que va en dorado: *hablar*." />
            <CampoPar etiqueta="Explicación" value={t.golden.text} onChange={(text) => set({ golden: { ...t.golden!, text } })} multilinea />
          </div>
        )}
      </Seccion>
    </div>
  );
}
