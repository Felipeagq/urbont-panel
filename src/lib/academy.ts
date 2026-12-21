/**
 * Academy en el panel: tipos, valores iniciales y utilidades.
 *
 * La API valida todo; aquí solo se arman formularios y se evita mandar basura.
 * Los textos son siempre un par `{ en, es }`: el español puede ir vacío y la
 * web muestra entonces el inglés.
 */

export interface Bi { en: string; es: string }
export interface Imagen { path: string; pos: string; zoom?: number }
export interface ItemDeLista { text: Bi; tbc?: boolean; link?: string }

export type TipoDeBloque =
  | 'head' | 'label' | 'text' | 'list' | 'steps' | 'timeline' | 'rule' | 'note' | 'box' | 'quote'
  | 'points' | 'photo' | 'split' | 'kit' | 'uniform' | 'docs' | 'tabs';

export type Bloque = { type: TipoDeBloque } & Record<string, unknown>;

export interface Capitulo { t: number; label: string; title: Bi; tab?: number; to?: string }
export interface ReglaDeOro { kicker: Bi; title: Bi; text: Bi }
export interface RevisionDeUnMinuto { title: Bi; items: Bi[]; done?: Bi }
export interface Recurso { title: Bi; file: Bi }

export interface Categoria {
  id: string; slug: string; kind: 'library' | 'fixed';
  name: Bi; tagline: Bi; hero_kicker: Bi; hero_title: Bi; hero_sub: Bi;
  card_image: Imagen | null; hero_image: Imagen | null;
  checklist: RevisionDeUnMinuto | null; resources: Recurso[];
  sort_order: number; visible: boolean; tutorials?: number;
}

export interface Tutorial {
  id: string; category_id: string; slug: string;
  title: Bi; phrase: Bi; icon: string; cover: Imagen | null;
  video_en: string | null; video_es: string | null;
  video_title: Bi; video_start: number; video_tbc: boolean;
  chapters: Capitulo[]; blocks: Bloque[]; golden: ReglaDeOro | null;
  sort_order: number; visible: boolean; updated_at: string;
}

export type Subtitulos = Array<[number, string]>;

export interface Video {
  id: string; name: string; storage_path: string; duration_s: number | null;
  captions: { en?: Subtitulos; es?: Subtitulos }; uses?: number;
}

export interface Ajustes {
  home: { kicker: Bi; title: Bi; subtitle: Bi; motto: Bi; image: Imagen | null };
  help: { email: string; phone: string; appStoreUrl: string; playStoreUrl: string };
  showReviewTags: boolean;
}

export interface MetaAcademy {
  mediaBase: string;
  icons: string[];
  listMarks: string[];
  blockTypes: TipoDeBloque[];
}

// ── Valores iniciales ───────────────────────────────────────────────────────

export const par = (en = '', es = ''): Bi => ({ en, es });

export function categoriaNueva(): Omit<Categoria, 'id' | 'visible'> {
  return {
    slug: '', kind: 'library', name: par(), tagline: par(), hero_kicker: par(), hero_title: par(), hero_sub: par(),
    card_image: null, hero_image: null, checklist: null, resources: [], sort_order: 0,
  };
}

export function tutorialNuevo(categoryId: string): Omit<Tutorial, 'id' | 'visible' | 'updated_at'> {
  return {
    category_id: categoryId, slug: '', title: par(), phrase: par(), icon: 'doc', cover: null,
    video_en: null, video_es: null, video_title: par(), video_start: 0, video_tbc: false,
    chapters: [], blocks: [], golden: null, sort_order: 0,
  };
}

export const ETIQUETA_DE_BLOQUE: Record<TipoDeBloque, string> = {
  head: 'Título de sección',
  label: 'Etiqueta pequeña',
  text: 'Párrafo',
  list: 'Lista',
  steps: 'Pasos numerados',
  timeline: 'Línea de tiempo',
  rule: 'Regla destacada',
  note: 'Nota',
  box: 'Recuadro con título',
  quote: 'Cita',
  points: 'Puntos con título',
  photo: 'Foto',
  docs: 'Desplegables',
  split: 'Foto con texto al lado',
  kit: 'Kit con íconos',
  uniform: 'Prendas sobre una foto',
  tabs: 'Pestañas',
};

/** Los bloques que se editan con formulario; el resto se edita como JSON. */
export const BLOQUES_CON_FORMULARIO: TipoDeBloque[] = [
  'head', 'label', 'text', 'list', 'steps', 'timeline', 'rule', 'note', 'box', 'quote', 'points', 'photo', 'docs',
];
export const BLOQUES_AVANZADOS: TipoDeBloque[] = ['split', 'kit', 'uniform', 'tabs'];

export function bloqueNuevo(tipo: TipoDeBloque): Bloque {
  const item = (): ItemDeLista => ({ text: par() });
  switch (tipo) {
    case 'head': case 'label': case 'text': case 'rule': case 'note': return { type: tipo, text: par() };
    case 'list': return { type: tipo, mark: 'dia', items: [item()] };
    case 'steps': case 'timeline': return { type: tipo, items: [item()] };
    case 'box': return { type: tipo, title: par(), text: par() };
    case 'quote': return { type: tipo, quote: par(), text: par() };
    case 'points': return { type: tipo, items: [{ title: par(), text: par() }] };
    case 'photo': return { type: tipo, src: '', alt: par(), pos: '50% 50%', ratio: '16/10' };
    case 'docs': return { type: tipo, pending: par(), items: [{ title: par(), body: par() }] };
    case 'split': return { type: tipo, src: '', alt: par(), pos: '50% 50%', ratio: '4/5', after: false, blocks: [] };
    case 'kit': return { type: tipo, items: [{ icon: 'water', text: par() }] };
    case 'uniform': return { type: tipo, image: '', alt: par(), tag: par(), items: [{ text: par(), x: 50, y: 50 }] };
    case 'tabs': return { type: tipo, tabs: [{ title: par(), blocks: [] }] };
  }
}

// ── Utilidades ──────────────────────────────────────────────────────────────

/** Mueve un elemento una posición; devuelve una copia (o la misma lista si no se puede). */
export function mover<T>(lista: T[], i: number, delta: -1 | 1): T[] {
  const j = i + delta;
  if (i < 0 || i >= lista.length || j < 0 || j >= lista.length) return lista;
  const copia = lista.slice();
  [copia[i], copia[j]] = [copia[j], copia[i]];
  return copia;
}

export function sinElemento<T>(lista: T[], i: number): T[] {
  return lista.filter((_, k) => k !== i);
}

export function conElemento<T>(lista: T[], i: number, valor: T): T[] {
  return lista.map((x, k) => (k === i ? valor : x));
}

export function urlDeMedia(base: string, path: string): string {
  return path ? `${base.replace(/\/$/, '')}/${path.replace(/^\//, '')}` : '';
}

/** «1:18» o «78» → 78 segundos; `null` si no se entiende. */
export function aSegundos(texto: string): number | null {
  const t = texto.trim();
  if (/^\d+(\.\d+)?$/.test(t)) return Number(t);
  const m = /^(\d+):([0-5]?\d)$/.exec(t);
  return m ? Number(m[1]) * 60 + Number(m[2]) : null;
}

export function deSegundos(seg: number): string {
  const s = Math.max(0, Math.round(seg));
  return `${Math.floor(s / 60)}:${String(s % 60).padStart(2, '0')}`;
}

export function tamanoLegible(bytes: number): string {
  if (bytes >= 1024 * 1024) return `${(bytes / 1024 / 1024).toFixed(1)} MB`;
  return `${Math.max(1, Math.round(bytes / 1024))} KB`;
}

/** Del clic sobre una imagen al punto focal en %, con un decimal. */
export function posicionDeClic(x: number, y: number, ancho: number, alto: number): string {
  const p = (v: number, total: number) => Math.round(Math.min(100, Math.max(0, (v / total) * 100)) * 10) / 10;
  return `${p(x, ancho)}% ${p(y, alto)}%`;
}

export function puntoFocal(pos: string): { x: number; y: number } {
  const m = /^(\d+(?:\.\d+)?)% (\d+(?:\.\d+)?)%$/.exec(pos);
  return m ? { x: Number(m[1]), y: Number(m[2]) } : { x: 50, y: 50 };
}

/** Los formatos que acepta cada tipo de archivo, para el `accept` del selector. */
export const ACEPTA: Record<'video' | 'image' | 'pdf', string> = {
  video: 'video/mp4,video/webm',
  image: 'image/jpeg,image/png,image/webp',
  pdf: 'application/pdf',
};

export interface PermisoDeSubida {
  uploadUrl: string; method: 'PUT'; headers: Record<string, string>; path: string; maxBytes: number;
}

/**
 * Sube un archivo directo al almacenamiento con la URL firmada que emite la API.
 * Esta petición NO lleva el token de admin: la URL firmada es la que autoriza.
 * Se usa XMLHttpRequest porque `fetch` no informa del avance de una subida.
 */
export function subirConAvance(
  permiso: PermisoDeSubida,
  archivo: File,
  alAvanzar: (fraccion: number) => void,
): Promise<void> {
  return new Promise((ok, falla) => {
    const xhr = new XMLHttpRequest();
    xhr.open(permiso.method, permiso.uploadUrl);
    for (const [k, v] of Object.entries(permiso.headers)) xhr.setRequestHeader(k, v);
    xhr.upload.onprogress = (e) => { if (e.lengthComputable) alAvanzar(e.loaded / e.total); };
    xhr.onload = () => (xhr.status >= 200 && xhr.status < 300 ? ok() : falla(new Error('No se pudo subir el archivo.')));
    xhr.onerror = () => falla(new Error('Se cortó la conexión al subir el archivo.'));
    xhr.send(archivo);
  });
}
