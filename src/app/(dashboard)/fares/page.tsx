'use client';

import { useState, useEffect, useCallback } from 'react';
import { adminFetch } from '@/lib/api';
import {
  DollarSign, RefreshCw, Save, AlertTriangle, Loader2, Info, TrendingUp,
  Car, CarFront, Truck, ShieldCheck, Percent, Banknote, Plane, type LucideIcon,
} from 'lucide-react';
import { toast } from 'sonner';
import SurgeCard from './SurgeCard';
import HourlyFares from './HourlyFares';
import ReservationCancelCard from './ReservationCancelCard';
import DriverPenaltyCard from './DriverPenaltyCard';
import BookingProcessingCards, { type BookingFee, type ProcessingFee } from './BookingProcessingCards';
import ChildSeatsCard from './ChildSeatsCard';
import { useAuth } from '@/contexts/AuthContext';
import { tienePermisosDeOwner } from '@/lib/roles';
import type { ConfigDeSillas } from '@/lib/sillas';
import type { ConfigDeReglasDeReserva } from '@/lib/reglasDeReserva';
import ReservationRulesCard from './ReservationRulesCard';
import { Skeleton } from '@/components/ui/skeleton';
import {
  estimarPorDistancia,
  TIER1_MAX_MILES, TIER2_MAX_MILES,
  type FareConfig, type PricingPolicy, type CancelTier, type DriverPenaltyPolicy, type DriverPenaltyLimits,
  OPCIONES_DEL_RECARGO, REGLAS_DEL_RECARGO_POR_DEFECTO, ejemploDelRecargo, type ReglasDelRecargo,
} from '@/lib/fares';

/**
 * Los mismos campos que aplica el motor de cobro (server/config/pricing.ts).
 *
 * Con las tarifas del cliente el precio por milla pasó a tres tramos según la
 * distancia total del viaje, la espera tiene tarifa propia y la reserva sólo la
 * pagan los viajes programados. `includedMiles`, `perMile` y `cancellationFee`
 * salen: el servidor ya no los aplica y los rechaza si llegan.
 */
interface FaresData {
  [key: string]: FareConfig;
}

type FieldMeta = {
  key: keyof FareConfig;
  label: string;
  prefix?: string;
  suffix?: string;
  desc?: string;
};

/** Tarifa por distancia — el viaje normal. */
const DISTANCE_FIELDS: FieldMeta[] = [
  { key: 'minFare',      label: 'Tarifa mínima',                                 prefix: '$', desc: 'Lo mínimo que cuesta cualquier viaje' },
  { key: 'perMileTier1', label: `Por milla · viaje de hasta ${TIER1_MAX_MILES} mi`, prefix: '$', desc: 'Se aplica al viaje completo según su distancia total' },
  { key: 'perMileTier2', label: `Por milla · viaje de ${TIER1_MAX_MILES} a ${TIER2_MAX_MILES} mi`, prefix: '$', desc: 'Se aplica al viaje completo según su distancia total' },
  { key: 'perMileTier3', label: `Por milla · viaje de más de ${TIER2_MAX_MILES} mi`, prefix: '$', desc: 'Nunca cuesta menos que un viaje de 10 mi' },
  { key: 'perMin',       label: 'Por minuto de trayecto',                        prefix: '$', desc: 'Tráfico, sobre el 25 % de la duración' },
];

/** Espera en la recogida. */
const WAIT_FIELDS: FieldMeta[] = [
  { key: 'waitPerMin', label: 'Espera por minuto', prefix: '$', desc: 'Tras los minutos gratis, con tope' },
];

/** Cargos fijos — el recargo por demanda nunca los multiplica. */
const FEE_FIELDS: FieldMeta[] = [
  { key: 'serviceFee', label: 'Reserva', prefix: '$', desc: 'Solo viajes programados; sin recargo' },
];

/**
 * Cómo se reparten los grupos en el ancho de la tarjeta.
 *
 * Antes cada grupo ocupaba su propia fila de cuatro columnas, así que los de un
 * solo campo —espera y cargos fijos— dejaban tres huecos vacíos cada uno. Ahora
 * la distancia, que son cinco campos, llena una fila entera, y los cortos
 * comparten la siguiente. La tarifa por hora tiene su propia pestaña.
 */
const GRUPO_DISTANCIA = { title: 'Tarifa por distancia', fields: DISTANCE_FIELDS };
const GRUPOS_CORTOS: Array<{ title: string; fields: FieldMeta[] }> = [
  { title: 'Espera',          fields: WAIT_FIELDS },
  { title: 'Cargos fijos',    fields: FEE_FIELDS },
];

/**
 * Iconos por clase de vehículo. Van como componentes de lucide, no como emoji:
 * el emoji lo dibuja la fuente del sistema, así que cambia de forma y de color
 * entre macOS, Windows y Android, y no hereda el color del texto.
 */
const CLASS_ICONS: Record<string, LucideIcon> = {
  sedan: Car,       // perfil bajo
  suv:   CarFront,  // frontal, más ancho
  van:   Truck,     // silueta de furgón
};

const ESCENARIOS = [
  { label: 'Corto · 2 mi, 8 min',   miles: 2,  min: 8 },
  { label: 'Medio · 8 mi, 20 min',  miles: 8,  min: 20 },
  { label: 'Largo · 20 mi, 45 min', miles: 20, min: 45 },
];

export default function Fares() {
  const [fares, setFares] = useState<FaresData | null>(null);
  const [original, setOriginal] = useState<FaresData | null>(null);
  const [policy, setPolicy] = useState<PricingPolicy | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [saving, setSaving] = useState(false);
  const [activeClass, setActiveClass] = useState<string | null>(null);
  const [showConfirm, setShowConfirm] = useState(false);
  const [programado, setProgramado] = useState(false);
  /** Qué tarifas se editan: las del viaje por distancia o las de la reserva por hora. */
  const [modo, setModo] = useState<'distancia' | 'hora'>('distancia');
  // Tasa de respaldo del impuesto: la que se usa cuando Stripe Tax no responde
  // o no cubre el país. La tasa real de cada viaje la calcula Stripe.
  const [taxRate, setTaxRate] = useState<number | null>(null);
  const [taxDraft, setTaxDraft] = useState('');
  // La comisión de Urbont: sale de dentro del precio, así que subirla no
  // encarece el viaje, le quita al chofer.
  const [commission, setCommission] = useState<number | null>(null);
  const [commissionDraft, setCommissionDraft] = useState('');
  const [savingCommission, setSavingCommission] = useState(false);
  // Cargos de aeropuerto y puerto. null si el servidor todavía no los expone.
  const [accessFees, setAccessFees] = useState<({ airport: number; port: number } & ReglasDelRecargo) | null>(null);
  const [accessDraft, setAccessDraft] = useState<{ airport: string; port: string } & ReglasDelRecargo>({ airport: '', port: '', ...REGLAS_DEL_RECARGO_POR_DEFECTO });
  const [savingAccess, setSavingAccess] = useState(false);
  // Booking fee y costo de procesamiento. null si el servidor todavía no los expone.
  const [bookingFee, setBookingFee] = useState<BookingFee | null>(null);
  const [processingFee, setProcessingFee] = useState<ProcessingFee | null>(null);
  // Precio de cada silla infantil (reserva y on-demand). null si el servidor todavía no lo expone.
  const [childSeats, setChildSeats] = useState<ConfigDeSillas | null>(null);
  // Anticipación mínima y máxima de una reserva. null si el servidor todavía no la expone.
  const [reservationRules, setReservationRules] = useState<ConfigDeReglasDeReserva | null>(null);
  const { user } = useAuth();
  /** null mientras carga o si el backend todavía no expone el ajuste. */
  const [cashEnabled, setCashEnabled] = useState<boolean | null>(null);
  const [savingCash, setSavingCash] = useState(false);
  const [savingTax, setSavingTax] = useState(false);
  // La comisión del valet: se suma al huésped y se le paga al valet. Mínimo hasta un
  // tope de servicio y un porcentaje por encima.
  const [valetRules, setValetRules] = useState<{ minimumUsd: number; thresholdUsd: number; percent: number } | null>(null);
  const [valetDraft, setValetDraft] = useState({ minimumUsd: '', thresholdUsd: '', percent: '' });
  const [savingValet, setSavingValet] = useState(false);

  // Penalidad del pasajero por cancelar una reserva (editable por owner).
  const [cancelRes, setCancelRes] = useState<{ tiers: CancelTier[]; defaults: CancelTier[]; limits: { minutosMin: number; minutosMax: number } } | null>(null);
  // Penalización al chofer que suelta una reserva (editable por owner).
  const [driverPenalty, setDriverPenalty] = useState<{ policy: DriverPenaltyPolicy; defaults: DriverPenaltyPolicy; limits: DriverPenaltyLimits } | null>(null);

  const loadData = useCallback(() => {
    setLoading(true);
    adminFetch('/settings/cash-payments')
      .then(r => setCashEnabled(r.enabled === true))
      .catch(() => setCashEnabled(null));
    adminFetch('/fares')
      .then(res => {
        const data = res.fares ?? {};
        setFares(data);
        setOriginal(JSON.parse(JSON.stringify(data)));
        setPolicy(res.pricingPolicy ?? null);
        const tasa = typeof res.taxFallbackRatePercent === 'number' ? res.taxFallbackRatePercent : null;
        setTaxRate(tasa);
        setTaxDraft(tasa != null ? String(tasa) : '');
        if (res.valetCommission && typeof res.valetCommission.minimumUsd === 'number') {
          const v = res.valetCommission as { minimumUsd: number; thresholdUsd: number; percent: number };
          setValetRules({ minimumUsd: v.minimumUsd, thresholdUsd: v.thresholdUsd, percent: v.percent });
          setValetDraft({ minimumUsd: String(v.minimumUsd), thresholdUsd: String(v.thresholdUsd), percent: String(v.percent) });
        }
        const rc = res.reservationCancellation;
        setCancelRes(rc && Array.isArray(rc.tiers) && rc.tiers.length > 0
          ? { tiers: rc.tiers, defaults: rc.defaults ?? rc.tiers, limits: rc.limits ?? { minutosMin: 1, minutosMax: 10080 } }
          : null);
        const dp = res.driverPenalty;
        setDriverPenalty(dp && dp.policy && Array.isArray(dp.policy.tiers) && dp.policy.tiers.length > 0
          ? {
              policy: dp.policy,
              defaults: dp.defaults ?? dp.policy,
              limits: dp.limits ?? { minutosMin: 1, minutosMax: 10080, graceMin: 0, graceMax: 60, appealMin: 1, appealMax: 168 },
            }
          : null);
        const comision = typeof res.platformCommissionPercent === 'number' ? res.platformCommissionPercent : null;
        setCommission(comision);
        setCommissionDraft(comision != null ? String(comision) : '');
        const montos = res.pricingPolicy?.accessFees ?? null;
        const acceso = montos ? { ...montos, ...(res.pricingPolicy?.accessFeeRules ?? REGLAS_DEL_RECARGO_POR_DEFECTO) } : null;
        setAccessFees(acceso);
        setAccessDraft(acceso
          ? { airport: String(acceso.airport), port: String(acceso.port), split: acceso.split }
          : { airport: '', port: '', ...REGLAS_DEL_RECARGO_POR_DEFECTO });
        setBookingFee(res.bookingFee && typeof res.bookingFee.usd === 'number' ? res.bookingFee : null);
        setProcessingFee(res.processingFee && typeof res.processingFee.percent === 'number' ? res.processingFee : null);
        setChildSeats(res.childSeats?.prices && res.childSeats?.defaults && typeof res.childSeats.max === 'number' ? res.childSeats : null);
        setReservationRules(res.reservationRules?.rules && res.reservationRules?.defaults && res.reservationRules?.limits ? res.reservationRules : null);
        if (!activeClass && Object.keys(data).length > 0) {
          setActiveClass(Object.keys(data)[0]);
        }
      })
      .catch(e => setError(e.message))
      .finally(() => setLoading(false));
  }, [activeClass]);

  useEffect(() => { loadData(); }, []);

  const handleChange = (vClass: string, field: keyof FareConfig, value: string) => {
    if (!fares) return;
    const num = parseFloat(value);
    setFares(prev => prev ? ({
      ...prev,
      [vClass]: { ...prev[vClass], [field]: isNaN(num) ? 0 : num },
    }) : prev);
  };

  const handleToggleHourly = (vClass: string, enabled: boolean) => {
    setFares(prev => prev ? ({ ...prev, [vClass]: { ...prev[vClass], hourlyEnabled: enabled } }) : prev);
  };

  const hasDirtyField = (vClass: string, field: string) => {
    if (!fares || !original) return false;
    return (fares[vClass] as any)[field] !== (original[vClass] as any)?.[field];
  };

  const isDirtyClass = (vClass: string) => {
    if (!fares || !original) return false;
    const f = fares[vClass];
    const o = original[vClass];
    return JSON.stringify(f) !== JSON.stringify(o);
  };

  /**
   * Guarda cada clase modificada por separado.
   *
   * Una petición por clase deja una entrada de auditoría por clase, que es como
   * conviene leerlo después. El endpoint espera `{ vehicleClass, updates }`.
   */
  const handleSave = async () => {
    if (!fares) return;
    const dirty = Object.keys(fares).filter(isDirtyClass);
    if (dirty.length === 0) return;

    setSaving(true);
    setShowConfirm(false);
    try {
      const descartados = new Set<string>();
      for (const vClass of dirty) {
        const { name: _name, ...updates } = fares[vClass];
        const res = await adminFetch('/fares', {
          method: 'PUT',
          body: JSON.stringify({ vehicleClass: vClass, updates }),
        });
        // El servidor dice qué campos ignoró. Callarlo sería dar por guardado
        // algo que no se aplicó.
        for (const campo of res?.rejected ?? []) descartados.add(campo);
      }

      if (descartados.size > 0) {
        toast.warning(`Guardado, pero el servidor ignoró: ${[...descartados].join(', ')}`);
      } else {
        toast.success(dirty.length === 1
          ? 'Tarifa actualizada — ya se aplica a los viajes nuevos'
          : `${dirty.length} tarifas actualizadas — ya se aplican a los viajes nuevos`);
      }
      setOriginal(JSON.parse(JSON.stringify(fares)));
    } catch (err: any) {
      toast.error(err.message || 'Error al guardar las tarifas');
    } finally {
      setSaving(false);
    }
  };

  const totalDirty = fares && original
    ? Object.keys(fares).filter(v => isDirtyClass(v)).length
    : 0;

  if (loading) {
    return (
      <div className="space-y-5">
        <Skeleton className="h-7 w-48" />
        <div className="flex gap-3">
          {Array.from({ length: 4 }).map((_, i) => <Skeleton key={i} className="h-10 w-28 rounded-full" />)}
        </div>
        <Skeleton className="h-80 rounded-xl" />
      </div>
    );
  }

  if (error || !fares) {
    return (
      <div className="bg-red-50 border border-red-200 rounded-xl p-6 flex items-center gap-3 text-red-700">
        <AlertTriangle className="w-5 h-5 shrink-0" />
        <p className="text-sm">{error ?? 'Error al cargar las tarifas'}</p>
      </div>
    );
  }

  const classes = Object.keys(fares);
  const currentClass = activeClass ?? classes[0];
  const currentFare = fares[currentClass];

  return (
    <div className="space-y-5">
      {/* Header */}
      <div className="flex items-center justify-between">
        <div>
          <h1 className="page-title" data-testid="page-title">Tarifas y Precios</h1>
          <p className="text-sm text-gray-400 mt-0.5">Configuración de precios por clase de vehículo</p>
        </div>
        <div className="flex items-center gap-2">
          <button onClick={loadData} className="btn-outline flex items-center gap-2 text-xs">
            <RefreshCw className="w-3.5 h-3.5" /> Actualizar
          </button>
          {totalDirty > 0 && !showConfirm && (
            <button
              onClick={() => setShowConfirm(true)}
              className="btn-primary flex items-center gap-2 text-xs"
            >
              <Save className="w-3.5 h-3.5" />
              Guardar cambios ({totalDirty} {totalDirty === 1 ? 'clase' : 'clases'})
            </button>
          )}
        </div>
      </div>

      {/* Confirm banner */}
      {showConfirm && (
        <div className="bg-amber-50 border border-amber-300 rounded-xl p-4 flex items-center justify-between gap-4">
          <div className="flex items-start gap-3">
            <AlertTriangle className="w-5 h-5 text-amber-600 shrink-0 mt-0.5" />
            <div>
              <p className="text-sm font-semibold text-amber-800">¿Confirmar cambios de tarifas?</p>
              <p className="text-xs text-amber-700 mt-0.5">Esto afectará inmediatamente todos los nuevos viajes en la plataforma.</p>
            </div>
          </div>
          <div className="flex gap-2 shrink-0">
            <button
              onClick={handleSave}
              disabled={saving}
              className="flex items-center gap-1.5 px-4 py-2 bg-amber-600 text-white rounded-lg text-xs font-medium hover:bg-amber-700 disabled:opacity-50"
            >
              {saving ? <Loader2 className="w-3.5 h-3.5 animate-spin" /> : <Save className="w-3.5 h-3.5" />}
              Confirmar y guardar
            </button>
            <button onClick={() => setShowConfirm(false)} className="btn-outline text-xs">Cancelar</button>
          </div>
        </div>
      )}

      {/* El recargo por demanda va aquí arriba a propósito: la vista previa de
          más abajo dice "sin recargo por demanda", y esa advertencia sólo se
          entiende si el multiplicador vigente se ve antes. */}
      <SurgeCard />

      {/* Distancia o reserva por hora */}
      <div className="flex gap-2 border-b border-gray-100">
        {([['distancia', 'Por distancia'], ['hora', 'Reserva por hora']] as const).map(([id, label]) => (
          <button
            key={id}
            onClick={() => setModo(id)}
            className={`px-3 py-2 text-sm font-medium border-b-2 -mb-px transition-colors ${
              modo === id ? 'border-(--brand) text-(--brand)' : 'border-transparent text-gray-500 hover:text-gray-700'
            }`}
          >
            {label}
          </button>
        ))}
      </div>

      {/* Vehicle class tabs */}
      <div className="flex gap-2 flex-wrap">
        {classes.map(vc => {
          const cfg = fares[vc];
          const dirty = isDirtyClass(vc);
          const Icon = CLASS_ICONS[vc] ?? Car;
          return (
            <button
              key={vc}
              onClick={() => setActiveClass(vc)}
              className={`flex items-center gap-2 px-4 py-2 rounded-xl text-sm font-medium border transition-all ${
                currentClass === vc
                  ? 'border-(--brand) text-(--brand) bg-(--brand-pale) shadow-sm'
                  : 'border-gray-200 text-gray-600 bg-white hover:border-gray-300'
              }`}
            >
              <Icon className="w-4 h-4 shrink-0" strokeWidth={1.75} aria-hidden="true" />
              {cfg.name}
              {dirty && (
                <span className="w-2 h-2 rounded-full bg-amber-500 shrink-0" title="Cambios sin guardar" />
              )}
            </button>
          );
        })}
      </div>

      {/* Current class editor */}
      {currentFare && (
        <div className="bg-white rounded-xl border border-gray-100 shadow-[0_1px_3px_rgba(0,0,0,0.05)] overflow-hidden">
          <div className="px-5 py-4 border-b border-gray-100 flex items-center gap-3">
            {(() => {
              const Icon = CLASS_ICONS[currentClass] ?? Car;
              return (
                <span className="flex items-center justify-center w-10 h-10 rounded-lg bg-(--brand-pale) text-(--brand) shrink-0">
                  <Icon className="w-5 h-5" strokeWidth={1.75} aria-hidden="true" />
                </span>
              );
            })()}
            <div>
              <h2 className="text-sm font-bold text-gray-900">{currentFare.name}</h2>
              <p className="text-xs text-gray-400 uppercase tracking-wider">{currentClass}</p>
            </div>
            {isDirtyClass(currentClass) && (
              <span className="ml-auto text-xs text-amber-700 bg-amber-50 border border-amber-200 rounded-full px-3 py-1">
                Cambios sin guardar
              </span>
            )}
          </div>

          {modo === 'hora' ? (
            <HourlyFares
              fare={currentFare}
              policy={policy}
              isDirty={field => hasDirtyField(currentClass, field)}
              onChange={(field, value) => handleChange(currentClass, field, value)}
              onToggle={enabled => handleToggleHourly(currentClass, enabled)}
            />
          ) : (<>
          <div className="p-5 flex flex-col gap-6">
            {(() => {
              const campo = (fm: FieldMeta) => {
                const val = (currentFare as any)[fm.key];
                if (val === undefined) return null;
                const dirty = hasDirtyField(currentClass, fm.key as string);
                const desc = fm.key === 'waitPerMin' && policy
                  ? `Tras ${policy.wait.freeMinutes} min gratis, con un tope de ${policy.wait.maxBillableMinutes}`
                  : fm.desc;
                return (
                  <div key={fm.key as string}>
                    <label className="block text-xs font-semibold text-gray-500 mb-1">
                      {fm.label}
                      {desc && (
                        <span className="ml-1 text-gray-300" title={desc}>
                          <Info className="w-3 h-3 inline" />
                        </span>
                      )}
                    </label>
                    <div className={`flex items-center border rounded-lg overflow-hidden transition-colors ${dirty ? 'border-amber-400 bg-amber-50/20' : 'border-gray-200'}`}>
                      {fm.prefix && (
                        <span className="px-2.5 text-sm text-gray-400 border-r border-gray-200 bg-gray-50">{fm.prefix}</span>
                      )}
                      <input
                        type="number"
                        step="0.01"
                        min="0"
                        className="flex-1 px-3 py-2 text-sm focus:outline-none bg-transparent text-gray-900 font-medium w-full min-w-0"
                        value={val}
                        onChange={e => handleChange(currentClass, fm.key, e.target.value)}
                      />
                      {fm.suffix && (
                        <span className="px-2.5 text-sm text-gray-400 border-l border-gray-200 bg-gray-50">{fm.suffix}</span>
                      )}
                    </div>
                    {desc && <p className="text-[10px] text-gray-400 mt-1 leading-snug">{desc}</p>}
                  </div>
                );
              };

              return (
                <>
                  <div>
                    <p className="text-[11px] font-semibold uppercase tracking-wider text-gray-400 mb-3">
                      {GRUPO_DISTANCIA.title}
                    </p>
                    <div className="grid grid-cols-2 sm:grid-cols-3 xl:grid-cols-5 gap-4">
                      {GRUPO_DISTANCIA.fields.map(campo)}
                    </div>
                  </div>

                  {/* Los grupos cortos, uno al lado del otro */}
                  <div className="grid gap-6 md:grid-cols-2 xl:grid-cols-4">
                    {GRUPOS_CORTOS.map(group => (
                      <div key={group.title} className={group.fields.length > 1 ? 'xl:col-span-2' : ''}>
                        <p className="text-[11px] font-semibold uppercase tracking-wider text-gray-400 mb-3">
                          {group.title}
                        </p>
                        <div className={`grid gap-4 ${group.fields.length > 1 ? 'grid-cols-2' : 'grid-cols-1'}`}>
                          {group.fields.map(campo)}
                        </div>
                      </div>
                    ))}
                  </div>
                </>
              );
            })()}
          </div>

          {/* Vista previa — misma fórmula que cobra el servidor */}
          <div className="px-5 py-4 bg-gray-50 border-t border-gray-100">
            <div className="flex items-center justify-between gap-3 mb-3 flex-wrap">
              <p className="text-[11px] font-semibold uppercase tracking-wider text-gray-400 flex items-center gap-1.5">
                <TrendingUp className="w-3.5 h-3.5" /> Lo que pagaría el pasajero, sin recargo por demanda
              </p>
              <div role="group" aria-label="Tipo de viaje" className="inline-flex rounded-lg border border-gray-200 bg-white p-0.5 text-xs">
                {[
                  { value: false, label: 'A demanda' },
                  { value: true,  label: 'Programado' },
                ].map(opt => (
                  <button
                    key={opt.label}
                    type="button"
                    aria-pressed={programado === opt.value}
                    onClick={() => setProgramado(opt.value)}
                    className={`px-3 py-1 rounded-md font-medium transition-colors ${
                      programado === opt.value ? 'bg-(--brand) text-white' : 'text-gray-600 hover:text-gray-900'
                    }`}
                  >
                    {opt.label}
                  </button>
                ))}
              </div>
            </div>

            <div className="grid grid-cols-2 sm:grid-cols-3 gap-4 text-center">
              {ESCENARIOS.map(s => (
                <div key={s.label} className="bg-white rounded-lg p-3 border border-gray-100">
                  <p className="text-[10px] text-gray-400 mb-1">{s.label}</p>
                  <p className="text-lg font-bold text-gray-900 tabular-nums">
                    ${estimarPorDistancia(currentFare, s.miles, s.min, programado).toFixed(2)}
                  </p>
                </div>
              ))}
            </div>

            <div className="mt-3 bg-white rounded-lg px-3 py-2 border border-gray-100 text-xs text-gray-600 flex items-center justify-between gap-3 flex-wrap">
              <span>Comprobación del salto de tramo · 25 min</span>
              <span className="tabular-nums">
                10 mi <b className="text-gray-900">${estimarPorDistancia(currentFare, 10, 25, programado).toFixed(2)}</b>
                <span className="text-gray-300 mx-2">·</span>
                11 mi <b className="text-gray-900">${estimarPorDistancia(currentFare, 11, 25, programado).toFixed(2)}</b>
              </span>
            </div>

            <p className="text-[10px] text-gray-400 mt-3">
              Incluye la comisión del 10 %{programado ? ' y la reserva' : ''}. La reserva solo se cobra en viajes
              programados. En horas de alta demanda el recargo multiplica la tarifa mínima, la distancia y el
              tiempo, pero nunca la reserva. Un viaje más largo nunca cuesta menos que uno más corto.
            </p>
          </div>
          </>)}
        </div>
      )}

      {/* Pagos en efectivo — interruptor */}
      <div className="bg-white rounded-xl border border-gray-100 shadow-[0_1px_3px_rgba(0,0,0,0.05)] p-5 space-y-3">
        <div className="flex items-center justify-between gap-4 flex-wrap">
          <div className="min-w-0">
            <div className="flex items-center gap-2">
              <Banknote className="w-4 h-4 text-(--brand)" />
              <h2 className="text-sm font-bold text-gray-900">Pagos en efectivo</h2>
            </div>
            <p className="text-xs text-gray-500 leading-relaxed mt-1 max-w-2xl">
              Al apagarlo, el valet y el conductor ya no pueden despachar viajes en efectivo: la app esconde la
              opción y todo va con tarjeta. Los viajes que ya existen en efectivo no se tocan: se completan y se
              liquidan igual.
            </p>
          </div>
          <button
            onClick={async () => {
              setSavingCash(true);
              try {
                const r = await adminFetch('/settings/cash-payments', {
                  method: 'PUT',
                  body: JSON.stringify({ enabled: !cashEnabled }),
                });
                setCashEnabled(r.enabled);
                toast.success(r.enabled ? 'Pagos en efectivo activados' : 'Pagos en efectivo desactivados');
              } catch (err: any) {
                toast.error(err.message || 'No se pudo guardar el ajuste');
              } finally {
                setSavingCash(false);
              }
            }}
            disabled={savingCash || cashEnabled === null}
            role="switch"
            aria-checked={cashEnabled === true}
            aria-label="Pagos en efectivo"
            className={`relative h-6 w-11 shrink-0 rounded-full transition-colors disabled:opacity-50 ${
              cashEnabled ? 'bg-(--brand)' : 'bg-gray-200'
            }`}
          >
            <span className={`absolute top-0.5 h-5 w-5 rounded-full bg-white shadow transition-all ${
              cashEnabled ? 'left-[22px]' : 'left-0.5'
            }`} />
          </button>
        </div>
        {cashEnabled === false && (
          <p className="text-xs text-amber-700">Los despachos nuevos solo aceptan tarjeta.</p>
        )}
      </div>

      {/* Anticipación mínima y máxima de una reserva — editable por owner. La key la vuelve a montar al recargar. */}
      <ReservationRulesCard
        key={JSON.stringify(reservationRules?.rules ?? null)}
        config={reservationRules}
        puedeEditar={tienePermisosDeOwner(user?.role)}
        onSaved={setReservationRules}
      />

      {/* Cancelación de reservas por el pasajero — editable por owner */}
      {cancelRes && (
        <ReservationCancelCard
          tiers={cancelRes.tiers}
          defaults={cancelRes.defaults}
          limits={cancelRes.limits}
          onSaved={tiers => setCancelRes(prev => prev ? { ...prev, tiers } : prev)}
        />
      )}

      {/* Penalización al chofer que suelta una reserva — editable por owner */}
      {driverPenalty && (
        <DriverPenaltyCard
          policy={driverPenalty.policy}
          defaults={driverPenalty.defaults}
          limits={driverPenalty.limits}
          onSaved={policy => setDriverPenalty(prev => prev ? { ...prev, policy } : prev)}
        />
      )}

      {/* Aeropuerto y puerto — editables */}
      {accessFees && (
        <div className="bg-white rounded-xl border border-gray-100 shadow-[0_1px_3px_rgba(0,0,0,0.05)] p-5 space-y-3">
          <div className="flex items-center gap-2">
            <Plane className="w-4 h-4 text-(--brand)" />
            <h2 className="text-sm font-bold text-gray-900">Aeropuerto y puerto</h2>
          </div>
          <p className="text-xs text-gray-500 leading-relaxed">
            Se suma una vez por viaje cuando la recogida o el destino es un aeropuerto, y aparte si es un puerto.
            Lleva impuesto. Los montos cambian los viajes nuevos; 0 quita el cargo. A quién va el recargo se aplica
            en los pagos al chofer desde que se guarda, y la app lo muestra sin actualizarse.
          </p>
          <div className="grid gap-3 sm:grid-cols-2">
            <fieldset className="space-y-1.5">
              <legend className="text-xs font-semibold text-gray-700 mb-1">¿Para quién es el recargo?</legend>
              {OPCIONES_DEL_RECARGO.map((o) => (
                <label key={o.valor} className="flex items-start gap-2 text-xs text-gray-600 cursor-pointer">
                  <input
                    type="radio"
                    name="reparto-del-recargo"
                    className="mt-0.5"
                    checked={accessDraft.split === o.valor}
                    onChange={() => setAccessDraft(d => ({ ...d, split: o.valor }))}
                  />
                  <span><span className="font-medium text-gray-800">{o.etiqueta}</span><br />{o.detalle}</span>
                </label>
              ))}
            </fieldset>
            <div className="space-y-2">
              <p className="text-[11px] text-gray-500 leading-relaxed">
                Un viaje entre un puerto y un aeropuerto (o al revés) paga los dos recargos.
              </p>
              {(() => {
                const e = ejemploDelRecargo(20, 20, commission ?? 0, accessDraft.split);
                return (
                  <p className="text-[11px] text-gray-500 bg-gray-50 rounded-lg px-3 py-2 leading-relaxed">
                    Ejemplo, con la comisión del {commission ?? 0} % y sin booking fee: viaje de $20 + recargo de $20 = ${e.total.toFixed(2)} →
                    chofer <span className="font-semibold text-gray-700">${e.chofer.toFixed(2)}</span>, Urbont <span className="font-semibold text-gray-700">${e.urbont.toFixed(2)}</span>.
                  </p>
                );
              })()}
            </div>
          </div>
          <div className="flex items-end gap-3 flex-wrap">
            {([['airport', 'Aeropuerto (USD)'], ['port', 'Puerto (USD)']] as const).map(([campo, etiqueta]) => (
              <label key={campo} className="text-xs text-gray-500 space-y-1">
                <span>{etiqueta}</span>
                <input
                  type="number"
                  step="0.5"
                  min="0"
                  max="100"
                  value={accessDraft[campo]}
                  onChange={e => setAccessDraft(d => ({ ...d, [campo]: e.target.value }))}
                  className="block w-32 border border-gray-200 rounded-lg px-3 py-2 text-sm focus:outline-none focus:ring-2 focus:ring-(--brand)/30"
                />
              </label>
            ))}
            <button
              onClick={async () => {
                setSavingAccess(true);
                try {
                  const r = await adminFetch('/fares/access-fees', {
                    method: 'PUT',
                    body: JSON.stringify({
                      airport: Number(accessDraft.airport),
                      port: Number(accessDraft.port),
                      split: accessDraft.split,
                    }),
                  });
                  const guardado = { ...REGLAS_DEL_RECARGO_POR_DEFECTO, ...r.accessFees };
                  setAccessFees(guardado);
                  setAccessDraft({ airport: String(guardado.airport), port: String(guardado.port), split: guardado.split });
                  toast.success(`Guardado: aeropuerto $${guardado.airport}, puerto $${guardado.port}`);
                } catch (err) {
                  toast.error(err instanceof Error ? err.message : 'No se pudieron guardar los cargos');
                } finally {
                  setSavingAccess(false);
                }
              }}
              disabled={
                savingAccess || accessDraft.airport.trim() === '' || accessDraft.port.trim() === '' ||
                (Number(accessDraft.airport) === accessFees.airport && Number(accessDraft.port) === accessFees.port &&
                  accessDraft.split === accessFees.split)
              }
              className="btn-primary flex items-center gap-2 text-xs disabled:opacity-50"
            >
              {savingAccess ? <Loader2 className="w-3.5 h-3.5 animate-spin" /> : <Save className="w-3.5 h-3.5" />}
              Guardar cargos
            </button>
          </div>
        </div>
      )}

      {/* Booking fee y costo de procesamiento — editables. La key los vuelve a montar al recargar. */}
      <BookingProcessingCards
        key={`${bookingFee?.usd}|${processingFee?.percent}|${processingFee?.fixedUsd}`}
        booking={bookingFee}
        processing={processingFee}
        onBooking={setBookingFee}
        onProcessing={setProcessingFee}
      />

      {/* Precio de cada silla infantil — editable. La key la vuelve a montar al recargar. */}
      <ChildSeatsCard
        key={JSON.stringify(childSeats?.prices ?? null)}
        config={childSeats}
        puedeEditar={tienePermisosDeOwner(user?.role)}
        onSaved={setChildSeats}
        comisionPct={commission}
        anticipacionDeReserva={reservationRules?.rules.minAdvanceMinutes ?? 0}
      />

      {/* Comisión de Urbont — editable */}
      <div className="bg-white rounded-xl border border-gray-100 shadow-[0_1px_3px_rgba(0,0,0,0.05)] p-5 space-y-3">
        <div className="flex items-center gap-2">
          <Percent className="w-4 h-4 text-(--brand)" />
          <h2 className="text-sm font-bold text-gray-900">Comisión de Urbont</h2>
        </div>
        <p className="text-xs text-gray-500 leading-relaxed">
          Sale de dentro del precio: el pasajero paga la tarifa de la tabla y de ahí se reparte. Subirla no
          encarece el viaje, le quita al conductor. Se aplica al instante en los viajes nuevos.
        </p>
        <div className="flex items-end gap-3 flex-wrap">
          <label className="text-xs text-gray-500 space-y-1">
            <span>Comisión (%)</span>
            <input
              type="number"
              step="0.5"
              min="0"
              max="30"
              value={commissionDraft}
              onChange={e => setCommissionDraft(e.target.value)}
              className="block w-32 border border-gray-200 rounded-lg px-3 py-2 text-sm focus:outline-none focus:ring-2 focus:ring-(--brand)/30"
            />
          </label>
          <button
            onClick={async () => {
              setSavingCommission(true);
              try {
                const r = await adminFetch('/fares/commission', {
                  method: 'PUT',
                  body: JSON.stringify({ platformCommissionPercent: Number(commissionDraft) }),
                });
                setCommission(r.platformCommissionPercent);
                setCommissionDraft(String(r.platformCommissionPercent));
                toast.success(`Comisión guardada: ${r.platformCommissionPercent}%`);
              } catch (err: any) {
                toast.error(err.message || 'No se pudo guardar la comisión');
              } finally {
                setSavingCommission(false);
              }
            }}
            disabled={savingCommission || commissionDraft.trim() === '' || Number(commissionDraft) === commission}
            className="btn-primary flex items-center gap-2 text-xs disabled:opacity-50"
          >
            {savingCommission ? <Loader2 className="w-3.5 h-3.5 animate-spin" /> : <Save className="w-3.5 h-3.5" />}
            Guardar comisión
          </button>
          {commission != null && (
            <p className="text-xs text-gray-400">
              En un viaje de $22,00: ${(22 * commission / 100).toFixed(2)} para Urbont y
              ${(22 * (1 - commission / 100)).toFixed(2)} para el conductor.
            </p>
          )}
        </div>
      </div>

      {/* Comisión del valet — editable */}
      {valetRules && (() => {
        const min = Number(valetDraft.minimumUsd);
        const tope = Number(valetDraft.thresholdUsd);
        const pct = Number(valetDraft.percent);
        const valido = [min, tope, pct].every(n => Number.isFinite(n)) && valetDraft.minimumUsd.trim() !== ''
          && valetDraft.thresholdUsd.trim() !== '' && valetDraft.percent.trim() !== '';
        const cambiado = valido && (min !== valetRules.minimumUsd || tope !== valetRules.thresholdUsd || pct !== valetRules.percent);
        // La misma cuenta que hace el servidor, para que el ejemplo no engañe.
        const ejemplo = (servicio: number) => (servicio <= tope ? min : Math.round(servicio * pct) / 100);
        const campo = (clave: 'minimumUsd' | 'thresholdUsd' | 'percent', etiqueta: string, step: string) => (
          <label className="text-xs text-gray-500 space-y-1">
            <span>{etiqueta}</span>
            <input
              type="number" step={step} min="0"
              value={valetDraft[clave]}
              onChange={e => setValetDraft({ ...valetDraft, [clave]: e.target.value })}
              className="block w-36 border border-gray-200 rounded-lg px-3 py-2 text-sm focus:outline-none focus:ring-2 focus:ring-(--brand)/30"
            />
          </label>
        );
        return (
          <div className="bg-white rounded-xl border border-gray-100 shadow-[0_1px_3px_rgba(0,0,0,0.05)] p-5 space-y-3">
            <div className="flex items-center gap-2">
              <DollarSign className="w-4 h-4 text-(--brand)" />
              <h2 className="text-sm font-bold text-gray-900">Comisión del valet</h2>
            </div>
            <p className="text-xs text-gray-500 leading-relaxed">
              Se suma al total del huésped en cada viaje que despacha un valet y es lo que se le paga al valet. Hasta el tope
              del servicio rige el mínimo; por encima, el porcentaje. Solo cambia los viajes nuevos: los ya creados conservan su comisión.
            </p>
            <div className="flex items-end gap-3 flex-wrap">
              {campo('minimumUsd', 'Mínimo (USD)', '0.5')}
              {campo('thresholdUsd', 'Rige hasta un servicio de (USD)', '5')}
              {campo('percent', 'Por encima, porcentaje (%)', '0.5')}
              <button
                onClick={async () => {
                  setSavingValet(true);
                  try {
                    const r = await adminFetch('/fares/valet-commission', {
                      method: 'PUT',
                      body: JSON.stringify({ minimumUsd: min, thresholdUsd: tope, percent: pct }),
                    });
                    const v = r.valetCommission as { minimumUsd: number; thresholdUsd: number; percent: number };
                    setValetRules(v);
                    setValetDraft({ minimumUsd: String(v.minimumUsd), thresholdUsd: String(v.thresholdUsd), percent: String(v.percent) });
                    toast.success('Comisión del valet guardada');
                  } catch (err: any) {
                    toast.error(err.message || 'No se pudo guardar la comisión del valet');
                  } finally {
                    setSavingValet(false);
                  }
                }}
                disabled={savingValet || !cambiado}
                className="btn-primary flex items-center gap-2 text-xs disabled:opacity-50"
              >
                {savingValet ? <Loader2 className="w-3.5 h-3.5 animate-spin" /> : <Save className="w-3.5 h-3.5" />}
                Guardar comisión del valet
              </button>
            </div>
            {valido && (
              <p className="text-xs text-gray-400">
                Ejemplos: servicio de $25 → ${ejemplo(25).toFixed(2)}; de ${tope} → ${ejemplo(tope).toFixed(2)};
                de ${(tope * 2).toFixed(0)} → ${ejemplo(tope * 2).toFixed(2)}.
              </p>
            )}
          </div>
        );
      })()}

      {/* Impuesto — tasa de respaldo, editable */}
      <div className="bg-white rounded-xl border border-gray-100 shadow-[0_1px_3px_rgba(0,0,0,0.05)] p-5 space-y-3">
        <div className="flex items-center gap-2">
          <Percent className="w-4 h-4 text-(--brand)" />
          <h2 className="text-sm font-bold text-gray-900">Impuesto de venta</h2>
        </div>
        <p className="text-xs text-gray-500 leading-relaxed">
          La tasa real de cada viaje la calcula Stripe según el condado, y no se configura aquí: es dinero
          del estado. Esta tasa de respaldo sólo se aplica cuando Stripe no responde o no cubre el país,
          y es la que estima el impuesto de los viajes que nunca se cobraron.
        </p>
        <div className="flex items-end gap-3 flex-wrap">
          <label className="text-xs text-gray-500 space-y-1">
            <span>Tasa de respaldo (%)</span>
            <input
              type="number"
              step="0.01"
              min="0"
              max="30"
              value={taxDraft}
              onChange={e => setTaxDraft(e.target.value)}
              className="block w-32 border border-gray-200 rounded-lg px-3 py-2 text-sm focus:outline-none focus:ring-2 focus:ring-(--brand)/30"
            />
          </label>
          <button
            onClick={async () => {
              setSavingTax(true);
              try {
                const r = await adminFetch('/fares/tax', {
                  method: 'PUT',
                  body: JSON.stringify({ fallbackRatePercent: Number(taxDraft) }),
                });
                setTaxRate(r.taxFallbackRatePercent);
                setTaxDraft(String(r.taxFallbackRatePercent));
                toast.success(`Tasa de respaldo guardada: ${r.taxFallbackRatePercent}%`);
              } catch (err: any) {
                toast.error(err.message || 'No se pudo guardar la tasa');
              } finally {
                setSavingTax(false);
              }
            }}
            disabled={savingTax || taxDraft.trim() === '' || Number(taxDraft) === taxRate}
            className="btn-primary flex items-center gap-2 text-xs disabled:opacity-50"
          >
            {savingTax ? <Loader2 className="w-3.5 h-3.5 animate-spin" /> : <Save className="w-3.5 h-3.5" />}
            Guardar tasa
          </button>
          {taxRate != null && (
            <p className="text-xs text-gray-400">
              En un viaje de $22,00 serían ${(22 * taxRate / 100).toFixed(2)} de impuesto.
            </p>
          )}
        </div>
      </div>

      {/* Políticas — publicadas por el backend, se cambian en código */}
      {policy && (
        <div className="bg-white rounded-xl border border-gray-100 shadow-[0_1px_3px_rgba(0,0,0,0.05)] px-5 py-4">
          <p className="text-[11px] font-semibold uppercase tracking-wider text-gray-400 mb-3 flex items-center gap-1.5">
            <ShieldCheck className="w-3.5 h-3.5" /> Políticas de cobro · se cambian en código, no desde esta pantalla
          </p>
          <ul className="grid sm:grid-cols-2 gap-x-6 gap-y-2 text-xs text-gray-600">
            <li>
              <b className="text-gray-800">Espera:</b> {policy.wait.freeMinutes} min gratis; después se cobra la
              espera por minuto de la clase, hasta {policy.wait.maxBillableMinutes} min.
            </li>
            <li>
              <b className="text-gray-800">No-show a demanda:</b> tras {policy.noShow.onDemandAfterMinutes} min
              de espera. Se cobran {policy.noShow.onDemandAfterMinutes - policy.wait.freeMinutes} min de espera
              más el 10 % del viaje.
            </li>
            <li>
              <b className="text-gray-800">No-show en reserva:</b> {policy.noShow.scheduledAfterMinutes} min
              después de la hora reservada. Se cobra el 100 % y el chofer recibe su parte.
            </li>
            <li>
              <b className="text-gray-800">Cancelar a demanda:</b>{' '}
              {policy.onDemandCancellationFee > 0 ? `$${policy.onDemandCancellationFee.toFixed(2)}` : 'gratis'}.
            </li>
            <li>
              <b className="text-gray-800">Cancelar una reserva:</b> se edita en la tarjeta «Cancelación de reservas».
            </li>
            <li>
              <b className="text-gray-800">Recogida lejana:</b> ${policy.longPickupFee.toFixed(2)} si el chofer
              está a {policy.longPickupThresholdMinutes} min o más.
            </li>
            {policy.valetExempt && (
              <li>
                <b className="text-gray-800">Viajes de valet:</b> sin cargos de espera, no-show ni cancelación.
              </li>
            )}
          </ul>
        </div>
      )}
    </div>
  );
}
