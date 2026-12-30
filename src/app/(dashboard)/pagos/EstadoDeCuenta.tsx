'use client';

/**
 * Estado de cuenta de un chofer: sus viajes de un rango de días, con lo que se
 * cobró, lo que le tocó a él y a URBONT, y los pagos y cobros del rango. Sale
 * en PDF con la plantilla de URBONT, en español o en inglés.
 */

import { useEffect, useMemo, useState } from 'react';
import { toast } from 'sonner';
import { Download, Loader2 } from 'lucide-react';
import { adminFetch } from '@/lib/api';
import { descargarDocumento, type Idioma } from '@/lib/reciboPdf';
import { documentoEstadoDeCuenta, type DatosEstadoDeCuenta } from '@/lib/recibosDeChofer';
import { problemaDelRango, rangoPreajustado, type Preajuste } from '@/lib/rangoDelEstado';

interface Chofer { id: string; name: string; email?: string | null }

const PREAJUSTES: [Preajuste | 'otro', string][] = [
  ['7', 'Últimos 7 días'],
  ['30', 'Últimos 30 días'],
  ['90', 'Últimos 90 días'],
  ['mesPasado', 'Mes pasado'],
  ['otro', 'Otras fechas'],
];

export default function EstadoDeCuenta() {
  const [choferes, setChoferes] = useState<Chofer[] | null>(null);
  const [buscar, setBuscar] = useState('');
  const [choferId, setChoferId] = useState('');
  const [preajuste, setPreajuste] = useState<Preajuste | 'otro'>('30');
  const inicial = rangoPreajustado('30');
  const [desde, setDesde] = useState(inicial.from);
  const [hasta, setHasta] = useState(inicial.to);
  const [idioma, setIdioma] = useState<Idioma>('es');
  const [cargando, setCargando] = useState(false);

  useEffect(() => {
    adminFetch('/drivers')
      .then((d) => {
        const lista = (Array.isArray(d?.drivers) ? d.drivers : []) as Chofer[];
        setChoferes([...lista].sort((a, b) => (a.name ?? '').localeCompare(b.name ?? '', 'es')));
      })
      .catch(() => { setChoferes([]); toast.error('No se pudo cargar la lista de choferes'); });
  }, []);

  const elegirPreajuste = (p: Preajuste | 'otro') => {
    setPreajuste(p);
    if (p !== 'otro') {
      const r = rangoPreajustado(p);
      setDesde(r.from);
      setHasta(r.to);
    }
  };

  const visibles = useMemo(() => {
    const q = buscar.trim().toLowerCase();
    if (!choferes) return [];
    return q ? choferes.filter((c) => `${c.name} ${c.email ?? ''}`.toLowerCase().includes(q)) : choferes;
  }, [choferes, buscar]);

  const problema = !choferId ? 'Elige un chofer.' : problemaDelRango(desde, hasta);

  const descargar = async () => {
    if (problema || cargando) return;
    setCargando(true);
    try {
      const datos = (await adminFetch(
        `/recibos/estado-de-cuenta/${choferId}?from=${desde}&to=${hasta}`,
      )) as DatosEstadoDeCuenta;
      if (datos.viajes.length === 0 && datos.pagos.length === 0 && datos.cobros.length === 0) {
        toast.message('Ese chofer no tiene viajes, pagos ni cobros en esas fechas. Se descarga igual, vacío.');
      }
      await descargarDocumento(documentoEstadoDeCuenta(datos, idioma));
    } catch (e) {
      toast.error(e instanceof Error ? e.message : 'No se pudo armar el estado de cuenta');
    } finally {
      setCargando(false);
    }
  };

  return (
    <section className="p-6">
      <div className="max-w-xl space-y-4 rounded-xl border border-gray-100 bg-white p-5 text-[13px]">
        <p className="text-gray-500">
          Lo de un chofer en un rango de días: cada viaje con lo que se cobró y lo que le tocó, y los pagos y cobros que se le hicieron.
        </p>

        <label className="block space-y-1.5">
          <span className="font-medium text-gray-700">Chofer</span>
          <input
            value={buscar}
            onChange={(e) => setBuscar(e.target.value)}
            placeholder="Buscar por nombre o correo"
            className="input-base text-sm w-full"
          />
          <select
            value={choferId}
            onChange={(e) => setChoferId(e.target.value)}
            className="input-base text-sm w-full"
            size={Math.min(6, Math.max(2, visibles.length))}
            disabled={!choferes}
          >
            {!choferes && <option value="">Cargando…</option>}
            {choferes && visibles.length === 0 && <option value="" disabled>Ningún chofer coincide</option>}
            {visibles.map((c) => (
              <option key={c.id} value={c.id}>{c.name || c.email || c.id}{c.email && c.name ? ` · ${c.email}` : ''}</option>
            ))}
          </select>
        </label>

        <div className="space-y-1.5">
          <span className="font-medium text-gray-700">Fechas</span>
          <div className="flex flex-wrap gap-1.5">
            {PREAJUSTES.map(([id, texto]) => (
              <button
                key={id}
                type="button"
                onClick={() => elegirPreajuste(id)}
                className={preajuste === id ? 'btn-primary text-xs px-3 py-1.5' : 'btn-outline text-xs px-3 py-1.5'}
              >
                {texto}
              </button>
            ))}
          </div>
          <div className="flex flex-wrap items-center gap-2 pt-1">
            <label className="flex items-center gap-1.5 text-gray-600">
              Desde
              <input type="date" value={desde} onChange={(e) => { setPreajuste('otro'); setDesde(e.target.value); }} className="input-base text-sm py-1.5" />
            </label>
            <label className="flex items-center gap-1.5 text-gray-600">
              Hasta
              <input type="date" value={hasta} onChange={(e) => { setPreajuste('otro'); setHasta(e.target.value); }} className="input-base text-sm py-1.5" />
            </label>
          </div>
          <p className="text-[12px] text-gray-400">Días de Miami, los dos incluidos. Hasta un año.</p>
        </div>

        <div className="space-y-1.5">
          <span className="font-medium text-gray-700">Idioma</span>
          <div className="flex gap-1.5">
            {([['es', 'Español'], ['en', 'Inglés']] as const).map(([id, texto]) => (
              <button
                key={id}
                type="button"
                onClick={() => setIdioma(id)}
                className={idioma === id ? 'btn-primary text-xs px-3 py-1.5' : 'btn-outline text-xs px-3 py-1.5'}
              >
                {texto}
              </button>
            ))}
          </div>
        </div>

        <div className="flex items-center gap-3 pt-1">
          <button type="button" onClick={() => void descargar()} disabled={!!problema || cargando} className="btn-primary inline-flex items-center gap-1.5 disabled:opacity-50">
            {cargando ? <Loader2 className="w-4 h-4 animate-spin" /> : <Download className="w-4 h-4" />}
            Descargar estado de cuenta
          </button>
          {problema && <span className="text-[12px] text-gray-400">{problema}</span>}
        </div>
      </div>
    </section>
  );
}
