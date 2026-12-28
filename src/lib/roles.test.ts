import { describe, expect, it } from 'vitest';
import { conHerenciaDeOwner, puedeGestionarUsuarios, tienePermisosDeOwner, tieneRol } from './roles';
import { puedeEditarEmpresas, puedeVerDatosFiscales, puedeVerEmpresas } from './corporateAccounts';
import { puedeEditarCampanas, puedeVerCampanas } from './campaigns';
import { puedeEditarCostos, puedeVerFinanciero } from './costosAdicionales';
import { puedeVerCredenciales } from './credenciales';

describe('rol admin: los permisos del owner, menos gestionar usuarios', () => {
  it('el admin hereda al owner donde la lista nombra al owner, y solo ahí', () => {
    expect(conHerenciaDeOwner(['owner', 'finance'])).toEqual(['owner', 'finance', 'admin']);
    expect(conHerenciaDeOwner(['finance'])).toEqual(['finance']);
    expect(conHerenciaDeOwner(['owner', 'admin'])).toEqual(['owner', 'admin']);
    expect(tieneRol(['owner', 'operations'], 'admin')).toBe(true);
    expect(tieneRol(['operations', 'support'], 'admin')).toBe(false);
    expect(tieneRol(['owner'], null)).toBe(false);
    expect(tieneRol(['owner'], undefined)).toBe(false);
  });

  it('tiene permisos de owner el owner y el admin, nadie más', () => {
    expect(tienePermisosDeOwner('owner')).toBe(true);
    expect(tienePermisosDeOwner('admin')).toBe(true);
    for (const r of ['developer', 'support', 'operations', 'analyst', 'finance', '', null, undefined]) {
      expect(tienePermisosDeOwner(r), String(r)).toBe(false);
    }
  });

  it('gestionar usuarios (invitar, editar, borrar) es solo del owner', () => {
    expect(puedeGestionarUsuarios('owner')).toBe(true);
    expect(puedeGestionarUsuarios('admin')).toBe(false);
    expect(puedeGestionarUsuarios('finance')).toBe(false);
    expect(puedeGestionarUsuarios(undefined)).toBe(false);
  });

  it('las listas de cada módulo lo incluyen sin nombrarlo', () => {
    expect(puedeVerEmpresas('admin')).toBe(true);
    expect(puedeEditarEmpresas('admin')).toBe(true);
    expect(puedeVerDatosFiscales('admin')).toBe(true);
    expect(puedeEditarCampanas('admin')).toBe(true);
    expect(puedeVerCampanas('admin')).toBe(true);
    expect(puedeEditarCostos('admin')).toBe(true);
    expect(puedeVerFinanciero('admin')).toBe(true);
    expect(puedeVerCredenciales('admin')).toBe(true);
  });

  it('y lo que no era del owner sigue sin serlo', () => {
    expect(puedeVerEmpresas('analyst')).toBe(false);
    expect(puedeVerCredenciales('finance')).toBe(false);
    expect(puedeEditarCostos('analyst')).toBe(false);
  });
});
