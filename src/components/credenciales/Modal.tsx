'use client';

import { useEffect, type ReactNode } from 'react';

export default function Modal({ titulo, ancho = 'w-96', onClose, children }: {
  titulo: string;
  ancho?: string;
  onClose: () => void;
  children: ReactNode;
}) {
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => { if (e.key === 'Escape') onClose(); };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [onClose]);

  // Sin cierre al pinchar fuera: un clic de más no debe tirar lo que se estaba escribiendo.
  return (
    <div className="fixed inset-0 bg-black/40 z-[70] flex items-center justify-center backdrop-blur-[1px] p-4">
      <div role="dialog" aria-modal="true" aria-label={titulo} className={`bg-white rounded-2xl shadow-xl p-6 ${ancho} max-w-full max-h-full overflow-y-auto`}>
        <p className="text-sm font-semibold text-gray-900 mb-4">{titulo}</p>
        {children}
      </div>
    </div>
  );
}
