'use client';

/**
 * Pagos manuales — la pantalla de quien reparte el dinero.
 *
 * Con Square el procesador deposita todo en la cuenta de URBONT, porque no sabe
 * pagarle a terceros. El libro del micro apunta lo que se le debe a cada chofer
 * y a cada valet, y aquí se ve el acumulado, se consulta a dónde transferir, y
 * se marca el pago una vez hecho desde el banco.
 *
 * Tres cosas que esta pantalla NO hace, a propósito:
 *
 *  1. **No deja escribir el importe.** Lo que se paga sale del libro. Un campo
 *     de importe aquí sería un panel que puede regalar dinero.
 *  2. **No enseña el número de cuenta al pintar la lista.** Se pide con un
 *     botón, y esa consulta queda registrada con el nombre de quien la hizo.
 *  3. **No transfiere nada.** La transferencia la hace una persona desde el
 *     banco; aquí sólo se deja constancia de que ya ocurrió.
 */

import { useCallback, useEffect, useRef, useState } from 'react';
import { adminFetch } from '@/lib/api';
import { formatCurrency, formatDate } from '@/lib/utils';
import { Skeleton } from '@/components/ui/skeleton';
import CuentasDeCobro, { type CuentaDeCobro } from './CuentasDeCobro';
import DialogoDePago from './DialogoDePago';
import HistorialDePagos from './HistorialDePagos';
import { toast } from 'sonner';
import { AlertTriangle, Car, ConciergeBell, RefreshCw, ShieldAlert, ShieldCheck } from 'lucide-react';

interface Saldo {
  payeeType: 'driver' | 'valet';
  payeeId: string;
  totalCents: number;
  partesPendientes: number;
  desde: string;
  hasta: string;
  cuenta: CuentaDeCobro | null;
}

/**
 * Sube el justificante y devuelve su ruta.
 *
 * El archivo no pasa por el backend: éste emite un permiso de subida firmado y
 * el navegador escribe directo en el almacenamiento. Es el patrón que ya usan
 * las fotos de limpieza y las inspecciones.
 */
async function subirComprobante(payeeId: string, archivo: File): Promise<string> {
  const permiso = await adminFetch(`/payouts/${payeeId}/receipt-url`, {
    method: 'POST',
    body: JSON.stringify({ mimeType: archivo.type }),
  }) as { uploadUrl: string; path: string; maxBytes: number; headers: Record<string, string> };

  if (archivo.size > permiso.maxBytes) {
    throw new Error(`El comprobante no puede pasar de ${Math.round(permiso.maxBytes / 1024 / 1024)} MB.`);
  }

  // Esta petición NO lleva el token de admin: va al almacenamiento, no a la
  // API, y la URL firmada es la que autoriza.
  const res = await fetch(permiso.uploadUrl, {
    method: 'PUT',
    headers: permiso.headers,
    body: archivo,
  });
  if (!res.ok) throw new Error('No se pudo subir el comprobante.');

  return permiso.path;
}

export default function PagosManuales() {
  const [saldos, setSaldos] = useState<Saldo[]>([]);
  const [cuentas, setCuentas] = useState<CuentaDeCobro[]>([]);
  // El esqueleto es sólo de la PRIMERA carga. Después se actualiza en su sitio: si
  // cada recarga lo volviera a pintar, desmontaría el historial y perdería los
  // filtros que se acaban de elegir.
  const [cargando, setCargando] = useState(true);
  const [actualizando, setActualizando] = useState(false);
  const [error, setError] = useState<string | null>(null);
  // Sube cuando se recarga tras la primera vez: el historial lo usa para volver a
  // pedirse y enseñar el pago que se acaba de registrar.
  const [version, setVersion] = useState(0);
  const primeraCarga = useRef(true);

  const cargar = useCallback(async () => {
    setActualizando(true);
    setError(null);
    try {
      const [s, c] = await Promise.all([
        adminFetch('/payouts/balances'),
        // Las cuentas se piden aparte de los saldos: quien acaba de registrar la
        // suya y aún no tiene dinero no sale en `balances`, y es justo a quien
        // hay que validar. Si esta lectura falla, el resto de la pantalla sigue.
        adminFetch('/payouts/accounts').catch(() => []),
      ]);
      setSaldos(Array.isArray(s) ? s : []);
      setCuentas(Array.isArray(c) ? c : []);
      if (!primeraCarga.current) setVersion((v) => v + 1);
    } catch (e) {
      setError(e instanceof Error ? e.message : 'No se pudieron cargar los pagos.');
    } finally {
      primeraCarga.current = false;
      setCargando(false);
      setActualizando(false);
    }
  }, []);

  useEffect(() => { void cargar(); }, [cargar]);

  const totalPorPagar = saldos.reduce((a, s) => a + s.totalCents, 0);
  const sinCuenta = saldos.filter((s) => !s.cuenta).length;

  if (cargando) return <div className="p-6 space-y-3">{[0, 1, 2].map((i) => <Skeleton key={i} className="h-16 w-full" />)}</div>;

  return (
    <div className="p-6 space-y-6">
      {error && (
        <div className="flex items-start gap-2 rounded-lg bg-red-50 border border-red-100 p-3 text-[13px] text-red-700">
          <AlertTriangle className="w-4 h-4 mt-0.5 shrink-0" />
          <span>{error}</span>
        </div>
      )}

      {/* El total y el aviso que de verdad bloquea: quien no tiene cuenta
          registrada tiene dinero esperando y nadie se entera. */}
      <div className="flex flex-wrap items-center gap-4">
        <div className="rounded-xl border border-gray-100 bg-white px-5 py-4">
          <div className="text-[11px] uppercase tracking-wide text-gray-400">Pendiente de pagar</div>
          <div className="text-2xl font-semibold text-gray-900">{formatCurrency(totalPorPagar / 100)}</div>
          <div className="text-[12px] text-gray-500">{saldos.length} persona{saldos.length === 1 ? '' : 's'}</div>
        </div>

        {sinCuenta > 0 && (
          <div className="flex items-start gap-2 rounded-xl bg-amber-50 border border-amber-100 px-4 py-3 text-[13px] text-amber-800">
            <ShieldAlert className="w-4 h-4 mt-0.5 shrink-0" />
            <span>
              <strong>{sinCuenta}</strong> {sinCuenta === 1 ? 'persona tiene' : 'personas tienen'} dinero acumulado
              y no {sinCuenta === 1 ? 'ha' : 'han'} registrado dónde cobrar. No se les puede pagar todavía.
            </span>
          </div>
        )}

        <button
          onClick={() => void cargar()}
          className="ml-auto flex items-center gap-1.5 text-[13px] text-gray-500 hover:text-gray-700"
        >
          <RefreshCw className={`w-3.5 h-3.5 ${actualizando ? 'animate-spin' : ''}`} /> Actualizar
        </button>
      </div>

      <CuentasDeCobro cuentas={cuentas} onCambio={cargar} />

      {saldos.length === 0 ? (
        <div className="rounded-xl border border-gray-100 bg-white p-8 text-center text-[13px] text-gray-500">
          No hay nada pendiente de pagar.
        </div>
      ) : (
        <div className="space-y-3">
          {saldos.map((s) => (
            <FilaDePersona
              key={s.payeeId}
              saldo={s}
              // Los errores NO se atrapan aquí: el modal los enseña dentro, sin
              // cerrarse, para que no se pierdan la referencia ni el archivo.
              onPagar={async (method, reference, notes, comprobante, copiasA) => {
                // El comprobante se sube ANTES de registrar el pago.
                //
                // Si se hiciera al revés y la subida fallara, quedaría un
                // pago dado por hecho sin justificante y sin forma de
                // añadirlo después. Al revés, lo peor que queda es un
                // archivo huérfano en el bucket.
                let documentPath: string | undefined;
                if (comprobante) {
                  documentPath = await subirComprobante(s.payeeId, comprobante);
                }

                const respuesta = await adminFetch(`/payouts/${s.payeeId}/pay`, {
                  method: 'POST',
                  body: JSON.stringify({
                    method, reference, notes, documentPath,
                    // Se salda lo que se vio: si el saldo cambió, el servidor lo rechaza.
                    expectedTotalCents: s.totalCents,
                    ...(s.hasta ? { upTo: s.hasta } : {}),
                    ...(copiasA.length > 0 ? { copyTo: copiasA } : {}),
                  }),
                }).catch((e) => {
                  // El importe en pantalla puede estar viejo: se vuelve a leer.
                  void cargar();
                  throw e;
                });
                // Desde aquí el pago YA está registrado: nada de lo que sigue
                // puede lanzar, o el modal ofrecería reintentar y se pagaría dos
                // veces. `cargar` atrapa sus propios errores.
                toast.success('Pago registrado');
                // Un servidor anterior a las copias las ignora sin decir nada, y
                // quien las añadió creería que salieron. Si no las devolvió,
                // no las entendió.
                if (copiasA.length > 0 && !Array.isArray(respuesta?.copias)) {
                  toast.warning('El pago se registró, pero este servidor no envía copias del aviso.');
                }
                await cargar();
              }}
            />
          ))}
        </div>
      )}

      <HistorialDePagos version={version} />
    </div>
  );
}

// ── Una persona ─────────────────────────────────────────────────────────────

function FilaDePersona({
  saldo,
  onPagar,
}: {
  saldo: Saldo;
  onPagar: (method: string, reference: string, notes: string, comprobante: File | null, copiasA: string[]) => Promise<void>;
}) {
  const [abierto, setAbierto] = useState(false);
  const c = saldo.cuenta;

  return (
    <div className="rounded-xl border border-gray-100 bg-white">
      <div className="flex items-center gap-3 px-5 py-4">
        {saldo.payeeType === 'driver'
          ? <Car className="w-4 h-4 text-gray-400 shrink-0" />
          : <ConciergeBell className="w-4 h-4 text-gray-400 shrink-0" />}

        <div className="min-w-0">
          <div className="text-[14px] font-medium text-gray-900 truncate">
            {c?.holderName ?? saldo.payeeId}
          </div>
          <div className="text-[12px] text-gray-500">
            {saldo.partesPendientes} viaje{saldo.partesPendientes === 1 ? '' : 's'} ·
            desde {formatDate(saldo.desde)}
          </div>
        </div>

        <div className="ml-auto text-right">
          <div className="text-[16px] font-semibold text-gray-900">
            {formatCurrency(saldo.totalCents / 100)}
          </div>
          {c ? (
            <div className="flex items-center justify-end gap-1 text-[12px] text-gray-500">
              {c.status === 'verified'
                ? <ShieldCheck className="w-3 h-3 text-emerald-600" />
                : <ShieldAlert className="w-3 h-3 text-amber-500" />}
              {c.method === 'ach' ? (c.bankName ?? 'Banco') : 'Zelle'} {c.pista}
            </div>
          ) : (
            <div className="text-[12px] text-amber-600">sin cuenta registrada</div>
          )}
        </div>

        <button
          disabled={!c}
          onClick={() => setAbierto(true)}
          className="ml-3 shrink-0 rounded-lg bg-(--brand) px-3.5 py-2 text-[13px] font-medium text-white disabled:bg-gray-200 disabled:text-gray-400"
          title={c ? undefined : 'Esta persona no ha registrado dónde cobrar'}
        >
          Pagar
        </button>
      </div>

      {abierto && c && (
        <DialogoDePago
          saldo={{ ...saldo, cuenta: c }}
          onPagar={onPagar}
          onClose={() => setAbierto(false)}
        />
      )}
    </div>
  );
}
