'use client';

import { useMemo, useState } from 'react';
import { ArrowDown, ArrowUp, Eye, EyeOff, Pencil, Plus, Trash2 } from 'lucide-react';
import { toast } from 'sonner';
import { adminFetch } from '@/lib/api';
import { mover, tutorialNuevo, type Tutorial } from '@/lib/academy';
import { BOTON_PRIMARIO, CAMPO } from '../car-themes/ui';
import { useAcademy } from './contexto';
import TutorialEditor, { type TutorialEnEdicion } from './TutorialEditor';

export default function TutorialesTab() {
  const { categorias, tutoriales, videos, recargar } = useAcademy();
  const bibliotecas = categorias.filter((c) => c.kind === 'library');
  const [categoriaId, setCategoriaId] = useState<string>(bibliotecas[0]?.id ?? '');
  const [editando, setEditando] = useState<TutorialEnEdicion | null>(null);
  const [ocupado, setOcupado] = useState<string | null>(null);

  const lista = useMemo(
    () => tutoriales.filter((t) => t.category_id === categoriaId).sort((a, b) => a.sort_order - b.sort_order),
    [tutoriales, categoriaId],
  );
  const categoria = categorias.find((c) => c.id === categoriaId);

  const abrir = async (t: Tutorial) => {
    setOcupado(t.id);
    try {
      // La lista trae lo justo; el contenido completo se pide al abrir.
      const r = await adminFetch(`/academy/tutorials/${t.id}`) as { tutorial: Tutorial };
      setEditando(r.tutorial);
    } catch (e) {
      toast.error(e instanceof Error ? e.message : 'No se pudo abrir el tutorial.');
    } finally {
      setOcupado(null);
    }
  };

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

  const alternar = (t: Tutorial) => accion(t.id, () =>
    adminFetch(`/academy/tutorials/${t.id}/visible`, { method: 'PATCH', body: JSON.stringify({ visible: !t.visible }) }),
  t.visible ? 'Tutorial oculto' : 'Tutorial publicado');

  const ordenar = (i: number, delta: -1 | 1) => {
    const ids = mover(lista, i, delta).map((t) => t.id);
    return accion(lista[i].id, () => adminFetch('/academy/tutorials/order', { method: 'PUT', body: JSON.stringify({ category_id: categoriaId, ids }) }));
  };

  const borrar = (t: Tutorial) => {
    if (!window.confirm(`¿Borrar «${t.title.en}»? No se puede deshacer. Si solo quieres quitarlo de la web, ocúltalo.`)) return;
    void accion(t.id, () => adminFetch(`/academy/tutorials/${t.id}`, { method: 'DELETE' }), 'Tutorial borrado');
  };

  if (editando) {
    return <TutorialEditor inicial={editando} alCerrar={() => setEditando(null)} />;
  }

  if (bibliotecas.length === 0) {
    return <p className="rounded-xl bg-gray-50 p-4 text-[13px] text-gray-600">Primero crea una categoría de tipo «biblioteca» en la pestaña Categorías.</p>;
  }

  return (
    <div className="space-y-4">
      <div className="flex flex-wrap items-center gap-3">
        <select className={`${CAMPO} w-64`} value={categoriaId} onChange={(e) => setCategoriaId(e.target.value)} aria-label="Categoría">
          {bibliotecas.map((c) => <option key={c.id} value={c.id}>{c.name.en || c.slug}{c.visible ? '' : ' (oculta)'}</option>)}
        </select>
        {categoria && !categoria.visible && <span className="text-[12px] text-amber-700">Esta categoría está oculta: sus tutoriales no se ven en la web aunque estén publicados.</span>}
        <button type="button" onClick={() => setEditando({ ...tutorialNuevo(categoriaId), sort_order: lista.length })} className={`${BOTON_PRIMARIO} ml-auto`}>
          <Plus className="h-4 w-4" /> Nuevo tutorial
        </button>
      </div>

      {lista.length === 0 ? (
        <p className="rounded-xl bg-gray-50 p-4 text-[13px] text-gray-500">Esta categoría todavía no tiene tutoriales.</p>
      ) : (
        <ul className="divide-y divide-gray-100 overflow-hidden rounded-2xl border border-gray-200 bg-white">
          {lista.map((t, i) => {
            const sinVideo = !t.video_en && !t.video_es;
            return (
              <li key={t.id} className="flex flex-wrap items-center gap-3 px-4 py-3">
                <span className="w-6 text-[12px] font-semibold text-gray-400">{String(i + 1).padStart(2, '0')}</span>
                <div className="min-w-0 flex-1">
                  <p className="truncate text-[14px] font-medium text-gray-900">{t.title.en || t.slug}</p>
                  <p className="truncate text-[12px] text-gray-500">
                    {t.title.es && t.title.es !== t.title.en ? `${t.title.es} · ` : ''}/{t.slug}
                    {sinVideo ? ' · sin video' : ` · video: ${videos.find((v) => v.id === (t.video_en ?? t.video_es))?.name ?? '—'}`}
                  </p>
                </div>
                <span className={`rounded-full border px-2 py-0.5 text-[11px] font-medium ${t.visible ? 'border-emerald-200 bg-emerald-50 text-emerald-700' : 'border-gray-200 bg-gray-100 text-gray-600'}`}>
                  {t.visible ? 'Publicado' : 'Oculto'}
                </span>
                <div className="flex items-center gap-1">
                  <button type="button" aria-label="Subir" disabled={i === 0 || !!ocupado} onClick={() => void ordenar(i, -1)} className="rounded p-1.5 text-gray-400 hover:bg-gray-100 disabled:opacity-30"><ArrowUp className="h-4 w-4" /></button>
                  <button type="button" aria-label="Bajar" disabled={i === lista.length - 1 || !!ocupado} onClick={() => void ordenar(i, 1)} className="rounded p-1.5 text-gray-400 hover:bg-gray-100 disabled:opacity-30"><ArrowDown className="h-4 w-4" /></button>
                  <button type="button" aria-label={t.visible ? 'Ocultar' : 'Publicar'} title={t.visible ? 'Ocultar de la web' : 'Publicar en la web'} disabled={!!ocupado} onClick={() => void alternar(t)} className="rounded p-1.5 text-gray-500 hover:bg-gray-100 disabled:opacity-50">
                    {t.visible ? <Eye className="h-4 w-4" /> : <EyeOff className="h-4 w-4" />}
                  </button>
                  <button type="button" aria-label="Editar" disabled={!!ocupado} onClick={() => void abrir(t)} className="rounded p-1.5 text-gray-500 hover:bg-gray-100 disabled:opacity-50"><Pencil className="h-4 w-4" /></button>
                  <button type="button" aria-label="Borrar" disabled={!!ocupado} onClick={() => borrar(t)} className="rounded p-1.5 text-red-400 hover:bg-red-50 disabled:opacity-50"><Trash2 className="h-4 w-4" /></button>
                </div>
              </li>
            );
          })}
        </ul>
      )}
    </div>
  );
}
