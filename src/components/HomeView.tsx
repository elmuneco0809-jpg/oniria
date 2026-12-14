import React, { useState } from 'react';
import {
  AudioLines,
  ArrowRight,
  BookmarkCheck,
  BookmarkPlus,
  BookOpen,
  Clapperboard,
  Compass,
  EyeOff,
  Film,
  Layers,
  Library,
  Moon,
  Play,
  Plus,
  Sparkles,
  Wand2,
} from 'lucide-react';
import type { AppView, DreamRecord, ExperienceMode, OniriaSettings } from '../types/oniria';
import { CLASSIFICATION_LABELS, type ArchiveStatistics } from '../utils/dreamLogic';
import { ProvenanceLabel } from './ProvenanceLabel';

interface HomeViewProps {
  dreams: DreamRecord[];
  stats: ArchiveStatistics;
  settings: OniriaSettings;
  experienceMode: ExperienceMode;
  sushiDreamSaved?: boolean;
  onNavigate: (view: AppView, dreamId?: string) => void;
  onQuickCreateDream: () => void;
  onLaunchSushiDream?: () => void;
  onSaveSushiDream?: () => Promise<void>;
}

const HERO_IMAGE_PATH = `${import.meta.env.BASE_URL}src/assets/images/oniria_atmosphere_hero_1797033137633.jpg`;

export const HomeView: React.FC<HomeViewProps> = ({
  dreams,
  stats,
  settings,
  experienceMode,
  sushiDreamSaved = false,
  onNavigate,
  onQuickCreateDream,
  onLaunchSushiDream,
  onSaveSushiDream,
}) => {
  const [heroError, setHeroError] = useState(false);
  const [savingSushi, setSavingSushi] = useState(false);
  const latestDream = dreams[0] ?? null;
  const isLatestMasked =
    latestDream &&
    settings.hideDisturbingContent &&
    (latestDream.disturbingFlag || latestDream.classification === 'pesadilla');

  const isJournalMode = experienceMode === 'journal';

  const quickSpaces: Array<{
    id: AppView;
    title: string;
    meta: string;
    Icon: React.FC<{ className?: string }>;
  }> = [
    {
      id: 'cartoon2d',
      title: 'Dream Cartoon 2D',
      meta: 'Animación 2D',
      Icon: Clapperboard,
    },
    {
      id: 'atlas',
      title: 'Atlas onírico',
      meta: 'Constelación viva',
      Icon: Compass,
    },
    {
      id: 'director',
      title: 'Director',
      meta: `${stats.totalProductions} ${stats.totalProductions === 1 ? 'guion' : 'guiones'}`,
      Icon: Film,
    },
    {
      id: 'explorer3d',
      title: 'Explorador 3D',
      meta: 'Escenarios',
      Icon: Sparkles,
    },
    {
      id: 'narrator',
      title: 'Narrador',
      meta: 'Modo nocturno',
      Icon: Moon,
    },
    {
      id: 'reconstructions',
      title: 'Escenarios alt.',
      meta: `${stats.totalReconstructions} ${stats.totalReconstructions === 1 ? 'versión' : 'versiones'}`,
      Icon: Wand2,
    },
    {
      id: 'library',
      title: 'Biblioteca',
      meta: `${stats.totalMemories} ${stats.totalMemories === 1 ? 'elemento' : 'elementos'}`,
      Icon: Library,
    },
    {
      id: 'fusion',
      title: 'Dream Fusion',
      meta: 'Mezcla creativa',
      Icon: Layers,
    },
    {
      id: 'voicestudio',
      title: 'FER Voice Studio',
      meta: 'Voces neuronales',
      Icon: AudioLines,
    },
  ];

  return (
    <div className={isJournalMode ? 'space-y-6 pb-4' : 'space-y-8 pb-6'}>
      {/* Minimalist Atmospheric Hero */}
      <section className="relative overflow-hidden rounded-2xl border border-slate-700/35 bg-[#0b1020]">
        {!heroError ? (
          <img
            src={HERO_IMAGE_PATH}
            alt="Arquitectura nocturna sobre agua en niebla violeta y esmeralda"
            referrerPolicy="no-referrer"
            onError={() => setHeroError(true)}
            className="absolute inset-0 h-full w-full object-cover opacity-50"
          />
        ) : (
          <div
            aria-hidden="true"
            className="absolute inset-0 bg-gradient-to-br from-[#0d132b] via-[#13112b] to-[#081a1c]"
          />
        )}
        <div
          aria-hidden="true"
          className="absolute inset-0 bg-gradient-to-t from-[#06070d] via-[#06070d]/60 to-[#06070d]/25"
        />

        <div
          className={`relative z-10 flex flex-col justify-between gap-6 ${
            isJournalMode
              ? 'px-5 py-7'
              : 'px-8 py-11 lg:flex-row lg:items-end'
          }`}
        >
          <div className="max-w-xl space-y-2.5">
            <p className="text-[11px] font-medium tracking-[0.22em] text-emerald-300/90">
              FER STUDIOS · THE DREAM ARCHIVE
            </p>
            <h1
              className={`font-editorial font-semibold tracking-tight text-white ${
                isJournalMode ? 'text-4xl' : 'text-5xl sm:text-6xl'
              }`}
            >
              ONIRIA
            </h1>
            <p
              className={`font-editorial italic text-slate-200 ${
                isJournalMode ? 'text-xl' : 'text-2xl sm:text-3xl'
              }`}
            >
              «Un universo construido mientras duermes»
            </p>
          </div>

          <div className="flex flex-wrap items-center gap-3">
            <button
              type="button"
              onClick={onQuickCreateDream}
              className="inline-flex min-h-[46px] items-center gap-2 rounded-xl bg-violet-600 px-5 py-2.5 text-sm font-semibold text-white shadow-lg shadow-violet-950/50 transition-colors hover:bg-violet-500 whitespace-nowrap"
            >
              <Plus className="h-4 w-4" aria-hidden="true" />
              Registrar sueño
            </button>
            <button
              type="button"
              data-testid="home-open-cartoon-2d"
              onClick={() => onNavigate('cartoon2d')}
              className="inline-flex min-h-[46px] items-center gap-2 rounded-xl border border-emerald-400/50 bg-emerald-600/20 px-4 py-2.5 text-sm font-semibold text-emerald-100 transition-colors hover:bg-emerald-600/35 whitespace-nowrap"
            >
              <Clapperboard className="h-4 w-4 text-emerald-300" aria-hidden="true" />
              Dream Cartoon 2D
            </button>
            <button
              type="button"
              onClick={() => onNavigate('explorer3d')}
              className="inline-flex min-h-[46px] items-center gap-2 rounded-xl border border-slate-600/60 bg-[#06070d]/70 px-4 py-2.5 text-sm font-medium text-slate-100 transition-colors hover:border-emerald-400/50 hover:text-emerald-200 whitespace-nowrap"
            >
              Explorar 3D
            </button>
          </div>
        </div>
      </section>

      {/* Featured Reconstructed Dream: El restaurante de sushi (20 de enero de 2025) */}
      {onLaunchSushiDream && (
        <section
          data-testid="sushi-dream-home-card"
          className="rounded-2xl border border-emerald-500/35 bg-gradient-to-br from-[#0c1424] via-[#0d1122] to-[#08171b] p-5 sm:p-6"
        >
          <div className="flex flex-col justify-between gap-4 lg:flex-row lg:items-center">
            <div className="max-w-2xl space-y-2">
              <div className="flex flex-wrap items-center gap-2 text-[11px] font-medium">
                <span className="text-emerald-300">RECONSTRUCCIÓN LIVING DREAMS · 1ª PERSONA</span>
                <span className="text-slate-600" aria-hidden="true">·</span>
                <span className="font-mono text-slate-400">20 de enero de 2025</span>
              </div>
              <h2 className="font-editorial text-2xl font-semibold text-white">
                El restaurante de sushi
              </h2>
              <p className="text-sm leading-relaxed text-slate-300">
                Local de comida rápida muy iluminado, vitropiso blanco con manchas café claro,
                bancos de madera, tu hermana con su camiseta morada de lobo y mezclilla remangada,
                el hombre coreano de mandil y el sushi envuelto en pan para hornear.
              </p>
            </div>
            <div className="flex flex-wrap items-center gap-2.5">
              <button
                type="button"
                data-testid="home-launch-sushi-3d"
                onClick={onLaunchSushiDream}
                className="inline-flex min-h-[44px] items-center gap-2 rounded-xl bg-emerald-600 px-4 py-2 text-xs font-semibold text-white shadow-lg shadow-emerald-950/50 transition-colors hover:bg-emerald-500 whitespace-nowrap"
              >
                <Play className="h-3.5 w-3.5" aria-hidden="true" />
                Vivir en 3D (1ª persona)
              </button>
              {onSaveSushiDream && (
                <button
                  type="button"
                  data-testid="home-save-sushi-dream"
                  disabled={sushiDreamSaved || savingSushi}
                  onClick={async () => {
                    setSavingSushi(true);
                    try {
                      await onSaveSushiDream();
                    } finally {
                      setSavingSushi(false);
                    }
                  }}
                  className={`inline-flex min-h-[44px] items-center gap-2 rounded-xl border px-3.5 py-2 text-xs font-medium transition-colors whitespace-nowrap ${
                    sushiDreamSaved
                      ? 'border-emerald-500/40 bg-emerald-500/10 text-emerald-200'
                      : 'border-slate-600/70 bg-[#070b15]/80 text-slate-200 hover:border-violet-400 hover:text-white'
                  }`}
                >
                  {sushiDreamSaved ? (
                    <>
                      <BookmarkCheck className="h-3.5 w-3.5" aria-hidden="true" />
                      Guardado en tu Diario
                    </>
                  ) : (
                    <>
                      <BookmarkPlus className="h-3.5 w-3.5 text-violet-300" aria-hidden="true" />
                      {savingSushi ? 'Guardando…' : 'Guardar en mi Diario'}
                    </>
                  )}
                </button>
              )}
            </div>
          </div>
        </section>
      )}

      {/* Latest Dream + Compact Personal Metrics */}
      <section className={isJournalMode ? 'space-y-5' : 'grid gap-6 lg:grid-cols-12'}>
        {/* Latest Registered Dream */}
        <div
          className={`flex flex-col justify-between rounded-2xl border border-slate-700/35 oniria-glass p-5 sm:p-6 ${
            isJournalMode ? '' : 'lg:col-span-7'
          }`}
        >
          <div className="space-y-3.5">
            <div className="flex items-center justify-between gap-3">
              <h2 className="font-editorial text-2xl font-semibold text-slate-100">
                Último sueño registrado
              </h2>
              {latestDream && (
                <span className="font-mono text-xs text-slate-400 tabular-nums">
                  {latestDream.date} · {CLASSIFICATION_LABELS[latestDream.classification]}
                </span>
              )}
            </div>

            {latestDream ? (
              isLatestMasked ? (
                <div className="space-y-2 rounded-xl border border-slate-800/80 bg-[#06070d]/70 p-4">
                  <div className="flex items-center gap-2 text-sm text-amber-300">
                    <EyeOff className="h-4 w-4" aria-hidden="true" />
                    <span>Oculto por tu filtro de protección.</span>
                  </div>
                </div>
              ) : (
                <div className="space-y-2.5">
                  <h3 className="text-lg font-semibold text-white">{latestDream.title}</h3>
                  <ProvenanceLabel type="confirmed_memory" compact />
                  <p className="line-clamp-3 text-sm leading-relaxed text-slate-300">
                    {latestDream.originalNarrative}
                  </p>
                  <div className="flex flex-wrap items-center gap-x-3 gap-y-1 font-mono text-xs text-slate-400 tabular-nums">
                    <span>Claridad {latestDream.clarityLevel}/10</span>
                    <span aria-hidden="true">·</span>
                    <span>Intensidad {latestDream.emotionalIntensity}/10</span>
                    <span aria-hidden="true">·</span>
                    <span>Miedo {latestDream.fearLevel}/10</span>
                  </div>
                </div>
              )
            ) : (
              <div className="space-y-3 py-2">
                <p className="text-sm leading-relaxed text-slate-300">
                  Tu archivo comienza en silencio y vacío. Cada constelación y escenario nace
                  únicamente de tus recuerdos reales.
                </p>
                <button
                  type="button"
                  onClick={onQuickCreateDream}
                  className="inline-flex min-h-[44px] items-center gap-2 rounded-xl border border-violet-500/40 bg-violet-500/10 px-4 text-xs font-medium text-violet-200 hover:bg-violet-500/20"
                >
                  <Plus className="h-4 w-4" aria-hidden="true" />
                  Escribir o dictar tu primer sueño
                </button>
              </div>
            )}
          </div>

          {latestDream && (
            <div className="mt-5 flex flex-wrap items-center gap-4 border-t border-slate-800/70 pt-3.5">
              <button
                type="button"
                onClick={() => onNavigate('journal', latestDream.id)}
                className="inline-flex min-h-[40px] items-center gap-1.5 text-xs font-medium text-violet-300 hover:text-violet-200"
              >
                Abrir registro
                <ArrowRight className="h-3.5 w-3.5" aria-hidden="true" />
              </button>
              <button
                type="button"
                onClick={() => onNavigate('director', latestDream.id)}
                className="inline-flex min-h-[40px] items-center gap-1.5 text-xs font-medium text-emerald-300 hover:text-emerald-200"
              >
                Llevar al Director
              </button>
            </div>
          )}
        </div>

        {/* Compact Personal Metrics */}
        <div
          className={`rounded-2xl border border-slate-700/35 oniria-glass p-5 sm:p-6 ${
            isJournalMode ? '' : 'lg:col-span-5'
          }`}
        >
          <div className="flex items-center justify-between">
            <h2 className="font-editorial text-2xl font-semibold text-slate-100">
              Tu universo
            </h2>
            <span className="font-mono text-xs text-slate-400 tabular-nums">
              {stats.totalDreams} {stats.totalDreams === 1 ? 'registro' : 'registros'}
            </span>
          </div>

          <div className="mt-4 grid grid-cols-2 gap-3.5">
            <div className="border-b border-slate-800/70 pb-2.5">
              <p className="text-[11px] text-slate-400">Sueños</p>
              <p className="mt-0.5 font-mono text-2xl font-semibold text-white tabular-nums">
                {stats.totalDreams}
              </p>
            </div>
            <div className="border-b border-slate-800/70 pb-2.5">
              <p className="text-[11px] text-slate-400">Recuerdos</p>
              <p className="mt-0.5 font-mono text-2xl font-semibold text-emerald-300 tabular-nums">
                {stats.totalMemories}
              </p>
            </div>
            <div>
              <p className="text-[11px] text-slate-400">Claridad media</p>
              <p className="mt-0.5 font-mono text-xl font-semibold text-violet-300 tabular-nums">
                {stats.avgClarity}/10
              </p>
            </div>
            <div>
              <p className="text-[11px] text-slate-400">Intensidad media</p>
              <p className="mt-0.5 font-mono text-xl font-semibold text-slate-100 tabular-nums">
                {stats.avgEmotionalIntensity}/10
              </p>
            </div>
          </div>

          {stats.topRecurringMemories.length > 0 && (
            <div className="mt-4 border-t border-slate-800/70 pt-3">
              <p className="text-[11px] text-slate-400">Recurrentes</p>
              <div className="mt-1.5 flex flex-wrap gap-x-3 gap-y-1 text-xs text-slate-200">
                {stats.topRecurringMemories.slice(0, 4).map(({ memory, appearances }) => (
                  <button
                    key={memory.id}
                    type="button"
                    onClick={() => onNavigate('library')}
                    className="hover:text-emerald-300 transition-colors"
                  >
                    {memory.name}{' '}
                    <span className="font-mono text-slate-500 tabular-nums">({appearances})</span>
                  </button>
                ))}
              </div>
            </div>
          )}
        </div>
      </section>

      {/* Compact Studio Quick Access Grid */}
      <section className="space-y-3.5">
        <div className="flex items-center justify-between">
          <h2 className="font-editorial text-2xl font-semibold text-white">
            Estudio onírico
          </h2>
          <button
            type="button"
            onClick={() => onNavigate('journal')}
            className="inline-flex min-h-[36px] items-center gap-1.5 text-xs text-slate-400 hover:text-violet-300"
          >
            <BookOpen className="h-3.5 w-3.5" aria-hidden="true" />
            <span>Ver línea temporal</span>
          </button>
        </div>

        <div className={`grid gap-3 ${isJournalMode ? 'grid-cols-2' : 'grid-cols-2 lg:grid-cols-3'}`}>
          {quickSpaces.map(({ id, title, meta, Icon }) => (
            <button
              key={id}
              type="button"
              onClick={() => onNavigate(id)}
              className="group flex flex-col justify-between rounded-2xl border border-slate-700/35 oniria-glass p-4 text-left transition-colors hover:border-violet-500/45"
            >
              <div className="flex items-center justify-between gap-2">
                <Icon
                  className="h-4 w-4 text-violet-300 transition-colors group-hover:text-emerald-300"
                  aria-hidden="true"
                />
                <span className="font-mono text-[11px] text-slate-500 tabular-nums">{meta}</span>
              </div>
              <div className="mt-3 flex items-center justify-between gap-2">
                <span className="text-sm font-medium text-slate-100 group-hover:text-white">
                  {title}
                </span>
                <ArrowRight
                  className="h-3.5 w-3.5 text-slate-500 transition-transform group-hover:translate-x-0.5 group-hover:text-violet-300"
                  aria-hidden="true"
                />
              </div>
            </button>
          ))}
        </div>
      </section>
    </div>
  );
};
