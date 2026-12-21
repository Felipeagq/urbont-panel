'use client';

/**
 * Academy — la biblioteca de capacitación que se publica en urbont.com/academy.
 *
 * Categorías (las tarjetas del inicio), tutoriales (cada uno con su video y sus
 * instrucciones), videos y ajustes generales. Todo nace oculto: se revisa aquí
 * y se publica con el ojo. Los cambios llegan a la web en unos minutos.
 */

import { useCallback, useEffect, useMemo, useState } from 'react';
import { AlertTriangle, GraduationCap, RefreshCw } from 'lucide-react';
import { adminFetch } from '@/lib/api';
import { Skeleton } from '@/components/ui/skeleton';
import type { Categoria, MetaAcademy, Tutorial, Video } from '@/lib/academy';
import { BOTON_SECUNDARIO, SEGMENTADO, opcionSegmentada } from '../car-themes/ui';
import AjustesTab from './AjustesTab';
import CategoriasTab from './CategoriasTab';
import { AcademyCtx, type DatosDeAcademy } from './contexto';
import TutorialesTab from './TutorialesTab';
import VideosTab from './VideosTab';

type Pestana = 'tutoriales' | 'categorias' | 'videos' | 'ajustes';
const PESTANAS: Array<{ id: Pestana; etiqueta: string }> = [
  { id: 'tutoriales', etiqueta: 'Tutoriales' },
  { id: 'categorias', etiqueta: 'Categorías' },
  { id: 'videos', etiqueta: 'Videos' },
  { id: 'ajustes', etiqueta: 'Ajustes' },
];

export default function AcademyPage() {
  const [pestana, setPestana] = useState<Pestana>('tutoriales');
  const [datos, setDatos] = useState<Omit<DatosDeAcademy, 'recargar'> | null>(null);
  const [error, setError] = useState<string | null>(null);

  const cargar = useCallback(async () => {
    try {
      const [meta, cats, tuts, vids] = await Promise.all([
        adminFetch('/academy/meta') as Promise<MetaAcademy>,
        adminFetch('/academy/categories') as Promise<{ categories: Categoria[] }>,
        adminFetch('/academy/tutorials') as Promise<{ tutorials: Tutorial[] }>,
        adminFetch('/academy/videos') as Promise<{ videos: Video[] }>,
      ]);
      setDatos({ meta, categorias: cats.categories, tutoriales: tuts.tutorials, videos: vids.videos });
      setError(null);
    } catch (e) {
      setError(e instanceof Error ? e.message : 'No se pudo cargar Academy.');
    }
  }, []);

  useEffect(() => { void cargar(); }, [cargar]);

  const valor = useMemo<DatosDeAcademy | null>(() => (datos ? { ...datos, recargar: cargar } : null), [datos, cargar]);

  return (
    <div className="max-w-5xl space-y-6 p-6">
      <div className="flex flex-wrap items-center gap-3">
        <div className="flex items-center gap-3">
          <div className="flex h-10 w-10 items-center justify-center rounded-xl bg-gray-100 text-gray-500"><GraduationCap className="h-5 w-5" /></div>
          <div>
            <h1 className="text-xl font-semibold text-gray-900">Academy</h1>
            <p className="text-[13px] text-gray-500">Tutoriales en video para valets, choferes y pasajeros. Se publican en urbont.com/academy.</p>
          </div>
        </div>
        <button type="button" onClick={() => void cargar()} className={`${BOTON_SECUNDARIO} ml-auto`}><RefreshCw className="h-3.5 w-3.5" /> Actualizar</button>
      </div>

      {error && (
        <div className="flex items-start gap-2 rounded-lg border border-red-100 bg-red-50 p-3 text-[13px] text-red-700">
          <AlertTriangle className="mt-0.5 h-4 w-4 shrink-0" /><span>{error}</span>
        </div>
      )}

      <div className={SEGMENTADO} role="tablist">
        {PESTANAS.map((p) => (
          <button key={p.id} type="button" role="tab" aria-selected={pestana === p.id} onClick={() => setPestana(p.id)} className={opcionSegmentada(pestana === p.id)}>{p.etiqueta}</button>
        ))}
      </div>

      {!valor ? (
        !error && <div className="space-y-3">{[0, 1, 2].map((i) => <Skeleton key={i} className="h-16 w-full" />)}</div>
      ) : (
        <AcademyCtx.Provider value={valor}>
          {pestana === 'tutoriales' && <TutorialesTab />}
          {pestana === 'categorias' && <CategoriasTab />}
          {pestana === 'videos' && <VideosTab />}
          {pestana === 'ajustes' && <AjustesTab />}
        </AcademyCtx.Provider>
      )}
    </div>
  );
}
