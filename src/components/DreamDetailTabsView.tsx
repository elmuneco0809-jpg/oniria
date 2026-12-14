import React, { useMemo, useState } from 'react';
import {
  ArrowLeft,
  BookOpen,
  Box,
  Download,
  Edit3,
  Film,
  GitBranch,
  History,
  Link2,
  Lock,
  Plus,
  Sparkles,
  Star,
  Trash2,
  Users,
  Volume2,
  Wand2,
} from 'lucide-react';
import type {
  AlternativeReconstruction,
  CinemaProduction,
  DreamRecord,
  ExplorerSceneState,
  MemoryItem,
  NarrationRecord,
  OniriaSettings,
} from '../types/oniria';
import type { CartoonProduction } from '../engine2d/types';
import {
  appendUserExtension,
  computeCrossDreamConnections,
  ENTRY_LEVEL_LABELS,
  getCategoryLabel,
  PROVENANCE_TIER_LABELS,
} from '../utils/dreamIntelligence';
import { safeUpdateDream } from '../utils/dreamLogic';

type DetailTab = 'relato' | 'memoria' | 'conexiones' | 'analisis' | 'producciones' | 'historial';
type NarrativeVersionKey = 'original' | 'corrected' | 'extensions' | 'adaptation' | 'screenplay';

interface DreamDetailTabsViewProps {
  dream: DreamRecord;
  allDreams: DreamRecord[];
  memories: MemoryItem[];
  productions: CinemaProduction[];
  cartoonProductions: CartoonProduction[];
  scenes3d: ExplorerSceneState[];
  narrations: NarrationRecord[];
  reconstructions: AlternativeReconstruction[];
  settings: OniriaSettings;
  onBack: () => void;
  onEdit: (dream: DreamRecord) => void;
  onSaveDream: (dream: DreamRecord) => Promise<void>;
  onDeleteDream: (id: string) => Promise<void>;
  onSelectDream: (dream: DreamRecord) => void;
  onOpenAtlas: () => void;
  onLaunchCartoon2D: (dream: DreamRecord) => void;
  onLaunchDirector: (dream: DreamRecord) => void;
  onLaunchExplorer3D: (dream: DreamRecord) => void;
  onLaunchNarrator: (dream: DreamRecord) => void;
  onLaunchReconstruction: (dream: DreamRecord) => void;
}

export const DreamDetailTabsView: React.FC<DreamDetailTabsViewProps> = ({
  dream,
  allDreams,
  memories,
  productions,
  cartoonProductions,
  scenes3d,
  narrations,
  reconstructions,
  settings,
  onBack,
  onEdit,
  onSaveDream,
  onDeleteDream,
  onSelectDream,
  onOpenAtlas,
  onLaunchCartoon2D,
  onLaunchDirector,
  onLaunchExplorer3D,
  onLaunchNarrator,
  onLaunchReconstruction,
}) => {
  const [activeTab, setActiveTab] = useState<DetailTab>('relato');
  const [narrativeVersion, setNarrativeVersion] = useState<NarrativeVersionKey>(
    dream.correctedNarrative && dream.correctedNarrative !== dream.originalNarrative
      ? 'corrected'
      : 'original'
  );
  const [extensionDraft, setExtensionDraft] = useState('');
  const [activeQuestion, setActiveQuestion] = useState<string | null>(null);
  const [confirmDelete, setConfirmDelete] = useState(false);

  // Emotional moments quick editor
  const [duringDream, setDuringDream] = useState(dream.emotionalMoments?.duringDream ?? '');
  const [onWaking, setOnWaking] = useState(dream.emotionalMoments?.onWaking ?? '');
  const [onRecallingLater, setOnRecallingLater] = useState(
    dream.emotionalMoments?.onRecallingLater ?? ''
  );
  const [savedMomentsBanner, setSavedMomentsBanner] = useState(false);

  const linkedMemories = useMemo(
    () => memories.filter((m) => dream.memoryIds.includes(m.id)),
    [memories, dream.memoryIds]
  );

  const connections = useMemo(() => {
    if (dream.connections && dream.connections.length > 0) return dream.connections;
    return computeCrossDreamConnections(dream, allDreams, memories);
  }, [dream, allDreams, memories]);

  const linkedCartoon = useMemo(
    () => cartoonProductions.filter((p) => p.dreamId === dream.id),
    [cartoonProductions, dream.id]
  );
  const linkedDirector = useMemo(
    () => productions.filter((p) => p.dreamId === dream.id),
    [productions, dream.id]
  );
  const linkedScenes3D = useMemo(
    () => scenes3d.filter((s) => s.dreamId === dream.id),
    [scenes3d, dream.id]
  );
  const linkedNarrations = useMemo(
    () => narrations.filter((n) => n.sourceDreamIds.includes(dream.id)),
    [narrations, dream.id]
  );
  const linkedAlts = useMemo(
    () => reconstructions.filter((r) => r.sourceDreamId === dream.id),
    [reconstructions, dream.id]
  );

  const handleToggleFavorite = async () => {
    await onSaveDream(safeUpdateDream(dream, { isFavorite: !dream.isFavorite }, false));
  };

  const handleAddExtension = async () => {
    if (!extensionDraft.trim()) return;
    const updated = appendUserExtension(dream, extensionDraft.trim(), activeQuestion ?? undefined);
    await onSaveDream(updated);
    setExtensionDraft('');
    setActiveQuestion(null);
    setNarrativeVersion('extensions');
  };

  const handleSaveEmotionalMoments = async () => {
    const updated = safeUpdateDream(
      dream,
      {
        emotionalMoments: {
          duringDream: duringDream.trim() || undefined,
          onWaking: onWaking.trim() || undefined,
          onRecallingLater: onRecallingLater.trim() || undefined,
        },
      },
      false
    );
    await onSaveDream(updated);
    setSavedMomentsBanner(true);
    setTimeout(() => setSavedMomentsBanner(false), 2200);
  };

  const exportSingleDream = (format: 'txt' | 'json') => {
    const safeName = dream.title.toLowerCase().replace(/[^a-z0-9]+/g, '-').slice(0, 40) || 'sueno';
    let content = '';
    let mime = 'text/plain;charset=utf-8';
    if (format === 'json') {
      content = JSON.stringify(dream, null, 2);
      mime = 'application/json;charset=utf-8';
    } else {
      content = [
        `ONIRIA — ARCHIVO PERSONAL DE SUEÑOS`,
        `Título: ${dream.title}`,
        `Fecha: ${dream.date}${dream.recordedTime ? ` · ${dream.recordedTime}` : ''}`,
        `Nivel: ${ENTRY_LEVEL_LABELS[dream.entryLevel ?? 'sueno_completo']}`,
        `Categoría: ${getCategoryLabel(dream.primaryCategory || dream.classification)}`,
        ``,
        `--- RELATO ORIGINAL (INMUTABLE) ---`,
        dream.originalNarrative,
        dream.correctedNarrative && dream.correctedNarrative !== dream.originalNarrative
          ? `\n--- RELATO CORREGIDO (CORRECCIÓN LINGÜÍSTICA) ---\n${dream.correctedNarrative}`
          : '',
        dream.userExtensions && dream.userExtensions.length > 0
          ? `\n--- AMPLIACIONES DEL USUARIO ---\n${dream.userExtensions
              .map((ex) => `[${ex.addedAt.slice(0, 10)}] ${ex.text}`)
              .join('\n\n')}`
          : '',
      ]
        .filter(Boolean)
        .join('\n');
    }

    const blob = new Blob([content], { type: mime });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `oniria-${dream.date}-${safeName}.${format}`;
    a.click();
    URL.revokeObjectURL(url);
  };

  const tabs: Array<{ id: DetailTab; label: string; icon: React.ReactNode }> = [
    { id: 'relato', label: 'Relato', icon: <BookOpen className="w-3.5 h-3.5" /> },
    { id: 'memoria', label: `Personajes y lugares (${linkedMemories.length})`, icon: <Users className="w-3.5 h-3.5" /> },
    { id: 'conexiones', label: `Conexiones (${connections.length})`, icon: <Link2 className="w-3.5 h-3.5" /> },
    { id: 'analisis', label: 'Análisis', icon: <Sparkles className="w-3.5 h-3.5" /> },
    { id: 'producciones', label: 'Producciones', icon: <Film className="w-3.5 h-3.5" /> },
    { id: 'historial', label: `Historial (${dream.versionHistory?.length ?? 1})`, icon: <History className="w-3.5 h-3.5" /> },
  ];

  const categoriesLine = [
    getCategoryLabel(dream.primaryCategory || dream.classification),
    ...(dream.secondaryCategories ?? []).map(getCategoryLabel),
  ].join(' · ');

  return (
    <article className="space-y-4">
      {/* Top action bar */}
      <div className="flex flex-wrap items-center justify-between gap-2">
        <button
          type="button"
          onClick={onBack}
          className="min-h-[44px] px-3 py-2 rounded-xl border border-slate-800 bg-slate-900/70 hover:bg-slate-800 text-xs text-slate-200 flex items-center gap-1.5"
        >
          <ArrowLeft className="w-4 h-4" />
          Volver al archivo
        </button>

        <div className="flex flex-wrap items-center gap-2">
          <button
            type="button"
            onClick={() => void handleToggleFavorite()}
            className={`min-h-[44px] px-3 py-2 rounded-xl border text-xs flex items-center gap-1.5 ${
              dream.isFavorite
                ? 'border-amber-400/50 bg-amber-500/15 text-amber-200'
                : 'border-slate-800 bg-slate-900/70 text-slate-300'
            }`}
          >
            <Star className={`w-3.5 h-3.5 ${dream.isFavorite ? 'fill-amber-300 text-amber-300' : ''}`} />
            {dream.isFavorite ? 'Favorito' : 'Marcar favorito'}
          </button>
          <button
            type="button"
            onClick={() => exportSingleDream('txt')}
            className="min-h-[44px] px-3 py-2 rounded-xl border border-slate-800 bg-slate-900/70 text-xs text-slate-300 flex items-center gap-1.5"
          >
            <Download className="w-3.5 h-3.5" />
            .txt
          </button>
          <button
            type="button"
            onClick={() => exportSingleDream('json')}
            className="min-h-[44px] px-3 py-2 rounded-xl border border-slate-800 bg-slate-900/70 text-xs text-slate-300 flex items-center gap-1.5"
          >
            <Download className="w-3.5 h-3.5" />
            .json
          </button>
          <button
            type="button"
            onClick={() => onEdit(dream)}
            className="min-h-[44px] px-3 py-2 rounded-xl border border-violet-400/40 bg-violet-500/15 text-xs text-violet-100 flex items-center gap-1.5"
          >
            <Edit3 className="w-3.5 h-3.5" />
            Editar ficha
          </button>
        </div>
      </div>

      {/* Header card with clean metadata line */}
      <header className="rounded-2xl border border-slate-800 bg-slate-900/70 p-5 space-y-2">
        <div className="flex flex-wrap items-center justify-between gap-2 text-xs text-slate-400 tabular-nums">
          <span>
            {dream.recordNumber ? `#${dream.recordNumber} · ` : ''}
            {dream.date}
            {dream.recordedTime ? ` · ${dream.recordedTime}` : ''}
            {' · '}
            {ENTRY_LEVEL_LABELS[dream.entryLevel ?? 'sueno_completo']}
            {dream.dreamerName ? ` · Soñante: ${dream.dreamerName}` : ''}
          </span>
          <span className="text-emerald-300 flex items-center gap-1">
            <Lock className="w-3 h-3" />
            Recuerdo original protegido
          </span>
        </div>

        <h1 className="font-serif text-2xl sm:text-3xl text-slate-100">{dream.title}</h1>

        <p className="text-xs text-slate-300">
          {categoriesLine} · Claridad {dream.clarityLevel}/10 · Intensidad {dream.emotionalIntensity}/10
          {dream.isLucidConfirmed ? ' · Lucidez confirmada' : ''}
        </p>

        {dream.alternativeTitles && dream.alternativeTitles.length > 0 && (
          <p className="text-xs text-slate-400">
            Títulos alternativos sugeridos: {dream.alternativeTitles.join(' · ')}
          </p>
        )}
      </header>

      {/* 6 compact tabs */}
      <nav
        aria-label="Secciones del sueño"
        className="flex flex-wrap items-center gap-1.5"
      >
        {tabs.map((t) => (
          <button
            key={t.id}
            type="button"
            onClick={() => setActiveTab(t.id)}
            className={`min-h-[40px] px-3 py-1.5 rounded-xl border text-xs whitespace-nowrap flex items-center gap-1.5 transition ${
              activeTab === t.id
                ? 'border-violet-400/60 bg-violet-500/20 text-violet-100'
                : 'border-slate-800 bg-slate-900/60 text-slate-400 hover:text-slate-200'
            }`}
          >
            {t.icon}
            {t.label}
          </button>
        ))}
      </nav>

      {/* TAB 1: RELATO */}
      {activeTab === 'relato' && (
        <div className="space-y-4">
          <div className="rounded-2xl border border-slate-800 bg-slate-900/70 p-5 space-y-4">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div className="flex flex-wrap gap-1.5 text-xs">
                {(
                  [
                    { id: 'original', label: 'Original (bloqueado)' },
                    { id: 'corrected', label: 'Corregido' },
                    {
                      id: 'extensions',
                      label: `Ampliaciones (${dream.userExtensions?.length ?? 0})`,
                    },
                    ...(dream.narrativeAdaptation ? [{ id: 'adaptation' as const, label: 'Adaptación narrativa' }] : []),
                    ...(dream.screenplay ? [{ id: 'screenplay' as const, label: 'Guion' }] : []),
                  ] as Array<{ id: NarrativeVersionKey; label: string }>
                ).map((v) => (
                  <button
                    key={v.id}
                    type="button"
                    onClick={() => setNarrativeVersion(v.id)}
                    className={`min-h-[36px] px-3 py-1 rounded-lg border ${
                      narrativeVersion === v.id
                        ? 'border-emerald-400/55 bg-emerald-500/15 text-emerald-100'
                        : 'border-slate-800 bg-slate-950/60 text-slate-400'
                    }`}
                  >
                    {v.label}
                  </button>
                ))}
              </div>

              <span className="text-[11px] text-slate-400">
                Procedencia:{' '}
                <strong className="text-slate-200">
                  {narrativeVersion === 'original' || narrativeVersion === 'extensions'
                    ? PROVENANCE_TIER_LABELS.original_memory
                    : narrativeVersion === 'corrected'
                      ? PROVENANCE_TIER_LABELS.linguistic_correction
                      : PROVENANCE_TIER_LABELS.inference}
                </strong>
              </span>
            </div>

            {narrativeVersion === 'original' && (
              <div className="whitespace-pre-wrap text-[15px] leading-relaxed text-slate-100 bg-slate-950/50 rounded-xl p-4 border border-slate-800/80">
                {dream.originalNarrative}
              </div>
            )}

            {narrativeVersion === 'corrected' && (
              <div className="whitespace-pre-wrap text-[15px] leading-relaxed text-slate-100 bg-slate-950/50 rounded-xl p-4 border border-slate-800/80">
                {dream.correctedNarrative || dream.originalNarrative}
              </div>
            )}

            {narrativeVersion === 'adaptation' && (
              <div className="whitespace-pre-wrap text-[15px] leading-relaxed text-slate-200 bg-slate-950/50 rounded-xl p-4 border border-indigo-500/25">
                {dream.narrativeAdaptation}
              </div>
            )}

            {narrativeVersion === 'screenplay' && (
              <pre className="whitespace-pre-wrap font-mono text-xs leading-relaxed text-slate-200 bg-slate-950/70 rounded-xl p-4 border border-indigo-500/25 overflow-x-auto">
                {dream.screenplay}
              </pre>
            )}

            {narrativeVersion === 'extensions' && (
              <div className="space-y-3">
                {(!dream.userExtensions || dream.userExtensions.length === 0) && (
                  <p className="text-xs text-slate-400">
                    Aún no has añadido ampliaciones fechadas a este sueño.
                  </p>
                )}
                {(dream.userExtensions ?? []).map((ext) => (
                  <div
                    key={ext.id}
                    className="rounded-xl border border-slate-800 bg-slate-950/60 p-3.5 space-y-1"
                  >
                    <p className="text-[11px] text-slate-400 tabular-nums">
                      Añadido el {ext.addedAt.slice(0, 10)} · {PROVENANCE_TIER_LABELS.original_memory}
                    </p>
                    {ext.sourceQuestion && (
                      <p className="text-xs text-violet-300 italic">Pregunta: {ext.sourceQuestion}</p>
                    )}
                    <p className="text-sm text-slate-100 whitespace-pre-wrap">{ext.text}</p>
                  </div>
                ))}
              </div>
            )}

            {/* Reference images */}
            {dream.referenceImages.length > 0 && (
              <div className="flex flex-wrap gap-2 pt-2">
                {dream.referenceImages.map((img) => (
                  <img
                    key={img.id}
                    src={img.dataUrl}
                    alt={img.name}
                    className="w-24 h-24 object-cover rounded-xl border border-slate-700"
                  />
                ))}
              </div>
            )}

            {/* v0.5.3 original voice notes (stored only on this device) */}
            {dream.voiceNotes && dream.voiceNotes.length > 0 && (
              <div className="space-y-2 pt-2">
                {dream.voiceNotes.map((note) => (
                  <div key={note.id} className="rounded-xl border border-violet-500/20 bg-slate-950/60 p-2">
                    <p className="text-[11px] text-slate-400 mb-1">
                      Nota de voz original · {note.name}
                      {typeof note.durationSec === 'number' ? ` · ${note.durationSec.toFixed(1)} s` : ''}
                    </p>
                    <audio controls preload="none" src={note.dataUrl} className="w-full h-9" />
                  </div>
                ))}
              </div>
            )}
          </div>

          {/* Non-suggestive recall questions + dated extension box */}
          <div className="rounded-2xl border border-slate-800 bg-slate-900/70 p-4 space-y-3">
            <h3 className="text-sm font-medium text-slate-100">
              Añadir recuerdo o ampliación fechada (sin alterar el original)
            </h3>

            {dream.aiAnalysis?.followUpQuestions && dream.aiAnalysis.followUpQuestions.length > 0 && (
              <div className="space-y-1.5">
                <p className="text-xs text-slate-400">Preguntas abiertas opcionales de recuperación:</p>
                <div className="flex flex-wrap gap-1.5">
                  {dream.aiAnalysis.followUpQuestions.map((q) => (
                    <button
                      key={q}
                      type="button"
                      onClick={() => setActiveQuestion(activeQuestion === q ? null : q)}
                      className={`text-left text-xs px-3 py-1.5 rounded-lg border transition ${
                        activeQuestion === q
                          ? 'border-violet-400/60 bg-violet-500/20 text-violet-100'
                          : 'border-slate-800 bg-slate-950/60 text-slate-300 hover:border-slate-700'
                      }`}
                    >
                      {q}
                    </button>
                  ))}
                </div>
              </div>
            )}

            {activeQuestion && (
              <p className="text-xs text-violet-300">Respondiendo a: «{activeQuestion}»</p>
            )}

            <textarea
              value={extensionDraft}
              onChange={(e) => setExtensionDraft(e.target.value)}
              rows={2}
              placeholder="Si recordaste otro detalle, frase, luz o personaje después de despertar, escríbelo aquí…"
              className="w-full rounded-xl border border-slate-700/80 bg-slate-950/80 px-3 py-2 text-sm text-slate-100 placeholder:text-slate-500 focus:border-violet-400/70 focus:outline-none"
            />
            <button
              type="button"
              onClick={() => void handleAddExtension()}
              disabled={!extensionDraft.trim()}
              className="min-h-[42px] px-4 py-2 rounded-xl bg-emerald-600/85 hover:bg-emerald-500 disabled:opacity-45 text-xs font-medium text-white flex items-center gap-1.5"
            >
              <Plus className="w-3.5 h-3.5" />
              Guardar ampliación fechada
            </button>
          </div>
        </div>
      )}

      {/* TAB 2: PERSONAJES Y LUGARES */}
      {activeTab === 'memoria' && (
        <div className="rounded-2xl border border-slate-800 bg-slate-900/70 p-5 space-y-4">
          <div className="flex items-center justify-between">
            <h3 className="text-sm font-medium text-slate-100">
              Personajes, animales, lugares y variaciones en este sueño
            </h3>
            <span className="text-xs text-slate-400">{linkedMemories.length} vinculados</span>
          </div>

          {linkedMemories.length === 0 ? (
            <p className="text-xs text-slate-400">
              Aún no hay fichas de la Biblioteca vinculadas a este sueño. Puedes vincularlas desde «Editar ficha» o al procesar el sueño en tu dispositivo.
            </p>
          ) : (
            <div className="grid sm:grid-cols-2 gap-3">
              {linkedMemories.map((mem) => {
                const variation = dream.memoryVariations?.[mem.id];
                return (
                  <div
                    key={mem.id}
                    className="rounded-xl border border-slate-800 bg-slate-950/60 p-3.5 space-y-1.5"
                  >
                    <div className="flex items-center justify-between text-xs">
                      <span className="font-medium text-slate-100">{mem.name}</span>
                      <span className="text-slate-400">
                        {mem.category}
                        {mem.entityOrigin ? ` · ${mem.entityOrigin}` : ''}
                      </span>
                    </div>
                    {mem.description && <p className="text-xs text-slate-300">{mem.description}</p>}
                    {variation && (
                      <p className="text-xs text-violet-200 bg-violet-950/35 border border-violet-400/25 rounded-lg px-2.5 py-1.5">
                        Variación en este sueño: {variation}
                      </p>
                    )}
                  </div>
                );
              })}
            </div>
          )}
        </div>
      )}

      {/* TAB 3: CONEXIONES */}
      {activeTab === 'conexiones' && (
        <div className="rounded-2xl border border-slate-800 bg-slate-900/70 p-5 space-y-4">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div>
              <h3 className="text-sm font-medium text-slate-100">Conexiones con otros sueños</h3>
              <p className="text-xs text-slate-400">
                Se separan coincidencias confirmadas (recuerdos vinculados) de similitudes sugeridas
              </p>
            </div>
            <button
              type="button"
              onClick={onOpenAtlas}
              className="min-h-[40px] px-3 py-1.5 rounded-xl border border-violet-400/40 bg-violet-500/15 text-xs text-violet-100 flex items-center gap-1.5"
            >
              <GitBranch className="w-3.5 h-3.5" />
              Explorar en Atlas
            </button>
          </div>

          {connections.length === 0 ? (
            <p className="text-xs text-slate-400">
              Aún no se detectan conexiones con otros sueños registrados en tu archivo.
            </p>
          ) : (
            <div className="space-y-2.5">
              {connections.map((conn) => {
                const target = allDreams.find((d) => d.id === conn.targetDreamId);
                return (
                  <div
                    key={conn.id}
                    className="rounded-xl border border-slate-800 bg-slate-950/60 p-3.5 flex flex-wrap items-start justify-between gap-2"
                  >
                    <div className="space-y-1">
                      <div className="flex items-center gap-2 text-xs">
                        <span className="font-medium text-slate-100">{conn.targetDreamTitle}</span>
                        <span
                          className={
                            conn.status === 'confirmed' ? 'text-emerald-300' : 'text-amber-300'
                          }
                        >
                          · {conn.status === 'confirmed' ? 'Coincidencia confirmada' : 'Similitud sugerida'}
                        </span>
                      </div>
                      <ul className="text-xs text-slate-300 space-y-0.5">
                        {conn.reasons.map((r) => (
                          <li key={r}>— {r}</li>
                        ))}
                      </ul>
                    </div>
                    {target && (
                      <button
                        type="button"
                        onClick={() => onSelectDream(target)}
                        className="min-h-[38px] px-3 py-1 rounded-lg border border-slate-700 bg-slate-900 text-xs text-slate-200 hover:bg-slate-800"
                      >
                        Abrir sueño
                      </button>
                    )}
                  </div>
                );
              })}
            </div>
          )}
        </div>
      )}

      {/* TAB 4: ANÁLISIS */}
      {activeTab === 'analisis' && (
        <div className="space-y-4">
          <div className="rounded-2xl border border-slate-800 bg-slate-900/70 p-5 space-y-4">
            <h3 className="text-sm font-medium text-slate-100">
              Descomposición narrativa y emociones
            </h3>

            <div className="grid sm:grid-cols-2 gap-3 text-xs">
              <div className="rounded-xl border border-slate-800 bg-slate-950/55 p-3 space-y-1">
                <p className="text-slate-400">Emociones explícitas (mencionadas por ti)</p>
                <p className="text-slate-100">
                  {(dream.explicitEmotions ?? []).length > 0
                    ? dream.explicitEmotions!.join(' · ')
                    : 'Sin emociones explícitas registradas'}
                </p>
              </div>
              <div className="rounded-xl border border-slate-800 bg-slate-950/55 p-3 space-y-1">
                <p className="text-slate-400">Emociones sugeridas (inferencia, sin porcentajes)</p>
                <p className="text-slate-200">
                  {(dream.suggestedEmotions ?? dream.emotions).length > 0
                    ? (dream.suggestedEmotions ?? dream.emotions).join(' · ')
                    : 'Sin sugerencias registradas'}
                </p>
              </div>
            </div>

            {dream.decomposition && (
              <div className="grid sm:grid-cols-2 gap-3 text-xs">
                {dream.decomposition.scenes.length > 0 && (
                  <div className="rounded-xl border border-slate-800 bg-slate-950/55 p-3 space-y-1">
                    <p className="text-slate-400">Escenas detectadas</p>
                    <ul className="text-slate-200 space-y-0.5">
                      {dream.decomposition.scenes.map((s) => (
                        <li key={s}>· {s}</li>
                      ))}
                    </ul>
                  </div>
                )}
                {dream.decomposition.dialogues.length > 0 && (
                  <div className="rounded-xl border border-slate-800 bg-slate-950/55 p-3 space-y-1">
                    <p className="text-slate-400">Diálogos recordados</p>
                    <ul className="text-slate-200 space-y-1">
                      {dream.decomposition.dialogues.map((d, idx) => (
                        <li key={idx}>
                          <strong>{d.speaker}:</strong> «{d.text}»
                        </li>
                      ))}
                    </ul>
                  </div>
                )}
                {dream.decomposition.phenomena.length > 0 && (
                  <div className="rounded-xl border border-slate-800 bg-slate-950/55 p-3 space-y-1">
                    <p className="text-slate-400">Fenómenos oníricos</p>
                    <p className="text-slate-200">{dream.decomposition.phenomena.join(' · ')}</p>
                  </div>
                )}
                <div className="rounded-xl border border-slate-800 bg-slate-950/55 p-3 space-y-1">
                  <p className="text-slate-400">Perspectiva y despertar</p>
                  <p className="text-slate-200">
                    Perspectiva: {dream.decomposition.perspective.replace('_', ' ')}
                    {dream.decomposition.falseAwakening ? ' · Falso despertar detectado' : ''}
                    {dream.decomposition.preAwakeningMoment
                      ? ` · Antes de despertar: ${dream.decomposition.preAwakeningMoment}`
                      : ''}
                  </p>
                </div>
              </div>
            )}

            {/* 3 emotional moments */}
            <div className="rounded-xl border border-slate-800 bg-slate-950/55 p-4 space-y-3">
              <p className="text-xs font-medium text-slate-200">
                Tres momentos emocionales (tu registro personal)
              </p>
              <div className="grid sm:grid-cols-3 gap-2.5 text-xs">
                <label className="space-y-1">
                  <span className="text-slate-400">Durante el sueño</span>
                  <input
                    value={duringDream}
                    onChange={(e) => setDuringDream(e.target.value)}
                    placeholder="Ej. curiosidad, intriga"
                    className="w-full min-h-[40px] rounded-lg border border-slate-700/80 bg-slate-900 px-2.5 text-slate-100"
                  />
                </label>
                <label className="space-y-1">
                  <span className="text-slate-400">Al despertar</span>
                  <input
                    value={onWaking}
                    onChange={(e) => setOnWaking(e.target.value)}
                    placeholder="Ej. alivio, risa, desconcierto"
                    className="w-full min-h-[40px] rounded-lg border border-slate-700/80 bg-slate-900 px-2.5 text-slate-100"
                  />
                </label>
                <label className="space-y-1">
                  <span className="text-slate-400">Al recordarlo después</span>
                  <input
                    value={onRecallingLater}
                    onChange={(e) => setOnRecallingLater(e.target.value)}
                    placeholder="Ej. nostalgia, calma"
                    className="w-full min-h-[40px] rounded-lg border border-slate-700/80 bg-slate-900 px-2.5 text-slate-100"
                  />
                </label>
              </div>
              <div className="flex items-center gap-3">
                <button
                  type="button"
                  onClick={() => void handleSaveEmotionalMoments()}
                  className="min-h-[38px] px-3 py-1.5 rounded-lg bg-violet-600/80 hover:bg-violet-500 text-xs text-white"
                >
                  Guardar momentos emocionales
                </button>
                {savedMomentsBanner && (
                  <span className="text-xs text-emerald-300">Momentos guardados.</span>
                )}
              </div>
            </div>

            {settings.automation?.showOptionalInterpretations !== false &&
              dream.aiAnalysis?.optionalInterpretation && (
                <div className="rounded-xl border border-indigo-400/25 bg-indigo-950/25 p-3.5 space-y-1 text-xs">
                  <p className="text-indigo-200 font-medium">
                    Hipótesis reflexiva opcional ({PROVENANCE_TIER_LABELS.interpretation})
                  </p>
                  <p className="text-slate-200 leading-relaxed">
                    {dream.aiAnalysis.optionalInterpretation}
                  </p>
                  <p className="text-[11px] text-slate-400">
                    Nota: hipótesis tentativa sin valor diagnóstico ni predictivo. Puedes desactivar esta sección en Ajustes.
                  </p>
                </div>
              )}
          </div>
        </div>
      )}

      {/* TAB 5: PRODUCCIONES (5 linked modalities) */}
      {activeTab === 'producciones' && (
        <div className="rounded-2xl border border-slate-800 bg-slate-900/70 p-5 space-y-4">
          <div>
            <h3 className="text-sm font-medium text-slate-100">
              Producciones vinculadas a este sueño (5 modalidades)
            </h3>
            <p className="text-xs text-slate-400">
              Todas leen este recuerdo sin alterar el relato original
            </p>
          </div>

          <div className="grid sm:grid-cols-2 lg:grid-cols-3 gap-3">
            <button
              type="button"
              onClick={() => onLaunchCartoon2D(dream)}
              className="text-left rounded-xl border border-slate-800 hover:border-violet-400/50 bg-slate-950/60 p-4 space-y-1 transition"
            >
              <div className="flex items-center gap-2 text-sm font-medium text-slate-100">
                <Film className="w-4 h-4 text-violet-300" />
                Reconstrucción fiel 2D
              </div>
              <p className="text-xs text-slate-400">
                Motor ONIRIA Cartoon Style · {linkedCartoon.length} producción(es)
              </p>
            </button>

            <button
              type="button"
              onClick={() => onLaunchDirector(dream)}
              className="text-left rounded-xl border border-slate-800 hover:border-violet-400/50 bg-slate-950/60 p-4 space-y-1 transition"
            >
              <div className="flex items-center gap-2 text-sm font-medium text-slate-100">
                <Sparkles className="w-4 h-4 text-indigo-300" />
                Adaptación cinematográfica
              </div>
              <p className="text-xs text-slate-400">
                Guion, storyboard y biblia · {linkedDirector.length} producción(es)
              </p>
            </button>

            <button
              type="button"
              onClick={() => onLaunchReconstruction(dream)}
              className="text-left rounded-xl border border-slate-800 hover:border-emerald-400/50 bg-slate-950/60 p-4 space-y-1 transition"
            >
              <div className="flex items-center gap-2 text-sm font-medium text-slate-100">
                <Wand2 className="w-4 h-4 text-emerald-300" />
                Expansión creativa / alternativa
              </div>
              <p className="text-xs text-slate-400">
                Versión ficticia segura · {linkedAlts.length} versión(es)
              </p>
            </button>

            <button
              type="button"
              onClick={() => onLaunchExplorer3D(dream)}
              className="text-left rounded-xl border border-slate-800 hover:border-emerald-400/50 bg-slate-950/60 p-4 space-y-1 transition"
            >
              <div className="flex items-center gap-2 text-sm font-medium text-slate-100">
                <Box className="w-4 h-4 text-emerald-300" />
                Reconstrucción 3D explorable
              </div>
              <p className="text-xs text-slate-400">
                Living Dreams Three.js · {linkedScenes3D.length} escena(s)
              </p>
            </button>

            <button
              type="button"
              onClick={() => onLaunchNarrator(dream)}
              className="text-left rounded-xl border border-slate-800 hover:border-violet-400/50 bg-slate-950/60 p-4 space-y-1 transition"
            >
              <div className="flex items-center gap-2 text-sm font-medium text-slate-100">
                <Volume2 className="w-4 h-4 text-violet-300" />
                Narración sonora nocturna
              </div>
              <p className="text-xs text-slate-400">
                Audio y lectura serena · {linkedNarrations.length} narración(es)
              </p>
            </button>
          </div>
        </div>
      )}

      {/* TAB 6: HISTORIAL */}
      {activeTab === 'historial' && (
        <div className="rounded-2xl border border-slate-800 bg-slate-900/70 p-5 space-y-4">
          <div className="flex flex-wrap items-center justify-between gap-2 text-xs text-slate-400 tabular-nums">
            <span>Creado: {dream.createdAt.slice(0, 16).replace('T', ' ')}</span>
            {dream.importedAt && (
              <span>Importado: {dream.importedAt.slice(0, 16).replace('T', ' ')}</span>
            )}
            <span>Actualizado: {dream.updatedAt.slice(0, 16).replace('T', ' ')}</span>
          </div>

          <div className="space-y-2">
            {(dream.versionHistory ?? []).length === 0 ? (
              <p className="text-xs text-slate-400">
                Registro inicial conservado (creado el {dream.createdAt.slice(0, 10)}).
              </p>
            ) : (
              (dream.versionHistory ?? [])
                .slice()
                .reverse()
                .map((entry) => (
                  <div
                    key={entry.id}
                    className="rounded-xl border border-slate-800 bg-slate-950/60 px-3.5 py-2.5 text-xs flex flex-wrap items-center justify-between gap-2"
                  >
                    <div>
                      <p className="text-slate-100">{entry.description}</p>
                      <p className="text-slate-400 mt-0.5">
                        {PROVENANCE_TIER_LABELS[entry.provenance]} · tipo: {entry.versionType}
                      </p>
                    </div>
                    <span className="text-slate-500 tabular-nums">
                      {entry.timestamp.slice(0, 16).replace('T', ' ')}
                    </span>
                  </div>
                ))
            )}
          </div>

          <div className="pt-3 border-t border-slate-800 flex items-center justify-end gap-2">
            {!confirmDelete ? (
              <button
                type="button"
                onClick={() => setConfirmDelete(true)}
                className="min-h-[40px] px-3 py-1.5 rounded-xl border border-rose-500/35 bg-rose-950/30 text-xs text-rose-200 flex items-center gap-1.5"
              >
                <Trash2 className="w-3.5 h-3.5" />
                Eliminar este registro
              </button>
            ) : (
              <div className="flex items-center gap-2 text-xs">
                <span className="text-rose-200">¿Eliminar definitivamente?</span>
                <button
                  type="button"
                  onClick={async () => {
                    await onDeleteDream(dream.id);
                    onBack();
                  }}
                  className="min-h-[38px] px-3 py-1 rounded-lg bg-rose-600 text-white"
                >
                  Confirmar
                </button>
                <button
                  type="button"
                  onClick={() => setConfirmDelete(false)}
                  className="min-h-[38px] px-3 py-1 rounded-lg bg-slate-800 text-slate-300"
                >
                  Cancelar
                </button>
              </div>
            )}
          </div>
        </div>
      )}
    </article>
  );
};
