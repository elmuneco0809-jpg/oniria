import React, { useMemo, useState } from 'react';
import { Film, Loader2, Plus, Sparkles, Trash2 } from 'lucide-react';
import type { DreamFusionProject, DreamRecord } from '../types/oniria';
import { localIntelligence } from '../services/localIntelligence';
import { createDreamFusionProject } from '../utils/dreamIntelligence';
import { ProvenanceLabel } from './ProvenanceLabel';

interface DreamFusionViewProps {
  dreams: DreamRecord[];
  fusions: DreamFusionProject[];
  isOnline?: boolean;
  onSaveFusion: (fusion: DreamFusionProject) => Promise<void>;
  onDeleteFusion: (id: string) => Promise<void>;
  onRequestAIConsent: (action: () => Promise<void>) => void;
  onOpenCartoon2D?: () => void;
}

export const DreamFusionView: React.FC<DreamFusionViewProps> = ({
  dreams,
  fusions,
  isOnline = true,
  onSaveFusion,
  onDeleteFusion,
  onRequestAIConsent,
  onOpenCartoon2D,
}) => {
  const selectableDreams = useMemo(
    () => dreams.filter((d) => d.entryLevel !== 'sin_recuerdo'),
    [dreams]
  );

  const [selectedIds, setSelectedIds] = useState<string[]>([]);
  const [format, setFormat] = useState<DreamFusionProject['format']>('historia');
  const [title, setTitle] = useState('');
  const [creativeDirection, setCreativeDirection] = useState('');
  const [combinedNarrative, setCombinedNarrative] = useState('');
  const [creativeNotes, setCreativeNotes] = useState('');
  const [loadingAI, setLoadingAI] = useState(false);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const [activeFusionId, setActiveFusionId] = useState<string | null>(fusions[0]?.id ?? null);

  const selectedDreams = useMemo(
    () => selectableDreams.filter((d) => selectedIds.includes(d.id)),
    [selectableDreams, selectedIds]
  );

  const activeFusion = useMemo(
    () => fusions.find((f) => f.id === activeFusionId) ?? null,
    [fusions, activeFusionId]
  );

  const toggleSelect = (id: string) => {
    setSelectedIds((prev) => (prev.includes(id) ? prev.filter((x) => x !== id) : [...prev, id]));
  };

  const handleGenerateWithGemini = () => {
    if (selectedDreams.length < 2) {
      setErrorMsg('Selecciona al menos 2 sueños para crear una Dream Fusion.');
      return;
    }
    onRequestAIConsent(async () => {
      setLoadingAI(true);
      setErrorMsg(null);
      try {
        const res = await localIntelligence.generateDreamFusion({
          dreams: selectedDreams.map((d) => ({
            title: d.title,
            date: d.date,
            narrative: d.correctedNarrative || d.originalNarrative,
          })),
          format,
          creativeDirection: creativeDirection.trim(),
        });
        setTitle(res.result.title);
        setCombinedNarrative(res.result.combinedNarrative);
        setCreativeNotes(res.result.creativeNotes);
      } catch (err) {
        setErrorMsg(err instanceof Error ? err.message : 'No se pudo generar la fusión creativa.');
      } finally {
        setLoadingAI(false);
      }
    });
  };

  const handleSaveManualOrAI = async () => {
    if (selectedDreams.length < 2) {
      setErrorMsg('Selecciona al menos 2 sueños origen para preservar la trazabilidad.');
      return;
    }
    const narrative =
      combinedNarrative.trim() ||
      selectedDreams
        .map((d) => `[Origen: ${d.title} (${d.date})]\n${d.correctedNarrative || d.originalNarrative}`)
        .join('\n\n---\n\n');
    const fusion = createDreamFusionProject({
      title: title.trim() || `Fusión: ${selectedDreams.map((d) => d.title).slice(0, 2).join(' + ')}`,
      format,
      sourceDreams: selectedDreams,
      combinedNarrative: narrative,
      creativeNotes,
    });
    await onSaveFusion(fusion);
    setActiveFusionId(fusion.id);
    setTitle('');
    setCombinedNarrative('');
    setCreativeNotes('');
    setSelectedIds([]);
    setErrorMsg(null);
  };

  return (
    <div className="space-y-6 pb-8">
      <header className="border-b border-slate-800/80 pb-5 flex flex-wrap items-end justify-between gap-3">
        <div>
          <h1 className="font-editorial text-4xl font-semibold text-white">Dream Fusion</h1>
          <p className="mt-1 text-sm text-slate-400">
            Combina fragmentos de dos o más sueños en una historia, guion o base para Dream Cartoon 2D.
            Cada obra queda etiquetada como ficción y conserva el rastreo de sus sueños origen.
          </p>
        </div>
        <ProvenanceLabel type="fictional" />
      </header>

      <div className="grid gap-6 lg:grid-cols-12">
        {/* Left: Creator & Source selector */}
        <section className="lg:col-span-7 rounded-2xl border border-slate-800 bg-[#0b1020]/90 p-5 space-y-4">
          <div className="space-y-2">
            <h2 className="text-sm font-medium text-slate-100">
              1. Selecciona 2 o más sueños origen ({selectedIds.length} seleccionados)
            </h2>
            {selectableDreams.length < 2 ? (
              <p className="text-xs text-slate-400 rounded-xl border border-slate-800 bg-slate-950/60 p-4">
                Necesitas al menos 2 sueños con relato en tu Diario Onírico para crear una Dream Fusion.
              </p>
            ) : (
              <div className="grid sm:grid-cols-2 gap-2 max-h-52 overflow-y-auto pr-1">
                {selectableDreams.map((d) => {
                  const checked = selectedIds.includes(d.id);
                  return (
                    <button
                      key={d.id}
                      type="button"
                      onClick={() => toggleSelect(d.id)}
                      className={`text-left rounded-xl border p-3 text-xs transition ${
                        checked
                          ? 'border-violet-400/70 bg-violet-500/20 text-white'
                          : 'border-slate-800 bg-slate-950/60 text-slate-300 hover:border-slate-700'
                      }`}
                    >
                      <p className="font-medium truncate">{d.title}</p>
                      <p className="text-[11px] text-slate-400 tabular-nums mt-0.5">{d.date}</p>
                    </button>
                  );
                })}
              </div>
            )}
          </div>

          <div className="grid sm:grid-cols-2 gap-3 text-xs">
            <label className="space-y-1">
              <span className="text-slate-400">Formato creativo</span>
              <select
                value={format}
                onChange={(e) => setFormat(e.target.value as DreamFusionProject['format'])}
                className="w-full min-h-[42px] rounded-xl border border-slate-700 bg-slate-950 px-3 text-slate-100"
              >
                <option value="historia">Historia narrativa combinada</option>
                <option value="guion">Guion cinematográfico</option>
                <option value="base_2d">Base para Dream Cartoon 2D</option>
              </select>
            </label>
            <label className="space-y-1">
              <span className="text-slate-400">Título de la obra ficticia</span>
              <input
                value={title}
                onChange={(e) => setTitle(e.target.value)}
                placeholder="Ej. Crónica del patio y el restaurante"
                className="w-full min-h-[42px] rounded-xl border border-slate-700 bg-slate-950 px-3 text-slate-100"
              />
            </label>
          </div>

          <label className="block space-y-1 text-xs">
            <span className="text-slate-400">Dirección creativa (opcional para Gemini)</span>
            <input
              value={creativeDirection}
              onChange={(e) => setCreativeDirection(e.target.value)}
              placeholder="Ej. Unir ambos escenarios mediante una puerta de madera con tono nostálgico"
              className="w-full min-h-[42px] rounded-xl border border-slate-700 bg-slate-950 px-3 text-slate-100"
            />
          </label>

          <div className="flex flex-wrap gap-2">
            <button
              type="button"
              disabled={selectedDreams.length < 2 || loadingAI || !isOnline}
              onClick={handleGenerateWithGemini}
              className="min-h-[44px] px-4 py-2 rounded-xl border border-violet-400/50 bg-violet-500/20 hover:bg-violet-500/30 disabled:opacity-45 text-xs font-medium text-violet-100 flex items-center gap-2"
            >
              {loadingAI ? <Loader2 className="w-4 h-4 animate-spin" /> : <Sparkles className="w-4 h-4" />}
              Tejer fusión con Gemini
            </button>
            <button
              type="button"
              disabled={selectedDreams.length < 2}
              onClick={() => void handleSaveManualOrAI()}
              className="min-h-[44px] px-4 py-2 rounded-xl bg-emerald-600 hover:bg-emerald-500 disabled:opacity-45 text-xs font-medium text-white flex items-center gap-2"
            >
              <Plus className="w-4 h-4" />
              Guardar Dream Fusion
            </button>
          </div>

          {errorMsg && (
            <p className="text-xs text-rose-300 bg-rose-950/35 border border-rose-400/30 rounded-xl px-3 py-2">
              {errorMsg}
            </p>
          )}

          <textarea
            value={combinedNarrative}
            onChange={(e) => setCombinedNarrative(e.target.value)}
            rows={6}
            placeholder="Aquí puedes escribir o editar libremente la obra combinada antes de guardarla…"
            className="w-full rounded-xl border border-slate-700 bg-slate-950/80 p-3.5 text-sm leading-relaxed text-slate-100 placeholder:text-slate-500 focus:border-violet-400 focus:outline-none"
          />
        </section>

        {/* Right: Saved Fusions archive & viewer */}
        <aside className="lg:col-span-5 space-y-4">
          <div className="rounded-2xl border border-slate-800 bg-[#0b1020]/90 p-5 space-y-3">
            <h2 className="text-sm font-medium text-slate-100">
              Fusiones creativas guardadas ({fusions.length})
            </h2>
            {fusions.length === 0 ? (
              <p className="text-xs text-slate-400">
                Aún no has creado ninguna Dream Fusion. Tus sueños originales nunca se modifican al crear una fusión.
              </p>
            ) : (
              <div className="space-y-2">
                {fusions.map((f) => (
                  <button
                    key={f.id}
                    type="button"
                    onClick={() => setActiveFusionId(f.id)}
                    className={`w-full text-left rounded-xl border p-3 text-xs transition ${
                      activeFusionId === f.id
                        ? 'border-violet-400/70 bg-violet-500/15 text-white'
                        : 'border-slate-800 bg-slate-950/60 text-slate-300'
                    }`}
                  >
                    <p className="font-medium">{f.title}</p>
                    <p className="text-[11px] text-slate-400 mt-0.5 tabular-nums">
                      {f.format} · {f.sourceFragments.length} sueños origen · {f.createdAt.slice(0, 10)}
                    </p>
                  </button>
                ))}
              </div>
            )}
          </div>

          {activeFusion && (
            <div className="rounded-2xl border border-slate-800 bg-[#0b1020]/90 p-5 space-y-3 text-xs">
              <div className="flex items-start justify-between gap-2">
                <div>
                  <h3 className="font-serif text-lg text-slate-100">{activeFusion.title}</h3>
                  <ProvenanceLabel type="fictional" />
                </div>
                <button
                  type="button"
                  onClick={async () => {
                    await onDeleteFusion(activeFusion.id);
                    setActiveFusionId(null);
                  }}
                  aria-label="Eliminar fusión"
                  className="min-h-[38px] min-w-[38px] rounded-lg border border-rose-500/30 bg-rose-950/30 flex items-center justify-center text-rose-300"
                >
                  <Trash2 className="w-3.5 h-3.5" />
                </button>
              </div>

              <div className="rounded-xl border border-slate-800 bg-slate-950/60 p-3 space-y-1">
                <p className="text-slate-400 font-medium">Trazabilidad de sueños origen:</p>
                {activeFusion.sourceFragments.map((sf) => (
                  <p key={sf.dreamId} className="text-slate-300 tabular-nums">
                    · «{sf.dreamTitle}» ({sf.dreamDate})
                  </p>
                ))}
              </div>

              <div className="whitespace-pre-wrap text-sm leading-relaxed text-slate-100 bg-slate-950/50 rounded-xl p-3.5 border border-slate-800">
                {activeFusion.combinedNarrative}
              </div>

              {onOpenCartoon2D && (
                <button
                  type="button"
                  onClick={onOpenCartoon2D}
                  className="min-h-[42px] w-full rounded-xl border border-violet-400/40 bg-violet-500/15 text-violet-100 flex items-center justify-center gap-2"
                >
                  <Film className="w-4 h-4" />
                  Abrir Dream Cartoon 2D Studio
                </button>
              )}
            </div>
          )}
        </aside>
      </div>
    </div>
  );
};
