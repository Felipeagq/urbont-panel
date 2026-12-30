'use client';

/**
 * Formas de pago: tarjeta y «Pago al finalizar», cada una con su interruptor.
 *
 * Reemplaza al interruptor suelto de «Pagos en efectivo»: ese mismo ajuste
 * (`/settings/cash-payments`) es ahora «Pago al finalizar», porque ya no es solo
 * efectivo del valet y del chofer: el pasajero también puede elegirlo, y el
 * chofer cobra como quiera (efectivo, transferencia o el Tap to Pay de su app).
 */
import { useCallback, useEffect, useState } from 'react';
import { Banknote, CreditCard } from 'lucide-react';
import { toast } from 'sonner';
import { adminFetch } from '@/lib/api';
import {
  AVISO_AL_APAGAR_TARJETA, motivoParaNoApagar, puedeApagar, resumenDeFormasDePago,
  type EstadoDeFormasDePago, type FormaDePago,
} from '@/lib/formasDePago';

const RUTA: Record<FormaDePago, string> = {
  tarjeta: '/settings/card-payments',
  alFinalizar: '/settings/cash-payments',
};

export default function PaymentMethodsCard({ puedeEditar }: { puedeEditar: boolean }) {
  const [estado, setEstado] = useState<EstadoDeFormasDePago>({ tarjeta: null, alFinalizar: null });
  const [guardando, setGuardando] = useState<FormaDePago | null>(null);

  const cargar = useCallback(() => {
    adminFetch('/settings/card-payments')
      .then((r) => setEstado((e) => ({ ...e, tarjeta: r.enabled === true })))
      // Un servidor que aún no conoce el interruptor de tarjeta: cobra con tarjeta.
      .catch(() => setEstado((e) => ({ ...e, tarjeta: true })));
    adminFetch('/settings/cash-payments')
      .then((r) => setEstado((e) => ({ ...e, alFinalizar: r.enabled === true })))
      .catch(() => setEstado((e) => ({ ...e, alFinalizar: null })));
  }, []);
  useEffect(cargar, [cargar]);

  const cambiar = async (cual: FormaDePago) => {
    const actual = estado[cual];
    if (actual === null) return;
    if (actual && !puedeApagar(cual, estado)) {
      toast.error(motivoParaNoApagar(cual, estado) ?? 'No se puede apagar.');
      return;
    }
    if (cual === 'tarjeta' && actual && !window.confirm(AVISO_AL_APAGAR_TARJETA)) return;
    setGuardando(cual);
    try {
      const r = await adminFetch(RUTA[cual], { method: 'PUT', body: JSON.stringify({ enabled: !actual }) });
      setEstado((e) => ({ ...e, [cual]: r.enabled === true }));
      toast.success(cual === 'tarjeta'
        ? (r.enabled ? 'Pagos con tarjeta encendidos' : 'Pagos con tarjeta apagados')
        : (r.enabled ? '«Pago al finalizar» encendido' : '«Pago al finalizar» apagado'));
    } catch (err: unknown) {
      toast.error((err as Error).message || 'No se pudo guardar el ajuste');
      cargar();
    } finally {
      setGuardando(null);
    }
  };

  const fila = (cual: FormaDePago, Icono: typeof CreditCard, titulo: string, texto: string) => {
    const valor = estado[cual];
    const motivo = motivoParaNoApagar(cual, estado);
    return (
      <div className="flex items-start justify-between gap-4 py-3 first:pt-0 last:pb-0">
        <div className="min-w-0">
          <div className="flex items-center gap-2">
            <Icono className="w-4 h-4 text-(--brand)" />
            <h3 className="text-sm font-bold text-gray-900">{titulo}</h3>
          </div>
          <p className="text-xs text-gray-500 leading-relaxed mt-1 max-w-2xl">{texto}</p>
          {motivo && <p className="text-xs text-gray-400 mt-1">{motivo}</p>}
        </div>
        <button
          onClick={() => void cambiar(cual)}
          disabled={!puedeEditar || guardando !== null || valor === null}
          role="switch"
          aria-checked={valor === true}
          aria-label={titulo}
          title={!puedeEditar ? 'Solo owner y operaciones cambian esto.' : motivo ?? undefined}
          className={`relative h-6 w-11 shrink-0 rounded-full transition-colors disabled:opacity-50 ${valor ? 'bg-(--brand)' : 'bg-gray-200'}`}
        >
          <span className={`absolute top-0.5 h-5 w-5 rounded-full bg-white shadow transition-all ${valor ? 'left-[22px]' : 'left-0.5'}`} />
        </button>
      </div>
    );
  };

  const resumen = resumenDeFormasDePago(estado);

  return (
    <div className="bg-white rounded-xl border border-gray-100 shadow-[0_1px_3px_rgba(0,0,0,0.05)] p-5 space-y-3">
      <h2 className="text-sm font-bold text-gray-900">Formas de pago</h2>
      <div className="divide-y divide-gray-100">
        {fila('tarjeta', CreditCard, 'Tarjeta',
          'El pasajero paga en la app al reservar. Apágala si el procesador está fallando: la app ofrece solo «Pago al finalizar» y el servidor rechaza los cobros nuevos con tarjeta. Lo ya cobrado no se toca: se captura, se reembolsa y se liquida igual.')}
        {fila('alFinalizar', Banknote, 'Pago al finalizar',
          'El pasajero no paga en la app: al terminar, el chofer le cobra el total —efectivo, transferencia o el Tap to Pay de su propia app— y marca cómo le pagaron. El chofer le debe a URBONT su parte (comisión + impuesto), que aparece en Pagos → Por cobrar. También es la opción de efectivo del valet y del chofer.')}
      </div>
      {resumen && (
        <p className={`text-xs ${estado.tarjeta === false ? 'text-amber-700' : 'text-gray-500'}`}>{resumen}</p>
      )}
    </div>
  );
}
