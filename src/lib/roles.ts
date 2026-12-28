/**
 * El rol `admin` del panel tiene los permisos del `owner` en todo, MENOS en la gestión de usuarios:
 * ve la lista de usuarios pero no crea, edita ni borra a nadie. El servidor es la barrera
 * (`requireAdminRole` hereda el owner; `requireSoloOwner` en las rutas de usuarios); esto solo
 * decide qué se dibuja, para no ofrecer botones que devolverían 403.
 *
 * Una sola regla aquí, en vez de añadir `'admin'` a mano en cada lista de roles de cada pantalla:
 * una pantalla nueva que nombre al owner incluye al admin sin que nadie se acuerde.
 */

/** Los roles de una lista y, donde esté el `owner`, también el `admin`. */
export function conHerenciaDeOwner(roles: readonly string[]): readonly string[] {
  return roles.includes('owner') && !roles.includes('admin') ? [...roles, 'admin'] : roles;
}

/** ¿Este rol está en la lista, contando que el admin hereda al owner? */
export const tieneRol = (roles: readonly string[], rol: string | null | undefined): boolean =>
  !!rol && conHerenciaDeOwner(roles).includes(rol);

/** Lo que antes era `rol === 'owner'`: el owner y el admin. */
export const tienePermisosDeOwner = (rol: string | null | undefined): boolean => rol === 'owner' || rol === 'admin';

/** Crear, editar y borrar usuarios del panel: solo el owner. */
export const puedeGestionarUsuarios = (rol: string | null | undefined): boolean => rol === 'owner';
