'use client';

import { createContext, useContext } from 'react';
import type { Categoria, MetaAcademy, Tutorial, Video } from '@/lib/academy';

/** Lo que casi todos los formularios de Academy necesitan saber. */
export interface DatosDeAcademy {
  meta: MetaAcademy;
  categorias: Categoria[];
  tutoriales: Tutorial[];
  videos: Video[];
  recargar: () => Promise<void>;
}

export const AcademyCtx = createContext<DatosDeAcademy | null>(null);

export function useAcademy(): DatosDeAcademy {
  const v = useContext(AcademyCtx);
  if (!v) throw new Error('useAcademy fuera de AcademyCtx');
  return v;
}
