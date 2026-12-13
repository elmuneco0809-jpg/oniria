import React from 'react';
import { ShieldAlert, X } from 'lucide-react';

interface AIConsentModalProps {
  open: boolean;
  onClose: () => void;
  onAccept: () => void;
  providerInfo?: string;
}

export const AIConsentModal: React.FC<AIConsentModalProps> = ({
  open,
  onClose,
  onAccept,
  providerInfo = 'Google Gemini API a través del servidor seguro de ONIRIA',
}) => {
  if (!open) return null;

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-labelledby="ai-consent-title"
      className="fixed inset-0 z-50 flex items-center justify-center bg-black/75 p-4"
    >
      <div className="w-full max-w-lg rounded-2xl border border-slate-700/60 bg-[#0b1020] p-6 shadow-2xl">
        <div className="flex items-start justify-between gap-4">
          <div className="flex items-center gap-3">
            <ShieldAlert className="h-5 w-5 text-violet-400 shrink-0" aria-hidden="true" />
            <h3 id="ai-consent-title" className="font-editorial text-2xl font-semibold text-slate-100">
              Autorización de privacidad para IA
            </h3>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Cerrar aviso de privacidad"
            className="flex min-h-[44px] min-w-[44px] items-center justify-center rounded-lg text-slate-400 hover:bg-white/5 hover:text-white"
          >
            <X className="h-5 w-5" />
          </button>
        </div>

        <div className="mt-4 space-y-3 text-sm leading-relaxed text-slate-300">
          <p>
            Tus sueños se almacenan únicamente de forma local en tu dispositivo mediante IndexedDB.
            ONIRIA nunca envía tus registros a servicios externos sin tu consentimiento expreso.
          </p>
          <p>
            Al continuar, el texto del sueño seleccionado se enviará de forma puntual a{' '}
            <strong className="text-slate-100">{providerInfo}</strong> para realizar la tarea solicitada.
            Tu relato original nunca se sobrescribirá automáticamente y el resultado se marcará como{' '}
            <span className="text-violet-300">Inferencia IA</span> o{' '}
            <span className="text-amber-300">Contenido ficticio</span>.
          </p>
          <p className="text-xs text-slate-400">
            Requisitos y costos: esta función requiere una clave válida de Gemini configurada en el
            entorno del servidor y puede consumir cuota del proveedor según el plan activo. Las
            respuestas nunca constituyen diagnósticos psicológicos ni predicciones.
          </p>
        </div>

        <div className="mt-6 flex flex-col-reverse gap-3 sm:flex-row sm:justify-end">
          <button
            type="button"
            onClick={onClose}
            className="min-h-[44px] rounded-xl border border-slate-700 px-4 py-2.5 text-sm font-medium text-slate-300 hover:bg-white/5"
          >
            Mantener solo en local
          </button>
          <button
            type="button"
            onClick={onAccept}
            className="min-h-[44px] rounded-xl bg-violet-600 px-5 py-2.5 text-sm font-semibold text-white hover:bg-violet-500 transition-colors"
          >
            Autorizar envío puntual a Gemini
          </button>
        </div>
      </div>
    </div>
  );
};
