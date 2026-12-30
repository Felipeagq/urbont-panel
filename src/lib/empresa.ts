/** Quién emite los documentos que salen del panel (reportes y recibos). */
export const EMPRESA = { nombre: 'URBONT', direccion: 'Miami, FL 33189' } as const;

/** El logo como `data:` URL para jsPDF; `null` si no se pudo leer (el PDF sale igual, sin logo). */
export async function logoComoDataUrl(src = '/urbont-logo.png'): Promise<string | null> {
  try {
    const res = await fetch(src);
    if (!res.ok) return null;
    const blob = await res.blob();
    return await new Promise<string | null>((ok) => {
      const lector = new FileReader();
      lector.onload = () => ok(typeof lector.result === 'string' ? lector.result : null);
      lector.onerror = () => ok(null);
      lector.readAsDataURL(blob);
    });
  } catch {
    return null;
  }
}
