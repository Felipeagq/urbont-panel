import { describe, expect, it } from 'vitest';
import {
  BLOQUES_AVANZADOS,
  BLOQUES_CON_FORMULARIO,
  ETIQUETA_DE_BLOQUE,
  aSegundos,
  bloqueNuevo,
  conElemento,
  deSegundos,
  mover,
  posicionDeClic,
  puntoFocal,
  sinElemento,
  tamanoLegible,
  urlDeMedia,
  type TipoDeBloque,
} from './academy';

describe('lista de elementos', () => {
  it('mover cambia dos vecinos y no se sale de la lista', () => {
    expect(mover(['a', 'b', 'c'], 1, -1)).toEqual(['b', 'a', 'c']);
    expect(mover(['a', 'b', 'c'], 1, 1)).toEqual(['a', 'c', 'b']);
    const l = ['a', 'b'];
    expect(mover(l, 0, -1)).toBe(l);
    expect(mover(l, 1, 1)).toBe(l);
  });

  it('quitar y reemplazar devuelven copias', () => {
    const l = ['a', 'b', 'c'];
    expect(sinElemento(l, 1)).toEqual(['a', 'c']);
    expect(conElemento(l, 2, 'z')).toEqual(['a', 'b', 'z']);
    expect(l).toEqual(['a', 'b', 'c']);
  });
});

describe('bloques nuevos', () => {
  const todos = Object.keys(ETIQUETA_DE_BLOQUE) as TipoDeBloque[];

  it('hay uno por cada tipo y cada uno se edita con formulario o como JSON', () => {
    for (const t of todos) expect(bloqueNuevo(t).type).toBe(t);
    expect([...BLOQUES_CON_FORMULARIO, ...BLOQUES_AVANZADOS].sort()).toEqual([...todos].sort());
  });

  it('los textos nacen como pares vacíos, nunca como cadenas', () => {
    expect(bloqueNuevo('text').text).toEqual({ en: '', es: '' });
    expect((bloqueNuevo('list').items as Array<{ text: unknown }>)[0].text).toEqual({ en: '', es: '' });
  });
});

describe('tiempos y tamaños', () => {
  it('convierte entre «m:ss» y segundos', () => {
    expect(aSegundos('1:18')).toBe(78);
    expect(aSegundos('78')).toBe(78);
    expect(aSegundos('0:05')).toBe(5);
    expect(aSegundos('uno')).toBeNull();
    expect(aSegundos('1:75')).toBeNull();
    expect(deSegundos(78)).toBe('1:18');
    expect(deSegundos(5)).toBe('0:05');
  });

  it('tamaño legible', () => {
    expect(tamanoLegible(2048)).toBe('2 KB');
    expect(tamanoLegible(13 * 1024 * 1024)).toBe('13.0 MB');
  });
});

describe('imágenes', () => {
  it('une la base pública y la ruta sin duplicar barras', () => {
    expect(urlDeMedia('https://cdn/academy/', '/assets/a.jpg')).toBe('https://cdn/academy/assets/a.jpg');
    expect(urlDeMedia('https://cdn/academy', '')).toBe('');
  });

  it('el clic se convierte en punto focal con límites', () => {
    expect(posicionDeClic(50, 25, 200, 100)).toBe('25% 25%');
    expect(posicionDeClic(-10, 500, 200, 100)).toBe('0% 100%');
    expect(puntoFocal('30% 34.5%')).toEqual({ x: 30, y: 34.5 });
    expect(puntoFocal('raro')).toEqual({ x: 50, y: 50 });
  });
});
