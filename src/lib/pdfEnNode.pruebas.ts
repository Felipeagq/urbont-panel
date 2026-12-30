/**
 * Solo para pruebas: deja dibujar los PDF en Node. El logo y las fuentes se
 * leen de `public/` en vez de pedirse al servidor, y `FileReader` se imita.
 */
import { readFileSync } from 'node:fs';
import { join } from 'node:path';

export function prepararPdfEnNode(): void {
  const publico = join(__dirname, '../../public');
  globalThis.fetch = (async (url: string) => new Response(readFileSync(join(publico, String(url))), { status: 200 })) as typeof fetch;
  class LectorDePrueba {
    result: string | null = null;
    onload: (() => void) | null = null;
    onerror: (() => void) | null = null;
    readAsDataURL(b: Blob) {
      void b.arrayBuffer().then((ab) => {
        this.result = `data:${b.type || 'image/png'};base64,${Buffer.from(ab).toString('base64')}`;
        this.onload?.();
      });
    }
  }
  (globalThis as unknown as { FileReader: unknown }).FileReader = LectorDePrueba;
}
