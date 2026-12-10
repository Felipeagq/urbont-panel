'use client';

import { useState } from 'react';
import { Loader2 } from 'lucide-react';
import { desbloquear } from '@/lib/credenciales';
import Modal from './Modal';

/** Pide la contraseña del panel y entrega el pase. */
export default function Desbloqueo({ onPase, onClose }: {
  onPase: (token: string, segundos: number) => void;
  onClose: () => void;
}) {
  const [password, setPassword] = useState('');
  const [error, setError] = useState('');
  const [enviando, setEnviando] = useState(false);

  const enviar = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!password || enviando) return;
    setEnviando(true);
    setError('');
    try {
      const r = await desbloquear(password);
      onPase(r.token, r.expiresInSeconds);
    } catch (err) {
      setError((err as Error).message || 'No se pudo desbloquear');
      setPassword('');
      setEnviando(false);
    }
  };

  return (
    <Modal titulo="Confirma que eres tú" onClose={onClose}>
      <form onSubmit={enviar}>
        <label htmlFor="vault-password" className="block text-xs font-medium text-gray-600 mb-1">Tu contraseña del panel</label>
        <input
          id="vault-password"
          type="password"
          value={password}
          onChange={(e) => setPassword(e.target.value)}
          autoFocus
          autoComplete="current-password"
          className="input-base text-sm w-full"
        />
        {error ? <p className="text-[11px] text-red-600 mt-1">{error}</p>
          : <p className="text-[11px] text-gray-400 mt-1">Queda desbloqueado 5 minutos.</p>}
        <div className="flex justify-end gap-2 mt-4">
          <button type="button" onClick={onClose} className="btn-outline text-xs">Cancelar</button>
          <button type="submit" disabled={!password || enviando} className="btn-primary text-xs disabled:opacity-50 flex items-center gap-1.5">
            {enviando && <Loader2 className="w-3.5 h-3.5 animate-spin" />} Desbloquear
          </button>
        </div>
      </form>
    </Modal>
  );
}
