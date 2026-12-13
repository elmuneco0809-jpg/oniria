import React, { useEffect, useMemo, useRef, useState } from 'react';
import {
  AlertTriangle,
  AudioLines,
  Camera,
  CheckCircle2,
  FileUp,
  Loader2,
  Mic,
  MicOff,
  Moon,
  RefreshCw,
  Send,
  Sparkles,
  Square,
  X,
} from 'lucide-react';
import type {
  AutomationTier,
  DreamEntryLevel,
  DreamExtractedEntity,
  DreamRecord,
  MemoryItem,
  OniriaSettings,
  ReferenceImage,
} from '../types/oniria';
import { aiClient } from '../services/aiClient';
import { generateId } from '../utils/dreamLogic';
import { compressImageFile } from '../utils/imageCompression';
import {
  appendUserExtension,
  computeCrossDreamConnections,
  computeDreamContentHash,
  detectEntryLevelLocal,
  detectIncomingIntent,
  ENTRY_LEVEL_LABELS,
  ENTRY_LEVEL_TEMPLATES,
  mapCategoriesToLegacyClassification,
  recordVersionHistory,
} from '../utils/dreamIntelligence';

interface SmartDreamIntakeProps {
  dreams: DreamRecord[];
  memories: MemoryItem[];
  settings: OniriaSettings;
  onSaveDream: (dream: DreamRecord) => Promise<void>;
  onSaveMemory: (memory: MemoryItem) => Promise<void>;
  onRequestAIConsent: (reason: string, action: () => void) => void;
  onOpenBulkImport: () => void;
  onDreamSaved: (dream: DreamRecord) => void;
  onTriggerFullProduction?: (dream: DreamRecord) => void;
}

type PipelineStage = 'idle' | 'saving' | 'analyzing' | 'linking' | 'done' | 'error' | 'cancelled';

export const SmartDreamIntake: React.FC<SmartDreamIntakeProps> = ({
  dreams,
  memories,
  settings,
  onSaveDream,
  onSaveMemory,
  onRequestAIConsent,
  onOpenBulkImport,
  onDreamSaved,
  onTriggerFullProduction,
}) => {
  const today = new Date().toISOString().slice(0, 10);
  const [rawText, setRawText] = useState('');
  const [date, setDate] = useState(today);
  const [recordedTime, setRecordedTime] = useState('');
  const [explicitLevel, setExplicitLevel] = useState<DreamEntryLevel | 'auto'>('auto');
  const [tier, setTier] = useState<AutomationTier>(
    settings.automation?.defaultTier ?? 'smart_processing'
  );
  const [images, setImages] = useState<ReferenceImage[]>([]);
  const [sourceMethod, setSourceMethod] = useState<DreamRecord['sourceInputMethod']>('texto');

  // Voice dictation (Web Speech API)
  const [isDictating, setIsDictating] = useState(false);
  const [transcribingAudio, setTranscribingAudio] = useState(false);
  const recognitionRef = useRef<{ stop: () => void } | null>(null);

  // Pipeline state with Cancel / Retry / Resume checkpoint
  const [stage, setStage] = useState<PipelineStage>('idle');
  const [stageNote, setStageNote] = useState('');
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const [checkpointDream, setCheckpointDream] = useState<DreamRecord | null>(null);
  const [pendingEntities, setPendingEntities] = useState<DreamExtractedEntity[]>([]);
  const [savedDreamRef, setSavedDreamRef] = useState<DreamRecord | null>(null);
  const abortRef = useRef<AbortController | null>(null);

  const photoInputRef = useRef<HTMLInputElement>(null);
  const audioInputRef = useRef<HTMLInputElement>(null);

  useEffect(() => {
    return () => {
      recognitionRef.current?.stop();
      abortRef.current?.abort();
    };
  }, []);

  const intentDetection = useMemo(() => {
    if (!rawText.trim()) return null;
    return detectIncomingIntent(rawText, date, dreams);
  }, [rawText, date, dreams]);

  const detectedLevel: DreamEntryLevel = useMemo(() => {
    if (explicitLevel !== 'auto') return explicitLevel;
    return detectEntryLevelLocal(rawText);
  }, [explicitLevel, rawText]);

  const toggleLiveDictation = () => {
    if (isDictating) {
      recognitionRef.current?.stop();
      recognitionRef.current = null;
      setIsDictating(false);
      return;
    }
    const SpeechRec =
      (window as unknown as { SpeechRecognition?: new () => unknown; webkitSpeechRecognition?: new () => unknown })
        .SpeechRecognition ||
      (window as unknown as { webkitSpeechRecognition?: new () => unknown }).webkitSpeechRecognition;

    if (!SpeechRec) {
      setErrorMsg(
        'El dictado en vivo no está disponible en este navegador. Puedes subir una nota de voz en audio para transcribirla con Gemini.'
      );
      return;
    }

    const rec = new SpeechRec() as {
      lang: string;
      continuous: boolean;
      interimResults: boolean;
      onresult: ((e: { results: ArrayLike<{ 0: { transcript: string }; isFinal: boolean }> }) => void) | null;
      onerror: (() => void) | null;
      onend: (() => void) | null;
      start: () => void;
      stop: () => void;
    };
    rec.lang = 'es-MX';
    rec.continuous = true;
    rec.interimResults = false;
    rec.onresult = (event) => {
      let chunk = '';
      for (let i = 0; i < event.results.length; i += 1) {
        if (event.results[i].isFinal) {
          chunk += `${event.results[i][0].transcript} `;
        }
      }
      if (chunk.trim()) {
        setRawText((prev) => `${prev ? `${prev.trim()} ` : ''}${chunk.trim()}`);
        setSourceMethod('voz');
      }
    };
    rec.onerror = () => setIsDictating(false);
    rec.onend = () => setIsDictating(false);
    rec.start();
    recognitionRef.current = rec;
    setIsDictating(true);
    setErrorMsg(null);
  };

  const handlePhotoUpload = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const files = e.target.files;
    if (!files || files.length === 0) return;
    const added: ReferenceImage[] = [];
    for (const file of Array.from(files).slice(0, 3)) {
      try {
        const dataUrl = await compressImageFile(file, {
          enabled: settings.compressPhotos !== false,
          maxDimension: settings.compressPhotos !== false ? 1280 : 2048,
        });
        added.push({
          id: generateId('img'),
          name: file.name,
          dataUrl,
          addedAt: new Date().toISOString(),
        });
      } catch {
        setErrorMsg(`No se pudo procesar la imagen «${file.name}».`);
      }
    }
    if (added.length > 0) {
      setImages((prev) => [...prev, ...added].slice(0, 3));
      if (!rawText.trim()) setSourceMethod('imagen');
    }
    e.target.value = '';
  };

  const handleAudioUpload = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    e.target.value = '';
    if (!file) return;
    if (file.size > 6 * 1024 * 1024) {
      setErrorMsg('El archivo de audio supera el límite de 6 MB.');
      return;
    }

    onRequestAIConsent('Transcribir nota de voz con Gemini (gemini-3.5-transcribe)', () => {
      const reader = new FileReader();
      reader.onload = async () => {
        if (typeof reader.result !== 'string') return;
        setTranscribingAudio(true);
        setErrorMsg(null);
        try {
          const res = await aiClient.transcribeAudio({
            audioDataUrl: reader.result,
            mimeType: file.type || 'audio/mp4',
          });
          if (res.transcript) {
            setRawText((prev) => `${prev ? `${prev.trim()}\n\n` : ''}${res.transcript}`);
            setSourceMethod('audio');
          }
        } catch (err) {
          setErrorMsg(err instanceof Error ? err.message : 'No se pudo transcribir el audio.');
        } finally {
          setTranscribingAudio(false);
        }
      };
      reader.readAsDataURL(file);
    });
  };

  const handleQuickNoRecall = async () => {
    const now = new Date().toISOString();
    const nextNum = dreams.reduce((max, d) => Math.max(max, d.recordNumber ?? 0), 0) + 1;
    const record: DreamRecord = {
      id: generateId('drm'),
      recordNumber: nextNum,
      title: `Sin recuerdo (${date})`,
      date,
      recordedTime: recordedTime || undefined,
      dreamerName: settings.automation?.defaultDreamerName || undefined,
      entryLevel: 'sin_recuerdo',
      classification: 'normal',
      primaryCategory: 'normal',
      secondaryCategories: [],
      originalNarrative: ENTRY_LEVEL_TEMPLATES.sin_recuerdo,
      correctedNarrative: ENTRY_LEVEL_TEMPLATES.sin_recuerdo,
      fragments: [],
      memoryIds: [],
      events: [],
      emotions: [],
      emotionalIntensity: 1,
      clarityLevel: 1,
      fearLevel: 1,
      referenceImages: [],
      provenance: 'confirmed_memory',
      disturbingFlag: false,
      versionHistory: [
        {
          id: generateId('ver'),
          timestamp: now,
          versionType: 'original',
          description: 'Registro rápido de día sin recuerdo onírico.',
          provenance: 'original_memory',
        },
      ],
      contentHash: computeDreamContentHash(ENTRY_LEVEL_TEMPLATES.sin_recuerdo),
      sourceInputMethod: 'texto',
      createdAt: now,
      updatedAt: now,
    };
    await onSaveDream(record);
    setStage('done');
    setStageNote(`Día sin recuerdo guardado para ${date}.`);
    onDreamSaved(record);
  };

  const handleAppendAsExtension = async (targetDreamId: string) => {
    const target = dreams.find((d) => d.id === targetDreamId);
    if (!target || !rawText.trim()) return;
    setStage('saving');
    setStageNote(`Añadiendo ampliación fechada a «${target.title}» sin alterar el relato original…`);
    const updated = appendUserExtension(target, rawText.trim());
    await onSaveDream(updated);
    setRawText('');
    setImages([]);
    setStage('done');
    setStageNote(`Ampliación guardada en «${target.title}».`);
    onDreamSaved(updated);
  };

  const runSmartPipeline = async (existingCheckpoint?: DreamRecord) => {
    const cleanText = existingCheckpoint ? existingCheckpoint.originalNarrative : rawText.trim();
    if (!cleanText) {
      setErrorMsg('Escribe, dicta o transcribe el relato del sueño antes de guardar.');
      return;
    }

    setErrorMsg(null);
    setPendingEntities([]);
    const now = new Date().toISOString();

    // Step 1: Local immutable save checkpoint
    setStage('saving');
    setStageNote('Guardando relato original inmutable en tu archivo local…');

    let workingDream: DreamRecord;
    if (existingCheckpoint) {
      workingDream = existingCheckpoint;
    } else {
      const nextNum = dreams.reduce((max, d) => Math.max(max, d.recordNumber ?? 0), 0) + 1;
      const level = detectedLevel;
      const fallbackTitle =
        level === 'sin_recuerdo'
          ? `Sin recuerdo (${date})`
          : cleanText
              .replace(/^(fragmento[^:]*:|sue[ñn]o\s+del\s+d[íi]a\s+de\s+hoy:)\s*/i, '')
              .split(/[.!?\n]/)[0]
              .trim()
              .slice(0, 62) || `Sueño del ${date}`;

      workingDream = {
        id: generateId('drm'),
        recordNumber: nextNum,
        title: fallbackTitle,
        date,
        recordedTime: recordedTime || undefined,
        dreamerName: settings.automation?.defaultDreamerName || undefined,
        entryLevel: level,
        classification: mapCategoriesToLegacyClassification('normal', [], level),
        primaryCategory: 'normal',
        secondaryCategories: [],
        originalNarrative: cleanText,
        correctedNarrative: cleanText,
        fragments: [],
        memoryIds: [],
        events: [],
        emotions: [],
        emotionalIntensity: 5,
        clarityLevel: level === 'sueno_completo' ? 7 : 5,
        fearLevel: 1,
        referenceImages: images,
        provenance: 'confirmed_memory',
        disturbingFlag: false,
        versionHistory: [
          {
            id: generateId('ver'),
            timestamp: now,
            versionType: 'original',
            description: 'Relato original guardado de forma inmutable.',
            provenance: 'original_memory',
          },
        ],
        contentHash: computeDreamContentHash(cleanText),
        sourceInputMethod: sourceMethod,
        createdAt: now,
        updatedAt: now,
      };
      await onSaveDream(workingDream);
      setCheckpointDream(workingDream);
    }

    // Tier 1: Quick local save only (or no_recall)
    if (tier === 'quick_record' || workingDream.entryLevel === 'sin_recuerdo') {
      const localConns = computeCrossDreamConnections(workingDream, dreams, memories);
      const finalLocal: DreamRecord = {
        ...workingDream,
        connections: localConns,
      };
      await onSaveDream(finalLocal);
      setCheckpointDream(null);
      setRawText('');
      setImages([]);
      setStage('done');
      setStageNote('Guardado localmente sin consumo de IA.');
      onDreamSaved(finalLocal);
      return;
    }

    // Tier 2 / Tier 3: Process with Gemini under permanent protocol v0.5.1
    const executeAI = async () => {
      const controller = new AbortController();
      abortRef.current = controller;
      setStage('analyzing');
      setStageNote('Procesando con Gemini bajo el Protocolo Permanente ONIRIA v0.5.1…');

      try {
        const res = await aiClient.processDream(
          {
            originalNarrative: workingDream.originalNarrative,
            explicitEntryLevel: explicitLevel === 'auto' ? undefined : explicitLevel,
            date: workingDream.date,
            existingMemories: memories.map((m) => ({
              id: m.id,
              name: m.name,
              category: m.category,
              description: m.description,
              nicknames: m.nicknames,
            })),
            priorDreams: dreams
              .filter((d) => d.id !== workingDream.id && d.entryLevel !== 'sin_recuerdo')
              .slice(0, 12)
              .map((d) => ({
                title: d.title,
                date: d.date,
                excerpt: (d.correctedNarrative || d.originalNarrative).slice(0, 220),
              })),
            referenceImages: workingDream.referenceImages.map((img) => ({
              name: img.name,
              dataUrl: img.dataUrl,
            })),
            customCategories: settings.automation?.customCategories ?? [],
            includeOptionalInterpretation: settings.automation?.showOptionalInterpretations !== false,
          },
          controller.signal
        );

        const aiData = res.result;

        setStage('linking');
        setStageNote('Vinculando memoria permanente, variaciones espaciales y conexiones entre sueños…');

        // Link confirmed entities & auto-create unambiguous ones; keep ambiguous ones for user confirmation
        const linkedMemIds = new Set<string>(workingDream.memoryIds);
        const variations: Record<string, string> = { ...(workingDream.memoryVariations ?? {}) };
        const updatedMemoriesSnapshot = [...memories];

        if (settings.automation?.autoExtractEntities !== false) {
          for (const ent of aiData.extractedEntities) {
            if (ent.requiresConfirmation) continue;
            let mem = ent.matchedMemoryId
              ? updatedMemoriesSnapshot.find((m) => m.id === ent.matchedMemoryId)
              : updatedMemoriesSnapshot.find(
                  (m) => m.name.toLowerCase() === ent.name.toLowerCase()
                );

            if (!mem) {
              const memNow = new Date().toISOString();
              mem = {
                id: generateId('mem'),
                name: ent.name,
                category: ent.category,
                description: ent.description || `Detectado en «${aiData.suggestedTitle}».`,
                visualContinuityNotes: ent.variationNote || '',
                referenceImages: [],
                provenance: 'ai_inference',
                entityOrigin: ent.entityOrigin ?? 'desconocido',
                dreamVariations: ent.variationNote
                  ? [
                      {
                        dreamId: workingDream.id,
                        dreamTitle: aiData.suggestedTitle,
                        dreamDate: workingDream.date,
                        variationNote: ent.variationNote,
                        recordedAt: memNow,
                      },
                    ]
                  : [],
                createdAt: memNow,
                updatedAt: memNow,
              };
              await onSaveMemory(mem);
              updatedMemoriesSnapshot.push(mem);
            } else if (ent.variationNote) {
              const existingVars = mem.dreamVariations ?? [];
              if (!existingVars.some((v) => v.dreamId === workingDream.id)) {
                const updatedMem: MemoryItem = {
                  ...mem,
                  dreamVariations: [
                    ...existingVars,
                    {
                      dreamId: workingDream.id,
                      dreamTitle: aiData.suggestedTitle,
                      dreamDate: workingDream.date,
                      variationNote: ent.variationNote,
                      recordedAt: new Date().toISOString(),
                    },
                  ],
                  updatedAt: new Date().toISOString(),
                };
                await onSaveMemory(updatedMem);
              }
            }
            linkedMemIds.add(mem.id);
            if (ent.variationNote) variations[mem.id] = ent.variationNote;
          }
        }

        const nextHistory = recordVersionHistory(
          workingDream,
          'corrected',
          `Procesamiento inteligente ONIRIA v${aiData.protocolVersion} (corrección lingüística, clasificación y descomposición).`,
          'linguistic_correction'
        );

        const enrichedDream: DreamRecord = {
          ...workingDream,
          title: aiData.suggestedTitle || workingDream.title,
          alternativeTitles: aiData.alternativeTitles,
          entryLevel: aiData.entryLevel,
          primaryCategory: aiData.primaryCategory,
          secondaryCategories: aiData.secondaryCategories,
          classification: mapCategoriesToLegacyClassification(
            aiData.primaryCategory,
            aiData.secondaryCategories,
            aiData.entryLevel
          ),
          // NEVER alter originalNarrative
          originalNarrative: workingDream.originalNarrative,
          correctedNarrative:
            settings.automation?.autoCorrect !== false
              ? aiData.correctedNarrative || workingDream.originalNarrative
              : workingDream.originalNarrative,
          narrativeAdaptation: aiData.narrativeAdaptation || undefined,
          screenplay: aiData.screenplayDraft || undefined,
          events: aiData.events.length > 0 ? aiData.events : workingDream.events,
          explicitEmotions: aiData.explicitEmotions,
          suggestedEmotions: aiData.suggestedEmotions,
          emotions: Array.from(new Set([...aiData.explicitEmotions, ...aiData.suggestedEmotions])),
          fearLevel: aiData.fearLevelSuggested,
          emotionalIntensity: aiData.emotionalIntensitySuggested,
          clarityLevel: aiData.clarityLevelSuggested,
          disturbingFlag:
            aiData.primaryCategory === 'pesadilla' ||
            aiData.secondaryCategories.includes('pesadilla') ||
            aiData.secondaryCategories.includes('perturbador'),
          perspective: aiData.decomposition.perspective,
          isLucidConfirmed: aiData.decomposition.lucidityConfirmed,
          decomposition: aiData.decomposition,
          memoryIds: Array.from(linkedMemIds),
          memoryVariations: variations,
          versionHistory: nextHistory,
          aiAnalysis: {
            suggestedTitle: aiData.suggestedTitle,
            alternativeTitles: aiData.alternativeTitles,
            organizedFragments: aiData.organizedFragments,
            narrativeReconstruction: aiData.narrativeAdaptation,
            screenplayDraft: aiData.screenplayDraft,
            recurringMatches: aiData.recurringMatches,
            priorDreamConnections: aiData.priorDreamConnections.map((c) => ({
              dreamTitle: c.dreamTitle,
              connectionNote: c.connectionNote,
            })),
            cinematicProposal: aiData.cinematicProposal,
            followUpQuestions: aiData.followUpQuestions,
            optionalInterpretation: aiData.optionalInterpretation,
            explicitEmotions: aiData.explicitEmotions,
            suggestedEmotions: aiData.suggestedEmotions,
            extractedEntities: aiData.extractedEntities,
            pendingEntityConfirmations: aiData.pendingEntityConfirmations,
            decomposition: aiData.decomposition,
            protocolVersion: aiData.protocolVersion,
            disclaimer: aiData.disclaimer,
            analyzedAt: new Date().toISOString(),
          },
          updatedAt: new Date().toISOString(),
        };

        // Compute cross-dream connections combining local confirmed memory links & Gemini suggestions
        if (settings.automation?.autoDetectConnections !== false) {
          const localConns = computeCrossDreamConnections(
            enrichedDream,
            dreams,
            updatedMemoriesSnapshot
          );
          const mergedConns = [...localConns];
          for (const aiConn of aiData.priorDreamConnections) {
            const match = dreams.find(
              (d) => d.title.toLowerCase() === aiConn.dreamTitle.toLowerCase()
            );
            if (!match) continue;
            const existing = mergedConns.find((c) => c.targetDreamId === match.id);
            if (existing) {
              if (!existing.reasons.includes(aiConn.connectionNote)) {
                existing.reasons.push(aiConn.connectionNote);
              }
            } else {
              mergedConns.push({
                id: `conn_${enrichedDream.id}_${match.id}`,
                targetDreamId: match.id,
                targetDreamTitle: match.title,
                status: aiConn.status,
                reasons: [aiConn.connectionNote],
                createdAt: new Date().toISOString(),
              });
            }
          }
          enrichedDream.connections = mergedConns;
        }

        await onSaveDream(enrichedDream);
        setCheckpointDream(null);
        setSavedDreamRef(enrichedDream);
        setPendingEntities(aiData.pendingEntityConfirmations);
        setRawText('');
        setImages([]);
        setStage('done');
        setStageNote(`«${enrichedDream.title}» procesado y archivado con éxito.`);
        onDreamSaved(enrichedDream);

        if (tier === 'full_production' && onTriggerFullProduction) {
          onTriggerFullProduction(enrichedDream);
        }
      } catch (err) {
        if ((err as Error).name === 'AbortError') {
          setStage('cancelled');
          setStageNote(
            'Procesamiento cancelado. Tu relato original ya quedó guardado a salvo en tu archivo local.'
          );
        } else {
          setStage('error');
          setErrorMsg(
            err instanceof Error
              ? err.message
              : 'Error durante el procesamiento inteligente. Tu relato original permanece guardado.'
          );
        }
      } finally {
        abortRef.current = null;
      }
    };

    onRequestAIConsent(
      'Procesar este sueño con Gemini bajo el Protocolo Permanente ONIRIA v0.5.1 (corrección, ficha, memoria y conexiones)',
      () => {
        void executeAI();
      }
    );
  };

  const handleConfirmAmbiguousEntity = async (entity: DreamExtractedEntity) => {
    if (!savedDreamRef) return;
    const now = new Date().toISOString();
    const mem: MemoryItem = {
      id: generateId('mem'),
      name: entity.name,
      category: entity.category,
      description: entity.description,
      visualContinuityNotes: entity.variationNote || '',
      referenceImages: [],
      provenance: 'confirmed_memory',
      entityOrigin: entity.entityOrigin ?? 'ambiguo',
      createdAt: now,
      updatedAt: now,
    };
    await onSaveMemory(mem);
    const updatedDream: DreamRecord = {
      ...savedDreamRef,
      memoryIds: Array.from(new Set([...savedDreamRef.memoryIds, mem.id])),
      updatedAt: now,
    };
    await onSaveDream(updatedDream);
    setSavedDreamRef(updatedDream);
    setPendingEntities((prev) => prev.filter((e) => e.name !== entity.name));
  };

  const isBusy = stage === 'saving' || stage === 'analyzing' || stage === 'linking';

  return (
    <section
      aria-label="Buzón de Recepción Inteligente"
      className="rounded-2xl border border-indigo-400/20 bg-slate-900/75 p-4 sm:p-5 space-y-4"
    >
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div>
          <h2 className="font-serif text-lg sm:text-xl text-slate-100 flex items-center gap-2">
            <Sparkles className="w-4 h-4 text-violet-300" />
            Recepción inteligente de sueños
          </h2>
          <p className="text-xs text-slate-400 mt-0.5">
            Escribe al despertar, dicta, sube audio o foto · tu relato original nunca se sobrescribe
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <button
            type="button"
            onClick={handleQuickNoRecall}
            disabled={isBusy}
            className="min-h-[44px] px-3 py-2 rounded-xl border border-slate-700/80 bg-slate-950/60 hover:bg-slate-800/80 text-xs text-slate-300 flex items-center gap-1.5 transition"
          >
            <Moon className="w-3.5 h-3.5 text-indigo-300" />
            Hoy no recuerdo nada
          </button>
          <button
            type="button"
            onClick={onOpenBulkImport}
            disabled={isBusy}
            className="min-h-[44px] px-3 py-2 rounded-xl border border-slate-700/80 bg-slate-950/60 hover:bg-slate-800/80 text-xs text-slate-300 flex items-center gap-1.5 transition"
          >
            <FileUp className="w-3.5 h-3.5 text-emerald-300" />
            Importar lote (.txt/.md/.json)
          </button>
        </div>
      </div>

      {/* Entry level quick selector */}
      <div className="flex flex-wrap items-center gap-1.5 text-xs">
        <span className="text-slate-400 mr-1">Nivel:</span>
        {(['auto', 'fragmento_pequeno', 'fragmento', 'sueno_completo'] as const).map((lvl) => {
          const active = explicitLevel === lvl;
          return (
            <button
              key={lvl}
              type="button"
              onClick={() => setExplicitLevel(lvl)}
              className={`min-h-[36px] px-3 py-1 rounded-lg border transition ${
                active
                  ? 'border-violet-400/60 bg-violet-500/20 text-violet-100'
                  : 'border-slate-800 bg-slate-950/50 text-slate-400 hover:text-slate-200'
              }`}
            >
              {lvl === 'auto'
                ? rawText.trim()
                  ? `Automático (${ENTRY_LEVEL_LABELS[detectedLevel]})`
                  : 'Automático'
                : ENTRY_LEVEL_LABELS[lvl]}
            </button>
          );
        })}
      </div>

      {/* Main narrative textarea */}
      <div className="space-y-2">
        <textarea
          value={rawText}
          onChange={(e) => setRawText(e.target.value)}
          rows={4}
          placeholder="Cuéntame lo que soñaste tal como lo recuerdas… Puedes usar frases sueltas, modismos, diálogos o dudas («creo que era…»)."
          className="w-full rounded-xl border border-slate-700/80 bg-slate-950/80 px-4 py-3 text-[15px] leading-relaxed text-slate-100 placeholder:text-slate-500 focus:border-violet-400/70 focus:outline-none resize-y"
        />

        {/* Duplicate or extension detection banner */}
        {intentDetection && intentDetection.intent === 'duplicate' && intentDetection.targetDreamId && (
          <div className="rounded-xl border border-amber-400/35 bg-amber-950/35 p-3 text-xs text-amber-100 flex flex-wrap items-center justify-between gap-2">
            <div className="flex items-start gap-2">
              <AlertTriangle className="w-4 h-4 text-amber-300 shrink-0 mt-0.5" />
              <div>
                <p className="font-medium">Posible sueño duplicado detectado</p>
                <p className="text-amber-200/80 mt-0.5">{intentDetection.reason}</p>
              </div>
            </div>
            <button
              type="button"
              onClick={() => handleAppendAsExtension(intentDetection.targetDreamId!)}
              className="min-h-[38px] px-3 py-1.5 rounded-lg bg-amber-500/25 border border-amber-300/40 text-amber-100 hover:bg-amber-500/35"
            >
              Guardar como ampliación
            </button>
          </div>
        )}

        {intentDetection && intentDetection.intent === 'extension_candidate' && intentDetection.targetDreamId && (
          <div className="rounded-xl border border-emerald-400/35 bg-emerald-950/30 p-3 text-xs text-emerald-100 flex flex-wrap items-center justify-between gap-2">
            <div>
              <p className="font-medium">Parece ampliar un sueño existente</p>
              <p className="text-emerald-200/80 mt-0.5">{intentDetection.reason}</p>
            </div>
            <button
              type="button"
              onClick={() => handleAppendAsExtension(intentDetection.targetDreamId!)}
              className="min-h-[38px] px-3 py-1.5 rounded-lg bg-emerald-500/25 border border-emerald-300/40 text-emerald-100 hover:bg-emerald-500/35"
            >
              Añadir a «{intentDetection.targetDreamTitle}»
            </button>
          </div>
        )}
      </div>

      {/* Metadata & multimodal capture bar */}
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div className="flex flex-wrap items-center gap-2">
          <label className="flex items-center gap-1.5 text-xs text-slate-400">
            <span>Fecha:</span>
            <input
              type="date"
              value={date}
              onChange={(e) => setDate(e.target.value)}
              className="min-h-[40px] rounded-lg border border-slate-700/80 bg-slate-950/80 px-2.5 text-xs text-slate-200 tabular-nums"
            />
          </label>
          <label className="flex items-center gap-1.5 text-xs text-slate-400">
            <span>Hora (opc.):</span>
            <input
              type="time"
              value={recordedTime}
              onChange={(e) => setRecordedTime(e.target.value)}
              className="min-h-[40px] rounded-lg border border-slate-700/80 bg-slate-950/80 px-2 text-xs text-slate-200 tabular-nums"
            />
          </label>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <button
            type="button"
            onClick={toggleLiveDictation}
            className={`min-h-[44px] px-3 py-2 rounded-xl border text-xs flex items-center gap-1.5 transition ${
              isDictating
                ? 'border-rose-400/60 bg-rose-500/20 text-rose-100'
                : 'border-slate-700/80 bg-slate-950/60 text-slate-300 hover:bg-slate-800/80'
            }`}
          >
            {isDictating ? <MicOff className="w-3.5 h-3.5" /> : <Mic className="w-3.5 h-3.5" />}
            {isDictating ? 'Detener dictado' : 'Dictar'}
          </button>

          <button
            type="button"
            onClick={() => audioInputRef.current?.click()}
            disabled={transcribingAudio}
            className="min-h-[44px] px-3 py-2 rounded-xl border border-slate-700/80 bg-slate-950/60 hover:bg-slate-800/80 text-xs text-slate-300 flex items-center gap-1.5"
          >
            {transcribingAudio ? (
              <Loader2 className="w-3.5 h-3.5 animate-spin text-violet-300" />
            ) : (
              <AudioLines className="w-3.5 h-3.5 text-violet-300" />
            )}
            {transcribingAudio ? 'Transcribiendo…' : 'Audio'}
          </button>
          <input
            ref={audioInputRef}
            type="file"
            accept="audio/*"
            className="hidden"
            onChange={handleAudioUpload}
          />

          <button
            type="button"
            onClick={() => photoInputRef.current?.click()}
            className="min-h-[44px] px-3 py-2 rounded-xl border border-slate-700/80 bg-slate-950/60 hover:bg-slate-800/80 text-xs text-slate-300 flex items-center gap-1.5"
          >
            <Camera className="w-3.5 h-3.5 text-emerald-300" />
            Foto / dibujo ({images.length}/3)
          </button>
          <input
            ref={photoInputRef}
            type="file"
            accept="image/*"
            multiple
            className="hidden"
            onChange={handlePhotoUpload}
          />
        </div>
      </div>

      {/* Attached image previews */}
      {images.length > 0 && (
        <div className="flex flex-wrap gap-2">
          {images.map((img) => (
            <div key={img.id} className="relative group">
              <img
                src={img.dataUrl}
                alt={img.name}
                className="w-16 h-16 object-cover rounded-lg border border-slate-700"
              />
              <button
                type="button"
                aria-label={`Quitar ${img.name}`}
                onClick={() => setImages((prev) => prev.filter((x) => x.id !== img.id))}
                className="absolute -top-1.5 -right-1.5 w-5 h-5 rounded-full bg-slate-900 border border-slate-600 flex items-center justify-center text-slate-200"
              >
                <X className="w-3 h-3" />
              </button>
            </div>
          ))}
        </div>
      )}

      {/* 3-tier automation selector & Submit */}
      <div className="flex flex-wrap items-center justify-between gap-3 pt-2 border-t border-slate-800/80">
        <div className="flex flex-wrap items-center gap-1.5 text-xs">
          {(
            [
              { id: 'quick_record', label: 'Solo archivo local' },
              { id: 'smart_processing', label: 'Procesamiento inteligente' },
              { id: 'full_production', label: 'Procesar + Dirigir 2D' },
            ] as const
          ).map((opt) => (
            <button
              key={opt.id}
              type="button"
              onClick={() => setTier(opt.id)}
              className={`min-h-[40px] px-3 py-1.5 rounded-xl border transition ${
                tier === opt.id
                  ? 'border-emerald-400/55 bg-emerald-500/15 text-emerald-100'
                  : 'border-slate-800 bg-slate-950/40 text-slate-400 hover:text-slate-200'
              }`}
            >
              {opt.label}
            </button>
          ))}
        </div>

        <button
          type="button"
          onClick={() => void runSmartPipeline()}
          disabled={isBusy || !rawText.trim()}
          className="min-h-[44px] px-5 py-2.5 rounded-xl bg-violet-600 hover:bg-violet-500 disabled:opacity-45 text-sm font-medium text-white flex items-center gap-2 transition"
        >
          {isBusy ? <Loader2 className="w-4 h-4 animate-spin" /> : <Send className="w-4 h-4" />}
          {tier === 'quick_record' ? 'Guardar localmente' : 'Guardar y procesar sueño'}
        </button>
      </div>

      {/* Pipeline progress / Cancel / Retry / Resume */}
      {stage !== 'idle' && (
        <div className="rounded-xl border border-slate-700/80 bg-slate-950/75 p-3 text-xs space-y-2">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div className="flex items-center gap-2 text-slate-200">
              {isBusy && <Loader2 className="w-4 h-4 animate-spin text-violet-300" />}
              {stage === 'done' && <CheckCircle2 className="w-4 h-4 text-emerald-400" />}
              {(stage === 'error' || stage === 'cancelled') && (
                <AlertTriangle className="w-4 h-4 text-amber-300" />
              )}
              <span>{stageNote}</span>
            </div>

            <div className="flex items-center gap-2">
              {isBusy && (
                <button
                  type="button"
                  onClick={() => abortRef.current?.abort()}
                  className="min-h-[36px] px-3 py-1 rounded-lg border border-rose-400/40 bg-rose-500/15 text-rose-200 flex items-center gap-1"
                >
                  <Square className="w-3 h-3" />
                  Cancelar
                </button>
              )}
              {(stage === 'error' || stage === 'cancelled') && checkpointDream && (
                <button
                  type="button"
                  onClick={() => void runSmartPipeline(checkpointDream)}
                  className="min-h-[36px] px-3 py-1 rounded-lg border border-violet-400/50 bg-violet-500/20 text-violet-100 flex items-center gap-1"
                >
                  <RefreshCw className="w-3 h-3" />
                  Reintentar desde punto guardado
                </button>
              )}
            </div>
          </div>

          {errorMsg && <p className="text-rose-300">{errorMsg}</p>}
        </div>
      )}

      {errorMsg && stage === 'idle' && (
        <p className="text-xs text-rose-300 bg-rose-950/35 border border-rose-400/30 rounded-xl px-3 py-2">
          {errorMsg}
        </p>
      )}

      {/* Ambiguous entity confirmation prompt */}
      {pendingEntities.length > 0 && savedDreamRef && (
        <div className="rounded-xl border border-indigo-400/35 bg-indigo-950/30 p-3 space-y-2 text-xs">
          <p className="font-medium text-indigo-100">
            Confirmación opcional de personajes o lugares ambiguos
          </p>
          <p className="text-slate-300">
            ONIRIA detectó elementos inciertos («creo que era…», «se parecía a…») y no los fusionó automáticamente:
          </p>
          <div className="space-y-1.5">
            {pendingEntities.map((ent) => (
              <div
                key={ent.name}
                className="flex flex-wrap items-center justify-between gap-2 rounded-lg bg-slate-900/70 px-3 py-2 border border-slate-800"
              >
                <div>
                  <span className="font-medium text-slate-100">{ent.name}</span>
                  <span className="text-slate-400"> · {ent.category}</span>
                  {ent.description && <p className="text-slate-400 mt-0.5">{ent.description}</p>}
                </div>
                <div className="flex items-center gap-2">
                  <button
                    type="button"
                    onClick={() => void handleConfirmAmbiguousEntity(ent)}
                    className="min-h-[36px] px-2.5 py-1 rounded-lg bg-emerald-500/20 border border-emerald-400/40 text-emerald-100"
                  >
                    Crear ficha y vincular
                  </button>
                  <button
                    type="button"
                    onClick={() => setPendingEntities((prev) => prev.filter((x) => x.name !== ent.name))}
                    className="min-h-[36px] px-2.5 py-1 rounded-lg bg-slate-800 text-slate-300"
                  >
                    Omitir
                  </button>
                </div>
              </div>
            ))}
          </div>
        </div>
      )}
    </section>
  );
};
