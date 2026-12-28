import { describe, expect, it } from 'vitest';
import {
  agruparModulos, alternar, cambiosParaGuardar, cuerpoParaGuardar, MODOS, esPorDefecto, modulosPermitidos, moduloDeRuta, motivoDeBloqueo, primeraRutaPermitida,
  puedeEntrar, restaurarRol, rolesCambiados, tieneAcceso, type ItemDeMenu, type Matriz, type ModuloDeAcceso,
} from './accesos';

const MENU: ItemDeMenu[] = [
  { name: 'overview', href: '/', roles: ['owner', 'support'] },
  { name: 'drivers', href: '/drivers', roles: ['owner', 'support'] },
  { name: 'pagos', href: '/pagos', roles: ['owner', 'finance'] },
  { name: 'users', href: '/users', roles: ['owner'] },
];

const MODULOS: ModuloDeAcceso[] = [
  { id: 'overview', label: 'Resumen', group: 'main', fixed: false, defaultRoles: [] },
  { id: 'drivers', label: 'Conductores', group: 'main', fixed: false, defaultRoles: [] },
  { id: 'pagos', label: 'Pagos', group: 'ops', fixed: false, defaultRoles: [] },
  { id: 'users', label: 'Admin Users', group: 'admin', fixed: true, defaultRoles: [] },
];

describe('moduloDeRuta', () => {
  it('encuentra el módulo por el href más largo', () => {
    expect(moduloDeRuta('/', MENU)).toBe('overview');
    expect(moduloDeRuta('/drivers', MENU)).toBe('drivers');
    expect(moduloDeRuta('/drivers/abc?x=1', MENU)).toBe('drivers');
    expect(moduloDeRuta('/pagos/', MENU)).toBe('pagos');
  });
  it('la raíz no se come a las demás y un prefijo parecido no cuenta', () => {
    expect(moduloDeRuta('/driversx', MENU)).toBeNull();
    expect(moduloDeRuta('/nada', MENU)).toBeNull();
  });
});

describe('modulosPermitidos', () => {
  it('con la respuesta del servidor, esa', () => {
    expect(modulosPermitidos(MENU, 'support', ['pagos'])).toEqual(['pagos']);
    expect(modulosPermitidos(MENU, 'support', [])).toEqual([]);
  });
  it('sin respuesta (API vieja o cargando), la tabla de siempre; el admin hereda al owner', () => {
    expect(modulosPermitidos(MENU, 'support', null)).toEqual(['overview', 'drivers']);
    expect(modulosPermitidos(MENU, 'finance', undefined)).toEqual(['pagos']);
    expect(modulosPermitidos(MENU, 'admin', null)).toEqual(['overview', 'drivers', 'pagos', 'users']);
    expect(modulosPermitidos(MENU, undefined, null)).toEqual([]);
  });
});

describe('puedeEntrar', () => {
  it('sin respuesta del servidor deja entrar siempre, como antes', () => {
    expect(puedeEntrar('/pagos', MENU, null)).toBe(true);
  });
  it('con respuesta, niega solo los módulos que faltan', () => {
    expect(puedeEntrar('/pagos', MENU, ['drivers'])).toBe(false);
    expect(puedeEntrar('/drivers/1', MENU, ['drivers'])).toBe(true);
    expect(puedeEntrar('/', MENU, ['drivers'])).toBe(false);
  });
  it('una ruta que no es de ningún módulo no se niega', () => {
    expect(puedeEntrar('/nada', MENU, [])).toBe(true);
  });
});

describe('primeraRutaPermitida', () => {
  it('el primero del menú al que sí entra', () => {
    expect(primeraRutaPermitida(MENU, ['pagos', 'drivers'])).toBe('/drivers');
    expect(primeraRutaPermitida(MENU, [])).toBeNull();
  });
});

describe('edición de la matriz', () => {
  const original: Matriz = { owner: ['overview', 'drivers', 'pagos', 'users'], support: ['overview', 'drivers'], finance: ['pagos'] };
  const defaults: Matriz = { ...original };

  it('bloqueos: owner, módulo fijo, solo lectura', () => {
    expect(motivoDeBloqueo(MODULOS[1], 'owner', true)).toBe('owner');
    expect(motivoDeBloqueo(MODULOS[3], 'support', true)).toBe('fijo');
    expect(motivoDeBloqueo(MODULOS[1], 'support', false)).toBe('solo-lectura');
    expect(motivoDeBloqueo(MODULOS[1], 'support', true)).toBeNull();
  });

  it('alternar da o quita sin tocar lo demás y conserva el orden del catálogo', () => {
    const a = alternar(original, MODULOS, 'support', 'pagos');
    expect(a.support).toEqual(['overview', 'drivers', 'pagos']);
    expect(tieneAcceso(a, 'support', 'pagos')).toBe(true);
    expect(a.finance).toEqual(['pagos']);
    expect(original.support).toEqual(['overview', 'drivers']);
    expect(alternar(a, MODULOS, 'support', 'overview').support).toEqual(['drivers', 'pagos']);
    expect(alternar(original, MODULOS, 'nuevo', 'drivers').nuevo).toEqual(['drivers']);
  });

  it('solo se manda lo que cambió', () => {
    expect(cambiosParaGuardar(original, original, ['owner', 'support', 'finance'])).toEqual({});
    const e = alternar(original, MODULOS, 'finance', 'drivers');
    expect(rolesCambiados(original, e, ['owner', 'support', 'finance'])).toEqual(['finance']);
    expect(cambiosParaGuardar(original, e, ['owner', 'support', 'finance'])).toEqual({ finance: ['drivers', 'pagos'] });
  });

  it('dar y quitar lo mismo vuelve a «sin cambios»; el orden no importa', () => {
    const e = alternar(alternar(original, MODULOS, 'support', 'pagos'), MODULOS, 'support', 'pagos');
    expect(rolesCambiados(original, e, ['support'])).toEqual([]);
    expect(rolesCambiados({ support: ['drivers', 'overview'] }, { support: ['overview', 'drivers'] }, ['support'])).toEqual([]);
  });

  it('el owner nunca se manda', () => {
    expect(rolesCambiados(original, { ...original, owner: [] }, ['owner'])).toEqual([]);
  });

  it('restaurar un rol lo deja como de fábrica', () => {
    const e = alternar(original, MODULOS, 'support', 'pagos');
    expect(esPorDefecto(e, defaults, 'support')).toBe(false);
    const r = restaurarRol(e, defaults, 'support');
    expect(esPorDefecto(r, defaults, 'support')).toBe(true);
    expect(r.support).not.toBe(defaults.support);
  });
});

describe('agruparModulos', () => {
  it('por grupo y en orden, sin grupos vacíos', () => {
    const g = agruparModulos(MODULOS);
    expect(g.map((x) => x.label)).toEqual(['General', 'Operaciones', 'Administración']);
    expect(g[0].modulos.map((m) => m.id)).toEqual(['overview', 'drivers']);
    expect(agruparModulos(MODULOS.filter((m) => m.group === 'main')).map((x) => x.id)).toEqual(['main']);
  });
});

describe('cuerpoParaGuardar', () => {
  const matrix: Matriz = { owner: ['drivers'], support: ['drivers'], finance: ['pagos'] };
  const original = { matrix, roles: ['owner', 'support', 'finance'], mode: 'off' as const };

  it('sin cambios no hay nada que guardar', () => {
    expect(cuerpoParaGuardar(original, matrix, 'off')).toBeNull();
  });
  it('solo el modo', () => {
    expect(cuerpoParaGuardar(original, matrix, 'log')).toEqual({ mode: 'log' });
  });
  it('solo la matriz, con los roles que cambiaron', () => {
    expect(cuerpoParaGuardar(original, { ...matrix, finance: ['pagos', 'drivers'] }, 'off')).toEqual({ matrix: { finance: ['pagos', 'drivers'] } });
  });
  it('las dos cosas', () => {
    expect(cuerpoParaGuardar(original, { ...matrix, support: [] }, 'on')).toEqual({ matrix: { support: [] }, mode: 'on' });
  });
  it('los tres modos están descritos', () => {
    expect(MODOS.map((m) => m.id)).toEqual(['off', 'log', 'on']);
    expect(MODOS.every((m) => m.titulo && m.detalle)).toBe(true);
  });
});
