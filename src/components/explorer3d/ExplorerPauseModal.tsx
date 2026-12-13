import React from 'react';
import { Eye, Minimize2, Play, Save, Volume2, VolumeX, X } from 'lucide-react';
import type { GraphicsQuality } from '../../types/oniria';

interface ExplorerPauseModalProps {
  open: boolean;
  sceneName: string;
  isFullscreen: boolean;
  cameraMode: 'third' | 'first';
  cameraSensitivity: number;
  graphicsQuality: GraphicsQuality;
  ambientOn: boolean;
  footstepsOn: boolean;
  onResume: () => void;
  onToggleCameraMode: () => void;
  onChangeSensitivity: (val: number) => void;
  onChangeGraphicsQuality?: (q: GraphicsQuality) => void;
  onToggleAmbient: () => void;
  onToggleFootsteps: () => void;
  onSaveScene: () => void;
  onExitFullscreen: () => void;
}

export const ExplorerPauseModal: React.FC<ExplorerPauseModalProps> = ({
  open,
  sceneName,
  isFullscreen,
  cameraMode,
  cameraSensitivity,
  graphicsQuality,
  ambientOn,
  footstepsOn,
  onResume,
  onToggleCameraMode,
  onChangeSensitivity,
  onChangeGraphicsQuality,
  onToggleAmbient,
  onToggleFootsteps,
  onSaveScene,
  onExitFullscreen,
}) => {
  if (!open) return null;

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-label="Menú de pausa del Explorador 3D"
      className="absolute inset-0 z-40 flex items-center justify-center bg-[#04050b]/82 p-4"
      onPointerDown={(e) => e.stopPropagation()}
    >
      <div className="w-full max-w-md rounded-2xl border border-slate-700/80 bg-[#0b1020] p-5 shadow-2xl space-y-4">
        <div className="flex items-start justify-between gap-3 border-b border-slate-800 pb-3">
          <div>
            <p className="text-[11px] font-medium tracking-[0.18em] text-violet-300">
              ONIRIA · PAUSA
            </p>
            <h2 className="mt-0.5 font-editorial text-2xl font-semibold text-white">
              {sceneName}
            </h2>
          </div>
          <button
            type="button"
            onClick={onResume}
            aria-label="Cerrar menú de pausa"
            className="flex h-9 w-9 items-center justify-center rounded-xl text-slate-400 hover:bg-white/5 hover:text-white"
          >
            <X className="h-4 w-4" />
          </button>
        </div>

        <div className="space-y-3 text-xs">
          <div className="grid grid-cols-2 gap-2">
            <button
              type="button"
              onClick={onToggleCameraMode}
              className="inline-flex min-h-[40px] items-center justify-center gap-1.5 rounded-xl border border-slate-700 bg-[#06070d] px-3 text-slate-200 hover:border-violet-400"
            >
              <Eye className="h-3.5 w-3.5 text-violet-300" aria-hidden="true" />
              {cameraMode === 'third' ? '3ª Persona' : '1ª Persona'}
            </button>
            <button
              type="button"
              onClick={onToggleAmbient}
              className="inline-flex min-h-[40px] items-center justify-center gap-1.5 rounded-xl border border-slate-700 bg-[#06070d] px-3 text-slate-200 hover:border-emerald-400"
            >
              {ambientOn ? (
                <>
                  <Volume2 className="h-3.5 w-3.5 text-emerald-300" /> Ambiente ON
                </>
              ) : (
                <>
                  <VolumeX className="h-3.5 w-3.5 text-slate-400" /> Ambiente OFF
                </>
              )}
            </button>
          </div>

          <label className="flex items-center justify-between gap-3 rounded-xl border border-slate-800 bg-[#06070d] px-3 py-2.5 text-slate-200">
            <span>Sonido de pasos según superficie</span>
            <input
              type="checkbox"
              checked={footstepsOn}
              onChange={onToggleFootsteps}
              className="h-4 w-4 accent-emerald-500"
            />
          </label>

          <div className="rounded-xl border border-slate-800 bg-[#06070d] px-3 py-2.5 space-y-1.5">
            <div className="flex items-center justify-between">
              <label htmlFor="pause-sens" className="text-slate-300">
                Sensibilidad de cámara
              </label>
              <span className="font-mono text-emerald-300 tabular-nums">
                {cameraSensitivity.toFixed(1)}x
              </span>
            </div>
            <input
              id="pause-sens"
              type="range"
              min={0.4}
              max={2.2}
              step={0.1}
              value={cameraSensitivity}
              onChange={(e) => onChangeSensitivity(Number(e.target.value))}
              className="w-full accent-violet-500"
            />
          </div>

          {onChangeGraphicsQuality && (
            <div className="flex items-center justify-between gap-2 rounded-xl border border-slate-800 bg-[#06070d] px-3 py-2">
              <span className="text-slate-300">Calidad 3D</span>
              <div className="flex items-center gap-1">
                {(
                  [
                    { id: 'low', label: 'Bajo' },
                    { id: 'medium', label: 'Medio' },
                    { id: 'high', label: 'Alto' },
                  ] as const
                ).map((q) => (
                  <button
                    key={q.id}
                    type="button"
                    onClick={() => onChangeGraphicsQuality(q.id)}
                    className={`min-h-[30px] rounded-lg px-2.5 text-[11px] font-medium ${
                      graphicsQuality === q.id
                        ? 'bg-emerald-600/30 text-emerald-200 border border-emerald-400/60'
                        : 'text-slate-400 hover:text-white'
                    }`}
                  >
                    {q.label}
                  </button>
                ))}
              </div>
            </div>
          )}
        </div>

        <div className="flex flex-wrap items-center justify-between gap-2 border-t border-slate-800 pt-3">
          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={onSaveScene}
              className="inline-flex min-h-[40px] items-center gap-1.5 rounded-xl border border-emerald-500/40 bg-emerald-600/20 px-3.5 text-xs font-semibold text-emerald-200 hover:bg-emerald-600/30"
            >
              <Save className="h-3.5 w-3.5" aria-hidden="true" />
              Guardar
            </button>
            {isFullscreen && (
              <button
                type="button"
                onClick={onExitFullscreen}
                className="inline-flex min-h-[40px] items-center gap-1.5 rounded-xl border border-slate-700 bg-[#06070d] px-3 text-xs text-slate-200 hover:border-slate-500"
              >
                <Minimize2 className="h-3.5 w-3.5" aria-hidden="true" />
                Salir pantalla completa
              </button>
            )}
          </div>
          <button
            type="button"
            onClick={onResume}
            className="inline-flex min-h-[40px] items-center gap-1.5 rounded-xl bg-violet-600 px-4 text-xs font-semibold text-white hover:bg-violet-500"
          >
            <Play className="h-3.5 w-3.5" aria-hidden="true" />
            Reanudar
          </button>
        </div>
      </div>
    </div>
  );
};
