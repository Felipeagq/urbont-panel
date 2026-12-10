'use client';

import { useState } from 'react';
import { Copy, Download, Eye, EyeOff, Paperclip, Pencil, Trash2, X } from 'lucide-react';
import { toast } from 'sonner';
import type { Adjunto, Credencial, Detalle as Secretos } from '@/lib/credenciales';

const copiar = (texto: string) => {
  navigator.clipboard.writeText(texto).then(() => toast.success('Copiado'), () => toast.error('No se pudo copiar'));
};

function Dato({ nombre, valor, oculto = true }: { nombre: string; valor: string; oculto?: boolean }) {
  const [visible, setVisible] = useState(!oculto);
  return (
    <div className="flex items-center gap-2">
      <span className="w-28 shrink-0 text-xs text-gray-500 truncate" title={nombre}>{nombre}</span>
      <code className="flex-1 min-w-0 truncate bg-white border border-gray-100 rounded px-2 py-1 text-xs font-mono text-gray-800">
        {visible ? valor : '••••••••••••'}
      </code>
      {oculto && (
        <button onClick={() => setVisible((v) => !v)} className="text-gray-400 hover:text-gray-600" aria-label={`${visible ? 'Ocultar' : 'Mostrar'} ${nombre}`}>
          {visible ? <EyeOff className="w-4 h-4" /> : <Eye className="w-4 h-4" />}
        </button>
      )}
      <button onClick={() => copiar(valor)} className="text-gray-400 hover:text-gray-600" aria-label={`Copiar ${nombre}`}>
        <Copy className="w-4 h-4" />
      </button>
    </div>
  );
}

/** Los secretos de una credencial ya desbloqueada. */
export default function Detalle({ credencial, secretos, onEditar, onEliminar, onAdjuntar, onBajar, onQuitar }: {
  credencial: Credencial;
  secretos: Secretos;
  onEditar: () => void;
  onEliminar: () => void;
  onAdjuntar: (archivo: File) => void;
  onBajar: (adjunto: Adjunto) => void;
  onQuitar: (adjunto: Adjunto) => void;
}) {
  return (
    <div className="px-5 py-4 bg-gray-50/70 border-t border-gray-100 space-y-4">
      <div className="space-y-1.5 max-w-2xl">
        {credencial.username && <Dato nombre="Usuario" valor={credencial.username} oculto={false} />}
        {secretos.password && <Dato nombre="Contraseña" valor={secretos.password} />}
        {secretos.fields.map((c, i) => <Dato key={`${i}-${c.name}`} nombre={c.name} valor={c.value} />)}
        {!secretos.password && secretos.fields.length === 0 && <p className="text-xs text-gray-400">Sin contraseña ni campos extra.</p>}
      </div>

      {secretos.notes && (
        <div className="max-w-2xl">
          <p className="text-xs text-gray-500 mb-1">Notas</p>
          <p className="text-xs text-gray-800 whitespace-pre-wrap break-words bg-white border border-gray-100 rounded px-3 py-2">{secretos.notes}</p>
        </div>
      )}

      <div className="max-w-2xl">
        <p className="text-xs text-gray-500 mb-1">Archivos</p>
        {secretos.files.map((f) => (
          <div key={f.id} className="flex items-center gap-2 text-xs mb-1">
            <Paperclip className="w-3.5 h-3.5 text-gray-400" />
            <span className="flex-1 min-w-0 truncate text-gray-800">{f.name}</span>
            <span className="text-gray-400">{Math.max(1, Math.round(f.size / 1024))} KB</span>
            <button onClick={() => onBajar(f)} className="text-gray-400 hover:text-gray-600" aria-label={`Descargar ${f.name}`}><Download className="w-4 h-4" /></button>
            <button onClick={() => onQuitar(f)} className="text-gray-400 hover:text-red-600" aria-label={`Quitar ${f.name}`}><X className="w-4 h-4" /></button>
          </div>
        ))}
        <label className="btn-outline text-xs inline-flex items-center gap-1.5 cursor-pointer mt-1 focus-within:ring-2">
          <Paperclip className="w-3.5 h-3.5" /> Adjuntar archivo (máx. 2 MB)
          <input
            type="file"
            className="sr-only"
            onChange={(e) => {
              const archivo = e.target.files?.[0];
              e.target.value = '';
              if (archivo) onAdjuntar(archivo);
            }}
          />
        </label>
      </div>

      <div className="flex gap-2">
        <button onClick={onEditar} className="btn-outline text-xs flex items-center gap-1.5"><Pencil className="w-3.5 h-3.5" /> Editar</button>
        <button onClick={onEliminar} className="flex items-center gap-1.5 px-3 py-1.5 border border-red-200 text-red-600 bg-white hover:bg-red-50 rounded-lg text-xs font-medium transition-colors">
          <Trash2 className="w-3.5 h-3.5" /> Eliminar
        </button>
      </div>
    </div>
  );
}
