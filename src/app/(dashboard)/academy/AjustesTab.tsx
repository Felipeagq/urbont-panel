'use client';

import { useEffect, useState } from 'react';
import { Loader2, Save } from 'lucide-react';
import { toast } from 'sonner';
import { adminFetch } from '@/lib/api';
import type { Ajustes } from '@/lib/academy';
import { BOTON_PRIMARIO, CAMPO, ETIQUETA } from '../car-themes/ui';
import { CampoPar, ImagenCampo, Interruptor, Seccion } from './Campos';

export default function AjustesTab() {
  const [a, setA] = useState<Ajustes | null>(null);
  const [guardando, setGuardando] = useState(false);

  useEffect(() => {
    adminFetch('/academy/settings')
      .then((r: { settings: Ajustes }) => setA(r.settings))
      .catch((e: Error) => toast.error(e.message || 'No se pudieron leer los ajustes.'));
  }, []);

  if (!a) return <p className="text-[13px] text-gray-500">Cargando…</p>;

  const guardar = async () => {
    setGuardando(true);
    try {
      const r = await adminFetch('/academy/settings', { method: 'PUT', body: JSON.stringify(a) }) as { settings: Ajustes };
      setA(r.settings);
      toast.success('Guardado. En la web se ve en unos minutos.');
    } catch (e) {
      toast.error(e instanceof Error ? e.message : 'No se pudo guardar.');
    } finally {
      setGuardando(false);
    }
  };

  return (
    <div className="space-y-5">
      <div className="flex">
        <button type="button" disabled={guardando} onClick={() => void guardar()} className={`${BOTON_PRIMARIO} ml-auto`}>
          {guardando ? <Loader2 className="h-4 w-4 animate-spin" /> : <Save className="h-4 w-4" />} Guardar
        </button>
      </div>

      <Seccion titulo="Inicio de Academy" ayuda="Lo primero que se ve en /academy.">
        <CampoPar etiqueta="Rótulo pequeño" value={a.home.kicker} onChange={(kicker) => setA({ ...a, home: { ...a.home, kicker } })} />
        <CampoPar etiqueta="Título" value={a.home.title} onChange={(title) => setA({ ...a, home: { ...a.home, title } })} ayuda="Encierra entre asteriscos lo que va en dorado: *aquí.*" />
        <CampoPar etiqueta="Subtítulo" value={a.home.subtitle} onChange={(subtitle) => setA({ ...a, home: { ...a.home, subtitle } })} multilinea />
        <CampoPar etiqueta="Frase final" value={a.home.motto} onChange={(motto) => setA({ ...a, home: { ...a.home, motto } })} ayuda="Sin español se muestra la inglesa." />
        <ImagenCampo etiqueta="Imagen de portada" value={a.home.image} onChange={(image) => setA({ ...a, home: { ...a.home, image } })} alto="h-48" />
      </Seccion>

      <Seccion titulo="Ayuda y descargas" ayuda="El pie de todas las páginas de Academy.">
        <div className="grid gap-3 sm:grid-cols-2">
          <div><label className={ETIQUETA}>Correo de soporte</label><input className={CAMPO} value={a.help.email} onChange={(e) => setA({ ...a, help: { ...a.help, email: e.target.value } })} /></div>
          <div><label className={ETIQUETA}>Teléfono</label><input className={CAMPO} value={a.help.phone} onChange={(e) => setA({ ...a, help: { ...a.help, phone: e.target.value } })} /></div>
          <div><label className={ETIQUETA}>Enlace de App Store</label><input className={CAMPO} value={a.help.appStoreUrl} onChange={(e) => setA({ ...a, help: { ...a.help, appStoreUrl: e.target.value } })} /></div>
          <div><label className={ETIQUETA}>Enlace de Google Play</label><input className={CAMPO} value={a.help.playStoreUrl} onChange={(e) => setA({ ...a, help: { ...a.help, playStoreUrl: e.target.value } })} /></div>
        </div>
        <p className="text-[11px] text-gray-400">Los enlaces tienen que empezar por https://.</p>
      </Seccion>

      <Seccion titulo="Revisión de contenido">
        <Interruptor checked={a.showReviewTags} onChange={(showReviewTags) => setA({ ...a, showReviewTags })} etiqueta="Mostrar la etiqueta «Por confirmar» en la web" />
        <p className="text-[11px] text-gray-400">Marca lo que todavía no está confirmado. Apágalo cuando ya no quede nada por revisar.</p>
      </Seccion>
    </div>
  );
}
