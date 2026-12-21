'use client';

/**
 * El editor de instrucciones de un tutorial: una lista de bloques, cada uno con
 * su formulario. Los textos son pares ES/EN dentro del mismo bloque, así que
 * mover, borrar o insertar un bloque nunca desfasa un idioma del otro.
 *
 * Los bloques sencillos tienen formulario. Los que traen coordenadas o anidan
 * otros bloques (`split`, `kit`, `uniform`, `tabs`) se editan como JSON hasta
 * que haga falta un formulario propio.
 */

import { useEffect, useRef, useState } from 'react';
import { ArrowDown, ArrowUp, Plus, Trash2 } from 'lucide-react';
import {
  BLOQUES_AVANZADOS,
  BLOQUES_CON_FORMULARIO,
  ETIQUETA_DE_BLOQUE,
  bloqueNuevo,
  conElemento,
  mover,
  par,
  sinElemento,
  type Bi,
  type Bloque,
  type ItemDeLista,
  type TipoDeBloque,
} from '@/lib/academy';
import { BOTON_SECUNDARIO, CAMPO, ETIQUETA } from '../car-themes/ui';
import { AREA, CampoPar, ImagenCampo, Interruptor, ListaEditable } from './Campos';
import { useAcademy } from './contexto';

type Datos = Record<string, unknown>;

function ItemsConEnlace({ items, onChange, conEnlace = true }: { items: ItemDeLista[]; onChange: (v: ItemDeLista[]) => void; conEnlace?: boolean }) {
  const { tutoriales } = useAcademy();
  return (
    <ListaEditable<ItemDeLista>
      items={items} onChange={onChange} nuevo={() => ({ text: par() })} agregar="Agregar elemento" minimo={1}
      render={(item, _i, set) => (
        <div className="space-y-2">
          <CampoPar etiqueta="Texto" value={item.text} onChange={(text) => set({ ...item, text })} multilinea />
          <div className="flex flex-wrap items-center gap-4">
            <Interruptor checked={item.tbc === true} onChange={(v) => set({ ...item, tbc: v || undefined })} etiqueta="Por confirmar" />
            {conEnlace && (
              <label className="flex items-center gap-2 text-[12px] text-gray-500">
                Enlaza a
                <select className={`${CAMPO} h-8 w-52`} value={item.link ?? ''} onChange={(e) => set({ ...item, link: e.target.value || undefined })}>
                  <option value="">— ningún tutorial —</option>
                  {tutoriales.map((t) => <option key={t.id} value={t.slug}>{t.title.en || t.slug}</option>)}
                </select>
              </label>
            )}
          </div>
        </div>
      )}
    />
  );
}

function FormularioDeBloque({ bloque, onChange }: { bloque: Bloque; onChange: (b: Bloque) => void }) {
  const d = bloque as Datos;
  const set = (cambio: Datos) => onChange({ ...bloque, ...cambio } as Bloque);
  const tipo = bloque.type;

  switch (tipo) {
    case 'head':
      return (
        <div className="space-y-2">
          <CampoPar etiqueta="Título" value={d.text as Bi} onChange={(text) => set({ text })} />
          <div>
            <label className={ETIQUETA}>Ancla (opcional)</label>
            <input className={`${CAMPO} max-w-xs font-mono text-[12px]`} placeholder="the-arrival" value={(d.id as string) ?? ''} onChange={(e) => set({ id: e.target.value.trim() || undefined })} />
            <p className="mt-1 text-[11px] text-gray-400">Sirve para que un capítulo del video salte a este título.</p>
          </div>
        </div>
      );
    case 'label': case 'text': case 'rule': case 'note':
      return <CampoPar etiqueta="Texto" value={d.text as Bi} onChange={(text) => set({ text })} multilinea={tipo !== 'label'} />;
    case 'list':
      return (
        <div className="space-y-2">
          <label className="flex items-center gap-2 text-[12px] text-gray-500">
            Marca
            <select className={`${CAMPO} h-8 w-40`} value={d.mark as string} onChange={(e) => set({ mark: e.target.value })}>
              <option value="dia">Rombo dorado</option><option value="yes">Visto</option><option value="no">Cruz</option><option value="plus">Más</option>
            </select>
          </label>
          <ItemsConEnlace items={d.items as ItemDeLista[]} onChange={(items) => set({ items })} conEnlace={false} />
        </div>
      );
    case 'steps': case 'timeline':
      return <ItemsConEnlace items={d.items as ItemDeLista[]} onChange={(items) => set({ items })} />;
    case 'box':
      return (
        <div className="space-y-2">
          <CampoPar etiqueta="Título" value={d.title as Bi} onChange={(title) => set({ title })} />
          <CampoPar etiqueta="Texto" value={d.text as Bi} onChange={(text) => set({ text })} multilinea />
          <Interruptor checked={d.tbc === true} onChange={(v) => set({ tbc: v || undefined })} etiqueta="Por confirmar" />
        </div>
      );
    case 'quote':
      return (
        <div className="space-y-2">
          <CampoPar etiqueta="Cita" value={d.quote as Bi} onChange={(quote) => set({ quote })} multilinea />
          <CampoPar etiqueta="Pie de la cita" value={d.text as Bi} onChange={(text) => set({ text })} />
        </div>
      );
    case 'points':
      return (
        <ListaEditable
          items={d.items as Array<{ title: Bi; text: Bi }>} onChange={(items) => set({ items })} nuevo={() => ({ title: par(), text: par() })} agregar="Agregar punto" minimo={1}
          render={(it, _i, s) => (
            <div className="space-y-2">
              <CampoPar etiqueta="Título" value={it.title} onChange={(title) => s({ ...it, title })} />
              <CampoPar etiqueta="Texto" value={it.text} onChange={(text) => s({ ...it, text })} multilinea />
            </div>
          )}
        />
      );
    case 'photo':
      return (
        <div className="space-y-2">
          <ImagenCampo etiqueta="Imagen" value={d.src ? { path: d.src as string, pos: d.pos as string } : null} onChange={(img) => set({ src: img?.path ?? '', pos: img?.pos ?? '50% 50%' })} />
          <CampoPar etiqueta="Texto alternativo" value={d.alt as Bi} onChange={(alt) => set({ alt })} ayuda="Describe la foto para quien no puede verla." />
          <div>
            <label className={ETIQUETA}>Proporción</label>
            <select className={`${CAMPO} w-40`} value={d.ratio as string} onChange={(e) => set({ ratio: e.target.value })}>
              {['16/10', '4/3', '1/1', '4/5', '3/2'].map((r) => <option key={r} value={r}>{r.replace('/', ' : ')}</option>)}
              {!['16/10', '4/3', '1/1', '4/5', '3/2'].includes(d.ratio as string) && <option value={d.ratio as string}>{d.ratio as string}</option>}
            </select>
          </div>
        </div>
      );
    case 'docs':
      return (
        <div className="space-y-2">
          <CampoPar etiqueta="Aviso mientras un texto no esté listo" value={d.pending as Bi} onChange={(pending) => set({ pending })} />
          <ListaEditable<{ title: Bi; body: Bi; tbc?: boolean }>
            items={d.items as Array<{ title: Bi; body: Bi; tbc?: boolean }>} onChange={(items) => set({ items })} nuevo={() => ({ title: par(), body: par() })} agregar="Agregar desplegable" minimo={1}
            render={(it, _i, s) => (
              <div className="space-y-2">
                <CampoPar etiqueta="Título" value={it.title} onChange={(title) => s({ ...it, title })} />
                <CampoPar etiqueta="Texto" value={it.body} onChange={(body) => s({ ...it, body })} multilinea ayuda="Vacío = se muestra el aviso." />
                <Interruptor checked={it.tbc === true} onChange={(v) => s({ ...it, tbc: v || undefined })} etiqueta="Por confirmar" />
              </div>
            )}
          />
        </div>
      );
    default:
      return <EditorJson bloque={bloque} onChange={onChange} />;
  }
}

/** Los bloques avanzados, como JSON. Solo se aplica lo que parsea. */
function EditorJson({ bloque, onChange }: { bloque: Bloque; onChange: (b: Bloque) => void }) {
  const actual = JSON.stringify(bloque, null, 2);
  const [texto, setTexto] = useState(actual);
  const [error, setError] = useState<string | null>(null);
  // Lo último que este editor mandó hacia arriba: si el bloque cambia por otra razón
  // (se movió la lista), el texto se rehace; si lo cambió el propio editor, no se pisa.
  const emitido = useRef(actual);
  useEffect(() => {
    if (actual !== emitido.current) { emitido.current = actual; setTexto(actual); setError(null); }
  }, [actual]);
  return (
    <div className="space-y-1">
      <p className="text-[11px] text-gray-500">
        Este bloque todavía no tiene formulario: edita su JSON. Cada texto es <code>{'{ "en": "…", "es": "…" }'}</code>. El servidor revisa el resultado al guardar.
      </p>
      <textarea
        className={`${AREA} min-h-[220px] font-mono text-[12px]`} spellCheck={false} value={texto}
        onChange={(e) => {
          setTexto(e.target.value);
          try {
            const v = JSON.parse(e.target.value) as Bloque;
            if (!v || typeof v !== 'object' || v.type !== bloque.type) throw new Error(`Debe seguir siendo un bloque «${bloque.type}».`);
            setError(null);
            emitido.current = JSON.stringify(v, null, 2);
            onChange(v);
          } catch (err) {
            setError(err instanceof Error ? err.message : 'JSON inválido');
          }
        }}
      />
      {error && <p className="text-[12px] text-red-600">{error}</p>}
    </div>
  );
}

export default function BloquesEditor({ value, onChange }: { value: Bloque[]; onChange: (v: Bloque[]) => void }) {
  const [nuevo, setNuevo] = useState<TipoDeBloque>('text');
  return (
    <div className="space-y-3">
      {value.length === 0 && <p className="rounded-lg bg-gray-50 p-3 text-[13px] text-gray-500">Todavía no hay instrucciones. Agrega el primer bloque.</p>}
      {value.map((b, i) => (
        <div key={i} className="rounded-xl border border-gray-200 bg-white">
          <div className="flex items-center gap-2 border-b border-gray-100 px-3 py-2">
            <span className="rounded-md bg-gray-100 px-2 py-0.5 text-[11px] font-semibold uppercase tracking-wide text-gray-600">{ETIQUETA_DE_BLOQUE[b.type] ?? b.type}</span>
            <span className="ml-auto flex gap-1">
              <button type="button" aria-label="Subir bloque" disabled={i === 0} onClick={() => onChange(mover(value, i, -1))} className="rounded p-1 text-gray-400 hover:bg-gray-100 disabled:opacity-30"><ArrowUp className="h-4 w-4" /></button>
              <button type="button" aria-label="Bajar bloque" disabled={i === value.length - 1} onClick={() => onChange(mover(value, i, 1))} className="rounded p-1 text-gray-400 hover:bg-gray-100 disabled:opacity-30"><ArrowDown className="h-4 w-4" /></button>
              <button type="button" aria-label="Quitar bloque" onClick={() => onChange(sinElemento(value, i))} className="rounded p-1 text-red-400 hover:bg-red-50"><Trash2 className="h-4 w-4" /></button>
            </span>
          </div>
          <div className="p-3"><FormularioDeBloque bloque={b} onChange={(nb) => onChange(conElemento(value, i, nb))} /></div>
        </div>
      ))}
      <div className="flex flex-wrap items-center gap-2">
        <select className={`${CAMPO} w-56`} value={nuevo} onChange={(e) => setNuevo(e.target.value as TipoDeBloque)} aria-label="Tipo de bloque">
          <optgroup label="Con formulario">{BLOQUES_CON_FORMULARIO.map((t) => <option key={t} value={t}>{ETIQUETA_DE_BLOQUE[t]}</option>)}</optgroup>
          <optgroup label="Avanzados (JSON)">{BLOQUES_AVANZADOS.map((t) => <option key={t} value={t}>{ETIQUETA_DE_BLOQUE[t]}</option>)}</optgroup>
        </select>
        <button type="button" onClick={() => onChange([...value, bloqueNuevo(nuevo)])} className={BOTON_SECUNDARIO}><Plus className="h-3.5 w-3.5" /> Agregar bloque</button>
      </div>
    </div>
  );
}
