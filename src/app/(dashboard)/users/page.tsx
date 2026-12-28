'use client';

import { useState, useEffect, useCallback } from 'react';
import { puedeGestionarUsuarios } from '@/lib/roles';
import { adminFetch, type AdminRole } from '@/lib/api';
import { useAuth } from '@/contexts/AuthContext';
import { formatDate, formatRelativeTime } from '@/lib/utils';
import {
  Shield, RefreshCw, Search, UserPlus, X, Loader2,
  AlertTriangle, Lock, Unlock, Mail, Clock, ChevronDown,
  KeyRound, Eye, EyeOff, User, Trash2
} from 'lucide-react';
import { toast } from 'sonner';
import { Skeleton } from '@/components/ui/skeleton';
import PermisosPorRol from './PermisosPorRol';

interface AdminUser {
  id: string;
  email: string;
  name: string;
  role: AdminRole;
  active: boolean;
  createdAt: string;
  lastLogin?: string;
}

/**
 * Tipado contra `AdminRole` a propósito: de aquí salen los selectores de rol y
 * los contadores, así que un rol nuevo que falte en esta tabla no aparecería en
 * el panel y nadie se enteraría. Con el `Record` completo, el compilador avisa.
 */
const ROLE_CONFIG: Record<AdminRole, { label: string; class: string; desc: string }> = {
  owner:      { label: 'Owner',      class: 'bg-purple-100 text-purple-700 border-purple-200', desc: 'Acceso total al panel' },
  admin:      { label: 'Admin',      class: 'bg-fuchsia-100 text-fuchsia-700 border-fuchsia-200', desc: 'Como el owner, sin gestionar usuarios' },
  developer:  { label: 'Developer',  class: 'bg-blue-100 text-blue-700 border-blue-200',       desc: 'Acceso técnico y sistema' },
  support:    { label: 'Soporte',    class: 'bg-emerald-100 text-emerald-700 border-emerald-200', desc: 'Tickets y quejas' },
  operations: { label: 'Operaciones', class: 'bg-orange-100 text-orange-700 border-orange-200',  desc: 'Conductores y viajes' },
  analyst:    { label: 'Analista',   class: 'bg-slate-100 text-slate-700 border-slate-200',    desc: 'Reportes y revenue' },
  finance:    { label: 'Finanzas',   class: 'bg-teal-100 text-teal-700 border-teal-200',       desc: 'Cobros, reparto y gastos' },
};

const AVATAR_PALETTE = [
  'bg-blue-100 text-blue-700', 'bg-violet-100 text-violet-700', 'bg-emerald-100 text-emerald-700',
  'bg-amber-100 text-amber-700', 'bg-rose-100 text-rose-700', 'bg-cyan-100 text-cyan-700',
];
function avatarColor(name: string) {
  let h = 0;
  for (const c of name) h = c.charCodeAt(0) + ((h << 5) - h);
  return AVATAR_PALETTE[Math.abs(h) % AVATAR_PALETTE.length];
}
function getInitials(name: string) {
  return name.split(' ').map(n => n[0]).join('').substring(0, 2).toUpperCase();
}

interface InviteForm {
  name: string;
  email: string;
  role: AdminRole;
  password: string;
}

// Mismo mínimo que exige el formulario de invitación, para no aceptar aquí
// contraseñas que el backend rechazaría al crear el usuario.
const MIN_PASSWORD_LENGTH = 8;

/** Primer valor no vacío entre varias claves candidatas. */
function pick(raw: Record<string, any>, ...keys: string[]) {
  for (const key of keys) {
    const value = raw[key];
    if (value !== undefined && value !== null && value !== '') return value;
  }
  return undefined;
}

/**
 * El backend no es consistente en la convención de nombres: /feedback devuelve
 * `created_at` (ver feedback/page.tsx) mientras que aquí `active` llega en
 * camelCase. En lugar de asumir una convención, aceptamos ambas para las fechas.
 *
 * Si aun así no reconocemos la fecha de creación —que todo usuario tiene— es que
 * el campo se llama de otra forma, así que lo avisamos con las claves reales para
 * poder ajustarlo sin tener que inspeccionar el payload a mano.
 */
function normalizeUser(raw: any): AdminUser {
  const createdAt = pick(raw, 'createdAt', 'created_at', 'createdOn', 'created');
  const lastLogin = pick(raw, 'lastLogin', 'last_login', 'lastLoginAt', 'last_login_at');

  if (process.env.NODE_ENV === 'development' && !createdAt) {
    console.warn(
      '[users] No se reconoció la fecha de creación. Claves recibidas:',
      Object.keys(raw ?? {}),
    );
  }

  return { ...raw, createdAt, lastLogin };
}

function UsuariosDelPanel() {
  const { user: currentUser } = useAuth();
  // Crear, editar y borrar usuarios es sólo del owner: el admin ve la lista y nada más. El
  // servidor responde 403 al resto; aquí se ocultan los botones para no ofrecer lo que falla.
  const isOwner = puedeGestionarUsuarios(currentUser?.role);

  const [users, setUsers] = useState<AdminUser[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [search, setSearch] = useState('');
  const [showInvite, setShowInvite] = useState(false);
  const [inviteForm, setInviteForm] = useState<InviteForm>({ name: '', email: '', role: 'support', password: '' });
  const [invitePwdVisible, setInvitePwdVisible] = useState(false);
  const [inviteLoading, setInviteLoading] = useState(false);
  const [actionLoading, setActionLoading] = useState<string | null>(null);
  const [editTarget, setEditTarget] = useState<string | null>(null);
  const [editRole, setEditRole] = useState('');
  const [pwdTarget, setPwdTarget] = useState<AdminUser | null>(null);
  const [pwdValue, setPwdValue] = useState('');
  const [pwdConfirm, setPwdConfirm] = useState('');
  const [pwdVisible, setPwdVisible] = useState(false);
  const [pwdLoading, setPwdLoading] = useState(false);
  const [deleteTarget, setDeleteTarget] = useState<AdminUser | null>(null);
  const [deleteLoading, setDeleteLoading] = useState(false);

  const loadData = useCallback(() => {
    setLoading(true);
    adminFetch('/auth/users')
      .then((data: any) => (data.users ?? []).map(normalizeUser))
      .then(setUsers)
      .catch(e => setError(e.message))
      .finally(() => setLoading(false));
  }, []);

  useEffect(() => { loadData(); }, [loadData]);

  const closeInviteModal = useCallback(() => {
    setShowInvite(false);
    setInviteForm({ name: '', email: '', role: 'support', password: '' });
    setInvitePwdVisible(false);
  }, []);

  const inviteEmailValid = /\S+@\S+\.\S+/.test(inviteForm.email);
  const inviteValid = !!inviteForm.name.trim() && inviteEmailValid && inviteForm.password.length >= MIN_PASSWORD_LENGTH;

  const handleInvite = async () => {
    if (!inviteValid) return;
    setInviteLoading(true);
    try {
      await adminFetch('/auth/users', {
        method: 'POST',
        body: JSON.stringify(inviteForm),
      });
      toast.success(`Invitación enviada a ${inviteForm.email}`);
      closeInviteModal();
      loadData();
    } catch (err: any) {
      toast.error(err.message || 'Error al enviar la invitación');
    } finally {
      setInviteLoading(false);
    }
  };

  // Cerrar con Escape, igual que el modal de contraseña.
  useEffect(() => {
    if (!showInvite) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape' && !inviteLoading) closeInviteModal();
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [showInvite, inviteLoading, closeInviteModal]);

  const handleToggleActive = async (user: AdminUser) => {
    setActionLoading(`toggle-${user.id}`);
    try {
      await adminFetch(`/auth/users/${user.id}`, {
        method: 'PATCH',
        body: JSON.stringify({ active: !user.active }),
      });
      toast.success(user.active ? 'Usuario desactivado' : 'Usuario activado');
      loadData();
    } catch (err: any) {
      toast.error(err.message || 'Error al cambiar el estado');
    } finally {
      setActionLoading(null);
    }
  };

  const handleRoleChange = async (userId: string) => {
    if (!editRole) return;
    setActionLoading(`role-${userId}`);
    try {
      await adminFetch(`/auth/users/${userId}`, {
        method: 'PATCH',
        body: JSON.stringify({ role: editRole }),
      });
      toast.success('Rol actualizado');
      setEditTarget(null);
      loadData();
    } catch (err: any) {
      toast.error(err.message || 'Error al cambiar el rol');
    } finally {
      setActionLoading(null);
    }
  };

  const handleDelete = async () => {
    if (!deleteTarget) return;
    setDeleteLoading(true);
    try {
      await adminFetch(`/auth/users/${deleteTarget.id}`, { method: 'DELETE' });
      toast.success(`${deleteTarget.name} fue eliminado del panel`);
      setDeleteTarget(null);
      loadData();
    } catch (err: any) {
      toast.error(err.message || 'Error al eliminar el usuario');
    } finally {
      setDeleteLoading(false);
    }
  };

  // Cerrar con Escape, igual que los demás modales.
  useEffect(() => {
    if (!deleteTarget) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape' && !deleteLoading) setDeleteTarget(null);
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [deleteTarget, deleteLoading]);

  const closePasswordModal = useCallback(() => {
    setPwdTarget(null);
    setPwdValue('');
    setPwdConfirm('');
    setPwdVisible(false);
  }, []);

  // Cerrar con Escape, como cualquier diálogo modal.
  useEffect(() => {
    if (!pwdTarget) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape' && !pwdLoading) closePasswordModal();
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [pwdTarget, pwdLoading, closePasswordModal]);

  const pwdTooShort = pwdValue.length > 0 && pwdValue.length < MIN_PASSWORD_LENGTH;
  const pwdMismatch = pwdConfirm.length > 0 && pwdValue !== pwdConfirm;
  const pwdValid = pwdValue.length >= MIN_PASSWORD_LENGTH && pwdValue === pwdConfirm;

  const handlePasswordChange = async () => {
    if (!pwdTarget || !pwdValid) return;
    setPwdLoading(true);
    try {
      await adminFetch(`/auth/users/${pwdTarget.id}`, {
        method: 'PATCH',
        body: JSON.stringify({ password: pwdValue }),
      });
      toast.success(`Contraseña actualizada para ${pwdTarget.name}`);
      closePasswordModal();
    } catch (err: any) {
      toast.error(err.message || 'Error al cambiar la contraseña');
    } finally {
      setPwdLoading(false);
    }
  };

  const filtered = users.filter(u => {
    const q = search.toLowerCase();
    return u.name.toLowerCase().includes(q) || u.email.toLowerCase().includes(q) || u.role.toLowerCase().includes(q);
  });

  const counts = {
    total: users.length,
    active: users.filter(u => u.active).length,
    byRole: Object.fromEntries(
      Object.keys(ROLE_CONFIG).map(r => [r, users.filter(u => u.role === r).length])
    ),
  };

  return (
    <div className="space-y-5">
      {/* Header */}
      <div className="flex items-center justify-between">
        <div>
          <h1 className="page-title" data-testid="page-title">Usuarios del Panel</h1>
          <p className="text-sm text-gray-400 mt-0.5">{counts.active} activos de {counts.total} usuarios</p>
          {!isOwner && (
            <p className="text-[11px] text-gray-400 mt-1">Solo lectura: únicamente un owner puede invitar, editar o eliminar usuarios.</p>
          )}
        </div>
        <div className="flex gap-2">
          <button onClick={loadData} className="btn-outline flex items-center gap-2 text-xs">
            <RefreshCw className="w-3.5 h-3.5" /> Actualizar
          </button>
          {isOwner && (
            <button
              onClick={() => setShowInvite(true)}
              className="btn-primary flex items-center gap-2 text-xs"
            >
              <UserPlus className="w-3.5 h-3.5" /> Invitar usuario
            </button>
          )}
        </div>
      </div>

      {/* Role stats */}
      <div className="grid grid-cols-5 gap-3">
        {Object.entries(ROLE_CONFIG).map(([role, cfg]) => (
          <div key={role} className="bg-white rounded-xl border border-gray-100 p-3 text-center">
            <p className="text-xl font-bold text-gray-900">{counts.byRole[role] ?? 0}</p>
            <span className={`badge-sm mt-1 ${cfg.class}`}>{cfg.label}</span>
            <p className="text-[10px] text-gray-400 mt-1 leading-tight">{cfg.desc}</p>
          </div>
        ))}
      </div>

      {/* Search */}
      <div className="relative max-w-sm">
        <Search className="absolute left-3 top-1/2 -translate-y-1/2 w-4 h-4 text-gray-400 pointer-events-none" />
        <input
          type="search"
          placeholder="Buscar por nombre, email, rol..."
          value={search}
          onChange={e => setSearch(e.target.value)}
          className="w-full pl-9 pr-4 py-2 border border-gray-200 rounded-lg text-sm bg-white focus:outline-none focus:ring-2 focus:ring-(--brand)/30 focus:border-(--brand)"
        />
      </div>

      {/* Users table */}
      {loading ? (
        <div className="bg-white rounded-xl border border-gray-100 overflow-hidden">
          {Array.from({ length: 5 }).map((_, i) => (
            <div key={i} className="px-5 py-4 flex items-center gap-4 border-b border-gray-50">
              <Skeleton className="w-10 h-10 rounded-xl shrink-0" />
              <div className="flex-1 space-y-1.5">
                <Skeleton className="h-4 w-36" />
                <Skeleton className="h-3 w-48" />
              </div>
              <Skeleton className="h-5 w-20 rounded-full" />
            </div>
          ))}
        </div>
      ) : error ? (
        <div className="bg-red-50 border border-red-200 rounded-xl p-6 flex items-center gap-3 text-red-700">
          <AlertTriangle className="w-5 h-5 shrink-0" />
          <p className="text-sm">{error}</p>
        </div>
      ) : (
        <div className="bg-white rounded-xl border border-gray-100 shadow-[0_1px_3px_rgba(0,0,0,0.05)] overflow-hidden">
          {/* Table head */}
          <div className="grid grid-cols-[2fr_2fr_1.5fr_1fr_1.4fr] gap-4 px-5 py-3 bg-gray-50 border-b border-gray-100 text-[11px] font-semibold uppercase tracking-wider text-gray-400">
            <span>Usuario</span>
            <span>Email</span>
            <span>Rol</span>
            <span>Último acceso</span>
            <span />
          </div>

          {filtered.length === 0 ? (
            <div className="py-16 flex flex-col items-center gap-3">
              <Shield className="w-10 h-10 text-gray-200" />
              <p className="text-sm text-gray-400">No se encontraron usuarios</p>
            </div>
          ) : (
            <div className="divide-y divide-gray-50">
              {filtered.map(user => {
                const role = ROLE_CONFIG[user.role] ?? ROLE_CONFIG.analyst;
                const av = avatarColor(user.name);
                const isEditingRole = editTarget === user.id;

                return (
                  <div key={user.id} className="grid grid-cols-[2fr_2fr_1.5fr_1fr_1.4fr] gap-4 px-5 py-3.5 items-center hover:bg-gray-50/50 transition-colors">
                    {/* User */}
                    <div className="flex items-center gap-3 min-w-0">
                      <div className={`w-9 h-9 rounded-xl flex items-center justify-center text-xs font-bold shrink-0 ${av} ${!user.active ? 'opacity-40' : ''}`}>
                        {getInitials(user.name)}
                      </div>
                      <div className="min-w-0">
                        <p className={`text-sm font-semibold truncate ${user.active ? 'text-gray-900' : 'text-gray-400'}`}>{user.name}</p>
                        <p className="text-xs text-gray-400 truncate">Creado {formatDate(user.createdAt)}</p>
                      </div>
                    </div>

                    {/* Email */}
                    <p className="text-sm text-gray-600 truncate">{user.email}</p>

                    {/* Role */}
                    <div>
                      {isEditingRole ? (
                        <div className="flex items-center gap-1.5">
                          <select
                            value={editRole}
                            onChange={e => setEditRole(e.target.value)}
                            className="border border-gray-200 rounded-lg px-2 py-1 text-xs bg-white focus:outline-none focus:ring-2 focus:ring-(--brand)/30"
                          >
                            {Object.entries(ROLE_CONFIG).map(([r, cfg]) => (
                              <option key={r} value={r}>{cfg.label}</option>
                            ))}
                          </select>
                          <button
                            onClick={() => handleRoleChange(user.id)}
                            disabled={!!actionLoading}
                            className="px-2 py-1 bg-(--brand) text-white rounded text-[10px] font-medium disabled:opacity-50"
                          >
                            {actionLoading === `role-${user.id}` ? <Loader2 className="w-3 h-3 animate-spin" /> : 'OK'}
                          </button>
                          <button onClick={() => setEditTarget(null)} className="p-1 text-gray-400 hover:text-gray-600">
                            <X className="w-3 h-3" />
                          </button>
                        </div>
                      ) : (
                        isOwner ? (
                          <button
                            onClick={() => { setEditTarget(user.id); setEditRole(user.role); }}
                            className={`badge-sm cursor-pointer hover:opacity-80 transition-opacity ${role.class}`}
                          >
                            {role.label} <ChevronDown className="w-2.5 h-2.5 ml-0.5 inline" />
                          </button>
                        ) : (
                          <span className={`badge-sm ${role.class}`}>{role.label}</span>
                        )
                      )}
                    </div>

                    {/* Last login */}
                    <div className="flex items-center gap-1.5 text-xs text-gray-500">
                      <Clock className="w-3 h-3 text-gray-300 shrink-0" />
                      {user.lastLogin ? formatRelativeTime(user.lastLogin) : 'Nunca'}
                    </div>

                    {/* Actions */}
                    <div className="flex justify-end items-center gap-1.5">
                      {isOwner && (
                        <button
                          onClick={() => { closePasswordModal(); setPwdTarget(user); }}
                          disabled={!!actionLoading}
                          title={`Cambiar contraseña de ${user.name}`}
                          aria-label={`Cambiar contraseña de ${user.name}`}
                          className="flex items-center justify-center p-1.5 rounded-lg border border-gray-200 text-gray-500 hover:bg-(--brand)/5 hover:text-(--brand) hover:border-(--brand)/30 transition-colors disabled:opacity-50"
                        >
                          <KeyRound className="w-3.5 h-3.5" />
                        </button>
                      )}
                      {isOwner && (
                        <button
                          onClick={() => handleToggleActive(user)}
                          disabled={!!actionLoading}
                          title={user.active ? 'Desactivar acceso' : 'Activar acceso'}
                          className={`flex items-center gap-1.5 px-2.5 py-1.5 rounded-lg text-xs font-medium border transition-colors disabled:opacity-50 ${
                            user.active
                              ? 'border-gray-200 text-gray-500 hover:bg-red-50 hover:text-red-600 hover:border-red-200'
                              : 'border-emerald-200 text-emerald-700 hover:bg-emerald-50'
                          }`}
                        >
                          {actionLoading === `toggle-${user.id}` ? (
                            <Loader2 className="w-3.5 h-3.5 animate-spin" />
                          ) : user.active ? (
                            <><Lock className="w-3.5 h-3.5" /> Desactivar</>
                          ) : (
                            <><Unlock className="w-3.5 h-3.5" /> Activar</>
                          )}
                        </button>
                      )}
                      {isOwner && user.id !== currentUser?.id && (
                        <button
                          onClick={() => setDeleteTarget(user)}
                          disabled={!!actionLoading}
                          title={`Eliminar a ${user.name}`}
                          aria-label={`Eliminar a ${user.name}`}
                          className="flex items-center justify-center p-1.5 rounded-lg border border-gray-200 text-gray-500 hover:bg-red-50 hover:text-red-600 hover:border-red-200 transition-colors disabled:opacity-50"
                        >
                          <Trash2 className="w-3.5 h-3.5" />
                        </button>
                      )}
                    </div>
                  </div>
                );
              })}
            </div>
          )}
        </div>
      )}

      {/* Password change modal */}
      {pwdTarget && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center bg-gray-900/40 backdrop-blur-[2px] p-4"
          onClick={() => { if (!pwdLoading) closePasswordModal(); }}
        >
          <div
            role="dialog"
            aria-modal="true"
            aria-label={`Cambiar contraseña de ${pwdTarget.name}`}
            className="bg-white rounded-xl border border-gray-100 shadow-xl w-full max-w-md p-5"
            onClick={e => e.stopPropagation()}
          >
            <div className="flex items-start justify-between mb-4">
              <div className="flex items-center gap-3 min-w-0">
                <div className={`w-9 h-9 rounded-xl flex items-center justify-center text-xs font-bold shrink-0 ${avatarColor(pwdTarget.name)}`}>
                  {getInitials(pwdTarget.name)}
                </div>
                <div className="min-w-0">
                  <h2 className="text-sm font-semibold text-gray-900 truncate">Cambiar contraseña</h2>
                  <p className="text-xs text-gray-400 truncate">{pwdTarget.name} · {pwdTarget.email}</p>
                </div>
              </div>
              <button
                onClick={closePasswordModal}
                disabled={pwdLoading}
                className="p-1 rounded text-gray-400 hover:text-gray-600 disabled:opacity-50"
                aria-label="Cerrar"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <div className="space-y-3">
              <div>
                <label className="block text-xs font-medium text-gray-700 mb-1">Nueva contraseña</label>
                <div className="relative">
                  <input
                    type={pwdVisible ? 'text' : 'password'}
                    autoFocus
                    autoComplete="new-password"
                    className="w-full border border-gray-200 rounded-lg pl-3 pr-9 py-2 text-sm focus:outline-none focus:ring-2 focus:ring-(--brand)/30 focus:border-(--brand) bg-white"
                    placeholder={`Mín. ${MIN_PASSWORD_LENGTH} caracteres`}
                    value={pwdValue}
                    onChange={e => setPwdValue(e.target.value)}
                  />
                  <button
                    type="button"
                    onClick={() => setPwdVisible(v => !v)}
                    className="absolute right-2 top-1/2 -translate-y-1/2 p-1 text-gray-400 hover:text-gray-600"
                    aria-label={pwdVisible ? 'Ocultar contraseña' : 'Mostrar contraseña'}
                  >
                    {pwdVisible ? <EyeOff className="w-3.5 h-3.5" /> : <Eye className="w-3.5 h-3.5" />}
                  </button>
                </div>
                {pwdTooShort && (
                  <p className="text-[11px] text-red-600 mt-1">La contraseña debe tener al menos {MIN_PASSWORD_LENGTH} caracteres.</p>
                )}
              </div>

              <div>
                <label className="block text-xs font-medium text-gray-700 mb-1">Confirmar contraseña</label>
                <input
                  type={pwdVisible ? 'text' : 'password'}
                  autoComplete="new-password"
                  className="w-full border border-gray-200 rounded-lg px-3 py-2 text-sm focus:outline-none focus:ring-2 focus:ring-(--brand)/30 focus:border-(--brand) bg-white"
                  placeholder="Repite la contraseña"
                  value={pwdConfirm}
                  onChange={e => setPwdConfirm(e.target.value)}
                  onKeyDown={e => { if (e.key === 'Enter' && pwdValid && !pwdLoading) handlePasswordChange(); }}
                />
                {pwdMismatch && (
                  <p className="text-[11px] text-red-600 mt-1">Las contraseñas no coinciden.</p>
                )}
              </div>

              <p className="text-[11px] text-gray-400 leading-snug">
                El usuario deberá iniciar sesión con esta contraseña. Comunícasela por un canal seguro.
              </p>
            </div>

            <div className="mt-4 flex gap-2">
              <button
                onClick={handlePasswordChange}
                disabled={!pwdValid || pwdLoading}
                className="btn-primary text-xs flex items-center gap-1.5 disabled:opacity-50"
              >
                {pwdLoading ? <Loader2 className="w-3.5 h-3.5 animate-spin" /> : <KeyRound className="w-3.5 h-3.5" />}
                Cambiar contraseña
              </button>
              <button onClick={closePasswordModal} disabled={pwdLoading} className="btn-outline text-xs disabled:opacity-50">
                Cancelar
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Invite user modal */}
      {showInvite && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center bg-gray-900/40 backdrop-blur-[2px] p-4"
          onClick={() => { if (!inviteLoading) closeInviteModal(); }}
        >
          <div
            role="dialog"
            aria-modal="true"
            aria-label="Invitar nuevo usuario al panel"
            className="bg-white rounded-xl border border-gray-100 shadow-xl w-full max-w-md p-5"
            onClick={e => e.stopPropagation()}
          >
            <div className="flex items-start justify-between mb-4">
              <div className="flex items-center gap-3 min-w-0">
                <div className="w-9 h-9 rounded-xl flex items-center justify-center bg-(--brand-pale) text-(--brand) shrink-0">
                  <UserPlus className="w-4.5 h-4.5" />
                </div>
                <div className="min-w-0">
                  <h2 className="text-sm font-semibold text-gray-900">Invitar nuevo usuario</h2>
                  <p className="text-xs text-gray-400">Se le dará acceso al panel administrativo</p>
                </div>
              </div>
              <button
                onClick={closeInviteModal}
                disabled={inviteLoading}
                className="p-1 rounded text-gray-400 hover:text-gray-600 disabled:opacity-50"
                aria-label="Cerrar"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <div className="space-y-3">
              <div>
                <label className="block text-xs font-medium text-gray-700 mb-1">Nombre completo</label>
                <div className="relative">
                  <User className="absolute left-3 top-1/2 -translate-y-1/2 w-3.5 h-3.5 text-gray-300" />
                  <input
                    type="text"
                    autoFocus
                    className="w-full border border-gray-200 rounded-lg pl-9 pr-3 py-2 text-sm focus:outline-none focus:ring-2 focus:ring-(--brand)/30 focus:border-(--brand) bg-white"
                    placeholder="Juan Pérez"
                    value={inviteForm.name}
                    onChange={e => setInviteForm(f => ({ ...f, name: e.target.value }))}
                    onKeyDown={e => { if (e.key === 'Enter' && inviteValid && !inviteLoading) handleInvite(); }}
                  />
                </div>
              </div>

              <div>
                <label className="block text-xs font-medium text-gray-700 mb-1">Email</label>
                <div className="relative">
                  <Mail className="absolute left-3 top-1/2 -translate-y-1/2 w-3.5 h-3.5 text-gray-300" />
                  <input
                    type="email"
                    className="w-full border border-gray-200 rounded-lg pl-9 pr-3 py-2 text-sm focus:outline-none focus:ring-2 focus:ring-(--brand)/30 focus:border-(--brand) bg-white"
                    placeholder="juan@urbont.com"
                    value={inviteForm.email}
                    onChange={e => setInviteForm(f => ({ ...f, email: e.target.value }))}
                    onKeyDown={e => { if (e.key === 'Enter' && inviteValid && !inviteLoading) handleInvite(); }}
                  />
                </div>
                {inviteForm.email.length > 0 && !inviteEmailValid && (
                  <p className="text-[11px] text-red-600 mt-1">Ingresa un email válido.</p>
                )}
              </div>

              <div>
                <label className="block text-xs font-medium text-gray-700 mb-1">Rol</label>
                <select
                  className="w-full border border-gray-200 rounded-lg px-3 py-2 text-sm focus:outline-none focus:ring-2 focus:ring-(--brand)/30 focus:border-(--brand) bg-white"
                  value={inviteForm.role}
                  onChange={e => setInviteForm(f => ({ ...f, role: e.target.value as AdminRole }))}
                >
                  {Object.entries(ROLE_CONFIG).map(([r, cfg]) => (
                    <option key={r} value={r}>{cfg.label}</option>
                  ))}
                </select>
                <p className="text-[11px] text-gray-400 mt-1">{ROLE_CONFIG[inviteForm.role]?.desc}</p>
              </div>

              <div>
                <label className="block text-xs font-medium text-gray-700 mb-1">Contraseña temporal</label>
                <div className="relative">
                  <KeyRound className="absolute left-3 top-1/2 -translate-y-1/2 w-3.5 h-3.5 text-gray-300" />
                  <input
                    type={invitePwdVisible ? 'text' : 'password'}
                    autoComplete="new-password"
                    className="w-full border border-gray-200 rounded-lg pl-9 pr-9 py-2 text-sm focus:outline-none focus:ring-2 focus:ring-(--brand)/30 focus:border-(--brand) bg-white"
                    placeholder={`Mín. ${MIN_PASSWORD_LENGTH} caracteres`}
                    value={inviteForm.password}
                    onChange={e => setInviteForm(f => ({ ...f, password: e.target.value }))}
                    onKeyDown={e => { if (e.key === 'Enter' && inviteValid && !inviteLoading) handleInvite(); }}
                  />
                  <button
                    type="button"
                    onClick={() => setInvitePwdVisible(v => !v)}
                    className="absolute right-2 top-1/2 -translate-y-1/2 p-1 text-gray-400 hover:text-gray-600"
                    aria-label={invitePwdVisible ? 'Ocultar contraseña' : 'Mostrar contraseña'}
                  >
                    {invitePwdVisible ? <EyeOff className="w-3.5 h-3.5" /> : <Eye className="w-3.5 h-3.5" />}
                  </button>
                </div>
                {inviteForm.password.length > 0 && inviteForm.password.length < MIN_PASSWORD_LENGTH && (
                  <p className="text-[11px] text-red-600 mt-1">La contraseña debe tener al menos {MIN_PASSWORD_LENGTH} caracteres.</p>
                )}
              </div>

              <p className="text-[11px] text-gray-400 leading-snug">
                Comunica esta contraseña al usuario por un canal seguro; podrá cambiarla luego de iniciar sesión.
              </p>
            </div>

            <div className="mt-4 flex gap-2">
              <button
                onClick={handleInvite}
                disabled={!inviteValid || inviteLoading}
                className="btn-primary text-xs flex items-center gap-1.5 disabled:opacity-50"
              >
                {inviteLoading ? <Loader2 className="w-3.5 h-3.5 animate-spin" /> : <Mail className="w-3.5 h-3.5" />}
                Enviar invitación
              </button>
              <button onClick={closeInviteModal} disabled={inviteLoading} className="btn-outline text-xs disabled:opacity-50">
                Cancelar
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Delete user confirmation modal */}
      {deleteTarget && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center bg-gray-900/40 backdrop-blur-[2px] p-4"
          onClick={() => { if (!deleteLoading) setDeleteTarget(null); }}
        >
          <div
            role="dialog"
            aria-modal="true"
            aria-label={`Eliminar a ${deleteTarget.name}`}
            className="bg-white rounded-xl border border-gray-100 shadow-xl w-full max-w-sm p-5"
            onClick={e => e.stopPropagation()}
          >
            <div className="flex items-start gap-3 mb-4">
              <div className="w-9 h-9 rounded-xl flex items-center justify-center bg-red-50 text-red-600 shrink-0">
                <AlertTriangle className="w-4.5 h-4.5" />
              </div>
              <div className="min-w-0">
                <h2 className="text-sm font-semibold text-gray-900">Eliminar usuario</h2>
                <p className="text-xs text-gray-400 mt-0.5">Esta acción no se puede deshacer.</p>
              </div>
            </div>

            <p className="text-sm text-gray-600 leading-snug">
              Vas a eliminar a <span className="font-semibold text-gray-900">{deleteTarget.name}</span> ({deleteTarget.email}) del panel.
              Perderá acceso de inmediato.
            </p>

            <div className="mt-4 flex gap-2">
              <button
                onClick={handleDelete}
                disabled={deleteLoading}
                className="flex-1 px-3 py-2 bg-red-600 hover:bg-red-700 text-white rounded-lg text-xs font-medium disabled:opacity-50 flex items-center justify-center gap-1.5 transition-colors"
              >
                {deleteLoading ? <Loader2 className="w-3.5 h-3.5 animate-spin" /> : <Trash2 className="w-3.5 h-3.5" />}
                Sí, eliminar
              </button>
              <button
                onClick={() => setDeleteTarget(null)}
                disabled={deleteLoading}
                className="flex-1 btn-outline text-xs disabled:opacity-50"
              >
                Cancelar
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}

type Pestana = 'usuarios' | 'permisos';

/**
 * Admin Users: la lista de usuarios y, en otra pestaña, los permisos de cada rol. Las dos quedan
 * montadas una vez abiertas, para no perder los cambios sin guardar de los permisos al volver a
 * Usuarios.
 */
export default function AdminUsers() {
  const [pestana, setPestana] = useState<Pestana>('usuarios');
  const [permisosAbierta, setPermisosAbierta] = useState(false);
  const elegir = (p: Pestana) => { setPestana(p); if (p === 'permisos') setPermisosAbierta(true); };

  const TABS: { id: Pestana; label: string }[] = [
    { id: 'usuarios', label: 'Usuarios' },
    { id: 'permisos', label: 'Permisos por rol' },
  ];

  return (
    <div className="space-y-5">
      <div role="tablist" aria-label="Admin Users" className="flex gap-1 border-b border-gray-200">
        {TABS.map((t) => (
          <button
            key={t.id}
            role="tab"
            aria-selected={pestana === t.id}
            onClick={() => elegir(t.id)}
            data-testid={`tab-${t.id}`}
            className={`px-4 py-2 text-sm font-medium -mb-px border-b-2 transition-colors ${
              pestana === t.id ? 'border-(--brand) text-gray-900' : 'border-transparent text-gray-400 hover:text-gray-700'
            }`}
          >
            {t.label}
          </button>
        ))}
      </div>
      <div hidden={pestana !== 'usuarios'}><UsuariosDelPanel /></div>
      {permisosAbierta && <div hidden={pestana !== 'permisos'}><PermisosPorRol /></div>}
    </div>
  );
}
