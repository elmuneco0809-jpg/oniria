import React, { useMemo, useState } from 'react';
import { BarChart3, CalendarRange } from 'lucide-react';
import type { DreamRecord, MemoryItem } from '../types/oniria';
import { computeDetailedStatistics, ENTRY_LEVEL_LABELS } from '../utils/dreamIntelligence';

interface DreamStatisticsPanelProps {
  dreams: DreamRecord[];
  memories: MemoryItem[];
}

export const DreamStatisticsPanel: React.FC<DreamStatisticsPanelProps> = ({ dreams, memories }) => {
  const [rangeStart, setRangeStart] = useState('');
  const [rangeEnd, setRangeEnd] = useState('');

  const stats = useMemo(
    () => computeDetailedStatistics(dreams, memories, rangeStart || undefined, rangeEnd || undefined),
    [dreams, memories, rangeStart, rangeEnd]
  );

  const maxMonthly = Math.max(
    1,
    ...stats.monthlyDistribution.map((m) => m.dreams + m.noRecall)
  );

  return (
    <section
      aria-label="Estadísticas reales del archivo"
      className="rounded-2xl border border-slate-800 bg-slate-900/75 p-4 sm:p-5 space-y-5"
    >
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h3 className="font-serif text-lg text-slate-100 flex items-center gap-2">
            <BarChart3 className="w-4 h-4 text-emerald-300" />
            Estadísticas reales de tu archivo
          </h3>
          <p className="text-xs text-slate-400">
            Calculadas únicamente con tus registros locales · separa días sin recuerdo de días sin registro
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2 text-xs">
          <CalendarRange className="w-3.5 h-3.5 text-slate-400" />
          <input
            type="date"
            aria-label="Desde fecha"
            value={rangeStart}
            onChange={(e) => setRangeStart(e.target.value)}
            className="min-h-[38px] rounded-lg border border-slate-700 bg-slate-950 px-2 text-slate-200 tabular-nums"
          />
          <span className="text-slate-500">a</span>
          <input
            type="date"
            aria-label="Hasta fecha"
            value={rangeEnd}
            onChange={(e) => setRangeEnd(e.target.value)}
            className="min-h-[38px] rounded-lg border border-slate-700 bg-slate-950 px-2 text-slate-200 tabular-nums"
          />
          {(rangeStart || rangeEnd) && (
            <button
              type="button"
              onClick={() => {
                setRangeStart('');
                setRangeEnd('');
              }}
              className="text-violet-300 hover:underline px-1"
            >
              Limpiar
            </button>
          )}
        </div>
      </div>

      {/* Key metrics */}
      <div className="grid grid-cols-2 sm:grid-cols-4 gap-3 tabular-nums">
        <div className="rounded-xl border border-slate-800 bg-slate-950/60 p-3">
          <p className="text-[11px] text-slate-400">Sueños recordados</p>
          <p className="text-2xl font-semibold text-slate-100 mt-1">{stats.recordedDreamCount}</p>
        </div>
        <div className="rounded-xl border border-slate-800 bg-slate-950/60 p-3">
          <p className="text-[11px] text-slate-400">Días sin recuerdo</p>
          <p className="text-2xl font-semibold text-indigo-300 mt-1">{stats.noRecallDayCount}</p>
        </div>
        <div className="rounded-xl border border-slate-800 bg-slate-950/60 p-3">
          <p className="text-[11px] text-slate-400">Días sin registro</p>
          <p className="text-2xl font-semibold text-slate-300 mt-1">{stats.unrecordedCalendarDays}</p>
        </div>
        <div className="rounded-xl border border-slate-800 bg-slate-950/60 p-3">
          <p className="text-[11px] text-slate-400">Claridad / Intensidad</p>
          <p className="text-2xl font-semibold text-emerald-300 mt-1">
            {stats.avgClarity} / {stats.avgIntensity}
          </p>
        </div>
      </div>

      {/* Levels & special counts */}
      <div className="grid sm:grid-cols-2 gap-4 text-xs">
        <div className="rounded-xl border border-slate-800 bg-slate-950/55 p-3.5 space-y-2">
          <p className="font-medium text-slate-200">Por nivel personal de registro</p>
          <div className="space-y-1.5 tabular-nums">
            {(Object.keys(ENTRY_LEVEL_LABELS) as Array<keyof typeof ENTRY_LEVEL_LABELS>).map((lvl) => (
              <div key={lvl} className="flex items-center justify-between text-slate-300">
                <span>{ENTRY_LEVEL_LABELS[lvl]}</span>
                <span className="font-medium text-slate-100">{stats.entryLevelCounts[lvl]}</span>
              </div>
            ))}
          </div>
          <p className="text-[11px] text-slate-400 pt-1 border-t border-slate-800">
            Pesadillas confirmadas: {stats.nightmareCount} · Sueños lúcidos confirmados: {stats.lucidCount}
          </p>
        </div>

        {/* Monthly bar distribution */}
        <div className="rounded-xl border border-slate-800 bg-slate-950/55 p-3.5 space-y-2">
          <p className="font-medium text-slate-200">Distribución mensual</p>
          {stats.monthlyDistribution.length === 0 ? (
            <p className="text-slate-400">Aún no hay registros en el periodo seleccionado.</p>
          ) : (
            <div className="space-y-1.5 tabular-nums">
              {stats.monthlyDistribution.slice(-6).map((m) => (
                <div key={m.month} className="space-y-0.5">
                  <div className="flex justify-between text-[11px] text-slate-300">
                    <span>{m.month}</span>
                    <span>
                      {m.dreams} sueño(s){m.noRecall > 0 ? ` · ${m.noRecall} sin recuerdo` : ''}
                    </span>
                  </div>
                  <div className="h-2 rounded-full bg-slate-800 overflow-hidden flex">
                    <div
                      className="bg-violet-500 h-full"
                      style={{ width: `${(m.dreams / maxMonthly) * 100}%` }}
                    />
                    <div
                      className="bg-slate-500 h-full"
                      style={{ width: `${(m.noRecall / maxMonthly) * 100}%` }}
                    />
                  </div>
                </div>
              ))}
            </div>
          )}
        </div>
      </div>

      {/* Top recurring entities & emotions */}
      <div className="grid sm:grid-cols-3 gap-3 text-xs">
        <div className="rounded-xl border border-slate-800 bg-slate-950/55 p-3 space-y-1.5">
          <p className="font-medium text-slate-200">Personajes frecuentes</p>
          {stats.topCharacters.length === 0 ? (
            <p className="text-slate-500">Sin datos aún</p>
          ) : (
            stats.topCharacters.map((c) => (
              <div key={c.memory.id} className="flex justify-between text-slate-300 tabular-nums">
                <span>{c.memory.name}</span>
                <span>{c.count}</span>
              </div>
            ))
          )}
        </div>
        <div className="rounded-xl border border-slate-800 bg-slate-950/55 p-3 space-y-1.5">
          <p className="font-medium text-slate-200">Lugares frecuentes</p>
          {stats.topLocations.length === 0 ? (
            <p className="text-slate-500">Sin datos aún</p>
          ) : (
            stats.topLocations.map((l) => (
              <div key={l.memory.id} className="flex justify-between text-slate-300 tabular-nums">
                <span>{l.memory.name}</span>
                <span>{l.count}</span>
              </div>
            ))
          )}
        </div>
        <div className="rounded-xl border border-slate-800 bg-slate-950/55 p-3 space-y-1.5">
          <p className="font-medium text-slate-200">Emociones registradas</p>
          {stats.topEmotions.length === 0 ? (
            <p className="text-slate-500">Sin datos aún</p>
          ) : (
            stats.topEmotions.slice(0, 6).map((e) => (
              <div key={e.emotion} className="flex justify-between text-slate-300 tabular-nums">
                <span className="capitalize">{e.emotion}</span>
                <span>{e.count}</span>
              </div>
            ))
          )}
        </div>
      </div>
    </section>
  );
};
