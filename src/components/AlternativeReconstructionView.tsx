import React, { useEffect, useMemo, useState } from 'react';
import { EyeOff, Plus, Save, ShieldCheck, Sparkles, StopCircle, Trash2, Wand2 } from 'lucide-react';
import type {
  AlternativeReconstruction,
  DreamRecord,
  MemoryItem,
  OniriaSettings,
} from '../types/oniria';
import { createAlternativeFromDream } from '../utils/dreamLogic';
import { localIntelligence } from '../services/localIntelligence';
import { ProvenanceLabel } from './ProvenanceLabel';

interface AlternativeReconstructionViewProps {
  dreams: DreamRecord[];
  memories: MemoryItem[];
  reconstructions: AlternativeReconstruction[];
  settings: OniriaSettings;
  initialDreamId?: string | null;
  onSaveReconstruction: (rec: AlternativeReconstruction) => Promise<void>;
  onDeleteReconstruction: (id: string) => Promise<void>;
  onUpdateSettings: (patch: Partial<OniriaSettings>) => Promise<void>;
  onEmergencyStop: () => void;
  onRequestAIConsent: (action: () => Promise<void>) => void;
}

const LIGHTING_MOODS = [
  'Alba esmeralda serena',
  'Luz dorada de biblioteca',
  'Atardecer violeta cálido',
  'Claridad matinal sin sombras',
  'Cielo estrellado en calma',
];

export const AlternativeReconstructionView: React.FC<AlternativeReconstructionViewProps> = ({
  dreams,
  memories,
  reconstructions,
  settings,
  initialDreamId,
  onSaveReconstruction,
  onDeleteReconstruction,
  onUpdateSettings,
  onEmergencyStop,
  onRequestAIConsent,
}) => {
  const [sourceDreamId, setSourceDreamId] = useState<string>(initialDreamId || dreams[0]?.id || '');
  const [activeId, setActiveId] = useState<string | null>(reconstructions[0]?.id ?? null);

  const [draft, setDraft] = useState<AlternativeReconstruction | null>(reconstructions[0] ?? null);
  const [removeInput, setRemoveInput] = useState('');
  const [instructions, setInstructions] = useState(
    'Suavizar los elementos tensos, iluminar el espacio y crear un desenlace seguro y sereno.'
  );
  const [aiLoading, setAiLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [notice, setNotice] = useState<string | null>(null);

  const sourceDream = useMemo(
    () => dreams.find((d) => d.id === (draft?.sourceDreamId || sourceDreamId)) ?? null,
    [dreams, draft, sourceDreamId]
  );

  const characterMemories = useMemo(
    () => memories.filter((m) => m.category === 'personas' || m.category === 'animales'),
    [memories]
  );

  useEffect(() => {
    if (initialDreamId) {
      const target = dreams.find((d) => d.id === initialDreamId);
      if (target) {
        setSourceDreamId(target.id);
        const dup = createAlternativeFromDream(target);
        setDraft(dup);
        setActiveId(null);
        setNotice('Sueño duplicado en modo ficticio. Tu registro original permanece completamente intacto.');
      }
    }
  }, [initialDreamId, dreams]);

  const handleDuplicateDream = () => {
    const target = dreams.find((d) => d.id === sourceDreamId);
    if (!target) {
      setError('Selecciona un sueño de tu archivo para duplicarlo.');
      return;
    }
    const dup = createAlternativeFromDream(target);
    setDraft(dup);
    setActiveId(null);
    setError(null);
    setNotice('Duplicado creado con etiqueta permanente de «Contenido completamente ficticio».');
  };

  const handleRewriteWithAI = () => {
    if (!draft || !sourceDream) return;
    onRequestAIConsent(async () => {
      setAiLoading(true);
      setError(null);
      try {
        const res = await localIntelligence.reconstructAlternative({
          originalNarrative: sourceDream.originalNarrative,
          instructions,
          lightingMood: draft.lightingMood,
          removedElements: draft.removedElements,
          restoredCharacters: draft.restoredCharacters,
        });
        setDraft((prev) =>
          prev
            ? {
                ...prev,
                provenance: 'fictional',
                title: res.result.title || prev.title,
                modifiedNarrative: res.result.modifiedNarrative || prev.modifiedNarrative,
                changesSummary: res.result.changesSummary || prev.changesSummary,
                fictionalDialogue: res.result.suggestedDialogue || prev.fictionalDialogue,
              }
            : null
        );
        setNotice('Reconstrucción ficticia generada. El sueño original no ha sido modificado.');
      } catch (err) {
        setError(err instanceof Error ? err.message : 'No se pudo crear la reconstrucción alternativa.');
      } finally {
        setAiLoading(false);
      }
    });
  };

  const handleSave = async () => {
    if (!draft) return;
    const finalRecord: AlternativeReconstruction = {
      ...draft,
      provenance: 'fictional', // Permanently locked as fictional
      updatedAt: new Date().toISOString(),
    };
    await onSaveReconstruction(finalRecord);
    setActiveId(finalRecord.id);
    setDraft(finalRecord);
    setNotice('Reconstrucción alternativa guardada permanentemente como contenido ficticio.');
  };

  return (
    <div className="space-y-6 pb-8">
      {/* Header + Always-accessible Safety Controls */}
      <div className="flex flex-col gap-4 border-b border-slate-800/80 pb-5 lg:flex-row lg:items-end lg:justify-between">
        <div>
          <h1 className="font-editorial text-4xl font-semibold text-white">
            Reconstrucción Alternativa
          </h1>
          <p className="mt-1 text-sm text-slate-400">
            Duplica un sueño, transforma pesadillas, recupera personajes o cambia desenlaces sin
            alterar jamás tu recuerdo original.
          </p>
        </div>

        {/* Dedicated Safety Bar */}
        <div className="flex flex-wrap items-center gap-2">
          <button
            type="button"
            onClick={() => onUpdateSettings({ reducedIntensity: !settings.reducedIntensity })}
            className={`inline-flex min-h-[42px] items-center gap-1.5 rounded-xl border px-3.5 text-xs font-medium transition-colors ${
              settings.reducedIntensity
                ? 'border-emerald-400 bg-emerald-500/20 text-emerald-200'
                : 'border-slate-700 bg-[#0b1020] text-slate-300 hover:text-white'
            }`}
          >
            <ShieldCheck className="h-4 w-4" aria-hidden="true" />
            {settings.reducedIntensity ? 'Intensidad reducida' : 'Reducir intensidad'}
          </button>
          <button
            type="button"
            onClick={() =>
              onUpdateSettings({ hideDisturbingContent: !settings.hideDisturbingContent })
            }
            className={`inline-flex min-h-[42px] items-center gap-1.5 rounded-xl border px-3.5 text-xs font-medium transition-colors ${
              settings.hideDisturbingContent
                ? 'border-amber-400 bg-amber-500/20 text-amber-200'
                : 'border-slate-700 bg-[#0b1020] text-slate-300 hover:text-white'
            }`}
          >
            <EyeOff className="h-4 w-4" aria-hidden="true" />
            {settings.hideDisturbingContent
              ? 'Contenido perturbador oculto'
              : 'Ocultar perturbador'}
          </button>
          <button
            type="button"
            onClick={onEmergencyStop}
            className="inline-flex min-h-[42px] items-center gap-1.5 rounded-xl border border-rose-500/50 bg-rose-950/30 px-3.5 text-xs font-semibold text-rose-200 hover:bg-rose-900/40"
          >
            <StopCircle className="h-4 w-4" aria-hidden="true" />
            Detener experiencia
          </button>
        </div>
      </div>

      {dreams.length === 0 ? (
        <div className="rounded-2xl border border-slate-800/80 bg-[#0b1020]/85 p-10 text-center space-y-2">
          <Wand2 className="mx-auto h-7 w-7 text-amber-300" aria-hidden="true" />
          <h2 className="font-editorial text-2xl text-white">Sin sueños para duplicar aún</h2>
          <p className="mx-auto max-w-md text-sm text-slate-400">
            Cuando registres un sueño o pesadilla en tu Diario, podrás duplicarlo aquí para
            transformar su historia con total seguridad.
          </p>
        </div>
      ) : (
        <div className="grid gap-6 lg:grid-cols-12">
          {/* Left: Duplicate Dream & Saved Reconstructions */}
          <aside className="space-y-5 lg:col-span-4">
            <div className="rounded-2xl border border-slate-800/80 bg-[#0b1020]/90 p-5 space-y-4">
              <h2 className="font-editorial text-2xl font-semibold text-white">
                Duplicar sueño base
              </h2>
              <div>
                <label htmlFor="rec-source" className="block text-xs text-slate-300">
                  Elige el registro original (permanecerá intacto)
                </label>
                <select
                  id="rec-source"
                  value={sourceDreamId}
                  onChange={(e) => setSourceDreamId(e.target.value)}
                  className="mt-1.5 min-h-[44px] w-full rounded-xl border border-slate-700 bg-[#06070d] px-3 text-xs text-white"
                >
                  {dreams.map((d) => (
                    <option key={d.id} value={d.id}>
                      {d.date} — {d.title}
                    </option>
                  ))}
                </select>
              </div>
              <button
                type="button"
                onClick={handleDuplicateDream}
                className="inline-flex min-h-[46px] w-full items-center justify-center gap-2 rounded-xl bg-amber-600/85 px-4 text-xs font-semibold text-white hover:bg-amber-500"
              >
                <Plus className="h-4 w-4" aria-hidden="true" />
                Crear duplicado ficticio
              </button>
            </div>

            {reconstructions.length > 0 && (
              <div className="rounded-2xl border border-slate-800/80 bg-[#0b1020]/90 p-5 space-y-2.5">
                <h3 className="text-xs font-semibold text-slate-300">
                  Reconstrucciones guardadas ({reconstructions.length})
                </h3>
                {reconstructions.map((rec) => (
                  <div
                    key={rec.id}
                    className={`flex items-center justify-between gap-2 rounded-xl border px-3 py-2.5 ${
                      activeId === rec.id
                        ? 'border-amber-400/60 bg-[#111830]'
                        : 'border-slate-800 bg-[#06070d]/70'
                    }`}
                  >
                    <button
                      type="button"
                      onClick={() => {
                        setActiveId(rec.id);
                        setDraft(rec);
                      }}
                      className="min-w-0 flex-1 text-left"
                    >
                      <p className="truncate text-xs font-semibold text-slate-100">{rec.title}</p>
                      <p className="text-[11px] text-amber-300">Contenido ficticio</p>
                    </button>
                    <button
                      type="button"
                      aria-label={`Eliminar reconstrucción ${rec.title}`}
                      onClick={() => {
                        onDeleteReconstruction(rec.id);
                        if (activeId === rec.id) {
                          setDraft(null);
                          setActiveId(null);
                        }
                      }}
                      className="p-2 text-slate-500 hover:text-rose-300"
                    >
                      <Trash2 className="h-3.5 w-3.5" />
                    </button>
                  </div>
                ))}
              </div>
            )}
          </aside>

          {/* Right: Editor */}
          <section className="space-y-5 rounded-2xl border border-slate-800/80 bg-[#0b1020]/90 p-6 lg:col-span-8">
            {error && (
              <div role="alert" className="rounded-xl border border-rose-500/40 bg-rose-950/30 px-4 py-3 text-xs text-rose-200">
                {error}
              </div>
            )}
            {notice && (
              <div role="status" className="rounded-xl border border-emerald-500/40 bg-emerald-950/25 px-4 py-3 text-xs text-emerald-200">
                {notice}
              </div>
            )}

            {!draft ? (
              <div className="py-12 text-center space-y-2">
                <p className="font-editorial text-2xl text-white">
                  Selecciona o duplica un sueño para comenzar
                </p>
                <p className="text-xs text-slate-400">
                  Todas las versiones alternativas se etiquetan permanentemente como contenido
                  ficticio.
                </p>
              </div>
            ) : (
              <div className="space-y-5">
                <div className="flex flex-wrap items-center justify-between gap-3 border-b border-slate-800/80 pb-4">
                  <div className="space-y-1">
                    <ProvenanceLabel type="fictional" />
                    <input
                      type="text"
                      value={draft.title}
                      onChange={(e) => setDraft({ ...draft, title: e.target.value })}
                      aria-label="Título de la reconstrucción alternativa"
                      className="block w-full bg-transparent font-editorial text-3xl font-semibold text-white focus:outline-none"
                    />
                  </div>
                  <button
                    type="button"
                    onClick={handleSave}
                    className="inline-flex min-h-[44px] items-center gap-2 rounded-xl bg-violet-600 px-5 text-xs font-semibold text-white hover:bg-violet-500"
                  >
                    <Save className="h-4 w-4" aria-hidden="true" />
                    Guardar versión ficticia
                  </button>
                </div>

                {/* Transform Controls */}
                <div className="grid gap-4 sm:grid-cols-2">
                  <div>
                    <label htmlFor="rec-light" className="block text-xs text-slate-300">
                      Nueva iluminación y atmósfera
                    </label>
                    <select
                      id="rec-light"
                      value={draft.lightingMood}
                      onChange={(e) => setDraft({ ...draft, lightingMood: e.target.value })}
                      className="mt-1.5 min-h-[42px] w-full rounded-xl border border-slate-700 bg-[#06070d] px-3 text-xs text-white"
                    >
                      {LIGHTING_MOODS.map((m) => (
                        <option key={m} value={m}>
                          {m}
                        </option>
                      ))}
                    </select>
                  </div>

                  <div>
                    <div className="flex justify-between text-xs">
                      <label htmlFor="rec-intensity" className="text-slate-300">
                        Intensidad emocional objetivo
                      </label>
                      <span className="font-mono text-emerald-300 tabular-nums">
                        {draft.intensityLevel}/10
                      </span>
                    </div>
                    <input
                      id="rec-intensity"
                      type="range"
                      min={1}
                      max={10}
                      value={draft.intensityLevel}
                      onChange={(e) =>
                        setDraft({ ...draft, intensityLevel: Number(e.target.value) })
                      }
                      className="mt-3 w-full accent-emerald-500"
                    />
                  </div>
                </div>

                {/* Remove Frightening Elements */}
                <div className="space-y-2">
                  <label htmlFor="rec-remove" className="block text-xs text-slate-300">
                    Eliminar elementos aterradores o incómodos
                  </label>
                  <div className="flex gap-2">
                    <input
                      id="rec-remove"
                      type="text"
                      value={removeInput}
                      onChange={(e) => setRemoveInput(e.target.value)}
                      placeholder="Ej. Sombra en el pasillo, puerta cerrada…"
                      className="min-h-[40px] flex-1 rounded-xl border border-slate-700 bg-[#06070d] px-3 text-xs text-white"
                    />
                    <button
                      type="button"
                      onClick={() => {
                        if (!removeInput.trim()) return;
                        setDraft({
                          ...draft,
                          removedElements: [...draft.removedElements, removeInput.trim()],
                        });
                        setRemoveInput('');
                      }}
                      className="min-h-[40px] rounded-xl border border-slate-700 px-3 text-xs text-slate-200 hover:border-amber-400"
                    >
                      Añadir
                    </button>
                  </div>
                  {draft.removedElements.length > 0 && (
                    <p className="text-xs text-slate-400">
                      Elementos retirados: {draft.removedElements.join(' · ')}
                    </p>
                  )}
                </div>

                {/* Restore Characters */}
                {characterMemories.length > 0 && (
                  <div className="space-y-2">
                    <span className="text-xs text-slate-300">
                      Recuperar o invitar personajes de tu Biblioteca
                    </span>
                    <div className="flex flex-wrap gap-1.5">
                      {characterMemories.map((c) => {
                        const included = draft.restoredCharacters.includes(c.name);
                        return (
                          <button
                            key={c.id}
                            type="button"
                            onClick={() =>
                              setDraft({
                                ...draft,
                                restoredCharacters: included
                                  ? draft.restoredCharacters.filter((n) => n !== c.name)
                                  : [...draft.restoredCharacters, c.name],
                              })
                            }
                            className={`min-h-[36px] rounded-lg border px-3 text-xs ${
                              included
                                ? 'border-emerald-400 bg-emerald-500/15 text-emerald-200'
                                : 'border-slate-800 bg-[#06070d] text-slate-400'
                            }`}
                          >
                            {included ? '✓ ' : '+ '}
                            {c.name}
                          </button>
                        );
                      })}
                    </div>
                  </div>
                )}

                {/* AI Assisted Rewrite */}
                <div className="rounded-xl border border-amber-500/25 bg-[#06070d] p-4 space-y-2.5">
                  <label htmlFor="rec-instr" className="block text-xs font-medium text-amber-200">
                    Dirección de transformación (opcional)
                  </label>
                  <div className="flex flex-col gap-2 sm:flex-row">
                    <input
                      id="rec-instr"
                      type="text"
                      value={instructions}
                      onChange={(e) => setInstructions(e.target.value)}
                      className="min-h-[42px] flex-1 rounded-xl border border-slate-700 bg-[#0b1020] px-3 text-xs text-white"
                    />
                    <button
                      type="button"
                      onClick={handleRewriteWithAI}
                      disabled={aiLoading}
                      className="inline-flex min-h-[42px] items-center justify-center gap-2 rounded-xl border border-amber-400/50 bg-amber-500/15 px-4 text-xs font-semibold text-amber-200 hover:bg-amber-500/25 disabled:opacity-40 whitespace-nowrap"
                    >
                      <Sparkles className="h-4 w-4" aria-hidden="true" />
                      {aiLoading ? 'Transformando…' : 'Crear versión alternativa (local)'}
                    </button>
                  </div>
                </div>

                {/* Modified Narrative */}
                <div>
                  <label htmlFor="rec-narrative" className="block text-xs font-medium text-slate-300">
                    Relato alternativo (etiquetado permanentemente como ficción)
                  </label>
                  <textarea
                    id="rec-narrative"
                    rows={7}
                    value={draft.modifiedNarrative}
                    onChange={(e) => setDraft({ ...draft, modifiedNarrative: e.target.value })}
                    className="mt-1.5 w-full rounded-xl border border-slate-700 bg-[#06070d] p-4 text-sm leading-relaxed text-slate-100 focus:border-amber-400 focus:outline-none"
                  />
                </div>

                {/* Fictional Dialogue */}
                <div>
                  <label htmlFor="rec-dialogue" className="block text-xs font-medium text-slate-300">
                    Conversación ficticia opcional
                  </label>
                  <textarea
                    id="rec-dialogue"
                    rows={3}
                    value={draft.fictionalDialogue}
                    onChange={(e) => setDraft({ ...draft, fictionalDialogue: e.target.value })}
                    placeholder="Escribe una conversación pendiente o una despedida serena dentro de esta versión ficticia…"
                    className="mt-1.5 w-full rounded-xl border border-slate-700 bg-[#06070d] p-3.5 text-sm text-slate-200 placeholder:text-slate-600 focus:border-amber-400 focus:outline-none"
                  />
                </div>
              </div>
            )}
          </section>
        </div>
      )}
    </div>
  );
};
