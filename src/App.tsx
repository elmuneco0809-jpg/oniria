import React, { Suspense, lazy, useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  BookOpen,
  Clapperboard,
  Compass,
  Download,
  Film,
  Home,
  Layers,
  LayoutGrid,
  Library,
  Moon,
  PanelLeftClose,
  PanelLeftOpen,
  Plus,
  RefreshCw,
  Smartphone,
  Sparkles,
  User,
  Wand2,
  WifiOff,
  X,
} from 'lucide-react';
import type {
  AlternativeReconstruction,
  AppView,
  CinemaProduction,
  DreamCollection,
  DreamFusionProject,
  DreamRecord,
  ExplorerSceneState,
  ExplorerSessionSnapshot,
  MemoryItem,
  NarrationRecord,
  OniriaBackupPayload,
  OniriaSettings,
} from './types/oniria';
import type { CartoonCharacterProfile, CartoonProduction } from './engine2d/types';
import { DEFAULT_SETTINGS, dbApi, loadAllOniriaData } from './storage/db';
import { computeArchiveStatistics } from './utils/dreamLogic';
import { mergeDuplicateMemories } from './utils/dreamIntelligence';
import { audioEngine } from './utils/audioEngine';
import { voiceEngine } from './utils/voiceEngine';
import { useOnlineStatus, usePWAInstall } from './hooks/usePWAInstall';
import { useExperienceMode } from './hooks/useExperienceMode';
import { AtmosphereBackground } from './components/AtmosphereBackground';
import { AIConsentModal } from './components/AIConsentModal';
import { HomeView } from './components/HomeView';
import { DreamJournalView } from './components/DreamJournalView';
import {
  SUSHI_DREAM_ID,
  SUSHI_SCENE_ID,
  createSushiDreamMemories,
  createSushiDreamRecord,
  createSushiRestaurantScene,
} from './engine3d/sushiRestaurantDream';

// Lazy-loaded Studio & Archive modules for fast iPhone/Safari startup
const MemoryLibraryView = lazy(() =>
  import('./components/MemoryLibraryView').then((m) => ({ default: m.MemoryLibraryView }))
);
const DreamAtlasView = lazy(() =>
  import('./components/DreamAtlasView').then((m) => ({ default: m.DreamAtlasView }))
);
const CinemaDirectorView = lazy(() =>
  import('./components/CinemaDirectorView').then((m) => ({ default: m.CinemaDirectorView }))
);
const NightNarratorView = lazy(() =>
  import('./components/NightNarratorView').then((m) => ({ default: m.NightNarratorView }))
);
const AlternativeReconstructionView = lazy(() =>
  import('./components/AlternativeReconstructionView').then((m) => ({
    default: m.AlternativeReconstructionView,
  }))
);
const DreamExplorer3DView = lazy(() =>
  import('./components/DreamExplorer3DView').then((m) => ({ default: m.DreamExplorer3DView }))
);
const DreamCartoonStudioView = lazy(() =>
  import('./components/DreamCartoonStudioView').then((m) => ({
    default: m.DreamCartoonStudioView,
  }))
);
const PrivacyBackupView = lazy(() =>
  import('./components/PrivacyBackupView').then((m) => ({ default: m.PrivacyBackupView }))
);
const DreamFusionView = lazy(() =>
  import('./components/DreamFusionView').then((m) => ({ default: m.DreamFusionView }))
);

const STUDIO_NAV_ITEMS: Array<{
  id: AppView;
  label: string;
  shortLabel: string;
  Icon: React.FC<{ className?: string }>;
}> = [
  { id: 'cartoon2d', label: 'Dream Cartoon 2D', shortLabel: '2D', Icon: Clapperboard },
  { id: 'atlas', label: 'Atlas onírico', shortLabel: 'Atlas', Icon: Compass },
  { id: 'director', label: 'Director cinematográfico', shortLabel: 'Director', Icon: Film },
  { id: 'explorer3d', label: 'Explorador 3D', shortLabel: '3D', Icon: Sparkles },
  {
    id: 'reconstructions',
    label: 'Reconstrucción de escenarios',
    shortLabel: 'Escenarios',
    Icon: Wand2,
  },
  { id: 'narrator', label: 'Narrador nocturno', shortLabel: 'Narrador', Icon: Moon },
  { id: 'fusion', label: 'Dream Fusion', shortLabel: 'Fusión', Icon: Layers },
  { id: 'library', label: 'Biblioteca de recursos', shortLabel: 'Biblioteca', Icon: Library },
];

export default function App() {
  const [loaded, setLoaded] = useState(false);
  const [dbError, setDbError] = useState<string | null>(null);

  const [dreams, setDreams] = useState<DreamRecord[]>([]);
  const [memories, setMemories] = useState<MemoryItem[]>([]);
  const [productions, setProductions] = useState<CinemaProduction[]>([]);
  const [narrations, setNarrations] = useState<NarrationRecord[]>([]);
  const [reconstructions, setReconstructions] = useState<AlternativeReconstruction[]>([]);
  const [scenes3d, setScenes3d] = useState<ExplorerSceneState[]>([]);
  const [cartoonCharacters, setCartoonCharacters] = useState<CartoonCharacterProfile[]>([]);
  const [cartoonProductions, setCartoonProductions] = useState<CartoonProduction[]>([]);
  const [collections, setCollections] = useState<DreamCollection[]>([]);
  const [fusions, setFusions] = useState<DreamFusionProject[]>([]);
  const [settings, setSettings] = useState<OniriaSettings>(DEFAULT_SETTINGS);

  const [activeView, setActiveView] = useState<AppView>('home');
  const [focusedDreamId, setFocusedDreamId] = useState<string | null>(null);
  const [focusedScene3DId, setFocusedScene3DId] = useState<string | null>(null);
  const [presetScene3D, setPresetScene3D] = useState<ExplorerSceneState | null>(null);
  const [explorerFullscreen, setExplorerFullscreen] = useState(false);
  const [cartoonFullscreen, setCartoonFullscreen] = useState(false);
  const [journalCreateTrigger, setJournalCreateTrigger] = useState(0);

  // Dream Studio collapsible sidebar state
  const [sidebarCollapsed, setSidebarCollapsed] = useState(false);

  // Offline AI attempt notice
  const [offlineAiNotice, setOfflineAiNotice] = useState<string | null>(null);

  // Persistent 3D explorer pose/session across navigation and orientation shifts
  const explorerSessionRef = useRef<ExplorerSessionSnapshot | null>(null);

  // AI Privacy Consent Modal flow
  const [consentModalOpen, setConsentModalOpen] = useState(false);
  const pendingAIActionRef = useRef<(() => Promise<void>) | null>(null);

  const isOnline = useOnlineStatus();
  const {
    isInstallable,
    isInstalled,
    isIOS,
    updateAvailable,
    storagePersisted,
    install,
    applyUpdate,
    dismissUpdate,
  } = usePWAInstall();

  const { mode: experienceMode, isLandscape } = useExperienceMode(
    settings.experienceModePreference
  );

  const reloadFromIndexedDB = useCallback(async () => {
    try {
      const data = await loadAllOniriaData();
      setDreams(data.dreams);
      setMemories(data.memories);
      setProductions(data.productions);
      setNarrations(data.narrations);
      setReconstructions(data.reconstructions);
      setScenes3d(data.scenes3d);
      setCartoonCharacters(data.cartoonCharacters);
      setCartoonProductions(data.cartoonProductions);
      setCollections(data.collections);
      setFusions(data.fusions);
      setSettings(data.settings);
      setDbError(null);
    } catch (err) {
      setDbError(err instanceof Error ? err.message : 'No se pudo cargar IndexedDB.');
    } finally {
      setLoaded(true);
    }
  }, []);

  useEffect(() => {
    reloadFromIndexedDB();
  }, [reloadFromIndexedDB]);

  useEffect(() => {
    if (isOnline && offlineAiNotice) {
      setOfflineAiNotice(null);
    }
  }, [isOnline, offlineAiNotice]);

  const stats = useMemo(
    () => computeArchiveStatistics(dreams, memories, productions, reconstructions),
    [dreams, memories, productions, reconstructions]
  );

  const navigate = useCallback((view: AppView, dreamId?: string) => {
    if (view !== 'narrator' && view !== 'explorer3d') {
      audioEngine.stop();
    }
    if (view !== 'explorer3d') {
      voiceEngine.stop();
      setExplorerFullscreen(false);
    }
    if (view !== 'cartoon2d') {
      setCartoonFullscreen(false);
    }
    setActiveView(view);
    setFocusedDreamId(dreamId ?? null);
    if (view !== 'explorer3d' && view !== 'director') {
      setFocusedScene3DId(null);
    }
    window.scrollTo({ top: 0, behavior: 'auto' });
  }, []);

  const openExplorer3D = useCallback((sceneId?: string) => {
    setFocusedScene3DId(sceneId ?? null);
    setActiveView('explorer3d');
    window.scrollTo({ top: 0, behavior: 'auto' });
  }, []);

  const openDirectorWithScene = useCallback((sceneId: string, dreamId?: string) => {
    setExplorerFullscreen(false);
    setFocusedScene3DId(sceneId);
    setFocusedDreamId(dreamId ?? null);
    setActiveView('director');
    window.scrollTo({ top: 0, behavior: 'auto' });
  }, []);

  const openQuickCreateDream = useCallback(() => {
    setExplorerFullscreen(false);
    setFocusedDreamId(null);
    setJournalCreateTrigger((c) => c + 1);
    setActiveView('journal');
    window.scrollTo({ top: 0, behavior: 'auto' });
  }, []);

  // Persistence handlers
  const handleSaveDream = async (dream: DreamRecord) => {
    await dbApi.saveDream(dream);
    setDreams((prev) => {
      const exists = prev.some((d) => d.id === dream.id);
      const next = exists ? prev.map((d) => (d.id === dream.id ? dream : d)) : [dream, ...prev];
      return next.sort((a, b) => (b.date + b.createdAt).localeCompare(a.date + a.createdAt));
    });
  };

  const handleDeleteDream = async (id: string) => {
    await dbApi.deleteDream(id);
    setDreams((prev) => prev.filter((d) => d.id !== id));
  };

  const handleSaveMemory = async (memory: MemoryItem) => {
    await dbApi.saveMemory(memory);
    setMemories((prev) => {
      const exists = prev.some((m) => m.id === memory.id);
      const next = exists ? prev.map((m) => (m.id === memory.id ? memory : m)) : [...prev, memory];
      return next.sort((a, b) => a.name.localeCompare(b.name, 'es'));
    });
  };

  const handleDeleteMemory = async (id: string) => {
    await dbApi.deleteMemory(id);
    setMemories((prev) => prev.filter((m) => m.id !== id));
    const affectedDreams = dreams.filter((d) => d.memoryIds.includes(id));
    for (const d of affectedDreams) {
      const updated = { ...d, memoryIds: d.memoryIds.filter((mId) => mId !== id) };
      await dbApi.saveDream(updated);
    }
    if (affectedDreams.length > 0) {
      setDreams((prev) =>
        prev.map((d) =>
          d.memoryIds.includes(id) ? { ...d, memoryIds: d.memoryIds.filter((mId) => mId !== id) } : d
        )
      );
    }
  };

  const handleSaveProduction = async (prod: CinemaProduction) => {
    await dbApi.saveProduction(prod);
    setProductions((prev) => {
      const exists = prev.some((p) => p.id === prod.id);
      return exists ? prev.map((p) => (p.id === prod.id ? prod : p)) : [prod, ...prev];
    });
  };

  const handleDeleteProduction = async (id: string) => {
    await dbApi.deleteProduction(id);
    setProductions((prev) => prev.filter((p) => p.id !== id));
  };

  const handleSaveNarration = async (record: NarrationRecord) => {
    await dbApi.saveNarration(record);
    setNarrations((prev) => {
      const exists = prev.some((n) => n.id === record.id);
      return exists ? prev.map((n) => (n.id === record.id ? record : n)) : [record, ...prev];
    });
  };

  const handleDeleteNarration = async (id: string) => {
    await dbApi.deleteNarration(id);
    setNarrations((prev) => prev.filter((n) => n.id !== id));
  };

  const handleSaveReconstruction = async (rec: AlternativeReconstruction) => {
    await dbApi.saveReconstruction(rec);
    setReconstructions((prev) => {
      const exists = prev.some((r) => r.id === rec.id);
      return exists ? prev.map((r) => (r.id === rec.id ? rec : r)) : [rec, ...prev];
    });
  };

  const handleDeleteReconstruction = async (id: string) => {
    await dbApi.deleteReconstruction(id);
    setReconstructions((prev) => prev.filter((r) => r.id !== id));
  };

  const handleSaveScene3D = async (scene: ExplorerSceneState) => {
    await dbApi.saveScene3D(scene);
    setScenes3d((prev) => {
      const exists = prev.some((s) => s.id === scene.id);
      return exists ? prev.map((s) => (s.id === scene.id ? scene : s)) : [scene, ...prev];
    });
  };

  const handleSaveCartoonCharacter = async (char: CartoonCharacterProfile) => {
    await dbApi.saveCartoonCharacter(char);
    setCartoonCharacters((prev) => {
      const exists = prev.some((c) => c.id === char.id);
      return exists ? prev.map((c) => (c.id === char.id ? char : c)) : [char, ...prev];
    });
  };

  const handleDeleteCartoonCharacter = async (id: string) => {
    await dbApi.deleteCartoonCharacter(id);
    setCartoonCharacters((prev) => prev.filter((c) => c.id !== id));
  };

  const handleSaveCartoonProduction = async (prod: CartoonProduction) => {
    await dbApi.saveCartoonProduction(prod);
    setCartoonProductions((prev) => {
      const exists = prev.some((p) => p.id === prod.id);
      return exists ? prev.map((p) => (p.id === prod.id ? prod : p)) : [prod, ...prev];
    });
  };

  const handleDeleteCartoonProduction = async (id: string) => {
    await dbApi.deleteCartoonProduction(id);
    setCartoonProductions((prev) => prev.filter((p) => p.id !== id));
  };

  const handleSaveCollection = async (col: DreamCollection) => {
    await dbApi.saveCollection(col);
    setCollections((prev) => {
      const exists = prev.some((c) => c.id === col.id);
      return exists ? prev.map((c) => (c.id === col.id ? col : c)) : [col, ...prev];
    });
  };

  const handleDeleteCollection = async (id: string) => {
    await dbApi.deleteCollection(id);
    setCollections((prev) => prev.filter((c) => c.id !== id));
  };

  const handleSaveFusion = async (fusion: DreamFusionProject) => {
    await dbApi.saveFusion(fusion);
    setFusions((prev) => {
      const exists = prev.some((f) => f.id === fusion.id);
      return exists ? prev.map((f) => (f.id === fusion.id ? fusion : f)) : [fusion, ...prev];
    });
  };

  const handleDeleteFusion = async (id: string) => {
    await dbApi.deleteFusion(id);
    setFusions((prev) => prev.filter((f) => f.id !== id));
  };

  const handleMergeMemories = async (primaryId: string, duplicateId: string) => {
    const primary = memories.find((m) => m.id === primaryId);
    const duplicate = memories.find((m) => m.id === duplicateId);
    if (!primary || !duplicate) return;
    const { mergedMemory, updatedDreams } = mergeDuplicateMemories(primary, duplicate, dreams);
    await dbApi.saveMemory(mergedMemory);
    await dbApi.deleteMemory(duplicateId);
    for (const d of updatedDreams) {
      await dbApi.saveDream(d);
    }
    const updatedMap = new Map(updatedDreams.map((d) => [d.id, d]));
    setMemories((prev) =>
      prev
        .filter((m) => m.id !== duplicateId)
        .map((m) => (m.id === primaryId ? mergedMemory : m))
        .sort((a, b) => a.name.localeCompare(b.name, 'es'))
    );
    if (updatedDreams.length > 0) {
      setDreams((prev) => prev.map((d) => updatedMap.get(d.id) ?? d));
    }
  };

  const handleUpdateSettings = async (patch: Partial<OniriaSettings>) => {
    const next = { ...settings, ...patch, id: 'user_preferences' as const };
    setSettings(next);
    await dbApi.saveSettings(next);
  };

  const handleImportBackup = async (payload: OniriaBackupPayload) => {
    await dbApi.importFullBackup(payload);
    await reloadFromIndexedDB();
  };

  const handleClearAllData = async () => {
    await dbApi.clearAllData();
    setDreams([]);
    setMemories([]);
    setProductions([]);
    setNarrations([]);
    setReconstructions([]);
    setScenes3d([]);
    setCartoonCharacters([]);
    setCartoonProductions([]);
    setCollections([]);
    setFusions([]);
    setSettings(DEFAULT_SETTINGS);
    explorerSessionRef.current = null;
  };

  const handleRequestAIConsent = (action: () => Promise<void>) => {
    if (!isOnline) {
      setOfflineAiNotice(
        'Gemini requiere conexión a internet. Tus recuerdos y herramientas locales siguen funcionando sin conexión.'
      );
      window.setTimeout(() => setOfflineAiNotice(null), 5000);
      return;
    }
    if (settings.aiConsentGranted) {
      action();
      return;
    }
    pendingAIActionRef.current = action;
    setConsentModalOpen(true);
  };

  const handleAcceptConsent = async () => {
    await handleUpdateSettings({ aiConsentGranted: true });
    setConsentModalOpen(false);
    const fn = pendingAIActionRef.current;
    pendingAIActionRef.current = null;
    if (fn) await fn();
  };

  const handleEmergencyStop = () => {
    voiceEngine.stop();
    if (typeof window !== 'undefined' && 'speechSynthesis' in window) {
      window.speechSynthesis.cancel();
    }
    audioEngine.stop();
    navigate('home');
  };

  const sushiDreamSaved = useMemo(
    () => dreams.some((d) => d.id === SUSHI_DREAM_ID),
    [dreams]
  );

  const handleLaunchSushiDream3D = useCallback(() => {
    const existingScene = scenes3d.find((s) => s.id === SUSHI_SCENE_ID);
    const sceneToLoad = existingScene ?? createSushiRestaurantScene();
    setPresetScene3D(sceneToLoad);
    setFocusedScene3DId(sceneToLoad.id);
    setActiveView('explorer3d');
  }, [scenes3d]);

  const handleSaveSushiDreamToArchive = useCallback(async () => {
    const sushiMemories = createSushiDreamMemories();
    for (const mem of sushiMemories) {
      if (!memories.some((m) => m.id === mem.id)) {
        await dbApi.saveMemory(mem);
      }
    }
    setMemories((prev) => {
      const next = [...prev];
      for (const mem of sushiMemories) {
        if (!next.some((m) => m.id === mem.id)) next.unshift(mem);
      }
      return next;
    });

    const sushiDream = createSushiDreamRecord();
    await dbApi.saveDream(sushiDream);
    setDreams((prev) => [sushiDream, ...prev.filter((d) => d.id !== sushiDream.id)]);

    const sushiScene = createSushiRestaurantScene();
    await dbApi.saveScene3D(sushiScene);
    setScenes3d((prev) => [sushiScene, ...prev.filter((s) => s.id !== sushiScene.id)]);
  }, [memories]);

  // Support optional ?dream=sushi or ?view=cartoon2d query params for instant launch
  useEffect(() => {
    if (!loaded || typeof window === 'undefined') return;
    const params = new URLSearchParams(window.location.search);
    if (params.get('dream') === 'sushi') {
      handleLaunchSushiDream3D();
    } else if (params.get('view') === 'cartoon2d') {
      setActiveView('cartoon2d');
    }
  }, [loaded]);

  const handleToggleExperienceMode = () => {
    const nextPref = experienceMode === 'journal' ? 'studio' : 'journal';
    handleUpdateSettings({ experienceModePreference: nextPref });
  };

  const isStudioMode = experienceMode === 'studio';
  const hideChrome =
    (explorerFullscreen && activeView === 'explorer3d') ||
    (cartoonFullscreen && activeView === 'cartoon2d');

  return (
    <div
      data-experience-mode={experienceMode}
      data-explorer-fullscreen={hideChrome ? 'true' : 'false'}
      className={`relative min-h-screen bg-[#06070d] text-[#eceef8] ${
        settings.reducedIntensity ? 'brightness-90' : ''
      } ${settings.reducedEffects ? 'reduced-effects' : ''}`}
    >
      {/* Dynamic evolving midnight fog & particles */}
      <AtmosphereBackground
        mood={stats.dominantMood}
        dreamCount={dreams.length}
        paused={activeView === 'explorer3d' || activeView === 'cartoon2d'}
        reducedIntensity={settings.reducedIntensity}
        reducedEffects={settings.reducedEffects}
        graphicsQuality={settings.graphicsQuality}
      />

      {/* Adaptive Dual Shell: shares ONE single <main> workspace host so rotating or entering fullscreen never unmounts active work */}
      <div className={isStudioMode ? 'flex min-h-screen' : 'flex min-h-screen flex-col'}>
        {/* MODE 2: LANDSCAPE — DREAM STUDIO COLLAPSIBLE SIDEBAR */}
        {isStudioMode && !hideChrome && (
          <aside
            aria-label="Barra lateral de Dream Studio"
            className={`fixed inset-y-0 left-0 z-30 flex h-dvh shrink-0 flex-col justify-between border-r border-slate-800/70 oniria-glass-bar pt-safe pb-safe pl-safe transition-[width] duration-200 ${
              sidebarCollapsed ? 'w-[72px]' : 'w-60'
            }`}
          >
            <div className="flex min-h-0 flex-1 flex-col overflow-y-auto">
              {/* Brand & Collapse Control */}
              <div className="flex h-12 shrink-0 items-center justify-between gap-2 border-b border-slate-800/60 px-3">
                {!sidebarCollapsed && (
                  <button
                    type="button"
                    onClick={() => navigate('home')}
                    className="font-editorial text-xl font-semibold tracking-[0.14em] text-white hover:text-violet-200 whitespace-nowrap"
                  >
                    ONIRIA
                  </button>
                )}
                <button
                  type="button"
                  onClick={() => setSidebarCollapsed((c) => !c)}
                  aria-label={sidebarCollapsed ? 'Expandir barra lateral' : 'Contraer barra lateral'}
                  title={sidebarCollapsed ? 'Expandir barra lateral' : 'Contraer barra lateral'}
                  className="flex h-9 w-9 items-center justify-center rounded-xl text-slate-400 transition-colors hover:bg-white/5 hover:text-white"
                >
                  {sidebarCollapsed ? (
                    <PanelLeftOpen className="h-4 w-4" aria-hidden="true" />
                  ) : (
                    <PanelLeftClose className="h-4 w-4" aria-hidden="true" />
                  )}
                </button>
              </div>

              {/* Studio Primary Tools (6 requested modules) */}
              <nav aria-label="Espacios de Dream Studio" className="space-y-0.5 p-2">
                {!sidebarCollapsed && (
                  <p className="px-2.5 pb-1 pt-0.5 text-[10px] font-medium text-slate-500">
                    Dream Studio
                  </p>
                )}
                {STUDIO_NAV_ITEMS.map(({ id, label, shortLabel, Icon }) => {
                  const active = activeView === id;
                  return (
                    <button
                      key={id}
                      type="button"
                      onClick={() => navigate(id)}
                      title={sidebarCollapsed ? label : undefined}
                      aria-label={label}
                      className={`flex min-h-[38px] w-full items-center gap-2.5 rounded-xl px-2.5 text-left text-xs font-medium transition-colors ${
                        active
                          ? 'bg-violet-600/20 text-white'
                          : 'text-slate-300 hover:bg-white/5 hover:text-white'
                      } ${sidebarCollapsed ? 'justify-center px-0' : ''}`}
                    >
                      <Icon
                        className={`h-4 w-4 shrink-0 ${
                          active ? 'text-violet-300' : 'text-slate-400'
                        }`}
                        aria-hidden="true"
                      />
                      {!sidebarCollapsed && <span className="truncate">{label}</span>}
                      {sidebarCollapsed && <span className="sr-only">{shortLabel}</span>}
                    </button>
                  );
                })}
              </nav>

              {/* Journal & Archive Access inside Studio */}
              <div className="mx-2 my-1 border-t border-slate-800/60" />
              <nav aria-label="Archivo y diario" className="space-y-0.5 p-2">
                {!sidebarCollapsed && (
                  <p className="px-2.5 pb-1 text-[10px] font-medium text-slate-500">
                    Archivo
                  </p>
                )}
                {(
                  [
                    { id: 'home', label: 'Inicio', Icon: Home },
                    { id: 'journal', label: 'Diario', Icon: BookOpen },
                    { id: 'privacy', label: 'Perfil y Ajustes', Icon: User },
                  ] as const
                ).map(({ id, label, Icon }) => {
                  const active = activeView === id;
                  return (
                    <button
                      key={id}
                      type="button"
                      onClick={() => navigate(id)}
                      title={sidebarCollapsed ? label : undefined}
                      aria-label={label}
                      className={`flex min-h-[36px] w-full items-center gap-2.5 rounded-xl px-2.5 text-left text-xs font-medium transition-colors ${
                        active
                          ? 'bg-white/10 text-white'
                          : 'text-slate-400 hover:bg-white/5 hover:text-slate-100'
                      } ${sidebarCollapsed ? 'justify-center px-0' : ''}`}
                    >
                      <Icon className="h-4 w-4 shrink-0" aria-hidden="true" />
                      {!sidebarCollapsed && <span className="truncate">{label}</span>}
                    </button>
                  );
                })}
              </nav>
            </div>

            {/* Sidebar Footer Actions: Register Dream + Switch to Journal */}
            <div className="shrink-0 space-y-1.5 border-t border-slate-800/60 p-2">
              <button
                type="button"
                onClick={openQuickCreateDream}
                title={sidebarCollapsed ? 'Registrar sueño' : undefined}
                aria-label="Registrar sueño"
                className={`flex min-h-[38px] w-full items-center justify-center gap-2 rounded-xl bg-violet-600 px-3 text-xs font-semibold text-white transition-colors hover:bg-violet-500 ${
                  sidebarCollapsed ? 'px-0' : ''
                }`}
              >
                <Plus className="h-4 w-4 shrink-0" aria-hidden="true" />
                {!sidebarCollapsed && <span>Registrar sueño</span>}
              </button>

              <button
                type="button"
                onClick={handleToggleExperienceMode}
                title="Cambiar a modo Dream Journal"
                aria-label="Cambiar a modo Dream Journal"
                className={`flex min-h-[34px] w-full items-center justify-center gap-2 rounded-xl border border-slate-800/90 bg-white/[0.03] px-3 text-[11px] font-medium text-slate-300 transition-colors hover:border-violet-500/40 hover:text-white ${
                  sidebarCollapsed ? 'px-0' : ''
                }`}
              >
                <Smartphone className="h-3.5 w-3.5 shrink-0 text-emerald-300" aria-hidden="true" />
                {!sidebarCollapsed && <span>Modo Dream Journal</span>}
              </button>
            </div>
          </aside>
        )}

        {/* MODE 1: PORTRAIT — DREAM JOURNAL MINIMALIST TOP HEADER */}
        {!isStudioMode && !hideChrome && (
          <header className="sticky top-0 z-30 border-b border-slate-800/60 oniria-glass-bar pt-safe pl-safe pr-safe">
            <div className="mx-auto flex h-14 max-w-2xl items-center justify-between gap-3 px-4">
              <button
                type="button"
                onClick={() => navigate('home')}
                className="font-editorial text-2xl font-semibold tracking-[0.14em] text-white transition-colors hover:text-violet-200 whitespace-nowrap"
              >
                ONIRIA
              </button>

              <div className="flex items-center gap-2">
                {isInstallable && !isInstalled && (
                  <button
                    type="button"
                    onClick={install}
                    aria-label="Instalar ONIRIA"
                    className="inline-flex min-h-[38px] items-center gap-1.5 rounded-xl border border-emerald-500/35 bg-emerald-500/10 px-2.5 text-xs font-medium text-emerald-200 hover:bg-emerald-500/20"
                  >
                    <Download className="h-3.5 w-3.5" aria-hidden="true" />
                    <span className="hidden xs:inline">Instalar</span>
                  </button>
                )}

                <button
                  type="button"
                  onClick={handleToggleExperienceMode}
                  aria-label="Cambiar a modo Dream Studio"
                  className="inline-flex min-h-[38px] items-center gap-1.5 rounded-xl border border-slate-700/70 bg-white/[0.04] px-3 text-xs font-medium text-slate-200 transition-colors hover:border-violet-400/50 hover:text-white whitespace-nowrap"
                >
                  <LayoutGrid className="h-3.5 w-3.5 text-violet-300" aria-hidden="true" />
                  <span>Studio</span>
                </button>
              </div>
            </div>
          </header>
        )}

        {/* UNIFIED SHARED WORKSPACE HOST — NEVER UNMOUNTS ON ORIENTATION, MODE SWITCH, OR FULLSCREEN */}
        <div
          className={`flex min-w-0 flex-1 flex-col transition-[padding] duration-200 ${
            isStudioMode && !hideChrome ? (sidebarCollapsed ? 'pl-[72px]' : 'pl-60') : ''
          }`}
        >
          <main
            className={`relative z-10 w-full flex-1 ${
              hideChrome
                ? 'p-0'
                : isStudioMode
                  ? activeView === 'explorer3d' || activeView === 'cartoon2d'
                    ? 'px-4 py-4 pr-safe sm:px-6'
                    : 'mx-auto max-w-6xl px-5 py-6 pr-safe sm:px-8'
                  : 'mx-auto max-w-2xl px-4 pb-28 pt-5 pl-safe pr-safe'
            }`}
          >
            {dbError && (
              <div
                role="alert"
                className="mb-5 rounded-xl border border-rose-500/40 bg-rose-950/35 px-4 py-3 text-xs text-rose-200"
              >
                {dbError}
              </div>
            )}

            {offlineAiNotice && (
              <div
                role="status"
                className="mb-5 flex items-center justify-between gap-3 rounded-xl border border-amber-500/40 bg-amber-950/30 px-4 py-3 text-xs text-amber-200"
              >
                <div className="flex items-center gap-2">
                  <WifiOff className="h-4 w-4 shrink-0" aria-hidden="true" />
                  <span>{offlineAiNotice}</span>
                </div>
                <button
                  type="button"
                  onClick={() => setOfflineAiNotice(null)}
                  aria-label="Cerrar aviso"
                  className="text-amber-300 hover:text-white"
                >
                  <X className="h-4 w-4" />
                </button>
              </div>
            )}

            {!loaded ? (
              <div className="py-24 text-center text-sm text-slate-400">
                Abriendo archivo local ONIRIA…
              </div>
            ) : (
              <Suspense
                fallback={
                  <div className="py-20 text-center text-xs text-slate-400">
                    Cargando módulo de ONIRIA…
                  </div>
                }
              >
                {activeView === 'home' && (
                  <HomeView
                    dreams={dreams}
                    stats={stats}
                    settings={settings}
                    experienceMode={experienceMode}
                    sushiDreamSaved={sushiDreamSaved}
                    onNavigate={navigate}
                    onQuickCreateDream={openQuickCreateDream}
                    onLaunchSushiDream={handleLaunchSushiDream3D}
                    onSaveSushiDream={handleSaveSushiDreamToArchive}
                  />
                )}

                {activeView === 'journal' && (
                  <DreamJournalView
                    dreams={dreams}
                    memories={memories}
                    productions={productions}
                    cartoonProductions={cartoonProductions}
                    narrations={narrations}
                    reconstructions={reconstructions}
                    scenes3d={scenes3d}
                    collections={collections}
                    settings={settings}
                    isOnline={isOnline}
                    initialDreamId={focusedDreamId}
                    startInCreateMode={journalCreateTrigger > 0 && !focusedDreamId}
                    onSaveDream={handleSaveDream}
                    onDeleteDream={handleDeleteDream}
                    onSaveMemory={handleSaveMemory}
                    onSaveScene3D={handleSaveScene3D}
                    onSaveCollection={handleSaveCollection}
                    onDeleteCollection={handleDeleteCollection}
                    onRequestAIConsent={handleRequestAIConsent}
                    onCreateAlternative={(dream) => navigate('reconstructions', dream.id)}
                    onOpenDirector={(dreamId) => navigate('director', dreamId)}
                    onOpenExplorer3D={openExplorer3D}
                    onOpenCartoon2D={(dreamId) => navigate('cartoon2d', dreamId)}
                    onOpenAtlas={() => navigate('atlas')}
                    onOpenNarrator={(dreamId) => navigate('narrator', dreamId)}
                  />
                )}

                {activeView === 'library' && (
                  <MemoryLibraryView
                    memories={memories}
                    dreams={dreams}
                    compressPhotos={settings.compressPhotos}
                    onSaveMemory={handleSaveMemory}
                    onDeleteMemory={handleDeleteMemory}
                    onMergeMemories={handleMergeMemories}
                    onOpenDream={(id) => navigate('journal', id)}
                    onRequestAIConsent={handleRequestAIConsent}
                  />
                )}

                {activeView === 'atlas' && (
                  <DreamAtlasView
                    dreams={dreams}
                    memories={memories}
                    onOpenDream={(id) => navigate('journal', id)}
                    onOpenLibrary={() => navigate('library')}
                  />
                )}

                {activeView === 'director' && (
                  <CinemaDirectorView
                    dreams={dreams}
                    memories={memories}
                    productions={productions}
                    scenes3d={scenes3d}
                    initialDreamId={focusedDreamId}
                    initialScene3DId={focusedScene3DId}
                    onSaveProduction={handleSaveProduction}
                    onDeleteProduction={handleDeleteProduction}
                    onRequestAIConsent={handleRequestAIConsent}
                    onOpenExplorer3D={openExplorer3D}
                  />
                )}

                {activeView === 'narrator' && (
                  <NightNarratorView
                    dreams={dreams}
                    memories={memories}
                    narrations={narrations}
                    onSaveNarration={handleSaveNarration}
                    onDeleteNarration={handleDeleteNarration}
                    onRequestAIConsent={handleRequestAIConsent}
                  />
                )}

                {activeView === 'explorer3d' && (
                  <DreamExplorer3DView
                    savedScenes={scenes3d}
                    memories={memories}
                    initialSceneId={focusedScene3DId}
                    initialPresetScene={presetScene3D}
                    sushiDreamSaved={sushiDreamSaved}
                    graphicsQuality={settings.graphicsQuality}
                    reducedEffects={settings.reducedEffects}
                    cameraSensitivity={settings.cameraSensitivity}
                    maxActiveActors={settings.maxActiveActors}
                    audioMix={settings.audioMix}
                    aiConsentGranted={settings.aiConsentGranted}
                    sessionRef={explorerSessionRef}
                    onChangeGraphicsQuality={(graphicsQuality) =>
                      handleUpdateSettings({ graphicsQuality })
                    }
                    onChangeCameraSensitivity={(cameraSensitivity) =>
                      handleUpdateSettings({ cameraSensitivity })
                    }
                    onChangeAudioMix={(audioMix) => handleUpdateSettings({ audioMix })}
                    onFullscreenChange={setExplorerFullscreen}
                    onSaveScene={handleSaveScene3D}
                    onSaveSushiDreamToArchive={handleSaveSushiDreamToArchive}
                    onOpenDirectorWithScene={openDirectorWithScene}
                  />
                )}

                {activeView === 'reconstructions' && (
                  <AlternativeReconstructionView
                    dreams={dreams}
                    memories={memories}
                    reconstructions={reconstructions}
                    settings={settings}
                    initialDreamId={focusedDreamId}
                    onSaveReconstruction={handleSaveReconstruction}
                    onDeleteReconstruction={handleDeleteReconstruction}
                    onUpdateSettings={handleUpdateSettings}
                    onEmergencyStop={handleEmergencyStop}
                    onRequestAIConsent={handleRequestAIConsent}
                  />
                )}

                {activeView === 'cartoon2d' && (
                  <DreamCartoonStudioView
                    dreams={dreams}
                    memories={memories}
                    scenes3d={scenes3d}
                    cartoonCharacters={cartoonCharacters}
                    cartoonProductions={cartoonProductions}
                    initialDreamId={focusedDreamId}
                    graphicsQuality={settings.graphicsQuality}
                    reducedEffects={settings.reducedEffects}
                    onChangeGraphicsQuality={(graphicsQuality) =>
                      handleUpdateSettings({ graphicsQuality })
                    }
                    onSaveCartoonCharacter={handleSaveCartoonCharacter}
                    onDeleteCartoonCharacter={handleDeleteCartoonCharacter}
                    onSaveCartoonProduction={handleSaveCartoonProduction}
                    onDeleteCartoonProduction={handleDeleteCartoonProduction}
                    onRequestAIConsent={handleRequestAIConsent}
                    onFullscreenChange={setCartoonFullscreen}
                  />
                )}

                {activeView === 'fusion' && (
                  <DreamFusionView
                    dreams={dreams}
                    fusions={fusions}
                    isOnline={isOnline}
                    onSaveFusion={handleSaveFusion}
                    onDeleteFusion={handleDeleteFusion}
                    onRequestAIConsent={handleRequestAIConsent}
                    onOpenCartoon2D={() => navigate('cartoon2d')}
                  />
                )}

                {activeView === 'privacy' && (
                  <PrivacyBackupView
                    dreams={dreams}
                    memories={memories}
                    productions={productions}
                    narrations={narrations}
                    reconstructions={reconstructions}
                    scenes3d={scenes3d}
                    cartoonCharacters={cartoonCharacters}
                    cartoonProductions={cartoonProductions}
                    collections={collections}
                    fusions={fusions}
                    settings={settings}
                    isOnline={isOnline}
                    isLandscape={isLandscape}
                    experienceMode={experienceMode}
                    storagePersisted={storagePersisted}
                    pwaInstall={{ isInstallable, isInstalled, isIOS, install }}
                    onUpdateSettings={handleUpdateSettings}
                    onImportBackup={handleImportBackup}
                    onClearAllData={handleClearAllData}
                  />
                )}
              </Suspense>
            )}
          </main>
        </div>

        {/* MODE 1: PORTRAIT — DREAM JOURNAL 5-SLOT BOTTOM NAVIGATION BAR */}
        {!isStudioMode && !hideChrome && (
          <nav
            aria-label="Navegación Dream Journal"
            className="fixed bottom-0 left-0 right-0 z-30 border-t border-slate-800/75 oniria-glass-bar pb-safe pl-safe pr-safe"
          >
            <div className="mx-auto grid h-[64px] max-w-2xl grid-cols-5 items-center px-1">
              <button
                type="button"
                onClick={() => navigate('home')}
                className={`flex min-h-[48px] flex-col items-center justify-center gap-0.5 text-[10px] font-medium transition-colors ${
                  activeView === 'home' ? 'text-violet-300' : 'text-slate-400 hover:text-slate-200'
                }`}
              >
                <Home className="h-5 w-5" aria-hidden="true" />
                <span>Inicio</span>
              </button>

              <button
                type="button"
                onClick={() => navigate('journal')}
                className={`flex min-h-[48px] flex-col items-center justify-center gap-0.5 text-[10px] font-medium transition-colors ${
                  activeView === 'journal'
                    ? 'text-violet-300'
                    : 'text-slate-400 hover:text-slate-200'
                }`}
              >
                <BookOpen className="h-5 w-5" aria-hidden="true" />
                <span>Diario</span>
              </button>

              {/* Center Prominent Action: Registrar sueño */}
              <button
                type="button"
                onClick={openQuickCreateDream}
                aria-label="Registrar sueño"
                className="flex min-h-[48px] flex-col items-center justify-center gap-0.5 text-[10px] font-semibold text-white"
              >
                <span className="flex h-10 w-10 items-center justify-center rounded-2xl bg-violet-600 shadow-lg shadow-violet-950/60 transition-transform active:scale-95">
                  <Plus className="h-5 w-5" aria-hidden="true" />
                </span>
                <span className="sr-only">Registrar sueño</span>
              </button>

              <button
                type="button"
                onClick={() => navigate('library')}
                className={`flex min-h-[48px] flex-col items-center justify-center gap-0.5 text-[10px] font-medium transition-colors ${
                  activeView === 'library'
                    ? 'text-violet-300'
                    : 'text-slate-400 hover:text-slate-200'
                }`}
              >
                <Library className="h-5 w-5" aria-hidden="true" />
                <span>Biblioteca</span>
              </button>

              <button
                type="button"
                onClick={() => navigate('privacy')}
                className={`flex min-h-[48px] flex-col items-center justify-center gap-0.5 text-[10px] font-medium transition-colors ${
                  activeView === 'privacy'
                    ? 'text-violet-300'
                    : 'text-slate-400 hover:text-slate-200'
                }`}
              >
                <User className="h-5 w-5" aria-hidden="true" />
                <span>Perfil</span>
              </button>
            </div>
          </nav>
        )}
      </div>

      {/* Non-destructive PWA Update Banner */}
      {updateAvailable && (
        <div
          role="status"
          className={`fixed right-4 z-40 flex items-center gap-3 rounded-2xl border border-violet-500/40 oniria-glass px-4 py-3 text-xs text-slate-100 shadow-2xl ${
            isStudioMode ? 'bottom-4' : 'bottom-20'
          }`}
        >
          <RefreshCw className="h-4 w-4 shrink-0 text-violet-300" aria-hidden="true" />
          <span>Nueva versión lista sin perder tus datos.</span>
          <button
            type="button"
            onClick={applyUpdate}
            className="min-h-[34px] rounded-lg bg-violet-600 px-3 font-semibold text-white hover:bg-violet-500"
          >
            Actualizar
          </button>
          <button
            type="button"
            onClick={dismissUpdate}
            aria-label="Posponer actualización"
            className="text-slate-400 hover:text-white"
          >
            <X className="h-4 w-4" />
          </button>
        </div>
      )}

      {/* Non-intrusive Offline Indicator */}
      {!isOnline && (
        <div
          role="status"
          className={`fixed left-4 z-40 flex items-center gap-2 rounded-xl border border-amber-500/40 oniria-glass px-3.5 py-2 text-xs text-amber-200 shadow-lg ${
            isStudioMode ? 'bottom-4' : 'bottom-20'
          }`}
        >
          <WifiOff className="h-4 w-4 shrink-0" aria-hidden="true" />
          <span>Sin conexión · Archivo local activo (Gemini requiere red)</span>
        </div>
      )}

      {/* Explicit AI Privacy Consent Modal */}
      <AIConsentModal
        open={consentModalOpen}
        onClose={() => {
          setConsentModalOpen(false);
          pendingAIActionRef.current = null;
        }}
        onAccept={handleAcceptConsent}
      />
    </div>
  );
}
