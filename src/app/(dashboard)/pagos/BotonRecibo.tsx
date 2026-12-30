'use client';

/**
 * Descarga un recibo en PDF con la plantilla de URBONT, en español o en inglés.
 * Pide los datos al servidor en el momento y arma el PDF en el navegador.
 */

import { useState } from 'react';
import { toast } from 'sonner';
import { Download, Loader2 } from 'lucide-react';
import { adminFetch } from '@/lib/api';
import { descargarDocumento, type DocumentoUrbont, type Idioma } from '@/lib/reciboPdf';

export default function BotonRecibo<T>({
  ruta, armar, etiqueta = 'Recibo',
}: {
  /** Ruta de `/api/admin` con los datos del recibo. */
  ruta: string;
  armar: (datos: T, idioma: Idioma) => DocumentoUrbont;
  etiqueta?: string;
}) {
  const [cargando, setCargando] = useState<Idioma | null>(null);

  const descargar = async (idioma: Idioma) => {
    if (cargando) return;
    setCargando(idioma);
    try {
      const datos = (await adminFetch(ruta)) as T;
      await descargarDocumento(armar(datos, idioma));
    } catch (e) {
      toast.error(e instanceof Error ? e.message : 'No se pudo descargar el recibo');
    } finally {
      setCargando(null);
    }
  };

  const boton = (idioma: Idioma, texto: string, titulo: string) => (
    <button
      type="button"
      onClick={() => void descargar(idioma)}
      disabled={!!cargando}
      title={titulo}
      className="inline-flex items-center gap-1 text-[12px] text-(--brand) hover:underline disabled:opacity-50"
    >
      {cargando === idioma ? <Loader2 className="w-3.5 h-3.5 animate-spin" /> : <Download className="w-3.5 h-3.5" />}
      {texto}
    </button>
  );

  return (
    <span className="inline-flex items-center gap-2 whitespace-nowrap">
      {boton('es', etiqueta, 'Descargar el recibo en español')}
      {boton('en', 'EN', 'Download the receipt in English')}
    </span>
  );
}
