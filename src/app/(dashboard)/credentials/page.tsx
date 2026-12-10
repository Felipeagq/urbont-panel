'use client';

import { useCallback, useEffect, useRef, useState } from 'react';
import { AlertTriangle, ChevronDown, ExternalLink, KeyRound, Lock, Paperclip, Plus, Search, Unlock } from 'lucide-react';
import { toast } from 'sonner';
import { useAuth } from '@/contexts/AuthContext';
import { Skeleton } from '@/components/ui/skeleton';
import Desbloqueo from '@/components/credenciales/Desbloqueo';
import Detalle from '@/components/credenciales/Detalle';
import Formulario from '@/components/credenciales/Formulario';
import {
  CATEGORIAS, MAX_ADJUNTO_BYTES, archivoABase64, bajarAdjunto, base64ABytes, borradorVacio, codigoDeError,
  eliminarAdjunto, eliminarCredencial, enlaceSeguro, etiquetaDeCategoria, filtrar, guardarCredencial,
  leerSecretos, listarCredenciales, puedeVerCredenciales, subirAdjunto, tiempoRestante,
  type Adjunto, type Borrador, type Credencial, type Detalle as Secretos,
} from '@/lib/credenciales';

export default function CredentialsPage() {
  const { user } = useAuth();
  if (!puedeVerCredenciales(user?.role)) {
    return <p className="text-sm text-gray-500">Solo el owner puede ver las credenciales.</p>;
  }
  return <Credenciales />;
}

type Edicion = { id?: string; inicial: Borrador };

function Credenciales() {
  const [lista, setLista] = useState<Credencial[]>([]);
  const [cargando, setCargando] = useState(true);
  const [error, setError] = useState('');
  const [busqueda, setBusqueda] = useState('');
  const [categoria, setCategoria] = useState('');

  // El pase y los secretos solo viven aquí: al salir de la pantalla se pierden.
  const [pase, setPase] = useState<{ token: string; expira: number } | null>(null);
  const [ahora, setAhora] = useState(() => Date.now());
  const [pidiendo, setPidiendo] = useState(false);
  const pendiente = useRef<((token: string) => void) | null>(null);

  const [abierta, setAbierta] = useState<{ id: string; secretos: Secretos } | null>(null);
  const [edicion, setEdicion] = useState<Edicion | null>(null);
  const [guardando, setGuardando] = useState(false);

  const cargar = useCallback(async () => {
    try {
      const r = await listarCredenciales();
      setLista(r.credentials ?? []);
      setError('');
    } catch (e) {
      setError((e as Error).message);
    } finally {
      setCargando(false);
    }
  }, []);

  useEffect(() => { cargar(); }, [cargar]);

  const bloquear = useCallback(() => {
    setPase(null);
    setAbierta(null);
    // La edición lleva secretos del servidor; una alta nueva solo lo que se está escribiendo.
    setEdicion((e) => (e?.id ? null : e));
  }, []);

  useEffect(() => {
    if (!pase) return;
    const reloj = setInterval(() => {
      setAhora(Date.now());
      if (Date.now() >= pase.expira) bloquear();
    }, 1000);
    return () => clearInterval(reloj);
  }, [pase, bloquear]);

  /** Ejecuta con el pase; si no hay o ya caducó, pide la contraseña y sigue. */
  const conPase = (accion: (token: string) => Promise<void>) => {
    const ejecutar = async (token: string) => {
      try {
        await accion(token);
      } catch (e) {
        if (codigoDeError(e) === 'VAULT_LOCKED') {
          bloquear();
          pendiente.current = ejecutar;
          setPidiendo(true);
          return;
        }
        toast.error((e as Error).message || 'No se pudo completar');
      }
    };
    if (pase && pase.expira > Date.now()) return void ejecutar(pase.token);
    pendiente.current = ejecutar;
    setPidiendo(true);
  };

  const alDesbloquear = (token: string, segundos: number) => {
    setAhora(Date.now());
    setPase({ token, expira: Date.now() + segundos * 1000 });
    setPidiendo(false);
    pendiente.current?.(token);
    pendiente.current = null;
  };

  const cerrarDesbloqueo = useCallback(() => { pendiente.current = null; setPidiendo(false); }, []);
  const cerrarFormulario = useCallback(() => setEdicion(null), []);

  const recargarDetalle = async (token: string, id: string) => {
    setAbierta({ id, secretos: await leerSecretos(token, id) });
  };

  const alternar = (c: Credencial) => {
    if (abierta?.id === c.id) return setAbierta(null);
    conPase((token) => recargarDetalle(token, c.id));
  };

  const editar = (c: Credencial) => conPase(async (token) => {
    const s = await leerSecretos(token, c.id);
    setEdicion({
      id: c.id,
      inicial: {
        platform: c.platform, category: c.category, username: c.username, url: c.url,
        password: '', notes: s.notes, fields: s.fields,
      },
    });
  });

  const guardar = (borrador: Borrador) => conPase(async (token) => {
    const id = edicion?.id;
    setGuardando(true);
    try {
      const r = await guardarCredencial(token, borrador, id);
      toast.success(id ? 'Credencial actualizada' : 'Credencial guardada');
      setEdicion(null);
      await cargar();
      await recargarDetalle(token, id ?? r.id);
    } finally {
      setGuardando(false);
    }
  });

  const eliminar = (c: Credencial) => {
    if (!window.confirm(`¿Eliminar la credencial de ${c.platform} y sus archivos? No se puede deshacer.`)) return;
    conPase(async (token) => {
      await eliminarCredencial(token, c.id);
      toast.success('Credencial eliminada');
      setAbierta(null);
      await cargar();
    });
  };

  const adjuntar = (id: string, archivo: File) => {
    if (archivo.size > MAX_ADJUNTO_BYTES) return void toast.error('El archivo supera los 2 MB.');
    conPase(async (token) => {
      await subirAdjunto(token, id, archivo.name, await archivoABase64(archivo));
      toast.success('Archivo adjuntado');
      await recargarDetalle(token, id);
      await cargar();
    });
  };

  const bajar = (id: string, adjunto: Adjunto) => conPase(async (token) => {
    const r = await bajarAdjunto(token, id, adjunto.id);
    const url = URL.createObjectURL(new Blob([base64ABytes(r.contentBase64)], { type: 'application/octet-stream' }));
    const enlace = document.createElement('a');
    enlace.href = url;
    enlace.download = r.name;
    enlace.click();
    URL.revokeObjectURL(url);
  });

  const quitar = (id: string, adjunto: Adjunto) => {
    if (!window.confirm(`¿Quitar el archivo ${adjunto.name}?`)) return;
    conPase(async (token) => {
      await eliminarAdjunto(token, id, adjunto.id);
      await recargarDetalle(token, id);
      await cargar();
    });
  };

  const visibles = filtrar(lista, busqueda, categoria);

  return (
    <div className="space-y-5">
      <div className="flex items-center justify-between gap-3 flex-wrap">
        <div>
          <h1 className="page-title">Credenciales</h1>
          <p className="text-sm text-gray-400 mt-0.5">Accesos a las plataformas de URBONT. Solo para el owner.</p>
        </div>
        <div className="flex items-center gap-2">
          {pase ? (
            <button onClick={bloquear} className="btn-outline flex items-center gap-2 text-xs" title="Bloquear ahora">
              <Unlock className="w-3.5 h-3.5 text-emerald-600" />
              <span className="tabular-nums">Desbloqueado {tiempoRestante(pase.expira - ahora)}</span>
            </button>
          ) : (
            <button onClick={() => conPase(async () => {})} className="btn-outline flex items-center gap-2 text-xs">
              <Lock className="w-3.5 h-3.5" /> Desbloquear
            </button>
          )}
          <button
            onClick={() => conPase(async () => setEdicion({ inicial: borradorVacio() }))}
            disabled={!!error}
            className="btn-primary text-xs flex items-center gap-1.5 disabled:opacity-50"
          >
            <Plus className="w-3.5 h-3.5" /> Nueva credencial
          </button>
        </div>
      </div>

      <div className="flex gap-2 flex-wrap">
        <div className="relative flex-1 min-w-[200px]">
          <Search className="w-3.5 h-3.5 text-gray-400 absolute left-3 top-1/2 -translate-y-1/2" />
          <input
            type="search"
            value={busqueda}
            onChange={(e) => setBusqueda(e.target.value)}
            autoComplete="off"
            placeholder="Buscar plataforma, usuario o URL"
            aria-label="Buscar"
            className="input-base text-sm w-full"
            style={{ paddingLeft: '2.25rem' }}
          />
        </div>
        <div className="w-56">
          <select value={categoria} onChange={(e) => setCategoria(e.target.value)} aria-label="Filtrar por categoría" className="input-base text-sm">
            <option value="">Todas las categorías</option>
            {CATEGORIAS.map((c) => <option key={c.id} value={c.id}>{c.label}</option>)}
          </select>
        </div>
      </div>

      {cargando ? (
        <div className="bg-white rounded-xl border border-gray-100 overflow-hidden">
          {Array.from({ length: 3 }).map((_, i) => (
            <div key={i} className="px-5 py-4 border-b border-gray-50 space-y-1.5"><Skeleton className="h-4 w-40" /><Skeleton className="h-3 w-28" /></div>
          ))}
        </div>
      ) : error ? (
        <div className="bg-red-50 border border-red-200 rounded-xl p-6 flex items-center gap-3 text-red-700">
          <AlertTriangle className="w-5 h-5 shrink-0" />
          <p className="text-sm">{error}</p>
        </div>
      ) : (
        <div className="bg-white rounded-xl border border-gray-100 shadow-[0_1px_3px_rgba(0,0,0,0.05)] overflow-hidden">
          {visibles.length === 0 ? (
            <div className="py-14 flex flex-col items-center gap-3">
              <KeyRound className="w-10 h-10 text-gray-200" />
              <p className="text-sm text-gray-400">{lista.length === 0 ? 'Todavía no hay credenciales' : 'Nada coincide con la búsqueda'}</p>
            </div>
          ) : (
            <div className="divide-y divide-gray-50">
              {visibles.map((c) => {
                const enlace = enlaceSeguro(c.url);
                const abiertaAqui = abierta?.id === c.id;
                return (
                  <div key={c.id}>
                    <div className="px-5 py-3.5 flex items-center gap-4 flex-wrap">
                      <div className="flex-1 min-w-[200px]">
                        <p className="text-sm font-semibold text-gray-900">{c.platform}</p>
                        <p className="text-xs text-gray-400 break-all">{c.username || 'Sin usuario'}</p>
                      </div>
                      <span className="badge-sm bg-gray-100 text-gray-600">{etiquetaDeCategoria(c.category)}</span>
                      <span className="w-48 truncate text-xs">
                        {enlace ? (
                          <a href={enlace} target="_blank" rel="noopener noreferrer" className="inline-flex items-center gap-1 text-(--brand) hover:underline">
                            <ExternalLink className="w-3 h-3" /> {c.url.replace(/^https?:\/\//i, '')}
                          </a>
                        ) : <span className="text-gray-400">{c.url}</span>}
                      </span>
                      <span className="w-10 text-xs text-gray-400 inline-flex items-center gap-1">
                        {c.fileCount > 0 && <><Paperclip className="w-3 h-3" /> {c.fileCount}</>}
                      </span>
                      <span className="text-[11px] text-gray-400 w-28">{new Date(c.updatedAt).toLocaleDateString('es')}</span>
                      <button onClick={() => alternar(c)} aria-expanded={abiertaAqui} className="btn-outline text-xs flex items-center gap-1.5">
                        <ChevronDown className={`w-3.5 h-3.5 transition-transform ${abiertaAqui ? 'rotate-180' : ''}`} />
                        {abiertaAqui ? 'Cerrar' : 'Ver'}
                      </button>
                    </div>
                    {abiertaAqui && (
                      <Detalle
                        credencial={c}
                        secretos={abierta.secretos}
                        onEditar={() => editar(c)}
                        onEliminar={() => eliminar(c)}
                        onAdjuntar={(archivo) => adjuntar(c.id, archivo)}
                        onBajar={(f) => bajar(c.id, f)}
                        onQuitar={(f) => quitar(c.id, f)}
                      />
                    )}
                  </div>
                );
              })}
            </div>
          )}
        </div>
      )}

      {edicion && (
        <Formulario
          inicial={edicion.inicial}
          editando={!!edicion.id}
          guardando={guardando}
          onGuardar={guardar}
          onClose={cerrarFormulario}
        />
      )}
      {pidiendo && <Desbloqueo onPase={alDesbloquear} onClose={cerrarDesbloqueo} />}
    </div>
  );
}
