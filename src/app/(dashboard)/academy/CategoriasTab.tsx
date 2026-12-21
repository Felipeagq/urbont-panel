'use client';

import { useState } from 'react';
import { ArrowDown, ArrowLeft, ArrowUp, Eye, EyeOff, FileText, Loader2, Pencil, Plus, Save, Trash2 } from 'lucide-react';
import { toast } from 'sonner';
import { adminFetch } from '@/lib/api';
import { categoriaNueva, mover, par, type Categoria } from '@/lib/academy';
import { BOTON_FANTASMA, BOTON_PRIMARIO, CAMPO, ETIQUETA } from '../car-themes/ui';
import { BotonSubir, CampoPar, ImagenCampo, Interruptor, ListaEditable, Seccion } from './Campos';
import { useAcademy } from './contexto';

type CategoriaEnEdicion = Omit<Categoria, 'id' | 'visible'> & { id?: string };

function Editor({ inicial, alCerrar }: { inicial: CategoriaEnEdicion; alCerrar: () => void }) {
  const { recargar } = useAcademy();
  const [c, setC] = useState(inicial);
  const [guardando, setGuardando] = useState(false);
  const [conRevision, setConRevision] = useState(!!inicial.checklist);
  const set = (cambio: Partial<CategoriaEnEdicion>) => setC((x) => ({ ...x, ...cambio }));
  const nueva = !c.id;
  const biblioteca = c.kind === 'library';

  const guardar = async () => {
    setGuardando(true);
    try {
      const cuerpo = { ...c, checklist: conRevision ? c.checklist : null };
      await adminFetch(nueva ? '/academy/categories' : `/academy/categories/${c.id}`, { method: nueva ? 'POST' : 'PUT', body: JSON.stringify(cuerpo) });
      toast.success(nueva ? 'Categoría creada (oculta). Publícala cuando esté lista.' : 'Guardado');
      await recargar();
      alCerrar();
    } catch (e) {
      toast.error(e instanceof Error ? e.message : 'No se pudo guardar.');
    } finally {
      setGuardando(false);
    }
  };

  return (
    <div className="space-y-5">
      <div className="flex flex-wrap items-center gap-3">
        <button type="button" onClick={alCerrar} className={BOTON_FANTASMA}><ArrowLeft className="h-4 w-4" /> Volver</button>
        <h2 className="text-lg font-semibold text-gray-900">{nueva ? 'Nueva categoría' : (c.name.en || 'Categoría')}</h2>
        <button type="button" disabled={guardando} onClick={() => void guardar()} className={`${BOTON_PRIMARIO} ml-auto`}>
          {guardando ? <Loader2 className="h-4 w-4 animate-spin" /> : <Save className="h-4 w-4" />} Guardar
        </button>
      </div>

      <Seccion titulo="Tarjeta del inicio" ayuda="Lo que se ve en «¿Quién eres hoy?».">
        <div className="grid gap-3 sm:grid-cols-2">
          <div>
            <label className={ETIQUETA}>Tipo</label>
            <select className={CAMPO} value={c.kind} disabled={!nueva} onChange={(e) => set({ kind: e.target.value as Categoria['kind'] })}>
              <option value="library">Biblioteca: tutoriales que se crean aquí</option>
              <option value="fixed">Página fija: está hecha en el código (Valet, Pasajero)</option>
            </select>
          </div>
          <div>
            <label className={ETIQUETA}>Dirección (slug)</label>
            <input className={`${CAMPO} font-mono text-[12px]`} placeholder="se arma sola con el nombre" value={c.slug} onChange={(e) => set({ slug: e.target.value.trim().toLowerCase() })} />
            {c.kind === 'fixed' && <p className="mt-1 text-[11px] text-amber-700">Una página fija solo existe con la dirección que tiene en el código: «valet» o «rider».</p>}
          </div>
        </div>
        <CampoPar etiqueta="Nombre" value={c.name} onChange={(name) => set({ name })} />
        <CampoPar etiqueta="Frase de la tarjeta" value={c.tagline} onChange={(tagline) => set({ tagline })} />
        <ImagenCampo etiqueta="Imagen de la tarjeta" value={c.card_image} onChange={(card_image) => set({ card_image })} />
      </Seccion>

      {biblioteca && (
        <>
          <Seccion titulo="Portada de la biblioteca">
            <CampoPar etiqueta="Rótulo pequeño" value={c.hero_kicker} onChange={(hero_kicker) => set({ hero_kicker })} />
            <CampoPar etiqueta="Título" value={c.hero_title} onChange={(hero_title) => set({ hero_title })} ayuda="Encierra entre asteriscos lo que va en dorado: *Urbont.*" />
            <CampoPar etiqueta="Subtítulo" value={c.hero_sub} onChange={(hero_sub) => set({ hero_sub })} />
            <ImagenCampo etiqueta="Imagen de portada" value={c.hero_image} onChange={(hero_image) => set({ hero_image })} alto="h-48" />
          </Seccion>

          <Seccion titulo="Revisión de un minuto" ayuda="Una lista de verificación que la persona va marcando. Opcional.">
            <Interruptor checked={conRevision} onChange={(v) => { setConRevision(v); if (v && !c.checklist) set({ checklist: { title: par(), items: [par()], done: par() } }); }} etiqueta="Esta biblioteca tiene revisión de un minuto" />
            {conRevision && c.checklist && (
              <div className="space-y-3">
                <CampoPar etiqueta="Título" value={c.checklist.title} onChange={(title) => set({ checklist: { ...c.checklist!, title } })} />
                <CampoPar etiqueta="Mensaje al completar" value={c.checklist.done ?? par()} onChange={(done) => set({ checklist: { ...c.checklist!, done } })} ayuda="Sin texto, la web dice «Todo listo»." />
                <ListaEditable
                  items={c.checklist.items} onChange={(items) => set({ checklist: { ...c.checklist!, items } })} nuevo={() => par()} agregar="Agregar punto" minimo={1}
                  render={(it, _i, s) => <CampoPar etiqueta="Punto" value={it} onChange={s} />}
                />
              </div>
            )}
          </Seccion>

          <Seccion titulo="Guías descargables" ayuda="Un PDF por idioma. Si falta el español, se ofrece el inglés.">
            <ListaEditable
              items={c.resources} onChange={(resources) => set({ resources })} nuevo={() => ({ title: par(), file: par() })} agregar="Agregar guía"
              render={(r, _i, s) => (
                <div className="space-y-2">
                  <CampoPar etiqueta="Texto del botón" value={r.title} onChange={(title) => s({ ...r, title })} />
                  <div className="flex flex-wrap items-center gap-2 text-[12px] text-gray-600">
                    {(['en', 'es'] as const).map((idioma) => (
                      <span key={idioma} className="flex items-center gap-2">
                        <BotonSubir kind="pdf" icono={<FileText className="h-3.5 w-3.5" />} etiqueta={`PDF en ${idioma === 'en' ? 'inglés' : 'español'}`} alSubir={(path) => s({ ...r, file: { ...r.file, [idioma]: path } })} />
                        <span className="max-w-[12rem] truncate font-mono text-[11px] text-gray-400">{r.file[idioma] || 'sin archivo'}</span>
                      </span>
                    ))}
                  </div>
                </div>
              )}
            />
          </Seccion>
        </>
      )}
    </div>
  );
}

export default function CategoriasTab() {
  const { categorias, recargar } = useAcademy();
  const [editando, setEditando] = useState<CategoriaEnEdicion | null>(null);
  const [ocupado, setOcupado] = useState<string | null>(null);
  const lista = [...categorias].sort((a, b) => a.sort_order - b.sort_order);

  const accion = async (id: string, f: () => Promise<unknown>, ok?: string) => {
    setOcupado(id);
    try {
      await f();
      if (ok) toast.success(ok);
      await recargar();
    } catch (e) {
      toast.error(e instanceof Error ? e.message : 'No se pudo completar.');
    } finally {
      setOcupado(null);
    }
  };

  if (editando) return <Editor inicial={editando} alCerrar={() => setEditando(null)} />;

  return (
    <div className="space-y-4">
      <div className="flex">
        <button type="button" onClick={() => setEditando({ ...categoriaNueva(), sort_order: lista.length })} className={`${BOTON_PRIMARIO} ml-auto`}>
          <Plus className="h-4 w-4" /> Nueva categoría
        </button>
      </div>
      {lista.length === 0 ? (
        <p className="rounded-xl bg-gray-50 p-4 text-[13px] text-gray-500">Todavía no hay categorías.</p>
      ) : (
        <ul className="divide-y divide-gray-100 overflow-hidden rounded-2xl border border-gray-200 bg-white">
          {lista.map((c, i) => (
            <li key={c.id} className="flex flex-wrap items-center gap-3 px-4 py-3">
              <div className="min-w-0 flex-1">
                <p className="truncate text-[14px] font-medium text-gray-900">{c.name.en || c.slug}</p>
                <p className="truncate text-[12px] text-gray-500">
                  {c.name.es && c.name.es !== c.name.en ? `${c.name.es} · ` : ''}/{c.slug} · {c.kind === 'fixed' ? 'página fija' : `${c.tutorials ?? 0} tutoriales`}
                </p>
              </div>
              <span className={`rounded-full border px-2 py-0.5 text-[11px] font-medium ${c.visible ? 'border-emerald-200 bg-emerald-50 text-emerald-700' : 'border-gray-200 bg-gray-100 text-gray-600'}`}>{c.visible ? 'Publicada' : 'Oculta'}</span>
              <div className="flex items-center gap-1">
                <button type="button" aria-label="Subir" disabled={i === 0 || !!ocupado} onClick={() => void accion(c.id, () => adminFetch('/academy/categories/order', { method: 'PUT', body: JSON.stringify({ ids: mover(lista, i, -1).map((x) => x.id) }) }))} className="rounded p-1.5 text-gray-400 hover:bg-gray-100 disabled:opacity-30"><ArrowUp className="h-4 w-4" /></button>
                <button type="button" aria-label="Bajar" disabled={i === lista.length - 1 || !!ocupado} onClick={() => void accion(c.id, () => adminFetch('/academy/categories/order', { method: 'PUT', body: JSON.stringify({ ids: mover(lista, i, 1).map((x) => x.id) }) }))} className="rounded p-1.5 text-gray-400 hover:bg-gray-100 disabled:opacity-30"><ArrowDown className="h-4 w-4" /></button>
                <button type="button" aria-label={c.visible ? 'Ocultar' : 'Publicar'} disabled={!!ocupado} onClick={() => void accion(c.id, () => adminFetch(`/academy/categories/${c.id}/visible`, { method: 'PATCH', body: JSON.stringify({ visible: !c.visible }) }), c.visible ? 'Categoría oculta' : 'Categoría publicada')} className="rounded p-1.5 text-gray-500 hover:bg-gray-100 disabled:opacity-50">{c.visible ? <Eye className="h-4 w-4" /> : <EyeOff className="h-4 w-4" />}</button>
                <button type="button" aria-label="Editar" disabled={!!ocupado} onClick={() => setEditando(c)} className="rounded p-1.5 text-gray-500 hover:bg-gray-100"><Pencil className="h-4 w-4" /></button>
                <button
                  type="button" aria-label="Borrar" disabled={!!ocupado}
                  onClick={() => { if (window.confirm(`¿Borrar la categoría «${c.name.en}»? Solo se puede si no tiene tutoriales.`)) void accion(c.id, () => adminFetch(`/academy/categories/${c.id}`, { method: 'DELETE' }), 'Categoría borrada'); }}
                  className="rounded p-1.5 text-red-400 hover:bg-red-50 disabled:opacity-50"
                ><Trash2 className="h-4 w-4" /></button>
              </div>
            </li>
          ))}
        </ul>
      )}
    </div>
  );
}
