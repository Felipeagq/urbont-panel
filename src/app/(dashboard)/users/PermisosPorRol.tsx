'use client';

import { useCallback, useEffect, useMemo, useState } from 'react';
import { AlertTriangle, Loader2, Lock, RefreshCw, RotateCcw, Save } from 'lucide-react';
import { toast } from 'sonner';
import { adminFetch } from '@/lib/api';
import { useAuth } from '@/contexts/AuthContext';
import { Skeleton } from '@/components/ui/skeleton';
import { cn } from '@/lib/utils';
import {
  MODOS, agruparModulos, alternar, cuerpoParaGuardar, esPorDefecto, motivoDeBloqueo, restaurarRol, rolesCambiados, tieneAcceso,
  type Matriz, type ModoDeAcceso, type MotivoDeBloqueo, type RespuestaDeAccesos,
} from '@/lib/accesos';

const ROLE_META: Record<string, { label: string; class: string }> = {
  owner:      { label: 'Owner',       class: 'bg-purple-100 text-purple-700 border-purple-200' },
  admin:      { label: 'Admin',       class: 'bg-fuchsia-100 text-fuchsia-700 border-fuchsia-200' },
  developer:  { label: 'Developer',   class: 'bg-blue-100 text-blue-700 border-blue-200' },
  support:    { label: 'Soporte',     class: 'bg-emerald-100 text-emerald-700 border-emerald-200' },
  operations: { label: 'Operaciones', class: 'bg-orange-100 text-orange-700 border-orange-200' },
  analyst:    { label: 'Analista',    class: 'bg-slate-100 text-slate-700 border-slate-200' },
  finance:    { label: 'Finanzas',    class: 'bg-teal-100 text-teal-700 border-teal-200' },
};

const TEXTO_DE_BLOQUEO: Record<MotivoDeBloqueo, string> = {
  owner: 'El owner entra siempre a todo',
  fijo: 'Módulo fijo: solo owner y admin',
  'solo-lectura': 'Solo el owner puede cambiar los permisos',
};

export default function PermisosPorRol() {
  const { refreshAccess } = useAuth();
  const [datos, setDatos] = useState<RespuestaDeAccesos | null>(null);
  const [editada, setEditada] = useState<Matriz>({});
  const [modoEditado, setModoEditado] = useState<ModoDeAcceso>('off');
  const [cargando, setCargando] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [guardando, setGuardando] = useState(false);

  const cargar = useCallback(async () => {
    setCargando(true);
    setError(null);
    try {
      const r = (await adminFetch('/auth/role-access')) as RespuestaDeAccesos;
      setDatos(r);
      setEditada(r.matrix);
      setModoEditado(r.mode);
    } catch (e) {
      setError(e instanceof Error ? e.message : 'No se pudieron cargar los permisos.');
    } finally {
      setCargando(false);
    }
  }, []);

  useEffect(() => { void cargar(); }, [cargar]);

  const cambiados = useMemo(() => (datos ? rolesCambiados(datos.matrix, editada, datos.roles) : []), [datos, editada]);
  const modoCambiado = datos !== null && modoEditado !== datos.mode;
  const sucio = cambiados.length > 0 || modoCambiado;

  // Avisa si se intenta cerrar la pestaña con cambios sin guardar.
  useEffect(() => {
    if (!sucio) return;
    const aviso = (e: BeforeUnloadEvent) => { e.preventDefault(); };
    window.addEventListener('beforeunload', aviso);
    return () => window.removeEventListener('beforeunload', aviso);
  }, [sucio]);

  const guardar = async () => {
    const cuerpo = datos ? cuerpoParaGuardar(datos, editada, modoEditado) : null;
    if (!datos || !cuerpo) return;
    setGuardando(true);
    try {
      const r = await adminFetch('/auth/role-access', { method: 'PUT', body: JSON.stringify(cuerpo) }) as { matrix: Matriz; mode: ModoDeAcceso };
      setDatos({ ...datos, matrix: r.matrix, mode: r.mode });
      setEditada(r.matrix);
      setModoEditado(r.mode);
      toast.success('Permisos guardados');
      await refreshAccess();
    } catch (e) {
      toast.error(e instanceof Error ? e.message : 'No se pudieron guardar los permisos.');
    } finally {
      setGuardando(false);
    }
  };

  if (cargando && !datos) {
    return (
      <div className="bg-white rounded-xl border border-gray-100 p-5 space-y-3">
        {Array.from({ length: 8 }).map((_, i) => <Skeleton key={i} className="h-6 w-full" />)}
      </div>
    );
  }

  if (error || !datos) {
    return (
      <div className="bg-red-50 border border-red-200 rounded-xl p-6 flex items-center gap-3 text-red-700">
        <AlertTriangle className="w-5 h-5 shrink-0" />
        <div className="flex-1">
          <p className="text-sm font-medium">No se pudieron cargar los permisos</p>
          <p className="text-xs mt-0.5">{error ?? 'Respuesta vacía.'} Si el servidor aún no está actualizado, esta pestaña no estará disponible.</p>
        </div>
        <button onClick={cargar} className="btn-outline text-xs flex items-center gap-2"><RefreshCw className="w-3.5 h-3.5" /> Reintentar</button>
      </div>
    );
  }

  const grupos = agruparModulos(datos.modules);

  return (
    <div className="space-y-4" data-testid="permisos-por-rol">
      <div>
        <h2 className="text-base font-semibold text-gray-900">Permisos por rol</h2>
        <p className="text-sm text-gray-400 mt-0.5">
          Marca a qué módulos puede entrar cada rol. Los cambios se aplican en unos minutos a quien ya tenga la sesión abierta.
        </p>
        {!datos.editable && (
          <p className="text-[11px] text-gray-400 mt-1">Solo lectura: únicamente un owner puede cambiar los permisos.</p>
        )}
      </div>

      <fieldset className="bg-white rounded-xl border border-gray-100 p-4" disabled={!datos.editable} data-testid="modo-del-servidor">
        <legend className="px-1 text-xs font-semibold text-gray-700">Aplicación en el servidor</legend>
        <div className="grid gap-2 sm:grid-cols-3">
          {MODOS.map((m) => {
            const activo = modoEditado === m.id;
            return (
              <label
                key={m.id}
                className={cn(
                  'rounded-lg border p-3 text-left transition-colors',
                  datos.editable ? 'cursor-pointer' : 'cursor-not-allowed opacity-70',
                  activo ? 'border-(--brand) bg-(--brand)/5' : 'border-gray-200 hover:border-gray-300',
                )}
              >
                <span className="flex items-center gap-2 text-sm font-medium text-gray-800">
                  <input
                    type="radio"
                    name="modo-de-acceso"
                    value={m.id}
                    checked={activo}
                    onChange={() => setModoEditado(m.id)}
                    data-testid={`modo-${m.id}`}
                    className="accent-(--brand)"
                  />
                  {m.titulo}
                  {datos.mode === m.id && <span className="text-[10px] font-normal text-gray-400">(actual)</span>}
                </span>
                <span className="block text-[11px] text-gray-400 mt-1 leading-snug">{m.detalle}</span>
              </label>
            );
          })}
        </div>
        {modoEditado === 'on' && (
          <p className="mt-3 text-xs text-amber-700 bg-amber-50 border border-amber-200 rounded-lg px-3 py-2">
            Con «Bloquear», un rol al que le quites un módulo recibirá un error 403 en la API. Revisa antes los logs en modo «Probar».
          </p>
        )}
      </fieldset>

      <div className="bg-white rounded-xl border border-gray-100 overflow-x-auto">
        <table className="w-full text-sm">
          <thead>
            <tr className="border-b border-gray-100">
              <th scope="col" className="text-left font-medium text-gray-500 text-xs px-4 py-3 min-w-[220px]">Módulo</th>
              {datos.roles.map((rol) => {
                const meta = ROLE_META[rol] ?? { label: rol, class: 'bg-gray-100 text-gray-700 border-gray-200' };
                const total = (editada[rol] ?? []).length;
                const restaurable = datos.editable && rol !== 'owner' && !esPorDefecto(editada, datos.defaults, rol);
                return (
                  <th key={rol} scope="col" className="px-3 py-3 text-center align-top min-w-[92px]">
                    <span className={cn('badge-sm', meta.class)}>{meta.label}</span>
                    <p className={cn('text-[10px] mt-1 font-normal', total === 0 ? 'text-amber-600' : 'text-gray-400')}>
                      {total === 0 ? 'sin módulos' : `${total} módulos`}
                    </p>
                    {restaurable && (
                      <button
                        onClick={() => setEditada(restaurarRol(editada, datos.defaults, rol))}
                        className="mt-1 inline-flex items-center gap-1 text-[10px] font-normal text-gray-400 hover:text-gray-700"
                        title={`Devolver ${meta.label} a los permisos por defecto`}
                      >
                        <RotateCcw className="w-3 h-3" /> por defecto
                      </button>
                    )}
                  </th>
                );
              })}
            </tr>
          </thead>
          <tbody>
            {grupos.map((grupo) => (
              <GrupoDeFilas key={grupo.id} etiqueta={grupo.label} columnas={datos.roles.length + 1}>
                {grupo.modulos.map((modulo) => (
                  <tr key={modulo.id} className="border-b border-gray-50 last:border-0 hover:bg-gray-50/60">
                    <th scope="row" className="text-left font-normal text-gray-800 px-4 py-2.5">
                      {modulo.label}
                      {modulo.fixed && <Lock className="inline w-3 h-3 ml-1.5 text-gray-300" aria-label="Módulo fijo" />}
                    </th>
                    {datos.roles.map((rol) => {
                      const bloqueo = motivoDeBloqueo(modulo, rol, datos.editable);
                      const marcado = rol === 'owner' ? true : tieneAcceso(editada, rol, modulo.id);
                      const cambio = rol !== 'owner' && marcado !== tieneAcceso(datos.matrix, rol, modulo.id);
                      return (
                        <td key={rol} className={cn('px-3 py-2.5 text-center', cambio && 'bg-amber-50')}>
                          <input
                            type="checkbox"
                            checked={marcado}
                            disabled={bloqueo !== null}
                            onChange={() => setEditada(alternar(editada, datos.modules, rol, modulo.id))}
                            aria-label={`${ROLE_META[rol]?.label ?? rol} · ${modulo.label}`}
                            title={bloqueo ? TEXTO_DE_BLOQUEO[bloqueo] : undefined}
                            data-testid={`acceso-${rol}-${modulo.id}`}
                            className={cn('w-4 h-4 accent-(--brand)', bloqueo ? 'cursor-not-allowed opacity-40' : 'cursor-pointer')}
                          />
                        </td>
                      );
                    })}
                  </tr>
                ))}
              </GrupoDeFilas>
            ))}
          </tbody>
        </table>
      </div>

      {datos.editable && (
        <div className="flex items-center justify-end gap-3 sticky bottom-0 py-2">
          {sucio && (
            <span className="text-xs text-gray-500">
              {[
                cambiados.length === 1 ? '1 rol con cambios' : cambiados.length > 1 ? `${cambiados.length} roles con cambios` : null,
                modoCambiado ? 'modo del servidor' : null,
              ].filter(Boolean).join(' · ')}
            </span>
          )}
          <button onClick={() => { setEditada(datos.matrix); setModoEditado(datos.mode); }} disabled={!sucio || guardando} className="btn-outline text-xs disabled:opacity-40">
            Descartar
          </button>
          <button
            onClick={guardar}
            disabled={!sucio || guardando}
            className="btn-primary text-xs flex items-center gap-2 disabled:opacity-40"
            data-testid="guardar-permisos"
          >
            {guardando ? <Loader2 className="w-3.5 h-3.5 animate-spin" /> : <Save className="w-3.5 h-3.5" />}
            Guardar cambios
          </button>
        </div>
      )}
    </div>
  );
}

function GrupoDeFilas({ etiqueta, columnas, children }: { etiqueta: string; columnas: number; children: React.ReactNode }) {
  return (
    <>
      <tr className="bg-gray-50/80">
        <td colSpan={columnas} className="px-4 py-1.5 text-[10px] font-semibold uppercase tracking-wider text-gray-400">{etiqueta}</td>
      </tr>
      {children}
    </>
  );
}
