import { afterEach, describe, expect, it, vi } from 'vitest';
import {
  base64ABytes, enlaceSeguro, filtrar, guardarCredencial, borradorVacio, puedeVerCredenciales, tiempoRestante,
  type Credencial,
} from './credenciales';

const c = (o: Partial<Credencial>): Credencial => ({
  id: '1', platform: 'GitHub', category: 'code', username: 'urbont', url: '', fileCount: 0,
  updatedAt: '2026-12-10', updatedBy: 'Olga', ...o,
});

afterEach(() => vi.unstubAllGlobals());

describe('credenciales', () => {
  it('solo las ve el owner (cosmético: el servidor es la barrera)', () => {
    expect(puedeVerCredenciales('owner')).toBe(true);
    for (const rol of ['developer', 'finance', 'support', '', undefined]) {
      expect(puedeVerCredenciales(rol), String(rol)).toBe(false);
    }
  });

  it('filtra por texto sin tildes y por categoría', () => {
    const lista = [c({}), c({ id: '2', platform: 'Correo soporte', category: 'email', username: 'soporte@urbont.com' })];
    expect(filtrar(lista, 'codigo', '').map((x) => x.id)).toEqual(['1']);
    expect(filtrar(lista, 'SOPORTE', '').map((x) => x.id)).toEqual(['2']);
    expect(filtrar(lista, '', 'email').map((x) => x.id)).toEqual(['2']);
    expect(filtrar(lista, 'github', 'email')).toEqual([]);
  });

  it('solo enlaza direcciones web', () => {
    expect(enlaceSeguro('https://github.com')).toBe('https://github.com');
    expect(enlaceSeguro('github.com/urbont')).toBe('https://github.com/urbont');
    expect(enlaceSeguro('javascript:alert(1)')).toBeNull();
    expect(enlaceSeguro('data:text/html,x')).toBeNull();
    expect(enlaceSeguro('')).toBeNull();
  });

  it('cuenta atrás y descarga', () => {
    expect(tiempoRestante(299_500)).toBe('5:00');
    expect(tiempoRestante(61_000)).toBe('1:01');
    expect(tiempoRestante(-5)).toBe('0:00');
    expect([...base64ABytes('aG9sYQ==')]).toEqual([104, 111, 108, 97]);
  });

  it('manda el pase en su cabecera, sin pisar la sesión', async () => {
    const fetchFalso = vi.fn(async () => new Response('{}', { headers: { 'content-type': 'application/json' } }));
    vi.stubGlobal('fetch', fetchFalso);
    vi.stubGlobal('localStorage', { getItem: () => 'sesion', removeItem: () => {} });
    await guardarCredencial('pase', borradorVacio(), 'abc');
    const [ruta, opciones] = fetchFalso.mock.calls[0] as unknown as [string, RequestInit];
    expect(ruta).toBe('/api/admin/vault/abc');
    expect(opciones.method).toBe('PATCH');
    const cabeceras = opciones.headers as Headers;
    expect(cabeceras.get('x-vault-token')).toBe('pase');
    expect(cabeceras.get('authorization')).toBe('Bearer sesion');
  });
});
