import React, { useEffect, useMemo, useRef, useState } from 'react';
import {
  BarChart3,
  Box,
  Calendar,
  Clock,
  Download,
  Eye,
  EyeOff,
  FileUp,
  FolderHeart,
  GitBranch,
  GitCompare,
  Image as ImageIcon,
  ImagePlus,
  List,
  Loader2,
  Lock,
  Mic,
  MicOff,
  Plus,
  Save,
  Search,
  Sparkles,
  Star,
  Trash2,
  Unlock,
  Wand2,
  X,
} from 'lucide-react';
import type {
  AlternativeReconstruction,
  CinemaProduction,
  DreamClassification,
  DreamCollection,
  DreamEntryLevel,
  DreamRecord,
  ExplorerSceneState,
  MemoryCategory,
  MemoryItem,
  NarrationRecord,
  OniriaSettings,
  ReferenceImage,
} from '../types/oniria';
import type { CartoonProduction } from '../engine2d/types';
import {
  CLASSIFICATION_LABELS,
  MEMORY_CATEGORIES,
  MEMORY_CATEGORY_LABELS,
  generateId,
  parseImportedDreamText,
  safeUpdateDream,
} from '../utils/dreamLogic';
import {
  BASE_DREAM_CATEGORIES,
  ENTRY_LEVEL_LABELS,
  getCategoryLabel,
} from '../utils/dreamIntelligence';
import { compressImageFile } from '../utils/imageCompression';
import { validateAndSanitizeDreamExperience } from '../engine3d/livingDreamEngine';
import { localIntelligence, type CompareDreamsResponse } from '../services/localIntelligence';
import { ProvenanceLabel } from './ProvenanceLabel';
import { SmartDreamIntake } from './SmartDreamIntake';
import { DreamDetailTabsView } from './DreamDetailTabsView';
import { BulkDreamImportModal } from './BulkDreamImportModal';
import { DreamStatisticsPanel } from './DreamStatisticsPanel';

type ArchiveViewMode =
  | 'lista'
  | 'calendario'
  | 'linea_temporal'
  | 'galeria'
  | 'colecciones'
  | 'favoritos';

interface DreamJournalViewProps {
  dreams: DreamRecord[];
  memories: MemoryItem[];
  productions?: CinemaProduction[];
  cartoonProductions?: CartoonProduction[];
  narrations?: NarrationRecord[];
  reconstructions?: AlternativeReconstruction[];
  scenes3d?: ExplorerSceneState[];
  collections?: DreamCollection[];
  settings: OniriaSettings;
  isOnline?: boolean;
  initialDreamId?: string | null;
  startInCreateMode?: boolean;
  onSaveDream: (dream: DreamRecord) => Promise<void>;
  onDeleteDream: (id: string) => Promise<void>;
  onSaveMemory: (memory: MemoryItem) => Promise<void>;
  onSaveScene3D?: (scene: ExplorerSceneState) => Promise<void>;
  onSaveCollection?: (col: DreamCollection) => Promise<void>;
  onDeleteCollection?: (id: string) => Promise<void>;
  onRequestAIConsent: (action: () => Promise<void>) => void;
  onCreateAlternative: (dream: DreamRecord) => void;
  onOpenDirector: (dreamId: string) => void;
  onOpenExplorer3D?: (sceneId: string) => void;
  onOpenCartoon2D?: (dreamId: string) => void;
  onOpenAtlas?: () => void;
  onOpenNarrator?: (dreamId?: string) => void;
}

const CLASSIFICATIONS: DreamClassification[] = [
  'normal',
  'lucido',
  'pesadilla',
  'recurrente',
  'fragmentado',
];

function createBlankDreamForm(): Omit<DreamRecord, 'id' | 'createdAt' | 'updatedAt'> {
  return {
    title: '',
    date: new Date().toISOString().slice(0, 10),
    classification: 'normal',
    originalNarrative: '',
    correctedNarrative: '',
    fragments: [],
    memoryIds: [],
    events: [],
    emotions: [],
    emotionalIntensity: 5,
    clarityLevel: 6,
    fearLevel: 2,
    referenceImages: [],
    provenance: 'confirmed_memory',
    disturbingFlag: false,
  };
}

interface SpeechRecognitionInstance {
  lang: string;
  continuous: boolean;
  interimResults: boolean;
  onresult: ((ev: { results: ArrayLike<{ 0: { transcript: string }; isFinal: boolean }> }) => void) | null;
  onerror: ((ev: { error: string }) => void) | null;
  onend: (() => void) | null;
  start: () => void;
  stop: () => void;
}

export const DreamJournalView: React.FC<DreamJournalViewProps> = ({
  dreams,
  memories,
  productions = [],
  cartoonProductions = [],
  narrations = [],
  reconstructions = [],
  scenes3d = [],
  collections = [],
  settings,
  isOnline = true,
  initialDreamId,
  startInCreateMode = false,
  onSaveDream,
  onDeleteDream,
  onSaveMemory,
  onSaveScene3D,
  onSaveCollection,
  onDeleteCollection,
  onRequestAIConsent,
  onCreateAlternative,
  onOpenDirector,
  onOpenExplorer3D,
  onOpenCartoon2D,
  onOpenAtlas,
  onOpenNarrator,
}) => {
  const [selectedId, setSelectedId] = useState<string | null>(
    startInCreateMode ? null : initialDreamId ?? null
  );
  const [isCreating, setIsCreating] = useState<boolean>(startInCreateMode);
  const [editingSelected, setEditingSelected] = useState<boolean>(false);
  const [showSmartIntake, setShowSmartIntake] = useState<boolean>(true);
  const [showStatsPanel, setShowStatsPanel] = useState<boolean>(false);
  const [showBulkImport, setShowBulkImport] = useState<boolean>(false);
  const [archiveView, setArchiveView] = useState<ArchiveViewMode>('lista');
  const [filterClass, setFilterClass] = useState<'all' | DreamClassification>('all');
  const [filterLevel, setFilterLevel] = useState<'all' | DreamEntryLevel>('all');
  const [filterCategory, setFilterCategory] = useState<string>('all');
  const [filterMemoryId, setFilterMemoryId] = useState<string>('all');
  const [searchQuery, setSearchQuery] = useState('');
  const [semanticMatches, setSemanticMatches] = useState<Record<string, string> | null>(null);
  const [semanticLoading, setSemanticLoading] = useState(false);
  const [newCollectionName, setNewCollectionName] = useState('');
  const [selectedCollectionId, setSelectedCollectionId] = useState<string | null>(null);
  const [calendarMonth, setCalendarMonth] = useState(() => new Date().toISOString().slice(0, 7));
  const [unmaskedIds, setUnmaskedIds] = useState<Record<string, boolean>>({});

  // Form state
  const [form, setForm] = useState<Omit<DreamRecord, 'id' | 'createdAt' | 'updatedAt'>>(
    createBlankDreamForm()
  );
  const [unlockOriginal, setUnlockOriginal] = useState(false);
  const [fragmentInput, setFragmentInput] = useState('');
  const [eventInput, setEventInput] = useState('');
  const [emotionInput, setEmotionInput] = useState('');
  const [quickMemoryName, setQuickMemoryName] = useState('');
  const [quickMemoryCat, setQuickMemoryCat] = useState<MemoryCategory>('personas');

  // Dictation state
  const [isDictating, setIsDictating] = useState(false);
  const [dictationError, setDictationError] = useState<string | null>(null);
  const recognitionRef = useRef<SpeechRecognitionInstance | null>(null);

  // AI & status feedback
  const [saving, setSaving] = useState(false);
  const [formError, setFormError] = useState<string | null>(null);
  const [statusMessage, setStatusMessage] = useState<string | null>(null);
  const [aiLoading, setAiLoading] = useState(false);
  const [worldLoading, setWorldLoading] = useState(false);
  const [aiError, setAiError] = useState<string | null>(null);
  const [pendingExtracted, setPendingExtracted] = useState<
    Array<{ name: string; category: MemoryCategory; description: string }>
  >([]);

  // Compare dreams state
  const [compareMode, setCompareMode] = useState(false);
  const [compareIds, setCompareIds] = useState<string[]>([]);
  const [compareResult, setCompareResult] = useState<CompareDreamsResponse | null>(null);
  const [compareLoading, setCompareLoading] = useState(false);

  // Delete confirmation inline
  const [confirmDeleteId, setConfirmDeleteId] = useState<string | null>(null);

  const selectedDream = useMemo(
    () => dreams.find((d) => d.id === selectedId) ?? null,
    [dreams, selectedId]
  );

  useEffect(() => {
    if (startInCreateMode) {
      setIsCreating(true);
      setSelectedId(null);
      setForm(createBlankDreamForm());
      setUnlockOriginal(true);
      setPendingExtracted([]);
    }
  }, [startInCreateMode]);

  useEffect(() => {
    if (initialDreamId) {
      const found = dreams.find((d) => d.id === initialDreamId);
      if (found) {
        setSelectedId(found.id);
        setIsCreating(false);
      }
    }
  }, [initialDreamId, dreams]);

  useEffect(() => {
    if (!isCreating && selectedDream) {
      setForm({
        title: selectedDream.title,
        date: selectedDream.date,
        classification: selectedDream.classification,
        originalNarrative: selectedDream.originalNarrative,
        correctedNarrative: selectedDream.correctedNarrative,
        fragments: [...selectedDream.fragments],
        memoryIds: [...selectedDream.memoryIds],
        events: [...selectedDream.events],
        emotions: [...selectedDream.emotions],
        emotionalIntensity: selectedDream.emotionalIntensity,
        clarityLevel: selectedDream.clarityLevel,
        fearLevel: selectedDream.fearLevel,
        referenceImages: [...selectedDream.referenceImages],
        provenance: 'confirmed_memory',
        disturbingFlag: selectedDream.disturbingFlag,
        aiAnalysis: selectedDream.aiAnalysis,
      });
      setUnlockOriginal(false);
      setFormError(null);
      setAiError(null);
    }
  }, [selectedDream, isCreating]);

  useEffect(() => {
    return () => {
      recognitionRef.current?.stop();
    };
  }, []);

  const filteredDreams = useMemo(() => {
    return dreams.filter((d) => {
      if (archiveView === 'favoritos' && !d.isFavorite) return false;
      if (archiveView === 'galeria' && d.referenceImages.length === 0) return false;
      if (archiveView === 'colecciones' && selectedCollectionId) {
        const col = collections.find((c) => c.id === selectedCollectionId);
        if (col && !col.dreamIds.includes(d.id) && !(d.collectionIds ?? []).includes(col.id)) {
          return false;
        }
      }
      if (filterClass !== 'all' && d.classification !== filterClass) return false;
      if (filterLevel !== 'all' && (d.entryLevel ?? 'sueno_completo') !== filterLevel) return false;
      if (filterCategory !== 'all') {
        const cats = new Set<string>([
          d.primaryCategory || d.classification,
          ...(d.secondaryCategories ?? []),
        ]);
        if (!cats.has(filterCategory)) return false;
      }
      if (filterMemoryId !== 'all' && !d.memoryIds.includes(filterMemoryId)) return false;
      if (semanticMatches) {
        return Boolean(semanticMatches[d.id]);
      }
      if (searchQuery.trim()) {
        const q = searchQuery.toLowerCase();
        const hit =
          d.title.toLowerCase().includes(q) ||
          d.originalNarrative.toLowerCase().includes(q) ||
          d.correctedNarrative.toLowerCase().includes(q) ||
          d.emotions.some((e) => e.toLowerCase().includes(q));
        if (!hit) return false;
      }
      return true;
    });
  }, [
    dreams,
    archiveView,
    selectedCollectionId,
    collections,
    filterClass,
    filterLevel,
    filterCategory,
    filterMemoryId,
    semanticMatches,
    searchQuery,
  ]);

  const handleRunSemanticSearch = () => {
    if (!searchQuery.trim()) return;
    onRequestAIConsent(async () => {
      setSemanticLoading(true);
      setAiError(null);
      try {
        const res = await localIntelligence.semanticSearch({
          query: searchQuery.trim(),
          dreams: dreams
            .filter((d) => d.entryLevel !== 'sin_recuerdo')
            .map((d) => ({
              id: d.id,
              title: d.title,
              date: d.date,
              excerpt: (d.correctedNarrative || d.originalNarrative).slice(0, 260),
              categories: [d.primaryCategory || d.classification, ...(d.secondaryCategories ?? [])],
            })),
        });
        const map: Record<string, string> = {};
        for (const m of res.matches) {
          map[m.dreamId] = m.reason;
        }
        setSemanticMatches(map);
      } catch (err) {
        setAiError(err instanceof Error ? err.message : 'No se pudo completar la búsqueda semántica.');
      } finally {
        setSemanticLoading(false);
      }
    });
  };

  const handleCreateCollection = async () => {
    if (!newCollectionName.trim() || !onSaveCollection) return;
    const now = new Date().toISOString();
    const col: DreamCollection = {
      id: generateId('col'),
      name: newCollectionName.trim(),
      description: 'Colección temática personal',
      color: '#8b5cf6',
      dreamIds: [],
      createdAt: now,
      updatedAt: now,
    };
    await onSaveCollection(col);
    setNewCollectionName('');
    setSelectedCollectionId(col.id);
  };

  const linkedMemories = useMemo(
    () => memories.filter((m) => form.memoryIds.includes(m.id)),
    [memories, form.memoryIds]
  );

  const linkedWorld3D = useMemo(
    () => (selectedDream ? scenes3d.find((s) => s.dreamId === selectedDream.id) ?? null : null),
    [scenes3d, selectedDream]
  );

  const startNewDream = () => {
    setIsCreating(true);
    setEditingSelected(false);
    setSelectedId(null);
    setForm(createBlankDreamForm());
    setUnlockOriginal(true);
    setPendingExtracted([]);
    setFormError(null);
    setStatusMessage(null);
  };

  const selectDream = (dream: DreamRecord) => {
    setIsCreating(false);
    setEditingSelected(false);
    setSelectedId(dream.id);
    setPendingExtracted([]);
    setStatusMessage(null);
  };

  const handleToggleDictation = () => {
    setDictationError(null);
    if (isDictating) {
      recognitionRef.current?.stop();
      setIsDictating(false);
      return;
    }

    const win = window as unknown as {
      SpeechRecognition?: new () => SpeechRecognitionInstance;
      webkitSpeechRecognition?: new () => SpeechRecognitionInstance;
    };
    const SpeechRec = win.SpeechRecognition || win.webkitSpeechRecognition;
    if (!SpeechRec) {
      setDictationError('El dictado por voz no está disponible en este navegador. Puedes escribir o importar texto.');
      return;
    }

    try {
      const rec = new SpeechRec();
      rec.lang = 'es-ES';
      rec.continuous = true;
      rec.interimResults = false;
      rec.onresult = (ev) => {
        let addition = '';
        for (let i = 0; i < ev.results.length; i++) {
          if (ev.results[i].isFinal) {
            addition += `${ev.results[i][0].transcript.trim()} `;
          }
        }
        if (addition.trim()) {
          setForm((prev) => ({
            ...prev,
            originalNarrative: prev.originalNarrative
              ? `${prev.originalNarrative.trim()}\n${addition.trim()}`
              : addition.trim(),
          }));
        }
      };
      rec.onerror = (ev) => {
        setDictationError(`No se pudo completar el dictado (${ev.error}).`);
        setIsDictating(false);
      };
      rec.onend = () => setIsDictating(false);
      recognitionRef.current = rec;
      rec.start();
      setIsDictating(true);
    } catch {
      setDictationError('No se pudo iniciar el micrófono.');
      setIsDictating(false);
    }
  };

  const handleImportDocument = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    const reader = new FileReader();
    reader.onload = () => {
      const text = String(reader.result ?? '');
      const parsed = parseImportedDreamText(file.name, text);
      setIsCreating(true);
      setSelectedId(null);
      setUnlockOriginal(true);
      setForm({
        ...createBlankDreamForm(),
        title: parsed.title,
        originalNarrative: parsed.originalNarrative,
        date: parsed.date,
      });
      setStatusMessage(`Documento «${file.name}» cargado. Revisa los detalles y guarda en tu archivo.`);
    };
    reader.readAsText(file);
    e.target.value = '';
  };

  const handleAddReferenceImage = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    e.target.value = '';
    if (!file) return;
    try {
      const dataUrl = await compressImageFile(file, { enabled: settings.compressPhotos ?? true });
      if (!dataUrl) return;
      const newImg: ReferenceImage = {
        id: generateId('img'),
        name: file.name,
        dataUrl,
        addedAt: new Date().toISOString(),
      };
      setForm((prev) => ({
        ...prev,
        referenceImages: [...prev.referenceImages, newImg],
      }));
    } catch {
      setFormError('No se pudo procesar la fotografía seleccionada.');
    }
  };

  const handleQuickCreateMemory = async () => {
    const clean = quickMemoryName.trim();
    if (!clean) return;
    const existing = memories.find(
      (m) => m.name.toLowerCase() === clean.toLowerCase() && m.category === quickMemoryCat
    );
    if (existing) {
      if (!form.memoryIds.includes(existing.id)) {
        setForm((prev) => ({ ...prev, memoryIds: [...prev.memoryIds, existing.id] }));
      }
      setQuickMemoryName('');
      return;
    }
    const now = new Date().toISOString();
    const newMem: MemoryItem = {
      id: generateId('mem'),
      name: clean,
      category: quickMemoryCat,
      description: '',
      visualContinuityNotes: '',
      referenceImages: [],
      provenance: 'confirmed_memory',
      createdAt: now,
      updatedAt: now,
    };
    await onSaveMemory(newMem);
    setForm((prev) => ({ ...prev, memoryIds: [...prev.memoryIds, newMem.id] }));
    setQuickMemoryName('');
  };

  const handleSave = async (e: React.FormEvent) => {
    e.preventDefault();
    setFormError(null);
    setStatusMessage(null);

    if (!form.title.trim()) {
      setFormError('Escribe un título para identificar este sueño.');
      return;
    }
    if (!form.originalNarrative.trim()) {
      setFormError('Registra el relato original del sueño antes de guardar.');
      return;
    }

    setSaving(true);
    try {
      const now = new Date().toISOString();
      let record: DreamRecord;
      if (isCreating || !selectedDream) {
        record = {
          ...form,
          id: generateId('drm'),
          title: form.title.trim(),
          originalNarrative: form.originalNarrative.trim(),
          correctedNarrative: form.correctedNarrative.trim(),
          provenance: 'confirmed_memory',
          createdAt: now,
          updatedAt: now,
        };
      } else {
        record = safeUpdateDream(
          selectedDream,
          {
            ...form,
            title: form.title.trim(),
            correctedNarrative: form.correctedNarrative.trim(),
          },
          unlockOriginal
        );
      }

      await onSaveDream(record);
      setIsCreating(false);
      setSelectedId(record.id);
      setUnlockOriginal(false);
      setStatusMessage('Sueño guardado en tu archivo local (IndexedDB).');
    } catch (err) {
      setFormError(err instanceof Error ? err.message : 'No se pudo guardar el sueño.');
    } finally {
      setSaving(false);
    }
  };

  const handleAnalyzeWithAI = () => {
    if (!isOnline) {
      setAiError(
        'Gemini requiere conexión a internet. Tu sueño permanece seguro localmente y podrás analizarlo cuando vuelvas a tener red.'
      );
      return;
    }
    if (!form.originalNarrative.trim()) {
      setAiError('Escribe primero el relato original para poder analizarlo con Gemini.');
      return;
    }
    onRequestAIConsent(async () => {
      setAiLoading(true);
      setAiError(null);
      try {
        const priorDreams = dreams
          .filter((d) => d.id !== selectedId)
          .slice(0, 8)
          .map((d) => ({
            title: d.title,
            date: d.date,
            excerpt: d.originalNarrative.slice(0, 220),
          }));

        const res = await localIntelligence.analyzeDream({
          originalNarrative: form.originalNarrative,
          fragments: form.fragments,
          existingEntities: memories.map((m) => `${m.name} (${m.category})`),
          priorDreams,
          classification: form.classification,
        });

        setForm((prev) => ({
          ...prev,
          title: prev.title.trim() ? prev.title : res.result.suggestedTitle || prev.title,
          correctedNarrative: res.result.correctedNarrative || prev.correctedNarrative,
          events: prev.events.length > 0 ? prev.events : res.result.events ?? [],
          emotions: prev.emotions.length > 0 ? prev.emotions : res.result.emotions ?? [],
          aiAnalysis: {
            suggestedTitle: res.result.suggestedTitle,
            organizedFragments: res.result.organizedFragments,
            narrativeReconstruction: res.result.narrativeReconstruction,
            recurringMatches: res.result.recurringMatches ?? [],
            priorDreamConnections: res.result.priorDreamConnections ?? [],
            cinematicProposal: res.result.cinematicProposal,
            followUpQuestions: res.result.followUpQuestions ?? [],
            disclaimer: res.disclaimer,
            analyzedAt: new Date().toISOString(),
          },
        }));
        setPendingExtracted(res.result.extractedEntities ?? []);
        setStatusMessage(
          'Análisis de Gemini completado. Tu relato original permaneció intacto; revisa el relato organizado, conexiones y propuesta cinematográfica.'
        );
      } catch (err) {
        setAiError(err instanceof Error ? err.message : 'Error al analizar con Gemini.');
      } finally {
        setAiLoading(false);
      }
    });
  };

  const handleRebuildDreamIn3D = (dream: DreamRecord) => {
    if (!isOnline) {
      setAiError(
        '«Reconstruir en 3D» con Gemini requiere conexión a internet. Puedes abrir el Explorador 3D manualmente sin conexión.'
      );
      return;
    }
    if (!onSaveScene3D || !onOpenExplorer3D) return;
    onRequestAIConsent(async () => {
      setWorldLoading(true);
      setAiError(null);
      setStatusMessage(null);
      try {
        const res = await localIntelligence.generateDreamExperience({
          dream,
          memories: linkedMemories,
        });
        const validated = validateAndSanitizeDreamExperience(
          { world: res.scene, events: res.scene.events ?? [] },
          {
            dreamId: dream.id,
            fallbackName: `Experiencia viva: ${dream.title}`,
          }
        );
        if (!validated.valid || !validated.scene) {
          throw new Error(validated.error || 'La experiencia 3D recibida no superó la validación.');
        }
        const recalledCount = validated.scene.objects.filter((o) => o.origin === 'recalled').length;
        const completedCount = validated.scene.objects.filter(
          (o) => o.origin === 'completed'
        ).length;
        const eventCount = validated.scene.events?.length ?? 0;
        await onSaveScene3D(validated.scene);
        setStatusMessage(
          `Experiencia 3D viva «${validated.scene.name}» reconstruida (${recalledCount} recordados · ${completedCount} completados · ${eventCount} eventos cronológicos).`
        );
        onOpenExplorer3D(validated.scene.id);
      } catch (err) {
        setAiError(
          err instanceof Error
            ? err.message
            : 'No se pudo reconstruir el escenario 3D con Gemini.'
        );
      } finally {
        setWorldLoading(false);
      }
    });
  };

  const handleAcceptExtractedEntity = async (entity: {
    name: string;
    category: MemoryCategory;
    description: string;
  }) => {
    const validCat = MEMORY_CATEGORIES.includes(entity.category) ? entity.category : 'objetos';
    const existing = memories.find((m) => m.name.toLowerCase() === entity.name.toLowerCase());
    if (existing) {
      if (!form.memoryIds.includes(existing.id)) {
        setForm((prev) => ({ ...prev, memoryIds: [...prev.memoryIds, existing.id] }));
      }
    } else {
      const now = new Date().toISOString();
      const item: MemoryItem = {
        id: generateId('mem'),
        name: entity.name,
        category: validCat,
        description: entity.description || '',
        visualContinuityNotes: '',
        referenceImages: [],
        provenance: 'ai_inference',
        createdAt: now,
        updatedAt: now,
      };
      await onSaveMemory(item);
      setForm((prev) => ({ ...prev, memoryIds: [...prev.memoryIds, item.id] }));
    }
    setPendingExtracted((prev) => prev.filter((e) => e.name !== entity.name));
  };

  const handleCompareSelected = () => {
    const targetDreams = dreams.filter((d) => compareIds.includes(d.id));
    if (targetDreams.length < 2) {
      setAiError('Selecciona al menos 2 sueños para compararlos.');
      return;
    }
    onRequestAIConsent(async () => {
      setCompareLoading(true);
      setAiError(null);
      try {
        const res = await localIntelligence.compareDreams(targetDreams);
        setCompareResult(res);
      } catch (err) {
        setAiError(err instanceof Error ? err.message : 'Error al comparar sueños.');
      } finally {
        setCompareLoading(false);
      }
    });
  };

  const handleExportSingleDream = (dream: DreamRecord) => {
    const blob = new Blob([JSON.stringify(dream, null, 2)], { type: 'application/json' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `oniria-sueno-${dream.date}-${dream.title.toLowerCase().replace(/[^a-z0-9]+/g, '-').slice(0, 28)}.json`;
    a.click();
    URL.revokeObjectURL(url);
  };

  return (
    <div className="space-y-6 pb-8">
      {/* Header Toolbar */}
      <div className="flex flex-col gap-4 border-b border-slate-800/80 pb-5 sm:flex-row sm:items-end sm:justify-between">
        <div>
          <h1 className="font-editorial text-4xl font-semibold text-white">Diario Onírico</h1>
          <p className="mt-1 text-sm text-slate-400">
            Recepción inteligente, archivo multivista y estadísticas reales. Tu relato original nunca se
            sobrescribe automáticamente.
          </p>
        </div>
        <div className="flex flex-wrap items-center gap-2">
          <button
            type="button"
            onClick={() => setShowStatsPanel((v) => !v)}
            className={`inline-flex min-h-[44px] items-center gap-2 rounded-xl border px-3.5 py-2 text-xs font-medium transition-colors ${
              showStatsPanel
                ? 'border-emerald-400/60 bg-emerald-500/15 text-emerald-100'
                : 'border-slate-700/80 bg-[#0b1020] text-slate-200 hover:border-slate-500'
            }`}
          >
            <BarChart3 className="h-4 w-4 text-emerald-300" aria-hidden="true" />
            Estadísticas
          </button>
          <button
            type="button"
            onClick={() => setShowBulkImport(true)}
            className="inline-flex min-h-[44px] items-center gap-2 rounded-xl border border-slate-700/80 bg-[#0b1020] px-3.5 py-2 text-xs font-medium text-slate-200 hover:border-slate-500"
          >
            <FileUp className="h-4 w-4 text-emerald-300" aria-hidden="true" />
            Importar lote
          </button>
          {dreams.length >= 2 && (
            <button
              type="button"
              onClick={() => {
                setCompareMode((v) => !v);
                setCompareResult(null);
              }}
              className={`inline-flex min-h-[44px] items-center gap-2 rounded-xl border px-3.5 py-2 text-xs font-medium transition-colors ${
                compareMode
                  ? 'border-violet-400 bg-violet-500/20 text-violet-100'
                  : 'border-slate-700/80 bg-[#0b1020] text-slate-200 hover:border-slate-500'
              }`}
            >
              <GitCompare className="h-4 w-4" aria-hidden="true" />
              Comparar
            </button>
          )}
          <button
            type="button"
            onClick={() => setShowSmartIntake((v) => !v)}
            className={`inline-flex min-h-[44px] items-center gap-2 rounded-xl border px-3.5 py-2 text-xs font-medium transition-colors ${
              showSmartIntake
                ? 'border-violet-400/60 bg-violet-500/15 text-violet-100'
                : 'border-slate-700/80 bg-[#0b1020] text-slate-200 hover:border-slate-500'
            }`}
          >
            <Sparkles className="h-4 w-4 text-violet-300" aria-hidden="true" />
            Buzón inteligente
          </button>
          <button
            type="button"
            onClick={startNewDream}
            className="inline-flex min-h-[44px] items-center gap-2 rounded-xl bg-violet-600 px-4 py-2 text-xs font-semibold text-white hover:bg-violet-500"
          >
            <Plus className="h-4 w-4" aria-hidden="true" />
            Ficha manual
          </button>
        </div>
      </div>

      {/* Unified Smart Dream Intake */}
      {showSmartIntake && (
        <SmartDreamIntake
          dreams={dreams}
          memories={memories}
          settings={settings}
          onSaveDream={onSaveDream}
          onSaveMemory={onSaveMemory}
          onRequestAIConsent={(_reason, action) =>
            onRequestAIConsent(async () => {
              action();
            })
          }
          onOpenBulkImport={() => setShowBulkImport(true)}
          onDreamSaved={(saved) => {
            setSelectedId(saved.id);
            setIsCreating(false);
            setEditingSelected(false);
          }}
          onTriggerFullProduction={(saved) => onOpenCartoon2D?.(saved.id)}
        />
      )}

      {/* Real-Data Statistics Panel */}
      {showStatsPanel && <DreamStatisticsPanel dreams={dreams} memories={memories} />}

      {/* 7 Archive Views Bar */}
      <div className="flex flex-wrap items-center gap-1.5" role="navigation" aria-label="Vistas del archivo">
        {(
          [
            { id: 'lista', label: 'Lista cronológica', icon: <List className="w-3.5 h-3.5" /> },
            { id: 'calendario', label: 'Calendario', icon: <Calendar className="w-3.5 h-3.5" /> },
            { id: 'linea_temporal', label: 'Línea temporal', icon: <Clock className="w-3.5 h-3.5" /> },
            { id: 'galeria', label: 'Galería', icon: <ImageIcon className="w-3.5 h-3.5" /> },
            { id: 'colecciones', label: 'Colecciones', icon: <FolderHeart className="w-3.5 h-3.5" /> },
            { id: 'favoritos', label: 'Favoritos', icon: <Star className="w-3.5 h-3.5" /> },
          ] as Array<{ id: ArchiveViewMode; label: string; icon: React.ReactNode }>
        ).map((v) => (
          <button
            key={v.id}
            type="button"
            onClick={() => setArchiveView(v.id)}
            className={`min-h-[40px] px-3 py-1.5 rounded-xl border text-xs flex items-center gap-1.5 transition ${
              archiveView === v.id
                ? 'border-violet-400/60 bg-violet-500/20 text-violet-100'
                : 'border-slate-800 bg-[#0b1020] text-slate-400 hover:text-slate-200'
            }`}
          >
            {v.icon}
            {v.label}
          </button>
        ))}
        {onOpenAtlas && (
          <button
            type="button"
            onClick={onOpenAtlas}
            className="min-h-[40px] px-3 py-1.5 rounded-xl border border-slate-800 bg-[#0b1020] text-xs text-slate-300 hover:border-violet-400/40 flex items-center gap-1.5"
          >
            <GitBranch className="w-3.5 h-3.5 text-emerald-300" />
            Atlas
          </button>
        )}
      </div>

      {/* Bulk Import Modal */}
      {showBulkImport && (
        <BulkDreamImportModal
          existingDreams={dreams}
          settings={settings}
          onImportDreams={async (records) => {
            for (const rec of records) {
              await onSaveDream(rec);
            }
            if (records[0]) {
              setSelectedId(records[0].id);
              setIsCreating(false);
              setEditingSelected(false);
            }
          }}
          onClose={() => setShowBulkImport(false)}
        />
      )}

      {/* Compare Panel */}
      {compareMode && (
        <section className="rounded-2xl border border-violet-500/35 bg-[#0b1020] p-5 space-y-4">
          <div className="flex flex-wrap items-center justify-between gap-3">
            <div>
              <h2 className="font-editorial text-2xl font-semibold text-white">
                Comparador narrativo con Gemini
              </h2>
              <p className="text-xs text-slate-400">
                Marca dos o más sueños en la línea temporal para explorar motivos recurrentes y
                contrastes atmosféricos.
              </p>
            </div>
            <button
              type="button"
              disabled={compareIds.length < 2 || compareLoading}
              onClick={handleCompareSelected}
              className="min-h-[44px] rounded-xl bg-violet-600 px-4 py-2 text-xs font-semibold text-white disabled:opacity-40 hover:bg-violet-500"
            >
              {compareLoading
                ? 'Comparando…'
                : `Analizar ${compareIds.length} sueños seleccionados`}
            </button>
          </div>
          {compareResult && (
            <div className="space-y-3 border-t border-slate-800 pt-4 text-sm text-slate-200">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <ProvenanceLabel type="ai_inference" />
                <span className="text-xs text-slate-400">{compareResult.disclaimer}</span>
              </div>
              <p className="leading-relaxed">{compareResult.result.overview}</p>
              <div className="grid gap-4 sm:grid-cols-2">
                <div>
                  <h3 className="text-xs font-semibold text-emerald-300">Elementos compartidos</h3>
                  <ul className="mt-1 list-disc pl-4 text-xs text-slate-300 space-y-1">
                    {compareResult.result.sharedElements.map((item, i) => (
                      <li key={i}>{item}</li>
                    ))}
                  </ul>
                </div>
                <div>
                  <h3 className="text-xs font-semibold text-violet-300">Conexiones narrativas</h3>
                  <ul className="mt-1 list-disc pl-4 text-xs text-slate-300 space-y-1">
                    {compareResult.result.narrativeConnections.map((item, i) => (
                      <li key={i}>{item}</li>
                    ))}
                  </ul>
                </div>
              </div>
            </div>
          )}
        </section>
      )}

      {/* Main Split: Timeline Sidebar + Dream Editor */}
      <div className="grid gap-6 lg:grid-cols-12">
        {/* Timeline Sidebar */}
        <aside className="space-y-4 lg:col-span-4">
          <div className="space-y-2">
            <div className="flex gap-1.5">
              <div className="relative flex-1">
                <Search
                  className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-slate-500"
                  aria-hidden="true"
                />
                <input
                  type="search"
                  value={searchQuery}
                  onChange={(e) => {
                    setSearchQuery(e.target.value);
                    if (!e.target.value.trim()) setSemanticMatches(null);
                  }}
                  placeholder="Buscar por texto o idea…"
                  aria-label="Buscar sueños"
                  className="min-h-[44px] w-full rounded-xl border border-slate-800 bg-[#0b1020] pl-9 pr-3 text-sm text-slate-100 placeholder:text-slate-500 focus:border-violet-500 focus:outline-none"
                />
              </div>
              <button
                type="button"
                disabled={!searchQuery.trim() || semanticLoading || !isOnline}
                onClick={handleRunSemanticSearch}
                title="Búsqueda semántica con Gemini"
                className="min-h-[44px] px-3 rounded-xl border border-violet-400/40 bg-violet-500/15 hover:bg-violet-500/25 disabled:opacity-40 text-xs text-violet-100 flex items-center gap-1"
              >
                {semanticLoading ? (
                  <Loader2 className="w-3.5 h-3.5 animate-spin" />
                ) : (
                  <Sparkles className="w-3.5 h-3.5" />
                )}
                IA
              </button>
            </div>

            {semanticMatches && (
              <div className="flex items-center justify-between text-[11px] text-violet-200 bg-violet-950/35 border border-violet-400/30 rounded-lg px-2.5 py-1.5">
                <span>Búsqueda semántica: {Object.keys(semanticMatches).length} coincidencia(s)</span>
                <button
                  type="button"
                  onClick={() => setSemanticMatches(null)}
                  className="text-slate-300 hover:text-white underline"
                >
                  Limpiar
                </button>
              </div>
            )}
          </div>

          {/* Combinable filters: level, category, memory */}
          <div className="grid grid-cols-2 gap-1.5 text-xs">
            <select
              aria-label="Filtrar por nivel"
              value={filterLevel}
              onChange={(e) => setFilterLevel(e.target.value as 'all' | DreamEntryLevel)}
              className="min-h-[38px] rounded-lg border border-slate-800 bg-[#0b1020] px-2 text-slate-200"
            >
              <option value="all">Nivel: Todos</option>
              {(Object.keys(ENTRY_LEVEL_LABELS) as DreamEntryLevel[]).map((lvl) => (
                <option key={lvl} value={lvl}>
                  {ENTRY_LEVEL_LABELS[lvl]}
                </option>
              ))}
            </select>
            <select
              aria-label="Filtrar por categoría"
              value={filterCategory}
              onChange={(e) => setFilterCategory(e.target.value)}
              className="min-h-[38px] rounded-lg border border-slate-800 bg-[#0b1020] px-2 text-slate-200"
            >
              <option value="all">Categoría: Todas</option>
              {BASE_DREAM_CATEGORIES.map((c) => (
                <option key={c.id} value={c.id}>
                  {c.label}
                </option>
              ))}
              {(settings.automation?.customCategories ?? []).map((cc) => (
                <option key={cc} value={cc}>
                  {getCategoryLabel(cc)}
                </option>
              ))}
            </select>
          </div>

          {memories.length > 0 && (
            <select
              aria-label="Filtrar por personaje o lugar"
              value={filterMemoryId}
              onChange={(e) => setFilterMemoryId(e.target.value)}
              className="min-h-[38px] w-full rounded-lg border border-slate-800 bg-[#0b1020] px-2.5 text-xs text-slate-200"
            >
              <option value="all">Recuerdo vinculado: Cualquiera</option>
              {memories.map((m) => (
                <option key={m.id} value={m.id}>
                  {m.name} ({m.category})
                </option>
              ))}
            </select>
          )}

          {/* Collections bar when archiveView === 'colecciones' */}
          {archiveView === 'colecciones' && (
            <div className="rounded-xl border border-slate-800 bg-[#0b1020] p-3 space-y-2 text-xs">
              <div className="flex gap-1.5">
                <input
                  value={newCollectionName}
                  onChange={(e) => setNewCollectionName(e.target.value)}
                  placeholder="Nueva colección temática…"
                  className="flex-1 min-h-[38px] rounded-lg border border-slate-700 bg-slate-950 px-2.5 text-slate-100"
                />
                <button
                  type="button"
                  onClick={() => void handleCreateCollection()}
                  disabled={!newCollectionName.trim() || !onSaveCollection}
                  className="min-h-[38px] px-3 rounded-lg bg-violet-600 text-white disabled:opacity-45"
                >
                  Crear
                </button>
              </div>
              <div className="flex flex-wrap gap-1.5">
                <button
                  type="button"
                  onClick={() => setSelectedCollectionId(null)}
                  className={`px-2.5 py-1 rounded-lg border ${
                    !selectedCollectionId
                      ? 'border-violet-400 bg-violet-500/20 text-violet-100'
                      : 'border-slate-800 text-slate-400'
                  }`}
                >
                  Todas ({collections.length})
                </button>
                {collections.map((c) => (
                  <div key={c.id} className="inline-flex items-center gap-1">
                    <button
                      type="button"
                      onClick={() => setSelectedCollectionId(c.id)}
                      className={`px-2.5 py-1 rounded-lg border ${
                        selectedCollectionId === c.id
                          ? 'border-violet-400 bg-violet-500/20 text-violet-100'
                          : 'border-slate-800 text-slate-300'
                      }`}
                    >
                      {c.name}
                    </button>
                    {onDeleteCollection && (
                      <button
                        type="button"
                        aria-label={`Eliminar colección ${c.name}`}
                        onClick={() => void onDeleteCollection(c.id)}
                        className="text-slate-500 hover:text-rose-300"
                      >
                        <X className="w-3 h-3" />
                      </button>
                    )}
                  </div>
                ))}
              </div>
            </div>
          )}

          {/* Calendar Month Grid when archiveView === 'calendario' */}
          {archiveView === 'calendario' && (() => {
            const [yStr, mStr] = calendarMonth.split('-');
            const year = Number(yStr) || new Date().getFullYear();
            const month = Number(mStr) || new Date().getMonth() + 1;
            const daysInMonth = new Date(year, month, 0).getDate();
            const dreamsByDay = new Map<string, DreamRecord[]>();
            for (const d of filteredDreams) {
              if (!d.date.startsWith(calendarMonth)) continue;
              const arr = dreamsByDay.get(d.date) ?? [];
              arr.push(d);
              dreamsByDay.set(d.date, arr);
            }
            return (
              <div className="rounded-xl border border-slate-800 bg-[#0b1020] p-3 space-y-2 text-xs">
                <div className="flex items-center justify-between gap-2">
                  <span className="font-medium text-slate-200">Calendario mensual</span>
                  <input
                    type="month"
                    value={calendarMonth}
                    onChange={(e) => setCalendarMonth(e.target.value)}
                    className="rounded-lg border border-slate-700 bg-slate-950 px-2 py-1 text-slate-200 tabular-nums"
                  />
                </div>
                <div className="grid grid-cols-7 gap-1 text-center tabular-nums">
                  {Array.from({ length: daysInMonth }, (_, i) => {
                    const dayNum = i + 1;
                    const iso = `${calendarMonth}-${String(dayNum).padStart(2, '0')}`;
                    const items = dreamsByDay.get(iso) ?? [];
                    const hasDream = items.some((d) => d.entryLevel !== 'sin_recuerdo');
                    const hasNoRecall = items.some((d) => d.entryLevel === 'sin_recuerdo');
                    return (
                      <button
                        key={iso}
                        type="button"
                        disabled={items.length === 0}
                        onClick={() => items[0] && selectDream(items[0])}
                        className={`h-8 rounded-lg border text-[11px] transition ${
                          hasDream
                            ? 'border-violet-400/60 bg-violet-500/25 text-white font-semibold'
                            : hasNoRecall
                              ? 'border-slate-600 bg-slate-800/80 text-slate-300'
                              : 'border-slate-800/60 bg-slate-950/40 text-slate-600'
                        }`}
                      >
                        {dayNum}
                      </button>
                    );
                  })}
                </div>
                <p className="text-[11px] text-slate-400">
                  Violeta: sueño registrado · Gris: día sin recuerdo · Vacío: sin registro
                </p>
              </div>
            );
          })()}

          {/* Classification Filter Bar */}
          <div className="flex flex-wrap gap-1.5" role="tablist" aria-label="Filtrar por clasificación">
            <button
              type="button"
              role="tab"
              aria-selected={filterClass === 'all'}
              onClick={() => setFilterClass('all')}
              className={`min-h-[36px] rounded-lg px-2.5 text-xs font-medium transition-colors ${
                filterClass === 'all'
                  ? 'bg-violet-600 text-white'
                  : 'bg-[#0b1020] text-slate-400 hover:text-slate-200'
              }`}
            >
              Todos ({dreams.length})
            </button>
            {CLASSIFICATIONS.map((c) => (
              <button
                key={c}
                type="button"
                role="tab"
                aria-selected={filterClass === c}
                onClick={() => setFilterClass(c)}
                className={`min-h-[36px] rounded-lg px-2.5 text-xs font-medium transition-colors ${
                  filterClass === c
                    ? 'bg-violet-600 text-white'
                    : 'bg-[#0b1020] text-slate-400 hover:text-slate-200'
                }`}
              >
                {CLASSIFICATION_LABELS[c]}
              </button>
            ))}
          </div>

          {/* Dream Timeline List */}
          <div className={archiveView === 'galeria' ? 'grid grid-cols-2 gap-2' : 'space-y-2.5'}>
            {filteredDreams.length === 0 ? (
              <div className="col-span-2 rounded-2xl border border-slate-800/80 bg-[#0b1020]/70 p-6 text-center">
                <p className="text-sm text-slate-300">
                  {dreams.length === 0
                    ? 'Aún no hay sueños registrados en tu archivo.'
                    : 'Ningún sueño coincide con la vista o filtro actual.'}
                </p>
                <p className="mt-1 text-xs text-slate-500">
                  Usa el Buzón inteligente arriba para guardar tu primer recuerdo onírico real.
                </p>
              </div>
            ) : (
              filteredDreams.map((dream) => {
                const isSelected = !isCreating && selectedId === dream.id;
                const isMasked =
                  settings.hideDisturbingContent &&
                  (dream.disturbingFlag || dream.classification === 'pesadilla') &&
                  !unmaskedIds[dream.id];
                const isChecked = compareIds.includes(dream.id);

                return (
                  <div
                    key={dream.id}
                    className={`rounded-xl border transition-colors ${
                      isSelected
                        ? 'border-violet-500/70 bg-[#111830]'
                        : 'border-slate-800/80 bg-[#0b1020]/85 hover:border-slate-700'
                    }`}
                  >
                    <div className="flex items-start gap-3 p-4">
                      {compareMode && (
                        <input
                          type="checkbox"
                          checked={isChecked}
                          aria-label={`Seleccionar "${dream.title}" para comparar`}
                          onChange={(e) => {
                            setCompareIds((prev) =>
                              e.target.checked
                                ? [...prev, dream.id]
                                : prev.filter((id) => id !== dream.id)
                            );
                          }}
                          className="mt-1 h-4 w-4 accent-violet-500"
                        />
                      )}
                      <button
                        type="button"
                        onClick={() => selectDream(dream)}
                        className="min-w-0 flex-1 text-left"
                      >
                        <div className="flex items-center justify-between gap-2 text-xs text-slate-400 font-mono tabular-nums">
                          <span>{dream.date}</span>
                          <span>{CLASSIFICATION_LABELS[dream.classification]}</span>
                        </div>
                        <h3 className="mt-1 truncate text-sm font-semibold text-slate-100">
                          {dream.title}
                        </h3>
                        {isMasked ? (
                          <p className="mt-1 text-xs text-amber-300/90">
                            Contenido perturbador oculto
                          </p>
                        ) : (
                          <p className="mt-1 line-clamp-2 text-xs text-slate-400">
                            {dream.originalNarrative}
                          </p>
                        )}
                      </button>
                      {settings.hideDisturbingContent &&
                        (dream.disturbingFlag || dream.classification === 'pesadilla') && (
                          <button
                            type="button"
                            onClick={() =>
                              setUnmaskedIds((prev) => ({ ...prev, [dream.id]: !prev[dream.id] }))
                            }
                            aria-label={isMasked ? 'Mostrar sueño oculto' : 'Ocultar sueño'}
                            className="flex min-h-[36px] min-w-[36px] items-center justify-center rounded-lg text-slate-400 hover:bg-white/5 hover:text-white"
                          >
                            {isMasked ? <Eye className="h-4 w-4" /> : <EyeOff className="h-4 w-4" />}
                          </button>
                        )}
                    </div>
                  </div>
                );
              })
            )}
          </div>
        </aside>

        {/* Dream Form & 6-Tab Detail Panel */}
        {!isCreating && selectedDream && !editingSelected ? (
          <div className="lg:col-span-8">
            <DreamDetailTabsView
              dream={selectedDream}
              allDreams={dreams}
              memories={memories}
              productions={productions}
              cartoonProductions={cartoonProductions}
              scenes3d={scenes3d}
              narrations={narrations}
              reconstructions={reconstructions}
              settings={settings}
              onBack={() => setSelectedId(null)}
              onEdit={() => setEditingSelected(true)}
              onSaveDream={onSaveDream}
              onDeleteDream={onDeleteDream}
              onSelectDream={(d) => selectDream(d)}
              onOpenAtlas={() => onOpenAtlas?.()}
              onLaunchCartoon2D={(d) => onOpenCartoon2D?.(d.id)}
              onLaunchDirector={(d) => onOpenDirector(d.id)}
              onLaunchExplorer3D={(d) => {
                const existingScene = scenes3d.find((s) => s.dreamId === d.id);
                if (existingScene && onOpenExplorer3D) {
                  onOpenExplorer3D(existingScene.id);
                } else {
                  setEditingSelected(true);
                }
              }}
              onLaunchNarrator={(d) => onOpenNarrator?.(d.id)}
              onLaunchReconstruction={(d) => onCreateAlternative(d)}
            />
          </div>
        ) : (
        <section className="rounded-2xl border border-slate-800/80 bg-[#0b1020]/90 p-5 sm:p-7 lg:col-span-8">
          <form onSubmit={handleSave} className="space-y-6">
            <div className="flex flex-wrap items-center justify-between gap-3 border-b border-slate-800/80 pb-4">
              <div>
                <h2 className="font-editorial text-2xl font-semibold text-white">
                  {isCreating ? 'Nuevo registro onírico (ficha manual)' : form.title || 'Editar registro'}
                </h2>
                <div className="mt-1 flex items-center gap-2">
                  <ProvenanceLabel type="confirmed_memory" />
                  {!isCreating && selectedDream && (
                    <button
                      type="button"
                      onClick={() => setEditingSelected(false)}
                      className="text-xs text-violet-300 hover:underline"
                    >
                      Volver a ficha de 6 pestañas
                    </button>
                  )}
                </div>
              </div>
              {!isCreating && selectedDream && (
                <div className="flex flex-wrap items-center gap-2">
                  {onSaveScene3D && onOpenExplorer3D && (
                    <button
                      type="button"
                      disabled={worldLoading}
                      onClick={() => handleRebuildDreamIn3D(selectedDream)}
                      className="inline-flex min-h-[40px] items-center gap-1.5 rounded-lg border border-violet-400/50 bg-violet-600/20 px-3 text-xs font-semibold text-violet-100 hover:bg-violet-600/35 disabled:opacity-50"
                    >
                      <Box className="h-3.5 w-3.5 text-emerald-300" aria-hidden="true" />
                      {worldLoading ? 'Reconstruyendo 3D…' : 'Reconstruir en 3D'}
                    </button>
                  )}
                  {linkedWorld3D && onOpenExplorer3D && (
                    <button
                      type="button"
                      onClick={() => onOpenExplorer3D(linkedWorld3D.id)}
                      className="inline-flex min-h-[40px] items-center gap-1.5 rounded-lg border border-emerald-400/45 bg-emerald-600/15 px-3 text-xs font-medium text-emerald-200 hover:bg-emerald-600/25"
                    >
                      Explorar mundo 3D
                    </button>
                  )}
                  {onOpenCartoon2D && (
                    <button
                      type="button"
                      onClick={() => onOpenCartoon2D(selectedDream.id)}
                      className="inline-flex min-h-[40px] items-center gap-1.5 rounded-lg border border-emerald-400/50 bg-emerald-600/15 px-3 text-xs font-semibold text-emerald-100 hover:bg-emerald-600/30"
                    >
                      <Sparkles className="h-3.5 w-3.5 text-emerald-300" aria-hidden="true" />
                      Dirigir en 2D
                    </button>
                  )}
                  <button
                    type="button"
                    onClick={() => onOpenDirector(selectedDream.id)}
                    className="min-h-[40px] rounded-lg border border-slate-700 px-3 text-xs font-medium text-emerald-300 hover:bg-white/5"
                  >
                    Dirigir escena
                  </button>
                  <button
                    type="button"
                    onClick={() => onCreateAlternative(selectedDream)}
                    className="inline-flex min-h-[40px] items-center gap-1.5 rounded-lg border border-slate-700 px-3 text-xs font-medium text-amber-300 hover:bg-white/5"
                  >
                    <Wand2 className="h-3.5 w-3.5" aria-hidden="true" />
                    Reconstrucción alternativa
                  </button>
                  <button
                    type="button"
                    onClick={() => handleExportSingleDream(selectedDream)}
                    aria-label="Exportar este sueño en JSON"
                    className="inline-flex min-h-[40px] items-center gap-1.5 rounded-lg border border-slate-700 px-3 text-xs font-medium text-slate-300 hover:bg-white/5"
                  >
                    <Download className="h-3.5 w-3.5" aria-hidden="true" />
                    JSON
                  </button>
                </div>
              )}
            </div>

            {formError && (
              <div role="alert" className="rounded-xl border border-rose-500/40 bg-rose-950/30 px-4 py-3 text-xs text-rose-200">
                {formError}
              </div>
            )}
            {statusMessage && (
              <div role="status" className="rounded-xl border border-emerald-500/40 bg-emerald-950/25 px-4 py-3 text-xs text-emerald-200">
                {statusMessage}
              </div>
            )}

            {/* Title, Date, Classification */}
            <div className="grid gap-4 sm:grid-cols-12">
              <div className="sm:col-span-6">
                <label htmlFor="dream-title" className="block text-xs font-medium text-slate-300">
                  Título del sueño
                </label>
                <input
                  id="dream-title"
                  type="text"
                  required
                  value={form.title}
                  onChange={(e) => setForm((p) => ({ ...p, title: e.target.value }))}
                  placeholder="Ej. La casa inundada bajo el puente"
                  className="mt-1.5 min-h-[44px] w-full rounded-xl border border-slate-700/80 bg-[#06070d] px-3.5 text-sm text-white placeholder:text-slate-500 focus:border-violet-500 focus:outline-none"
                />
              </div>
              <div className="sm:col-span-3">
                <label htmlFor="dream-date" className="block text-xs font-medium text-slate-300">
                  Fecha
                </label>
                <input
                  id="dream-date"
                  type="date"
                  value={form.date}
                  onChange={(e) => setForm((p) => ({ ...p, date: e.target.value }))}
                  className="mt-1.5 min-h-[44px] w-full rounded-xl border border-slate-700/80 bg-[#06070d] px-3 text-sm font-mono text-white focus:border-violet-500 focus:outline-none"
                />
              </div>
              <div className="sm:col-span-3">
                <label htmlFor="dream-class" className="block text-xs font-medium text-slate-300">
                  Clasificación
                </label>
                <select
                  id="dream-class"
                  value={form.classification}
                  onChange={(e) =>
                    setForm((p) => ({
                      ...p,
                      classification: e.target.value as DreamClassification,
                      disturbingFlag: e.target.value === 'pesadilla' ? true : p.disturbingFlag,
                    }))
                  }
                  className="mt-1.5 min-h-[44px] w-full rounded-xl border border-slate-700/80 bg-[#06070d] px-3 text-sm text-white focus:border-violet-500 focus:outline-none"
                >
                  {CLASSIFICATIONS.map((c) => (
                    <option key={c} value={c}>
                      {CLASSIFICATION_LABELS[c]}
                    </option>
                  ))}
                </select>
              </div>
            </div>

            {/* Original Narrative (Protected) */}
            <div className="space-y-2">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <label htmlFor="dream-original" className="text-xs font-medium text-slate-200">
                  Relato original (protegido contra sobrescritura automática)
                </label>
                <div className="flex items-center gap-2">
                  {!isCreating && (
                    <button
                      type="button"
                      onClick={() => setUnlockOriginal((u) => !u)}
                      className="inline-flex min-h-[36px] items-center gap-1.5 rounded-lg border border-slate-700 px-2.5 text-xs text-slate-300 hover:text-white"
                    >
                      {unlockOriginal ? (
                        <>
                          <Unlock className="h-3.5 w-3.5 text-amber-300" aria-hidden="true" />
                          <span>Edición manual abierta</span>
                        </>
                      ) : (
                        <>
                          <Lock className="h-3.5 w-3.5 text-emerald-300" aria-hidden="true" />
                          <span>Bloqueado</span>
                        </>
                      )}
                    </button>
                  )}
                  <button
                    type="button"
                    onClick={handleToggleDictation}
                    disabled={!isCreating && !unlockOriginal}
                    className={`inline-flex min-h-[36px] items-center gap-1.5 rounded-lg border px-3 text-xs font-medium transition-colors disabled:opacity-40 ${
                      isDictating
                        ? 'border-rose-400 bg-rose-500/20 text-rose-200'
                        : 'border-slate-700 text-slate-200 hover:border-violet-400'
                    }`}
                  >
                    {isDictating ? (
                      <>
                        <MicOff className="h-3.5 w-3.5" aria-hidden="true" />
                        <span>Detener dictado</span>
                      </>
                    ) : (
                      <>
                        <Mic className="h-3.5 w-3.5" aria-hidden="true" />
                        <span>Dictar por voz</span>
                      </>
                    )}
                  </button>
                </div>
              </div>
              {dictationError && <p className="text-xs text-amber-300">{dictationError}</p>}
              <textarea
                id="dream-original"
                rows={6}
                required
                readOnly={!isCreating && !unlockOriginal}
                value={form.originalNarrative}
                onChange={(e) => setForm((p) => ({ ...p, originalNarrative: e.target.value }))}
                placeholder="Describe todo lo que recuerdas tal como surgió al despertar: imágenes, sensaciones, palabras, cambios bruscos de escenario…"
                className={`w-full rounded-xl border bg-[#06070d] p-4 text-sm leading-relaxed text-slate-100 placeholder:text-slate-500 focus:border-violet-500 focus:outline-none ${
                  !isCreating && !unlockOriginal
                    ? 'border-emerald-500/30 text-slate-200'
                    : 'border-slate-700/80'
                }`}
              />
            </div>

            {/* AI Editorial Assistant Bar */}
            <div className="rounded-xl border border-violet-500/25 bg-[#06070d]/80 p-4 space-y-3">
              <div className="flex flex-wrap items-center justify-between gap-3">
                <div>
                  <h3 className="text-sm font-semibold text-slate-100">
                    Procesamiento inteligente con Gemini
                  </h3>
                  <p className="text-xs text-slate-400">
                    {isOnline
                      ? 'Genera título, relato organizado, entidades, emociones, conexiones con sueños previos y propuesta cinematográfica.'
                      : 'Requiere conexión a internet. Tu registro local sigue funcionando normalmente.'}
                  </p>
                </div>
                <button
                  type="button"
                  onClick={handleAnalyzeWithAI}
                  disabled={aiLoading}
                  className="inline-flex min-h-[44px] items-center gap-2 rounded-xl border border-violet-400/50 bg-violet-600/20 px-4 py-2 text-xs font-semibold text-violet-100 hover:bg-violet-600/35 disabled:opacity-50"
                >
                  <Sparkles className="h-4 w-4" aria-hidden="true" />
                  {aiLoading
                    ? 'Analizando con Gemini…'
                    : isOnline
                      ? 'Procesar con Gemini'
                      : 'Sin conexión (requiere red)'}
                </button>
              </div>
              {aiError && <p className="text-xs text-rose-300">{aiError}</p>}

              {pendingExtracted.length > 0 && (
                <div className="border-t border-slate-800 pt-3 space-y-2">
                  <div className="flex items-center justify-between">
                    <ProvenanceLabel type="ai_inference" compact />
                    <span className="text-xs text-slate-400">
                      Personajes y escenarios detectados (pulsa para añadir)
                    </span>
                  </div>
                  <div className="flex flex-wrap gap-2">
                    {pendingExtracted.map((ent) => (
                      <button
                        key={`${ent.category}-${ent.name}`}
                        type="button"
                        onClick={() => handleAcceptExtractedEntity(ent)}
                        className="inline-flex min-h-[36px] items-center gap-1.5 rounded-lg border border-violet-500/40 bg-violet-500/10 px-3 text-xs text-violet-200 hover:bg-violet-500/25"
                      >
                        <Plus className="h-3.5 w-3.5" aria-hidden="true" />
                        <span>{ent.name}</span>
                        <span className="text-slate-400">· {ent.category}</span>
                      </button>
                    ))}
                  </div>
                </div>
              )}

              {form.aiAnalysis && (
                <div className="border-t border-slate-800 pt-3 space-y-3 text-xs">
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <ProvenanceLabel type="ai_inference" />
                    <span className="text-slate-500">{form.aiAnalysis.disclaimer}</span>
                  </div>

                  {form.aiAnalysis.priorDreamConnections &&
                    form.aiAnalysis.priorDreamConnections.length > 0 && (
                      <div>
                        <p className="font-medium text-emerald-300">
                          Conexiones con sueños anteriores
                        </p>
                        <ul className="mt-1 space-y-1 text-slate-300">
                          {form.aiAnalysis.priorDreamConnections.map((conn, i) => (
                            <li key={i}>
                              <span className="font-medium text-white">«{conn.dreamTitle}»:</span>{' '}
                              {conn.connectionNote}
                            </li>
                          ))}
                        </ul>
                      </div>
                    )}

                  {form.aiAnalysis.cinematicProposal && (
                    <div className="rounded-xl border border-slate-800/90 bg-[#0b1020]/70 p-3 space-y-1.5">
                      <div className="flex items-center justify-between gap-2">
                        <p className="font-medium text-violet-200">Propuesta cinematográfica</p>
                        {selectedDream && (
                          <button
                            type="button"
                            onClick={() => onOpenDirector(selectedDream.id)}
                            className="text-[11px] font-medium text-emerald-300 hover:text-emerald-200"
                          >
                            Abrir en Director →
                          </button>
                        )}
                      </div>
                      <p className="text-slate-200">{form.aiAnalysis.cinematicProposal.logline}</p>
                      <p className="text-slate-400">
                        <strong className="text-slate-300">Atmósfera:</strong>{' '}
                        {form.aiAnalysis.cinematicProposal.visualAtmosphere}
                      </p>
                      <p className="text-slate-400">
                        <strong className="text-slate-300">Cámara:</strong>{' '}
                        {form.aiAnalysis.cinematicProposal.cameraApproach} ·{' '}
                        <strong className="text-slate-300">Sonido:</strong>{' '}
                        {form.aiAnalysis.cinematicProposal.soundDirection}
                      </p>
                    </div>
                  )}

                  {form.aiAnalysis.narrativeReconstruction && (
                    <div>
                      <p className="font-medium text-violet-200">Reconstrucción narrativa sugerida</p>
                      <p className="mt-1 leading-relaxed text-slate-300">
                        {form.aiAnalysis.narrativeReconstruction}
                      </p>
                    </div>
                  )}

                  {form.aiAnalysis.followUpQuestions.length > 0 && (
                    <div>
                      <p className="font-medium text-emerald-300">
                        Preguntas para ampliar tus recuerdos
                      </p>
                      <ul className="mt-1 list-disc pl-4 space-y-1 text-slate-300">
                        {form.aiAnalysis.followUpQuestions.map((q, i) => (
                          <li key={i}>{q}</li>
                        ))}
                      </ul>
                    </div>
                  )}
                </div>
              )}
            </div>

            {/* Corrected Narrative */}
            <div>
              <label htmlFor="dream-corrected" className="block text-xs font-medium text-slate-300">
                Relato corregido (edición pulida separada del original)
              </label>
              <textarea
                id="dream-corrected"
                rows={4}
                value={form.correctedNarrative}
                onChange={(e) => setForm((p) => ({ ...p, correctedNarrative: e.target.value }))}
                placeholder="Opcional: versión revisada por ti o asistida por Gemini manteniendo tu voz narrativa."
                className="mt-1.5 w-full rounded-xl border border-slate-700/80 bg-[#06070d] p-3.5 text-sm leading-relaxed text-slate-200 placeholder:text-slate-500 focus:border-violet-500 focus:outline-none"
              />
            </div>

            {/* Incomplete Fragments, Events, Emotions */}
            <div className="grid gap-5 md:grid-cols-3">
              {/* Fragments */}
              <div className="space-y-2">
                <label htmlFor="fragment-input" className="block text-xs font-medium text-slate-300">
                  Fragmentos incompletos
                </label>
                <div className="flex gap-2">
                  <input
                    id="fragment-input"
                    type="text"
                    value={fragmentInput}
                    onChange={(e) => setFragmentInput(e.target.value)}
                    onKeyDown={(e) => {
                      if (e.key === 'Enter') {
                        e.preventDefault();
                        if (fragmentInput.trim()) {
                          setForm((p) => ({ ...p, fragments: [...p.fragments, fragmentInput.trim()] }));
                          setFragmentInput('');
                        }
                      }
                    }}
                    placeholder="Detalle suelto…"
                    className="min-h-[40px] min-w-0 flex-1 rounded-lg border border-slate-700/80 bg-[#06070d] px-3 text-xs text-white"
                  />
                  <button
                    type="button"
                    aria-label="Añadir fragmento"
                    onClick={() => {
                      if (fragmentInput.trim()) {
                        setForm((p) => ({ ...p, fragments: [...p.fragments, fragmentInput.trim()] }));
                        setFragmentInput('');
                      }
                    }}
                    className="flex min-h-[40px] min-w-[40px] items-center justify-center rounded-lg border border-slate-700 text-slate-200 hover:bg-white/5"
                  >
                    <Plus className="h-4 w-4" />
                  </button>
                </div>
                <ul className="space-y-1 text-xs text-slate-300">
                  {form.fragments.map((f, i) => (
                    <li key={i} className="flex items-start justify-between gap-2 border-b border-slate-800/70 py-1">
                      <span>{f}</span>
                      <button
                        type="button"
                        aria-label={`Eliminar fragmento ${f}`}
                        onClick={() =>
                          setForm((p) => ({ ...p, fragments: p.fragments.filter((_, idx) => idx !== i) }))
                        }
                        className="text-slate-500 hover:text-rose-300"
                      >
                        <X className="h-3.5 w-3.5" />
                      </button>
                    </li>
                  ))}
                </ul>
              </div>

              {/* Events */}
              <div className="space-y-2">
                <label htmlFor="event-input" className="block text-xs font-medium text-slate-300">
                  Acontecimientos clave
                </label>
                <div className="flex gap-2">
                  <input
                    id="event-input"
                    type="text"
                    value={eventInput}
                    onChange={(e) => setEventInput(e.target.value)}
                    onKeyDown={(e) => {
                      if (e.key === 'Enter') {
                        e.preventDefault();
                        if (eventInput.trim()) {
                          setForm((p) => ({ ...p, events: [...p.events, eventInput.trim()] }));
                          setEventInput('');
                        }
                      }
                    }}
                    placeholder="Ej. Abrir la puerta roja…"
                    className="min-h-[40px] min-w-0 flex-1 rounded-lg border border-slate-700/80 bg-[#06070d] px-3 text-xs text-white"
                  />
                  <button
                    type="button"
                    aria-label="Añadir acontecimiento"
                    onClick={() => {
                      if (eventInput.trim()) {
                        setForm((p) => ({ ...p, events: [...p.events, eventInput.trim()] }));
                        setEventInput('');
                      }
                    }}
                    className="flex min-h-[40px] min-w-[40px] items-center justify-center rounded-lg border border-slate-700 text-slate-200 hover:bg-white/5"
                  >
                    <Plus className="h-4 w-4" />
                  </button>
                </div>
                <ul className="space-y-1 text-xs text-slate-300">
                  {form.events.map((ev, i) => (
                    <li key={i} className="flex items-start justify-between gap-2 border-b border-slate-800/70 py-1">
                      <span>{ev}</span>
                      <button
                        type="button"
                        aria-label={`Eliminar acontecimiento ${ev}`}
                        onClick={() =>
                          setForm((p) => ({ ...p, events: p.events.filter((_, idx) => idx !== i) }))
                        }
                        className="text-slate-500 hover:text-rose-300"
                      >
                        <X className="h-3.5 w-3.5" />
                      </button>
                    </li>
                  ))}
                </ul>
              </div>

              {/* Emotions */}
              <div className="space-y-2">
                <label htmlFor="emotion-input" className="block text-xs font-medium text-slate-300">
                  Emociones sentidas
                </label>
                <div className="flex gap-2">
                  <input
                    id="emotion-input"
                    type="text"
                    value={emotionInput}
                    onChange={(e) => setEmotionInput(e.target.value)}
                    onKeyDown={(e) => {
                      if (e.key === 'Enter') {
                        e.preventDefault();
                        if (emotionInput.trim()) {
                          setForm((p) => ({ ...p, emotions: [...p.emotions, emotionInput.trim()] }));
                          setEmotionInput('');
                        }
                      }
                    }}
                    placeholder="Ej. Asombro, nostalgia…"
                    className="min-h-[40px] min-w-0 flex-1 rounded-lg border border-slate-700/80 bg-[#06070d] px-3 text-xs text-white"
                  />
                  <button
                    type="button"
                    aria-label="Añadir emoción"
                    onClick={() => {
                      if (emotionInput.trim()) {
                        setForm((p) => ({ ...p, emotions: [...p.emotions, emotionInput.trim()] }));
                        setEmotionInput('');
                      }
                    }}
                    className="flex min-h-[40px] min-w-[40px] items-center justify-center rounded-lg border border-slate-700 text-slate-200 hover:bg-white/5"
                  >
                    <Plus className="h-4 w-4" />
                  </button>
                </div>
                <ul className="space-y-1 text-xs text-slate-300">
                  {form.emotions.map((em, i) => (
                    <li key={i} className="flex items-start justify-between gap-2 border-b border-slate-800/70 py-1">
                      <span>{em}</span>
                      <button
                        type="button"
                        aria-label={`Eliminar emoción ${em}`}
                        onClick={() =>
                          setForm((p) => ({ ...p, emotions: p.emotions.filter((_, idx) => idx !== i) }))
                        }
                        className="text-slate-500 hover:text-rose-300"
                      >
                        <X className="h-3.5 w-3.5" />
                      </button>
                    </li>
                  ))}
                </ul>
              </div>
            </div>

            {/* Relational Memory Entities Linker */}
            <div className="space-y-3 border-t border-slate-800/80 pt-5">
              <div>
                <h3 className="text-sm font-semibold text-slate-100">
                  Personas, animales, lugares y objetos vinculados
                </h3>
                <p className="text-xs text-slate-400">
                  Reutiliza elementos de tu Biblioteca de Recuerdos (conservando sus fotografías) o
                  crea uno nuevo al instante.
                </p>
              </div>

              <div className="flex flex-wrap gap-2">
                <input
                  type="text"
                  value={quickMemoryName}
                  onChange={(e) => setQuickMemoryName(e.target.value)}
                  placeholder="Nombre del personaje, lugar u objeto…"
                  aria-label="Nombre de nuevo elemento de memoria"
                  className="min-h-[44px] min-w-[200px] flex-1 rounded-xl border border-slate-700/80 bg-[#06070d] px-3.5 text-sm text-white"
                />
                <select
                  value={quickMemoryCat}
                  onChange={(e) => setQuickMemoryCat(e.target.value as MemoryCategory)}
                  aria-label="Categoría del nuevo elemento"
                  className="min-h-[44px] rounded-xl border border-slate-700/80 bg-[#06070d] px-3 text-xs text-white"
                >
                  {MEMORY_CATEGORIES.map((cat) => (
                    <option key={cat} value={cat}>
                      {MEMORY_CATEGORY_LABELS[cat]}
                    </option>
                  ))}
                </select>
                <button
                  type="button"
                  onClick={handleQuickCreateMemory}
                  className="min-h-[44px] rounded-xl border border-emerald-500/40 bg-emerald-500/10 px-4 text-xs font-semibold text-emerald-200 hover:bg-emerald-500/20"
                >
                  Crear y vincular
                </button>
              </div>

              {/* Existing Library Quick-Toggle */}
              {memories.length > 0 && (
                <div className="space-y-2">
                  <p className="text-xs text-slate-400">Elementos disponibles en Biblioteca:</p>
                  <div className="flex flex-wrap gap-2">
                    {memories.map((mem) => {
                      const linked = form.memoryIds.includes(mem.id);
                      return (
                        <button
                          key={mem.id}
                          type="button"
                          onClick={() =>
                            setForm((p) => ({
                              ...p,
                              memoryIds: linked
                                ? p.memoryIds.filter((id) => id !== mem.id)
                                : [...p.memoryIds, mem.id],
                            }))
                          }
                          className={`min-h-[36px] rounded-lg border px-3 text-xs transition-colors ${
                            linked
                              ? 'border-emerald-400/60 bg-emerald-500/15 text-emerald-200'
                              : 'border-slate-800 bg-[#06070d] text-slate-400 hover:border-slate-600 hover:text-slate-200'
                          }`}
                        >
                          {linked ? '✓ ' : '+ '}
                          {mem.name}{' '}
                          <span className="text-slate-500">· {MEMORY_CATEGORY_LABELS[mem.category]}</span>
                        </button>
                      );
                    })}
                  </div>
                </div>
              )}

              {/* Reused Photos Preview from Linked Memories */}
              {linkedMemories.some((m) => m.referenceImages.length > 0) && (
                <div className="pt-2">
                  <p className="text-xs text-emerald-300/90">
                    Fotografías reutilizadas desde la Biblioteca de Recuerdos:
                  </p>
                  <div className="mt-2 flex flex-wrap gap-3">
                    {linkedMemories.flatMap((m) =>
                      m.referenceImages.map((img) => (
                        <div key={img.id} className="w-20 space-y-1">
                          <img
                            src={img.dataUrl}
                            alt={`${m.name} — ${img.name}`}
                            className="h-16 w-20 rounded-lg border border-slate-700 object-cover"
                          />
                          <p className="truncate text-[11px] text-slate-400">{m.name}</p>
                        </div>
                      ))
                    )}
                  </div>
                </div>
              )}
            </div>

            {/* Sliders: Emotional Intensity, Clarity, Fear + Disturbing Flag */}
            <div className="grid gap-5 border-t border-slate-800/80 pt-5 sm:grid-cols-3">
              <div>
                <div className="flex justify-between text-xs">
                  <label htmlFor="slider-intensity" className="text-slate-300">
                    Intensidad emocional
                  </label>
                  <span className="font-mono text-violet-300 tabular-nums">
                    {form.emotionalIntensity}/10
                  </span>
                </div>
                <input
                  id="slider-intensity"
                  type="range"
                  min={1}
                  max={10}
                  value={form.emotionalIntensity}
                  onChange={(e) =>
                    setForm((p) => ({ ...p, emotionalIntensity: Number(e.target.value) }))
                  }
                  className="mt-2 w-full accent-violet-500"
                />
              </div>

              <div>
                <div className="flex justify-between text-xs">
                  <label htmlFor="slider-clarity" className="text-slate-300">
                    Nivel de claridad
                  </label>
                  <span className="font-mono text-emerald-300 tabular-nums">
                    {form.clarityLevel}/10
                  </span>
                </div>
                <input
                  id="slider-clarity"
                  type="range"
                  min={1}
                  max={10}
                  value={form.clarityLevel}
                  onChange={(e) => setForm((p) => ({ ...p, clarityLevel: Number(e.target.value) }))}
                  className="mt-2 w-full accent-emerald-500"
                />
              </div>

              <div>
                <div className="flex justify-between text-xs">
                  <label htmlFor="slider-fear" className="text-slate-300">
                    Nivel de miedo
                  </label>
                  <span className="font-mono text-amber-300 tabular-nums">{form.fearLevel}/10</span>
                </div>
                <input
                  id="slider-fear"
                  type="range"
                  min={1}
                  max={10}
                  value={form.fearLevel}
                  onChange={(e) => setForm((p) => ({ ...p, fearLevel: Number(e.target.value) }))}
                  className="mt-2 w-full accent-amber-500"
                />
              </div>
            </div>

            <label className="flex items-center gap-3 text-xs text-slate-300">
              <input
                type="checkbox"
                checked={form.disturbingFlag}
                onChange={(e) => setForm((p) => ({ ...p, disturbingFlag: e.target.checked }))}
                className="h-4 w-4 accent-amber-500"
              />
              <span>
                Marcar como contenido perturbador (se ocultará automáticamente cuando actives el
                filtro de protección)
              </span>
            </label>

            {/* Reference Images for this dream */}
            <div className="space-y-3 border-t border-slate-800/80 pt-5">
              <div className="flex items-center justify-between gap-3">
                <span className="text-xs font-medium text-slate-300">
                  Imágenes de referencia de este sueño
                </span>
                <label className="inline-flex min-h-[40px] cursor-pointer items-center gap-2 rounded-lg border border-slate-700 px-3 text-xs text-slate-200 hover:border-violet-400">
                  <ImagePlus className="h-4 w-4 text-violet-300" aria-hidden="true" />
                  <span>Adjuntar imagen</span>
                  <input
                    type="file"
                    accept="image/*"
                    onChange={handleAddReferenceImage}
                    className="sr-only"
                  />
                </label>
              </div>
              {form.referenceImages.length > 0 && (
                <div className="flex flex-wrap gap-3">
                  {form.referenceImages.map((img) => (
                    <div key={img.id} className="relative w-28">
                      <img
                        src={img.dataUrl}
                        alt={img.name}
                        className="h-20 w-28 rounded-lg border border-slate-700 object-cover"
                      />
                      <button
                        type="button"
                        aria-label={`Quitar imagen ${img.name}`}
                        onClick={() =>
                          setForm((p) => ({
                            ...p,
                            referenceImages: p.referenceImages.filter((r) => r.id !== img.id),
                          }))
                        }
                        className="absolute right-1 top-1 flex h-6 w-6 items-center justify-center rounded-md bg-black/75 text-white hover:bg-rose-600"
                      >
                        <X className="h-3.5 w-3.5" />
                      </button>
                    </div>
                  ))}
                </div>
              )}
            </div>

            {/* Submit & Delete Actions */}
            <div className="flex flex-wrap items-center justify-between gap-4 border-t border-slate-800/80 pt-5">
              <div>
                {!isCreating && selectedDream && (
                  confirmDeleteId === selectedDream.id ? (
                    <div className="flex items-center gap-2">
                      <span className="text-xs text-rose-300">¿Eliminar este sueño?</span>
                      <button
                        type="button"
                        onClick={async () => {
                          await onDeleteDream(selectedDream.id);
                          setConfirmDeleteId(null);
                          startNewDream();
                        }}
                        className="min-h-[40px] rounded-lg bg-rose-600 px-3 text-xs font-semibold text-white hover:bg-rose-500"
                      >
                        Sí, eliminar
                      </button>
                      <button
                        type="button"
                        onClick={() => setConfirmDeleteId(null)}
                        className="min-h-[40px] rounded-lg border border-slate-700 px-3 text-xs text-slate-300"
                      >
                        Cancelar
                      </button>
                    </div>
                  ) : (
                    <button
                      type="button"
                      onClick={() => setConfirmDeleteId(selectedDream.id)}
                      className="inline-flex min-h-[44px] items-center gap-1.5 text-xs font-medium text-rose-300/80 hover:text-rose-200"
                    >
                      <Trash2 className="h-4 w-4" aria-hidden="true" />
                      Eliminar registro
                    </button>
                  )
                )}
              </div>

              <button
                type="submit"
                disabled={saving}
                className="inline-flex min-h-[48px] items-center gap-2 rounded-xl bg-violet-600 px-6 py-3 text-sm font-semibold text-white hover:bg-violet-500 disabled:opacity-50"
              >
                <Save className="h-4 w-4" aria-hidden="true" />
                {saving ? 'Guardando…' : isCreating ? 'Guardar sueño en archivo' : 'Guardar cambios'}
              </button>
            </div>
          </form>
        </section>
        )}
      </div>
    </div>
  );
};
