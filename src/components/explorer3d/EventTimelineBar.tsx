import React from 'react';
import {
  Clapperboard,
  Compass,
  Pause,
  Play,
  RotateCcw,
  SkipBack,
  SkipForward,
  Sparkles,
} from 'lucide-react';
import type { DreamExperienceEvent, DreamExperienceMode } from '../../types/oniria';

interface EventTimelineBarProps {
  events: DreamExperienceEvent[];
  currentTime: number;
  totalDuration: number;
  playing: boolean;
  speed: number;
  mode: DreamExperienceMode;
  isFullscreen?: boolean;
  onTogglePlay: () => void;
  onReset: () => void;
  onSeek: (time: number) => void;
  onStepPrev: () => void;
  onStepNext: () => void;
  onCycleSpeed: () => void;
  onChangeMode: (mode: DreamExperienceMode) => void;
}

const MODE_OPTIONS: Array<{
  id: DreamExperienceMode;
  label: string;
  shortLabel: string;
  icon: React.ComponentType<{ className?: string }>;
}> = [
  { id: 'exploracion_libre', label: 'Exploración libre', shortLabel: 'Libre', icon: Compass },
  { id: 'recreacion_interactiva', label: 'Recreación viva', shortLabel: 'Viva', icon: Sparkles },
  { id: 'cinematografico', label: 'Cinematográfico', shortLabel: 'Cine', icon: Clapperboard },
];

function formatSec(sec: number): string {
  const s = Math.max(0, Math.floor(sec));
  const m = Math.floor(s / 60);
  const rem = s % 60;
  return `${m}:${rem.toString().padStart(2, '0')}`;
}

export const EventTimelineBar: React.FC<EventTimelineBarProps> = ({
  events,
  currentTime,
  totalDuration,
  playing,
  speed,
  mode,
  isFullscreen = false,
  onTogglePlay,
  onReset,
  onSeek,
  onStepPrev,
  onStepNext,
  onCycleSpeed,
  onChangeMode,
}) => {
  const activeEvent = events.find(
    (e) => e.enabled !== false && currentTime >= e.startTime && currentTime <= e.startTime + e.duration
  );

  return (
    <div
      data-testid="event-timeline-bar"
      onPointerDown={(e) => e.stopPropagation()}
      className={`rounded-xl border border-slate-700/80 bg-[#06070d]/92 px-3 py-2 text-xs text-slate-200 ${
        isFullscreen ? 'w-[min(92vw,680px)]' : 'w-full'
      }`}
    >
      <div className="flex flex-wrap items-center justify-between gap-2">
        {/* Transport Controls */}
        <div className="flex items-center gap-1">
          <button
            type="button"
            onClick={onReset}
            aria-label="Reiniciar experiencia"
            className="inline-flex h-8 w-8 items-center justify-center rounded-lg border border-slate-700/80 bg-[#0c1120] text-slate-300 hover:border-violet-400 hover:text-white"
          >
            <RotateCcw className="h-3.5 w-3.5" aria-hidden="true" />
          </button>
          <button
            type="button"
            onClick={onStepPrev}
            aria-label="Evento anterior"
            className="inline-flex h-8 w-8 items-center justify-center rounded-lg border border-slate-700/80 bg-[#0c1120] text-slate-300 hover:border-violet-400 hover:text-white"
          >
            <SkipBack className="h-3.5 w-3.5" aria-hidden="true" />
          </button>
          <button
            type="button"
            onClick={onTogglePlay}
            aria-label={playing ? 'Pausar experiencia' : 'Reproducir experiencia'}
            data-testid="timeline-play-toggle"
            className="inline-flex h-8 items-center gap-1.5 rounded-lg border border-emerald-400/60 bg-emerald-500/20 px-3 font-medium text-emerald-100 hover:bg-emerald-500/30"
          >
            {playing ? (
              <>
                <Pause className="h-3.5 w-3.5" aria-hidden="true" />
                <span>Pausa</span>
              </>
            ) : (
              <>
                <Play className="h-3.5 w-3.5" aria-hidden="true" />
                <span>Reproducir</span>
              </>
            )}
          </button>
          <button
            type="button"
            onClick={onStepNext}
            aria-label="Siguiente evento"
            className="inline-flex h-8 w-8 items-center justify-center rounded-lg border border-slate-700/80 bg-[#0c1120] text-slate-300 hover:border-violet-400 hover:text-white"
          >
            <SkipForward className="h-3.5 w-3.5" aria-hidden="true" />
          </button>
          <button
            type="button"
            onClick={onCycleSpeed}
            aria-label="Cambiar velocidad de reproducción"
            className="inline-flex h-8 min-w-[42px] items-center justify-center rounded-lg border border-slate-700/80 bg-[#0c1120] px-2 font-mono text-[11px] text-slate-200 hover:border-violet-400"
          >
            {speed}x
          </button>
        </div>

        {/* Active Event Label */}
        <div className="min-w-0 flex-1 truncate px-1 text-[11px] text-slate-300">
          {activeEvent ? (
            <span>
              <span className="font-semibold text-violet-200">{activeEvent.sceneName}:</span>{' '}
              {activeEvent.title}
            </span>
          ) : (
            <span className="text-slate-400">
              {events.length > 0
                ? `${events.length} eventos listos · Pulsa Reproducir o desplaza la línea temporal`
                : 'Sin eventos cronológicos en este escenario'}
            </span>
          )}
        </div>

        {/* 3 Experience Modes */}
        <div className="flex items-center gap-1" role="group" aria-label="Modo de experiencia">
          {MODE_OPTIONS.map((opt) => {
            const Icon = opt.icon;
            const active = mode === opt.id;
            return (
              <button
                key={opt.id}
                type="button"
                data-testid={`mode-${opt.id}`}
                onClick={() => onChangeMode(opt.id)}
                className={`inline-flex h-8 items-center gap-1 rounded-lg border px-2 text-[11px] font-medium transition-colors ${
                  active
                    ? 'border-violet-400 bg-violet-500/25 text-white'
                    : 'border-slate-700/80 bg-[#0c1120] text-slate-400 hover:text-slate-200'
                }`}
              >
                <Icon className="h-3 w-3" aria-hidden="true" />
                <span className="hidden md:inline">{opt.label}</span>
                <span className="md:hidden">{opt.shortLabel}</span>
              </button>
            );
          })}
        </div>
      </div>

      {/* Deterministic Scrubber with Event Markers */}
      <div className="mt-2 flex items-center gap-2.5">
        <span className="w-9 font-mono text-[11px] text-slate-300">{formatSec(currentTime)}</span>
        <div className="relative flex flex-1 items-center">
          <input
            type="range"
            aria-label="Línea temporal de eventos"
            data-testid="timeline-scrubber"
            min={0}
            max={Math.max(1, totalDuration)}
            step={0.1}
            value={Math.min(totalDuration, currentTime)}
            onChange={(e) => onSeek(Number(e.target.value))}
            className="h-1.5 w-full cursor-pointer accent-emerald-400"
          />
          {totalDuration > 0 &&
            events.map((ev) => {
              const pct = Math.max(0, Math.min(100, (ev.startTime / totalDuration) * 100));
              return (
                <span
                  key={ev.id}
                  title={`${ev.title} (${formatSec(ev.startTime)})`}
                  style={{ left: `${pct}%` }}
                  className="pointer-events-none absolute top-1/2 h-2.5 w-1 -translate-y-1/2 rounded-full bg-violet-400/80"
                />
              );
            })}
        </div>
        <span className="w-9 text-right font-mono text-[11px] text-slate-400">
          {formatSec(totalDuration)}
        </span>
      </div>
    </div>
  );
};
