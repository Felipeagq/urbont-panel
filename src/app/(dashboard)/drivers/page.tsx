'use client';

import { useState, useEffect, useCallback } from 'react';
import { tienePermisosDeOwner } from '@/lib/roles';
import { adminFetch } from '@/lib/api';
import SetPasswordButton from '@/components/SetPasswordButton';
import { formatDate, actionTookEffect, idDePersona, coincideIdDePersona } from '@/lib/utils';
import {
  Search, Car, Star, Shield, CheckCircle2,
  Phone, ChevronDown, ChevronUp, RefreshCw, UserX, AlertTriangle, Hash, ExternalLink, Loader2, CreditCard, Clock
} from 'lucide-react';
import { toast } from 'sonner';
import { Skeleton } from '@/components/ui/skeleton';
import DriverDrawer from '@/components/DriverDrawer';
import { useAuth } from '@/contexts/AuthContext';
import { useBulkSelection, SelectCheckbox, BulkDeleteBar } from '@/components/BulkSelection';
import DeleteAccountsDialog from '@/components/DeleteAccountsDialog';
import DeletedAccountsDrawer from '@/components/DeletedAccountsDrawer';

interface DriverDocument {
  id: string;
  docKey: string;
  state: 'aprobado' | 'pendiente' | 'rechazado';
  rawStatus: string;
  fileName: string;
  url: string;
  uploadedAt: string;
  updatedAt: string;
  required: boolean;
}

interface Driver {
  id: string;
  /** `urb.paulo.estrada.1`; null mientras no tenga nombre y apellido. */
  publicId?: string | null;
  name: string;
  phone: string;
  email: string;
  status: 'active' | 'suspended' | 'inactive' | 'pending';
  rating: number;
  ridesCompleted: number;
  ridesCancelled: number;
  ridesAssigned: number;
  lastRideAt?: string;
  lastRide?: string;
  earnings: number;
  earningsGross: number;
  earningsNet: number;
  vehicle: string;
  vehicleMake: string;
  vehicleModel: string;
  vehicleYear: string;
  plate: string;
  vehicleColor: string;
  vehiclePhotoUrl: string;
  hasVehicle: boolean;
  createdAt: string;
  suspensionReason?: string;

  /** Online de verdad, que es otra cosa que estar habilitado para trabajar. */
  presence?: 'online' | 'offline';
  /** La bandera que levanta el cron al caducar un documento. */
  needsReview?: boolean;
  documentsExpired?: number;
  documentsExpiringSoon?: number;
  /** Sin fecha. No es una incidencia: la caducidad es opcional por diseño. */
  documentsWithoutExpiry?: number;
  documentsNextExpiry?: string | null;

  // Estado de documentos: el campo que debe usarse en la UI
  documentsState: 'aprobado' | 'pendiente' | 'rechazado' | 'sin_documentos';
  documentsApproved: number;
  documentsPending: number;
  documentsRejected: number;
  documentsTotal: number;
  rejectionReason?: string;

  // Banderas de inconsistencia para auditar
  verificationMismatch: boolean;
  /** Estado de su cuenta de Stripe: sin ella, un viaje suyo no le transfiere nada. */
  stripeConnectStatus?: string;
  stripeAccountId?: string | null;
  canReceivePayouts?: boolean;
  approvedWithoutVehicle: boolean;
  roleMismatch: boolean;

  // Documentos individuales, ya ordenados por tipo
  documents: DriverDocument[];

  // Viajes del conductor
  rides?: DriverTrip[];

  // Fuentes conflictivas (conservadas para auditoría, NO para mostrar como verdad)
  verificationStatus?: string;
  backgroundCheckStatus?: string;
}

interface DriverTrip {
  id: string;
  date?: string;
  status: string;
  passenger?: string;
  passengerName?: string;
  origin: string;
  destination: string;
  fare: number;
  totalPrice?: number;
  tipAmount?: number;
  distanceMiles?: number;
  durationMinutes?: number;
  vehicleType?: string;
  paymentMethod?: string;
  paymentStatus?: string;
  rating?: number;
  cancelReason?: string;
  completedAt?: string;
  cancelledAt?: string;
  createdAt?: string;
}

const STATUS_CONFIG = {
  active:    { label: 'Activo',    class: 'bg-emerald-50 text-emerald-700 border-emerald-200' },
  suspended: { label: 'Suspendido', class: 'bg-red-50 text-red-700 border-red-200' },
  inactive:  { label: 'Inactivo',  class: 'bg-gray-50 text-gray-600 border-gray-200' },
  pending:   { label: 'Pendiente', class: 'bg-amber-50 text-amber-700 border-amber-200' },
};

function getInitials(name: string) {
  return name.split(' ').map(n => n[0]).join('').substring(0, 2).toUpperCase();
}

const AVATAR_PALETTE = [
  'bg-blue-100 text-blue-700', 'bg-violet-100 text-violet-700', 'bg-emerald-100 text-emerald-700',
  'bg-amber-100 text-amber-700', 'bg-rose-100 text-rose-700', 'bg-cyan-100 text-cyan-700',
];
function avatarColor(name: string) {
  let h = 0;
  for (const c of name) h = c.charCodeAt(0) + ((h << 5) - h);
  return AVATAR_PALETTE[Math.abs(h) % AVATAR_PALETTE.length];
}

export default function Drivers() {
  const [drivers, setDrivers] = useState<Driver[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [search, setSearch] = useState('');
  const [statusFilter, setStatusFilter] = useState<'all' | Driver['status']>('all');
  // Las cuentas eliminadas, con la opción de reactivar las de borrado lógico.
  const [verEliminadas, setVerEliminadas] = useState(false);
  const [expanded, setExpanded] = useState<string | null>(null);
  const [actionLoading, setActionLoading] = useState<string | null>(null);
  const [suspendReason, setSuspendReason] = useState('');
  const [suspendTarget, setSuspendTarget] = useState<string | null>(null);
  const [selectedDriver, setSelectedDriver] = useState<Driver | null>(null);
  const [borrandoLote, setBorrandoLote] = useState(false);
  // Borrar es sólo del owner, así que la selección también.
  const puedeBorrar = tienePermisosDeOwner(useAuth().user?.role);

  // Devuelve la lista recién cargada para que quien la llame (p. ej. doAction)
  // pueda comprobar si una acción realmente tuvo efecto, sin depender del
  // timing de setState.
  const loadData = useCallback((): Promise<Driver[]> => {
    setLoading(true);
    return adminFetch('/drivers')
      .then(data => {
        const list: Driver[] = data.drivers ?? [];
        setDrivers(list);
        return list;
      })
      .catch(e => {
        setError(e.message);
        return [] as Driver[];
      })
      .finally(() => setLoading(false));
  }, []);

  useEffect(() => { loadData(); }, [loadData]);

  // Mantiene el drawer sincronizado con la lista recargada: si el conductor
  // seleccionado cambió de estado (o fue eliminado) en un refresh disparado
  // desde el drawer mismo, el prop `driver` debe reflejarlo de inmediato.
  useEffect(() => {
    setSelectedDriver(prev => {
      if (!prev) return prev;
      return drivers.find(d => d.id === prev.id) ?? prev;
    });
  }, [drivers]);

  // Suspender/reactivar responde success:true incluso si el UPDATE no tocó
  // ninguna fila (id inexistente o rol distinto de chauffeur/driver). Por
  // eso no confiamos en la respuesta: recargamos y comprobamos que el
  // estado realmente cambió antes de avisar éxito.
  const EXPECTED_STATUS: Record<string, Driver['status']> = {
    suspend: 'suspended',
    reactivate: 'active',
  };

  /**
   * `verification_status` sólo se recalculaba al subir o revisar un documento,
   * así que un conductor con todo aprobado por otra vía se quedaba con el
   * estado viejo y el aviso de «no coincide» no tenía forma de resolverse.
   */
  const recalcularVerificacion = async (id: string) => {
    setActionLoading(`${id}-recalculate`);
    try {
      const r = await adminFetch(`/drivers/${id}/recalculate-verification`, { method: 'POST' });
      await loadData();
      if (r.changed) {
        toast.success(`Verificación actualizada: ${r.previousStatus ?? '—'} → ${r.status}`);
      } else if (r.missingDocs?.length) {
        toast.warning(`Sigue en ${r.status}: faltan ${r.missingDocs.length} documentos (${r.missingDocs.slice(0, 3).join(', ')}…)`);
      } else {
        toast.info(`Sin cambios: sigue en ${r.status}${r.reason ? ` · ${r.reason}` : ''}`);
      }
    } catch (err: any) {
      toast.error(err.message || 'No se pudo recalcular la verificación');
    } finally {
      setActionLoading(null);
    }
  };

  /**
   * `stripe_connect_status` se escribe al iniciar el alta y se queda en
   * 'pending' aunque el chofer la termine, así que el panel lo pregunta.
   */
  const verificarStripe = async (id: string) => {
    setActionLoading(`${id}-stripe`);
    try {
      const r = await adminFetch(`/drivers/${id}/stripe-status`, { method: 'POST' });
      await loadData();
      if (r.canReceivePayouts) toast.success('Cuenta de Stripe lista: puede recibir pagos');
      else toast.warning(r.reason || 'La cuenta de Stripe no está lista');
    } catch (err: any) {
      toast.error(err.message || 'No se pudo consultar Stripe');
    } finally {
      setActionLoading(null);
    }
  };

  const doAction = async (id: string, action: string, body?: object) => {
    setActionLoading(`${id}-${action}`);
    try {
      await adminFetch(`/drivers/${id}/${action}`, {
        method: 'POST',
        body: body ? JSON.stringify(body) : undefined,
      });
      setSuspendTarget(null);
      setSuspendReason('');

      const freshList = await loadData();
      const expected = EXPECTED_STATUS[action];
      if (expected) {
        const { found, changed } = actionTookEffect(freshList, id, 'status', expected);
        if (!found) {
          toast.warning('El servidor respondió éxito, pero ese conductor ya no aparece en la lista. Verifica el ID.');
        } else if (!changed) {
          toast.warning('El servidor respondió éxito, pero el estado no cambió. Puede que el ID no exista o el rol no coincida.');
        } else {
          toast.success(action === 'suspend' ? 'Conductor suspendido' : 'Conductor reactivado');
        }
      } else {
        toast.success('Conductor verificado');
      }
    } catch (err: any) {
      toast.error(err.message || 'Error al realizar la acción');
    } finally {
      setActionLoading(null);
    }
  };

  const filtered = drivers.filter(d => {
    const q = search.toLowerCase();
    // El Driver ID se busca por el nuevo (`urb.paulo.estrada.1`, entero o en
    // trozos) y por el de siempre —«URB-B50D-4430», suelto o con el UUID—, que
    // sigue valiendo: está en capturas y tickets viejos.
    const matchId = coincideIdDePersona(search, d);
    const matchSearch = matchId || d.name.toLowerCase().includes(q) || d.email.toLowerCase().includes(q) || d.phone.includes(q) || d.plate?.toLowerCase().includes(q);
    const matchStatus = statusFilter === 'all' || d.status === statusFilter;
    return matchSearch && matchStatus;
  });

  const seleccion = useBulkSelection(filtered.map(d => d.id), `${statusFilter}|${search}`);

  const counts = {
    all: drivers.length,
    active: drivers.filter(d => d.status === 'active').length,
    suspended: drivers.filter(d => d.status === 'suspended').length,
    inactive: drivers.filter(d => d.status === 'inactive').length,
    pending: drivers.filter(d => d.status === 'pending').length,
  };

  return (
    <>
    <div className="space-y-5">
      {/* Header */}
      <div className="flex items-center justify-between">
        <div>
          <h1 className="page-title" data-testid="page-title">Conductores</h1>
          <p className="text-sm text-gray-400 mt-0.5">{drivers.length} conductores registrados</p>
        </div>
        <button onClick={loadData} className="btn-outline flex items-center gap-2 text-xs">
          <RefreshCw className="w-3.5 h-3.5" /> Actualizar
        </button>
      </div>

      {/* Status filter pills */}
      <div className="flex gap-2 flex-wrap">
        {(['all', 'active', 'suspended', 'inactive', 'pending'] as const).map(s => (
          <button
            key={s}
            onClick={() => setStatusFilter(s)}
            className={`px-3 py-1.5 rounded-full text-xs font-medium border transition-all ${
              statusFilter === s
                ? 'border-(--brand) text-(--brand) bg-(--brand-pale)'
                : 'border-gray-200 text-gray-500 bg-white hover:border-gray-300'
            }`}
          >
            {s === 'all' ? 'Todos' : STATUS_CONFIG[s].label}
            <span className={`ml-1.5 font-bold ${statusFilter === s ? 'text-(--brand)' : 'text-gray-400'}`}>
              {counts[s]}
            </span>
          </button>
        ))}
        <button
          onClick={() => setVerEliminadas(true)}
          className="px-3 py-1.5 rounded-full text-xs font-medium border border-dashed border-gray-300 text-gray-500 bg-white hover:border-gray-400"
        >
          Eliminadas
        </button>
      </div>

      {/* Search */}
      <div className="relative max-w-sm">
        <Search className="absolute left-3 top-1/2 -translate-y-1/2 w-4 h-4 text-gray-400 pointer-events-none" />
        <input
          type="search"
          placeholder="Buscar por nombre, email, placa o Driver ID..."
          value={search}
          onChange={e => setSearch(e.target.value)}
          data-testid="input-search-drivers"
          className="w-full pl-9 pr-4 py-2 border border-gray-200 rounded-lg text-sm bg-white focus:outline-none focus:ring-2 focus:ring-(--brand)/30 focus:border-(--brand) transition-all"
        />
      </div>

      {/* Table */}
      {puedeBorrar && (
        <BulkDeleteBar count={seleccion.selected.length} onDelete={() => setBorrandoLote(true)} onClear={seleccion.clear} />
      )}

      {loading ? (
        <div className="bg-white rounded-xl border border-gray-100 overflow-hidden">
          {Array.from({ length: 6 }).map((_, i) => (
            <div key={i} className="px-6 py-4 flex items-center gap-4 border-b border-gray-50">
              <Skeleton className="w-9 h-9 rounded-full shrink-0" />
              <div className="flex-1 space-y-1.5">
                <Skeleton className="h-4 w-40" />
                <Skeleton className="h-3 w-28" />
              </div>
              <Skeleton className="h-5 w-16 rounded-full" />
            </div>
          ))}
        </div>
      ) : error ? (
        <div className="bg-red-50 border border-red-200 rounded-xl p-6 flex items-center gap-3 text-red-700">
          <AlertTriangle className="w-5 h-5 shrink-0" />
          <p className="text-sm">{error}</p>
        </div>
      ) : (
        <>
        <div className="bg-white rounded-xl border border-gray-100 shadow-[0_1px_3px_rgba(0,0,0,0.05)] overflow-hidden">
          {/* Table head */}
          <div className="grid grid-cols-[2fr_1.5fr_1fr_1fr_80px] gap-4 px-5 py-3 bg-gray-50 border-b border-gray-100 text-[11px] font-semibold uppercase tracking-wider text-gray-400">
            <span className="flex items-center gap-3">
              {puedeBorrar && (
                <SelectCheckbox checked={seleccion.all} indeterminate={seleccion.some} onChange={seleccion.toggleAll} label="Seleccionar todos" />
              )}
              Conductor
            </span>
            <span>Vehículo</span>
            <span>Estadísticas</span>
            <span>Estado</span>
            <span />
          </div>

          {filtered.length === 0 ? (
            <div className="py-16 flex flex-col items-center gap-3">
              <Car className="w-10 h-10 text-gray-200" />
              <p className="text-sm text-gray-400">No se encontraron conductores</p>
            </div>
          ) : (
            <div className="divide-y divide-gray-50">
              {filtered.map(driver => {
                const isOpen = expanded === driver.id;
                const st = STATUS_CONFIG[driver.status] ?? STATUS_CONFIG.inactive;
                const av = avatarColor(driver.name);

                return (
                  <div key={driver.id}>
                    <div
                      className="grid grid-cols-[2fr_1.5fr_1fr_1fr_80px] gap-4 px-5 py-3.5 items-center hover:bg-gray-50/70 transition-colors cursor-pointer"
                      onClick={() => setExpanded(isOpen ? null : driver.id)}
                      data-testid={`row-driver-${driver.id}`}
                    >
                      {/* Driver info */}
                      <div className="flex items-center gap-3 min-w-0">
                        {puedeBorrar && (
                          <SelectCheckbox checked={seleccion.isSelected(driver.id)} onChange={() => seleccion.toggle(driver.id)} label={`Seleccionar a ${driver.name}`} />
                        )}
                        <div className={`w-9 h-9 rounded-full flex items-center justify-center text-xs font-bold shrink-0 ${av}`}>
                          {getInitials(driver.name)}
                        </div>
                        <div className="min-w-0">
                          <p className="text-sm font-semibold text-gray-900 truncate">{driver.name}</p>
                          <p className="text-xs text-gray-400 truncate">{driver.email}</p>
                          <p
                            className="text-[11px] font-mono text-gray-400 truncate"
                            title="Driver ID — el mismo que el conductor ve en su cuenta"
                          >
                            {idDePersona(driver.publicId, driver.id)}
                          </p>
                        </div>
                      </div>

                      {/* Vehicle */}
                      <div className="min-w-0">
                        <p className="text-sm text-gray-700 truncate">{driver.vehicle || '—'}</p>
                        <p className="text-xs text-gray-400">{driver.plate || '—'}</p>
                      </div>

                      {/* Stats */}
                      <div>
                        <p className="text-sm font-medium text-gray-900 flex items-center gap-1">
                          <Star className="w-3.5 h-3.5 text-amber-400" />
                          {(driver.rating || 0).toFixed(1)}
                        </p>
                        <p className="text-xs text-gray-400">
                          {driver.ridesCompleted} viajes ·
                          <span className={`ml-1 font-medium ${
                            driver.documentsState === 'aprobado' ? 'text-emerald-600' :
                            driver.documentsState === 'pendiente' ? 'text-amber-600' :
                            driver.documentsState === 'rechazado' ? 'text-red-600' :
                            'text-gray-500'
                          }`}>
                            {driver.documentsState}
                          </span>
                        </p>
                      </div>

                      {/* Status badge */}
                      <div className="space-y-1">
                        <span className={`badge-sm ${st.class}`} title={driver.needsReview ? 'Suspendido por documento caducado' : undefined}>
                          {st.label}
                        </span>
                        {/* El cron suspende al caducar un documento, pero el panel
                            no decía por qué: un "Suspendido" a secas no se puede
                            accionar sin ir a buscar la causa a mano. */}
                        {driver.needsReview && (
                          <span className="badge-sm flex w-fit items-center gap-1 border border-red-200 bg-red-50 text-red-700">
                            <AlertTriangle className="h-3 w-3" /> Documento caducado
                          </span>
                        )}
                        {!driver.needsReview && (driver.documentsExpired ?? 0) > 0 && (
                          <span className="badge-sm flex w-fit items-center gap-1 border border-red-200 bg-red-50 text-red-700">
                            <AlertTriangle className="h-3 w-3" />
                            {driver.documentsExpired} vencido{driver.documentsExpired === 1 ? '' : 's'}
                          </span>
                        )}
                        {!driver.needsReview && (driver.documentsExpired ?? 0) === 0 && (driver.documentsExpiringSoon ?? 0) > 0 && (
                          <span
                            className="badge-sm flex w-fit items-center gap-1 border border-amber-200 bg-amber-50 text-amber-700"
                            title={driver.documentsNextExpiry ? `El próximo vence el ${driver.documentsNextExpiry}` : undefined}
                          >
                            <Clock className="h-3 w-3" />
                            Vence pronto
                          </span>
                        )}
                        {/* Pagos: sin cuenta de Stripe, un viaje suyo no le transfiere nada. */}
                        <span
                          className={`badge-sm flex items-center gap-1 w-fit ${
                            driver.canReceivePayouts
                              ? 'bg-emerald-50 text-emerald-700 border border-emerald-200'
                              : driver.stripeAccountId
                                ? 'bg-amber-50 text-amber-700 border border-amber-200'
                                : 'bg-gray-100 text-gray-500 border border-gray-200'
                          }`}
                          title={
                            driver.canReceivePayouts
                              ? 'Cuenta de Stripe lista: recibe su parte de cada viaje'
                              : driver.stripeAccountId
                                ? 'Empezó el alta de Stripe pero no la terminó: todavía no cobra'
                                : 'No ha iniciado el alta de Stripe: no puede cobrar'
                          }
                        >
                          <CreditCard className="w-3 h-3" />
                          {driver.canReceivePayouts ? 'Stripe listo' : driver.stripeAccountId ? 'Stripe a medias' : 'Sin Stripe'}
                        </span>
                      </div>

                      {/* Expand */}
                      <div className="flex justify-end">
                        {isOpen
                          ? <ChevronUp className="w-4 h-4 text-gray-400" />
                          : <ChevronDown className="w-4 h-4 text-gray-400" />}
                      </div>
                    </div>

                    {/* Expanded panel */}
                    {isOpen && (
                      <div className="px-5 pb-5 pt-1 bg-gray-50/60 border-t border-gray-100">
                        <div className="grid grid-cols-2 sm:grid-cols-4 gap-4 mb-4">
                          <div className="flex items-center gap-2 text-sm text-gray-600">
                            <Phone className="w-3.5 h-3.5 text-gray-400" />
                            {driver.phone || '—'}
                          </div>
                          <div className="flex items-center gap-2 text-sm text-gray-600">
                            <Hash className="w-3.5 h-3.5 text-gray-400" />
                            {driver.plate || '—'} · {driver.vehicleColor || '—'}
                          </div>
                          <div className="flex items-center gap-2 text-sm text-gray-600">
                            <Shield className="w-3.5 h-3.5 text-gray-400" />
                            Documentos: {driver.documentsState || '—'} ({driver.documentsApproved}/{driver.documentsTotal})
                          </div>
                          <div className="flex items-center gap-2 text-sm text-gray-600">
                            <CreditCard className="w-3.5 h-3.5 text-gray-400" />
                            Pagos: {driver.canReceivePayouts
                              ? 'Stripe listo'
                              : driver.stripeAccountId ? 'Stripe a medias' : 'sin Stripe'}
                          </div>
                          <div className="flex items-center gap-2 text-sm text-gray-400 text-xs">
                            Registro: {formatDate(driver.createdAt)}
                          </div>
                        </div>

                        {driver.suspensionReason && (
                          <div className="mb-4 p-3 bg-red-50 border border-red-100 rounded-lg text-sm text-red-700">
                            <span className="font-medium">Motivo de suspensión:</span> {driver.suspensionReason}
                          </div>
                        )}

                        {/* Banderas de inconsistencia */}
                        {driver.verificationMismatch && (
                          <div className="mb-4 p-3 bg-amber-50 border border-amber-200 rounded-lg text-sm text-amber-700 flex items-center gap-3 flex-wrap">
                            <span className="flex-1 min-w-[240px]">
                              <AlertTriangle className="w-4 h-4 inline mr-2" />
                              El estado de documentos no coincide con verificación
                              <span className="block text-xs text-amber-600 mt-0.5 ml-6">
                                Documentos: {driver.documentsState} ({driver.documentsApproved}/{driver.documentsTotal}) · Verificación: {driver.verificationStatus}
                              </span>
                            </span>
                            <button
                              onClick={(e) => { e.stopPropagation(); recalcularVerificacion(driver.id); }}
                              disabled={!!actionLoading}
                              className="flex items-center gap-1.5 px-3 py-1.5 bg-white border border-amber-300 text-amber-800 rounded-lg text-xs font-medium hover:bg-amber-100 transition-colors disabled:opacity-50"
                            >
                              {actionLoading === `${driver.id}-recalculate`
                                ? <Loader2 className="w-3.5 h-3.5 animate-spin" />
                                : <RefreshCw className="w-3.5 h-3.5" />}
                              Recalcular verificación
                            </button>
                          </div>
                        )}
                        {driver.stripeConnectStatus !== 'active' && (
                          <div className="mb-4 p-3 bg-blue-50 border border-blue-200 rounded-lg text-sm text-blue-800 flex items-center gap-3 flex-wrap">
                            <span className="flex-1 min-w-[240px]">
                              <CreditCard className="w-4 h-4 inline mr-2" />
                              {driver.stripeAccountId
                                ? 'Alta de Stripe a medias: todavía no puede recibir pagos'
                                : 'Sin cuenta de Stripe: no puede recibir pagos'}
                              <span className="block text-xs text-blue-600 mt-0.5 ml-6">
                                Lo que cobre el pasajero se queda íntegro en la cuenta de Urbont hasta que complete el alta.
                              </span>
                            </span>
                            <button
                              onClick={(e) => { e.stopPropagation(); verificarStripe(driver.id); }}
                              disabled={!!actionLoading}
                              className="flex items-center gap-1.5 px-3 py-1.5 bg-white border border-blue-300 text-blue-800 rounded-lg text-xs font-medium hover:bg-blue-100 transition-colors disabled:opacity-50"
                            >
                              {actionLoading === `${driver.id}-stripe`
                                ? <Loader2 className="w-3.5 h-3.5 animate-spin" />
                                : <RefreshCw className="w-3.5 h-3.5" />}
                              Verificar en Stripe
                            </button>
                          </div>
                        )}
                        {driver.approvedWithoutVehicle && (
                          <div className="mb-4 p-3 bg-red-50 border border-red-200 rounded-lg text-sm text-red-700">
                            <AlertTriangle className="w-4 h-4 inline mr-2" />
                            Aprobado pero sin vehículo registrado
                          </div>
                        )}
                        {driver.roleMismatch && (
                          <div className="mb-4 p-3 bg-red-50 border border-red-200 rounded-lg text-sm text-red-700">
                            <AlertTriangle className="w-4 h-4 inline mr-2" />
                            Maneja viajes pero no tiene rol de conductor
                          </div>
                        )}
                        {driver.documentsRejected > 0 && driver.documentsState === 'rechazado' && driver.rejectionReason && (
                          <div className="mb-4 p-3 bg-red-50 border border-red-200 rounded-lg text-sm text-red-700">
                            <span className="font-medium">Motivo de rechazo:</span> {driver.rejectionReason}
                          </div>
                        )}

                        {/* Suspend form */}
                        {suspendTarget === driver.id && (
                          <div className="mb-3 flex gap-2">
                            <input
                              type="text"
                              placeholder="Motivo de suspensión (requerido)"
                              value={suspendReason}
                              onChange={e => setSuspendReason(e.target.value)}
                              className="flex-1 input-base text-sm"
                            />
                            <button
                              onClick={() => suspendReason.trim() && doAction(driver.id, 'suspend', { reason: suspendReason.trim() })}
                              disabled={!suspendReason.trim() || !!actionLoading}
                              className="btn-primary text-xs shrink-0 disabled:opacity-50"
                            >
                              Confirmar
                            </button>
                            <button
                              onClick={() => { setSuspendTarget(null); setSuspendReason(''); }}
                              className="btn-outline text-xs shrink-0"
                            >
                              Cancelar
                            </button>
                          </div>
                        )}

                        {/* Actions */}
                        <div className="flex gap-2 flex-wrap">
                          <button
                            onClick={() => setSelectedDriver(driver)}
                            className="flex items-center gap-1.5 px-3 py-1.5 border border-(--brand) text-(--brand) bg-(--brand-pale) hover:bg-(--brand)/10 rounded-lg text-xs font-medium transition-colors"
                          >
                            <ExternalLink className="w-3.5 h-3.5" /> Perfil completo
                          </button>
                          <SetPasswordButton userId={driver.id} userName={driver.name} />
                          {driver.status !== 'suspended' && suspendTarget !== driver.id && (
                            <button
                              onClick={() => setSuspendTarget(driver.id)}
                              className="flex items-center gap-1.5 px-3 py-1.5 border border-red-200 text-red-600 bg-white hover:bg-red-50 rounded-lg text-xs font-medium transition-colors"
                              data-testid={`button-suspend-${driver.id}`}
                            >
                              <UserX className="w-3.5 h-3.5" /> Suspender
                            </button>
                          )}
                          {driver.status === 'suspended' && (
                            <button
                              onClick={() => doAction(driver.id, 'reactivate')}
                              disabled={!!actionLoading}
                              className="flex items-center gap-1.5 px-3 py-1.5 border border-emerald-200 text-emerald-700 bg-white hover:bg-emerald-50 rounded-lg text-xs font-medium transition-colors disabled:opacity-50"
                              data-testid={`button-reactivate-${driver.id}`}
                            >
                              <CheckCircle2 className="w-3.5 h-3.5" /> Reactivar
                            </button>
                          )}
                          {(driver.status === 'pending' || driver.verificationStatus === 'pending') && (
                            <button
                              onClick={() => doAction(driver.id, 'verify')}
                              disabled={!!actionLoading}
                              className="flex items-center gap-1.5 px-3 py-1.5 border border-blue-200 text-blue-700 bg-white hover:bg-blue-50 rounded-lg text-xs font-medium transition-colors disabled:opacity-50"
                              data-testid={`button-verify-${driver.id}`}
                            >
                              <Shield className="w-3.5 h-3.5" /> Verificar
                            </button>
                          )}
                        </div>
                      </div>
                    )}
                  </div>
                );
              })}
            </div>
          )}
        </div>
        </>
      )}
    </div>

    <DriverDrawer
      driver={selectedDriver}
      onClose={() => setSelectedDriver(null)}
      onRefresh={loadData}
    />

    {borrandoLote && (
      <DeleteAccountsDialog
        targets={drivers.filter(d => seleccion.isSelected(d.id)).map(d => ({
          id: d.id, endpoint: `/drivers/${encodeURIComponent(d.id)}`, name: d.name,
        }))}
        onClose={() => setBorrandoLote(false)}
        onDeleted={ids => { seleccion.remove(ids); void loadData(); }}
      />
    )}
      {verEliminadas && (
        <DeletedAccountsDrawer tipo="chauffeur" onClose={() => setVerEliminadas(false)} onReactivated={() => void loadData()} />
      )}
    </>
  );
}
