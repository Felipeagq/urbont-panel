'use client';

import { useState } from 'react';
import { Eye, EyeOff, Loader2, Plus, Trash2, Wand2 } from 'lucide-react';
import { CATEGORIAS, type Borrador, type CampoExtra } from '@/lib/credenciales';
import Modal from './Modal';

const generar = () => {
  const alfabeto = 'abcdefghijkmnpqrstuvwxyzABCDEFGHJKLMNPQRSTUVWXYZ23456789!@#$%*-_';
  return Array.from(crypto.getRandomValues(new Uint32Array(20)), (n) => alfabeto[n % alfabeto.length]).join('');
};

export default function Formulario({ inicial, editando, guardando, onGuardar, onClose }: {
  inicial: Borrador;
  editando: boolean;
  guardando: boolean;
  onGuardar: (borrador: Borrador) => void;
  onClose: () => void;
}) {
  const [b, setB] = useState(inicial);
  const [visible, setVisible] = useState(false);
  const poner = (cambio: Partial<Borrador>) => setB((antes) => ({ ...antes, ...cambio }));
  const ponerCampo = (i: number, cambio: Partial<CampoExtra>) =>
    poner({ fields: b.fields.map((c, j) => (j === i ? { ...c, ...cambio } : c)) });

  const sinNombre = b.fields.some((c) => c.value && !c.name.trim());
  const valido = !!b.platform.trim() && !sinNombre;
  const etiqueta = 'block text-xs font-medium text-gray-600 mb-1';

  return (
    <Modal titulo={editando ? 'Editar credencial' : 'Nueva credencial'} ancho="w-[34rem]" onClose={onClose}>
      <form
        onSubmit={(e) => { e.preventDefault(); if (valido && !guardando) onGuardar(b); }}
        className="space-y-3"
      >
        <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
          <label className={etiqueta}>Plataforma
            <input value={b.platform} onChange={(e) => poner({ platform: e.target.value })} maxLength={120} autoFocus autoComplete="off" className="input-base text-sm w-full mt-1" placeholder="GitHub" />
          </label>
          <label className={etiqueta}>Categoría
            <select value={b.category} onChange={(e) => poner({ category: e.target.value })} className="input-base text-sm w-full mt-1">
              {CATEGORIAS.map((c) => <option key={c.id} value={c.id}>{c.label}</option>)}
            </select>
          </label>
          <label className={etiqueta}>Usuario o correo
            <input value={b.username} onChange={(e) => poner({ username: e.target.value })} maxLength={200} autoComplete="off" className="input-base text-sm w-full mt-1" />
          </label>
          <label className={etiqueta}>URL
            <input value={b.url} onChange={(e) => poner({ url: e.target.value })} maxLength={500} autoComplete="off" className="input-base text-sm w-full mt-1" placeholder="https://github.com" />
          </label>
        </div>

        <div>
          <label htmlFor="cred-password" className={etiqueta}>Contraseña</label>
          <div className="flex gap-2">
            <input
              id="cred-password"
              type={visible ? 'text' : 'password'}
              value={b.password}
              onChange={(e) => poner({ password: e.target.value })}
              maxLength={2000}
              autoComplete="new-password"
              placeholder={editando ? 'Déjala vacía para conservar la actual' : ''}
              className="input-base text-sm w-full font-mono"
            />
            <button type="button" onClick={() => setVisible((v) => !v)} className="btn-outline text-xs shrink-0" aria-label={visible ? 'Ocultar contraseña' : 'Mostrar contraseña'}>
              {visible ? <EyeOff className="w-3.5 h-3.5" /> : <Eye className="w-3.5 h-3.5" />}
            </button>
            <button type="button" onClick={() => { poner({ password: generar() }); setVisible(true); }} className="btn-outline text-xs flex items-center gap-1.5 shrink-0">
              <Wand2 className="w-3.5 h-3.5" /> Generar
            </button>
          </div>
        </div>

        <div>
          <p className={etiqueta}>Campos secretos extra</p>
          {b.fields.map((c, i) => (
            <div key={i} className="flex gap-2 mb-2">
              {/* El ancho va en el contenedor: `input-base` ocupa siempre el 100 %. */}
              <div className="w-2/5">
                <input value={c.name} onChange={(e) => ponerCampo(i, { name: e.target.value })} maxLength={80} autoComplete="off" aria-label="Nombre del campo" placeholder="API key" className="input-base text-sm" />
              </div>
              <div className="flex-1 min-w-0">
                <input value={c.value} onChange={(e) => ponerCampo(i, { value: e.target.value })} maxLength={8000} autoComplete="off" aria-label="Valor del campo" placeholder="Valor" className="input-base text-sm font-mono" />
              </div>
              <button type="button" onClick={() => poner({ fields: b.fields.filter((_, j) => j !== i) })} className="text-gray-400 hover:text-red-600 px-1" aria-label="Quitar campo">
                <Trash2 className="w-4 h-4" />
              </button>
            </div>
          ))}
          {sinNombre && <p className="text-[11px] text-red-600 mb-2">Ponle nombre a cada campo con valor.</p>}
          {b.fields.length < 30 && (
            <button type="button" onClick={() => poner({ fields: [...b.fields, { name: '', value: '' }] })} className="btn-outline text-xs flex items-center gap-1.5">
              <Plus className="w-3.5 h-3.5" /> Añadir campo
            </button>
          )}
        </div>

        <label className={etiqueta}>Notas
          <textarea value={b.notes} onChange={(e) => poner({ notes: e.target.value })} maxLength={10000} rows={3} className="input-base text-sm w-full mt-1" />
        </label>

        {!editando && <p className="text-[11px] text-gray-400">Los archivos se adjuntan después de crearla.</p>}

        <div className="flex justify-end gap-2 pt-1">
          <button type="button" onClick={onClose} disabled={guardando} className="btn-outline text-xs">Cancelar</button>
          <button type="submit" disabled={!valido || guardando} className="btn-primary text-xs disabled:opacity-50 flex items-center gap-1.5">
            {guardando && <Loader2 className="w-3.5 h-3.5 animate-spin" />} Guardar
          </button>
        </div>
      </form>
    </Modal>
  );
}
