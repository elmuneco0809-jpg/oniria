import React, { useEffect, useMemo, useState } from 'react';
import {
  Box,
  Camera,
  Check,
  Copy,
  Download,
  Film,
  MapPin,
  Plus,
  Save,
  Sparkles,
  Trash2,
} from 'lucide-react';
import type {
  CapturedFrameRef,
  CinemaProduction,
  CinemaScene,
  ContinuityBible,
  DreamRecord,
  ExplorerSceneState,
  MemoryItem,
  SceneDuration,
} from '../types/oniria';
import { generateId } from '../utils/dreamLogic';
import { localIntelligence } from '../services/localIntelligence';
import { ProvenanceLabel } from './ProvenanceLabel';

interface CinemaDirectorViewProps {
  dreams: DreamRecord[];
  memories: MemoryItem[];
  productions: CinemaProduction[];
  scenes3d?: ExplorerSceneState[];
  initialDreamId?: string | null;
  initialScene3DId?: string | null;
  onSaveProduction: (prod: CinemaProduction) => Promise<void>;
  onDeleteProduction: (id: string) => Promise<void>;
  onRequestAIConsent: (action: () => Promise<void>) => void;
  onOpenExplorer3D?: (sceneId: string) => void;
}

const DURATIONS: SceneDuration[] = [5, 8, 10, 15];

function createEmptyScene(sceneNumber: number, duration: SceneDuration = 8): CinemaScene {
  return {
    id: generateId('scn'),
    sceneNumber,
    title: `Escena ${sceneNumber}`,
    durationSeconds: duration,
    storyboardFrame: '',
    visualReferences: '',
    characterDirection: '',
    dialogue: '',
    gestures: '',
    cameraMovement: 'Travelling lento hacia adelante, lente 35mm',
    lighting: 'Clave lunar fría con acentos violetas y bruma baja',
    musicCue: 'Textura ambiental grave en crescendo suave',
    sfxCue: 'Brisa distante y resonancia espacial sutil',
    continuityNote: 'Conservar vestimenta, escala arquitectónica y temperatura de color previas.',
    externalPrompt: '',
  };
}

export const CinemaDirectorView: React.FC<CinemaDirectorViewProps> = ({
  dreams,
  memories,
  productions,
  scenes3d = [],
  initialDreamId,
  initialScene3DId,
  onSaveProduction,
  onDeleteProduction,
  onRequestAIConsent,
  onOpenExplorer3D,
}) => {
  const [selectedDreamId, setSelectedDreamId] = useState<string>(
    initialDreamId || dreams[0]?.id || ''
  );
  const [activeProductionId, setActiveProductionId] = useState<string | null>(
    productions[0]?.id ?? null
  );
  const [linkedScene3DId, setLinkedScene3DId] = useState<string>(
    initialScene3DId || productions[0]?.linkedScene3DId || scenes3d[0]?.id || ''
  );
  const [visualReferenceFrames, setVisualReferenceFrames] = useState<CapturedFrameRef[]>(
    productions[0]?.visualReferenceFrames ?? []
  );

  const [title, setTitle] = useState('');
  const [visualStyle, setVisualStyle] = useState('Cinematografía nocturna atmosférica, estética low-poly estilizada');
  const [defaultDuration, setDefaultDuration] = useState<SceneDuration>(8);
  const [screenplaySummary, setScreenplaySummary] = useState('');
  const [continuityBible, setContinuityBible] = useState<ContinuityBible>({
    characterTraits: '',
    architectureAndSpaces: '',
    lightingAndPalette: '',
    spatialContinuity: '',
  });
  const [scenes, setScenes] = useState<CinemaScene[]>([]);
  const [provenance, setProvenance] = useState<'confirmed_memory' | 'ai_inference' | 'fictional'>(
    'confirmed_memory'
  );

  const [generating, setGenerating] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [notice, setNotice] = useState<string | null>(null);
  const [copiedId, setCopiedId] = useState<string | null>(null);

  useEffect(() => {
    if (initialScene3DId) {
      setLinkedScene3DId(initialScene3DId);
    }
  }, [initialScene3DId]);

  useEffect(() => {
    if (initialDreamId) {
      setSelectedDreamId(initialDreamId);
      const matching3d = scenes3d.find((s) => s.dreamId === initialDreamId);
      if (matching3d && !initialScene3DId) {
        setLinkedScene3DId(matching3d.id);
      }
      const existing = productions.find((p) => p.dreamId === initialDreamId);
      if (existing) {
        loadProduction(existing);
      } else {
        const d = dreams.find((x) => x.id === initialDreamId);
        if (d) {
          initManualFromDream(d);
        }
      }
    }
  }, [initialDreamId]);

  const selectedDream = useMemo(
    () => dreams.find((d) => d.id === selectedDreamId) ?? null,
    [dreams, selectedDreamId]
  );

  const linkedScene3D = useMemo(
    () => scenes3d.find((s) => s.id === linkedScene3DId) ?? null,
    [scenes3d, linkedScene3DId]
  );

  const linkedMemories = useMemo(() => {
    if (!selectedDream) return [];
    return memories.filter((m) => selectedDream.memoryIds.includes(m.id));
  }, [selectedDream, memories]);

  const totalRuntimeSeconds = useMemo(
    () => scenes.reduce((acc, s) => acc + s.durationSeconds, 0),
    [scenes]
  );

  const loadProduction = (prod: CinemaProduction) => {
    setActiveProductionId(prod.id);
    setSelectedDreamId(prod.dreamId);
    setLinkedScene3DId(prod.linkedScene3DId ?? '');
    setVisualReferenceFrames(prod.visualReferenceFrames ?? []);
    setTitle(prod.title);
    setVisualStyle(prod.visualStyle);
    setScreenplaySummary(prod.screenplaySummary);
    setContinuityBible(prod.continuityBible);
    setScenes(prod.scenes);
    setProvenance(prod.provenance);
    setError(null);
    setNotice(null);
  };

  const initManualFromDream = (dream: DreamRecord) => {
    const linked = memories.filter((m) => dream.memoryIds.includes(m.id));
    const charNotes = linked
      .filter((m) => m.category === 'personas' || m.category === 'entidades' || m.category === 'animales')
      .map((m) => `${m.name}: ${m.visualContinuityNotes || m.description || 'Mantener rasgos constantes'}`)
      .join(' | ');
    const archNotes = linked
      .filter((m) => m.category === 'casas' || m.category === 'ciudades' || m.category === 'naturaleza')
      .map((m) => `${m.name}: ${m.visualContinuityNotes || m.description || 'Escala coherente'}`)
      .join(' | ');

    setActiveProductionId(null);
    setTitle(`Producción: ${dream.title}`);
    setScreenplaySummary(dream.correctedNarrative || dream.originalNarrative);
    setContinuityBible({
      characterTraits: charNotes || 'Conservar fisonomía, postura y vestimenta entre planos.',
      architectureAndSpaces: archNotes || 'Mantener proporciones, materiales y orientación del escenario.',
      lightingAndPalette: 'Negro profundo, azul medianoche, violeta tenue y reflejos esmeralda.',
      spatialContinuity: 'Respetar eje de cámara de 180° y posiciones relativas entre escenas.',
    });
    const firstScene = createEmptyScene(1, defaultDuration);
    firstScene.storyboardFrame = `Plano de establecimiento basado en "${dream.title}".`;
    firstScene.visualReferences = linked.map((m) => m.name).join(', ');
    firstScene.externalPrompt = buildExternalPrompt(firstScene, {
      characterTraits: charNotes,
      architectureAndSpaces: archNotes,
      lightingAndPalette: 'Midnight blue, subtle violet haze, muted emerald highlights',
      spatialContinuity: 'Consistent spatial axis',
    });
    setScenes([firstScene]);
    setProvenance('confirmed_memory');
    setNotice('Estructura base preparada desde tu sueño. Puedes editar manualmente o expandir con Gemini.');
  };

  const buildExternalPrompt = (scene: CinemaScene, bible: ContinuityBible): string => {
    const parts = [
      `[${scene.durationSeconds}s cinematic shot]`,
      scene.storyboardFrame || scene.title,
      `Camera: ${scene.cameraMovement}.`,
      `Lighting: ${scene.lighting}.`,
      bible.characterTraits ? `Character continuity: ${bible.characterTraits}.` : '',
      bible.architectureAndSpaces ? `Architecture continuity: ${bible.architectureAndSpaces}.` : '',
      scene.characterDirection ? `Action: ${scene.characterDirection}.` : '',
      scene.gestures ? `Gestures: ${scene.gestures}.` : '',
      `Style: ${visualStyle}. No watermarks, coherent anatomy and spatial continuity.`,
    ];
    return parts.filter(Boolean).join(' ');
  };

  const handleGenerateWithGemini = () => {
    if (!selectedDream) {
      setError('Selecciona un sueño registrado para generar la producción audiovisual.');
      return;
    }
    onRequestAIConsent(async () => {
      setGenerating(true);
      setError(null);
      setNotice(null);
      try {
        const res = await localIntelligence.generateDirectorScript({
          dream: selectedDream,
          memories: linkedMemories,
          defaultDuration,
          visualStyle,
        });
        setTitle(`Producción: ${selectedDream.title}`);
        setScreenplaySummary(res.result.screenplaySummary || '');
        setContinuityBible(res.result.continuityBible);
        setScenes(
          (res.result.scenes ?? []).map((s, idx) => ({
            ...s,
            id: generateId('scn'),
            sceneNumber: s.sceneNumber || idx + 1,
            durationSeconds: DURATIONS.includes(s.durationSeconds)
              ? s.durationSeconds
              : defaultDuration,
          }))
        );
        setProvenance('ai_inference');
        setNotice('Guion, storyboard y prompts generados con continuidad visual. Guarda la producción si deseas conservarla.');
      } catch (err) {
        setError(err instanceof Error ? err.message : 'No se pudo generar el guion con Gemini.');
      } finally {
        setGenerating(false);
      }
    });
  };

  const updateScene = (id: string, patch: Partial<CinemaScene>) => {
    setScenes((prev) =>
      prev.map((s) => (s.id === id ? { ...s, ...patch } : s))
    );
  };

  const handleSave = async () => {
    if (!selectedDream) {
      setError('Selecciona un sueño asociado antes de guardar.');
      return;
    }
    const now = new Date().toISOString();
    const existing = productions.find((p) => p.id === activeProductionId);
    const record: CinemaProduction = {
      id: existing?.id ?? generateId('prd'),
      dreamId: selectedDream.id,
      linkedScene3DId: linkedScene3DId || undefined,
      visualReferenceFrames,
      title: title.trim() || `Producción: ${selectedDream.title}`,
      visualStyle,
      screenplaySummary,
      continuityBible,
      scenes,
      provenance,
      createdAt: existing?.createdAt ?? now,
      updatedAt: now,
    };
    await onSaveProduction(record);
    setActiveProductionId(record.id);
    setNotice('Producción guardada en tu archivo local.');
  };

  const handleApplyCameraBookmark = (label: string, framing: string, x: number, y: number, z: number) => {
    const camNote = `Cámara 3D «${label}» (${framing}) en [${x.toFixed(1)}, ${y.toFixed(1)}, ${z.toFixed(1)}]`;
    if (scenes.length === 0) {
      const first = createEmptyScene(1, defaultDuration);
      first.cameraMovement = camNote;
      setScenes([first]);
    } else {
      const target = scenes[scenes.length - 1];
      updateScene(target.id, { cameraMovement: camNote });
    }
    setNotice(`Encuadre 3D «${label}» aplicado a la escena actual.`);
  };

  const handleApplyPOI = (label: string, note: string) => {
    const poiLine = `Punto de interés 3D «${label}»: ${note || 'Referencia espacial del escenario.'}`;
    if (scenes.length === 0) {
      const first = createEmptyScene(1, defaultDuration);
      first.storyboardFrame = poiLine;
      setScenes([first]);
    } else {
      const target = scenes[scenes.length - 1];
      updateScene(target.id, {
        storyboardFrame: target.storyboardFrame
          ? `${target.storyboardFrame} · ${poiLine}`
          : poiLine,
      });
    }
    setNotice(`POI «${label}» añadido al storyboard.`);
  };

  const handleToggleAttachFrame = (frame: CapturedFrameRef) => {
    setVisualReferenceFrames((prev) => {
      const exists = prev.some((f) => f.id === frame.id);
      return exists ? prev.filter((f) => f.id !== frame.id) : [frame, ...prev];
    });
  };

  const handleDownloadFramePng = (frame: CapturedFrameRef) => {
    const a = document.createElement('a');
    a.href = frame.dataUrl;
    a.download = `oniria-frame-${frame.cameraName.toLowerCase().replace(/[^a-z0-9]+/g, '-').slice(0, 24)}.png`;
    a.click();
  };

  const handleCopyPrompt = async (scene: CinemaScene) => {
    const text = scene.externalPrompt.trim() || buildExternalPrompt(scene, continuityBible);
    try {
      await navigator.clipboard.writeText(text);
      setCopiedId(scene.id);
      window.setTimeout(() => setCopiedId(null), 1800);
    } catch {
      setError('No se pudo copiar al portapapeles en este navegador.');
    }
  };

  const handleExportProduction = () => {
    const payload = {
      title,
      visualStyle,
      linkedScene3D: linkedScene3D
        ? {
            id: linkedScene3D.id,
            name: linkedScene3D.name,
            biome: linkedScene3D.biome,
            lightingPreset: linkedScene3D.lightingPreset,
            weather: linkedScene3D.weather,
            cameraBookmarks: linkedScene3D.cameraBookmarks ?? [],
            pointsOfInterest: linkedScene3D.pointsOfInterest ?? [],
          }
        : null,
      visualReferenceFrames,
      totalRuntimeSeconds,
      screenplaySummary,
      continuityBible,
      scenes,
      exportedAt: new Date().toISOString(),
    };
    const blob = new Blob([JSON.stringify(payload, null, 2)], { type: 'application/json' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `oniria-director-${(title || 'produccion').toLowerCase().replace(/[^a-z0-9]+/g, '-').slice(0, 28)}.json`;
    a.click();
    URL.revokeObjectURL(url);
  };

  return (
    <div className="space-y-6 pb-8">
      <div className="flex flex-col gap-4 border-b border-slate-800/80 pb-5 sm:flex-row sm:items-end sm:justify-between">
        <div>
          <h1 className="font-editorial text-4xl font-semibold text-white">
            Director Cinematográfico
          </h1>
          <p className="mt-1 text-sm text-slate-400">
            Convierte cualquier sueño en guion, storyboard, biblia de continuidad visual y prompts
            por escena de 5, 8, 10 o 15 segundos.
          </p>
        </div>
        <div className="flex flex-wrap items-center gap-2">
          {scenes.length > 0 && (
            <button
              type="button"
              onClick={handleExportProduction}
              className="inline-flex min-h-[44px] items-center gap-2 rounded-xl border border-slate-700 bg-[#0b1020] px-4 text-xs font-medium text-slate-200 hover:border-slate-500"
            >
              <Download className="h-4 w-4" aria-hidden="true" />
              Exportar guion JSON
            </button>
          )}
          <button
            type="button"
            disabled={!selectedDream || scenes.length === 0}
            onClick={handleSave}
            className="inline-flex min-h-[44px] items-center gap-2 rounded-xl bg-violet-600 px-5 text-xs font-semibold text-white hover:bg-violet-500 disabled:opacity-40"
          >
            <Save className="h-4 w-4" aria-hidden="true" />
            Guardar producción
          </button>
        </div>
      </div>

      {dreams.length === 0 ? (
        <div className="rounded-2xl border border-slate-800/80 bg-[#0b1020]/85 p-10 text-center space-y-2">
          <Film className="mx-auto h-7 w-7 text-violet-300" aria-hidden="true" />
          <h2 className="font-editorial text-2xl text-white">Registra primero un sueño</h2>
          <p className="mx-auto max-w-md text-sm text-slate-400">
            El Director Cinematográfico trabaja directamente a partir de los sueños y fotografías
            guardadas en tu archivo personal.
          </p>
        </div>
      ) : (
        <div className="grid gap-6 lg:grid-cols-12">
          {/* Left Column: Setup & Saved Productions */}
          <aside className="space-y-5 lg:col-span-4">
            <div className="rounded-2xl border border-slate-800/80 bg-[#0b1020]/90 p-5 space-y-4">
              <h2 className="font-editorial text-2xl font-semibold text-white">
                Configuración de rodaje
              </h2>

              <div>
                <label htmlFor="dir-dream" className="block text-xs font-medium text-slate-300">
                  Sueño origen
                </label>
                <select
                  id="dir-dream"
                  value={selectedDreamId}
                  onChange={(e) => setSelectedDreamId(e.target.value)}
                  className="mt-1.5 min-h-[44px] w-full rounded-xl border border-slate-700 bg-[#06070d] px-3 text-sm text-white"
                >
                  {dreams.map((d) => (
                    <option key={d.id} value={d.id}>
                      {d.date} — {d.title}
                    </option>
                  ))}
                </select>
              </div>

              <div>
                <span className="block text-xs font-medium text-slate-300">
                  Duración base por escena
                </span>
                <div className="mt-1.5 grid grid-cols-4 gap-2">
                  {DURATIONS.map((sec) => (
                    <button
                      key={sec}
                      type="button"
                      onClick={() => setDefaultDuration(sec)}
                      className={`min-h-[40px] rounded-lg border font-mono text-xs tabular-nums transition-colors ${
                        defaultDuration === sec
                          ? 'border-emerald-400 bg-emerald-500/20 text-emerald-200'
                          : 'border-slate-800 bg-[#06070d] text-slate-400 hover:text-white'
                      }`}
                    >
                      {sec}s
                    </button>
                  ))}
                </div>
              </div>

              <div>
                <label htmlFor="dir-style" className="block text-xs font-medium text-slate-300">
                  Dirección artística
                </label>
                <input
                  id="dir-style"
                  type="text"
                  value={visualStyle}
                  onChange={(e) => setVisualStyle(e.target.value)}
                  className="mt-1.5 min-h-[44px] w-full rounded-xl border border-slate-700 bg-[#06070d] px-3 text-xs text-white"
                />
              </div>

              <div>
                <label htmlFor="dir-scene3d" className="block text-xs font-medium text-slate-300">
                  Escenario 3D vinculado (Dream Walker)
                </label>
                <select
                  id="dir-scene3d"
                  value={linkedScene3DId}
                  onChange={(e) => setLinkedScene3DId(e.target.value)}
                  className="mt-1.5 min-h-[44px] w-full rounded-xl border border-slate-700 bg-[#06070d] px-3 text-xs text-white"
                >
                  <option value="">Sin escenario 3D vinculado</option>
                  {scenes3d.map((s) => (
                    <option key={s.id} value={s.id}>
                      {s.name} ({s.objects.length} elem. · {(s.capturedFrames ?? []).length} fotos)
                    </option>
                  ))}
                </select>
                {linkedScene3D && onOpenExplorer3D && (
                  <button
                    type="button"
                    onClick={() => onOpenExplorer3D(linkedScene3D.id)}
                    className="mt-2 inline-flex min-h-[38px] w-full items-center justify-center gap-1.5 rounded-lg border border-emerald-500/40 bg-emerald-600/15 px-3 text-xs font-medium text-emerald-200 hover:bg-emerald-600/25"
                  >
                    <Box className="h-3.5 w-3.5" aria-hidden="true" />
                    Abrir escenario en Explorador 3D
                  </button>
                )}
              </div>

              <div className="flex flex-col gap-2.5 pt-1">
                <button
                  type="button"
                  onClick={handleGenerateWithGemini}
                  disabled={generating || !selectedDream}
                  className="inline-flex min-h-[46px] w-full items-center justify-center gap-2 rounded-xl bg-violet-600 px-4 text-xs font-semibold text-white hover:bg-violet-500 disabled:opacity-50"
                >
                  <Sparkles className="h-4 w-4" aria-hidden="true" />
                  {generating ? 'Dirigiendo escenas con Gemini…' : 'Generar producción con Gemini'}
                </button>
                <button
                  type="button"
                  disabled={!selectedDream}
                  onClick={() => selectedDream && initManualFromDream(selectedDream)}
                  className="min-h-[44px] w-full rounded-xl border border-slate-700 bg-[#06070d] px-4 text-xs font-medium text-slate-200 hover:border-emerald-400/50"
                >
                  Preparar guion manual (sin IA)
                </button>
              </div>
            </div>

            {/* 3D Bridge: Saved Cameras, POIs & Captured Frames */}
            {linkedScene3D && (
              <div className="rounded-2xl border border-violet-500/30 bg-[#0b1020]/90 p-5 space-y-4">
                <div className="flex items-center justify-between gap-2">
                  <h3 className="text-xs font-semibold text-violet-200">
                    Escenario 3D: {linkedScene3D.name}
                  </h3>
                  <span className="font-mono text-[10px] text-slate-400">
                    {(linkedScene3D.cameraBookmarks ?? []).length} cám ·{' '}
                    {(linkedScene3D.capturedFrames ?? []).length} frames
                  </span>
                </div>

                {/* Camera Bookmarks */}
                {(linkedScene3D.cameraBookmarks ?? []).length > 0 && (
                  <div className="space-y-1.5">
                    <p className="flex items-center gap-1.5 text-[11px] font-medium text-emerald-300">
                      <Camera className="h-3.5 w-3.5" aria-hidden="true" />
                      Cámaras guardadas
                    </p>
                    {(linkedScene3D.cameraBookmarks ?? []).map((bm) => (
                      <div
                        key={bm.id}
                        className="flex items-center justify-between gap-2 rounded-lg border border-slate-800 bg-[#06070d]/80 px-2.5 py-2 text-[11px]"
                      >
                        <span className="truncate text-slate-200">
                          {bm.name}{' '}
                          <span className="font-mono text-slate-500">({bm.framingPreset})</span>
                        </span>
                        <button
                          type="button"
                          onClick={() =>
                            handleApplyCameraBookmark(bm.name, bm.framingPreset, bm.x, bm.y, bm.z)
                          }
                          className="shrink-0 rounded-md border border-violet-500/40 px-2 py-1 text-[10px] text-violet-200 hover:bg-violet-600/20"
                        >
                          Usar
                        </button>
                      </div>
                    ))}
                  </div>
                )}

                {/* Points of Interest */}
                {(linkedScene3D.pointsOfInterest ?? []).length > 0 && (
                  <div className="space-y-1.5">
                    <p className="flex items-center gap-1.5 text-[11px] font-medium text-violet-300">
                      <MapPin className="h-3.5 w-3.5" aria-hidden="true" />
                      Puntos de interés (POI)
                    </p>
                    {(linkedScene3D.pointsOfInterest ?? []).map((poi) => (
                      <div
                        key={poi.id}
                        className="flex items-center justify-between gap-2 rounded-lg border border-slate-800 bg-[#06070d]/80 px-2.5 py-2 text-[11px]"
                      >
                        <span className="truncate text-slate-200">{poi.name}</span>
                        <button
                          type="button"
                          onClick={() => handleApplyPOI(poi.name, poi.note)}
                          className="shrink-0 rounded-md border border-emerald-500/40 px-2 py-1 text-[10px] text-emerald-200 hover:bg-emerald-600/20"
                        >
                          Al storyboard
                        </button>
                      </div>
                    ))}
                  </div>
                )}

                {/* Captured 3D Frames */}
                {(linkedScene3D.capturedFrames ?? []).length > 0 ? (
                  <div className="space-y-2">
                    <p className="text-[11px] font-medium text-slate-300">
                      Fotogramas capturados en 3D
                    </p>
                    <div className="grid grid-cols-2 gap-2">
                      {(linkedScene3D.capturedFrames ?? []).map((frame) => {
                        const attached = visualReferenceFrames.some((f) => f.id === frame.id);
                        return (
                          <div
                            key={frame.id}
                            className={`overflow-hidden rounded-lg border ${
                              attached
                                ? 'border-emerald-400/70 bg-emerald-950/20'
                                : 'border-slate-800 bg-[#06070d]'
                            }`}
                          >
                            <img
                              src={frame.dataUrl}
                              alt={frame.cameraName}
                              className="h-20 w-full object-cover"
                            />
                            <div className="flex items-center justify-between gap-1 p-1.5">
                              <button
                                type="button"
                                onClick={() => handleToggleAttachFrame(frame)}
                                className="truncate text-[10px] font-medium text-emerald-200 hover:underline"
                              >
                                {attached ? 'Vinculado ✓' : '+ Vincular'}
                              </button>
                              <button
                                type="button"
                                onClick={() => handleDownloadFramePng(frame)}
                                aria-label={`Descargar fotograma ${frame.cameraName}`}
                                className="text-slate-400 hover:text-white"
                              >
                                <Download className="h-3 w-3" />
                              </button>
                            </div>
                          </div>
                        );
                      })}
                    </div>
                  </div>
                ) : (
                  <p className="text-[11px] text-slate-400">
                    Captura fotogramas o guarda cámaras desde la pestaña «Cámara cine» del Explorador
                    3D para integrarlos aquí.
                  </p>
                )}
              </div>
            )}

            {/* Linked Visual References from Memory Library */}
            {linkedMemories.length > 0 && (
              <div className="rounded-2xl border border-slate-800/80 bg-[#0b1020]/90 p-5 space-y-3">
                <h3 className="text-xs font-semibold text-emerald-300">
                  Referencias de continuidad vinculadas ({linkedMemories.length})
                </h3>
                <div className="space-y-2.5">
                  {linkedMemories.map((m) => (
                    <div key={m.id} className="flex items-start gap-3 border-b border-slate-800/70 pb-2.5 last:border-0">
                      {m.referenceImages[0] && (
                        <img
                          src={m.referenceImages[0].dataUrl}
                          alt={m.name}
                          className="h-12 w-12 shrink-0 rounded-lg border border-slate-700 object-cover"
                        />
                      )}
                      <div className="min-w-0">
                        <p className="text-xs font-semibold text-slate-100">{m.name}</p>
                        <p className="text-[11px] text-slate-400">
                          {m.visualContinuityNotes || m.description || 'Sin notas visuales aún.'}
                        </p>
                      </div>
                    </div>
                  ))}
                </div>
              </div>
            )}

            {/* Saved Productions */}
            {productions.length > 0 && (
              <div className="rounded-2xl border border-slate-800/80 bg-[#0b1020]/90 p-5 space-y-3">
                <h3 className="text-xs font-semibold text-slate-300">
                  Producciones guardadas ({productions.length})
                </h3>
                <div className="space-y-2">
                  {productions.map((p) => (
                    <div
                      key={p.id}
                      className={`flex items-center justify-between gap-2 rounded-xl border px-3 py-2.5 ${
                        activeProductionId === p.id
                          ? 'border-violet-500/60 bg-[#111830]'
                          : 'border-slate-800 bg-[#06070d]/70'
                      }`}
                    >
                      <button
                        type="button"
                        onClick={() => loadProduction(p)}
                        className="min-w-0 flex-1 text-left"
                      >
                        <p className="truncate text-xs font-semibold text-slate-100">{p.title}</p>
                        <p className="font-mono text-[11px] text-slate-500 tabular-nums">
                          {p.scenes.length} escenas ·{' '}
                          {p.scenes.reduce((a, b) => a + b.durationSeconds, 0)}s
                        </p>
                      </button>
                      <button
                        type="button"
                        aria-label={`Eliminar producción ${p.title}`}
                        onClick={() => onDeleteProduction(p.id)}
                        className="p-2 text-slate-500 hover:text-rose-300"
                      >
                        <Trash2 className="h-3.5 w-3.5" />
                      </button>
                    </div>
                  ))}
                </div>
              </div>
            )}
          </aside>

          {/* Right Column: Continuity Bible & Scene Storyboard */}
          <section className="space-y-6 lg:col-span-8">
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

            {scenes.length === 0 ? (
              <div className="rounded-2xl border border-slate-800/80 bg-[#0b1020]/70 p-10 text-center space-y-3">
                <h2 className="font-editorial text-2xl text-white">
                  Elige un sueño y genera o inicia su guion
                </h2>
                <p className="mx-auto max-w-md text-sm text-slate-400">
                  Podrás ajustar la duración de cada plano (5, 8, 10 o 15 segundos), editar
                  diálogos, cámara, iluminación, música y copiar prompts optimizados.
                </p>
              </div>
            ) : (
              <>
                {/* Production Header + Continuity Bible */}
                <div className="rounded-2xl border border-slate-800/80 bg-[#0b1020]/90 p-6 space-y-4">
                  <div className="flex flex-wrap items-center justify-between gap-3">
                    <input
                      type="text"
                      value={title}
                      onChange={(e) => setTitle(e.target.value)}
                      aria-label="Título de la producción"
                      className="min-w-[220px] flex-1 bg-transparent font-editorial text-3xl font-semibold text-white focus:outline-none"
                    />
                    <div className="flex items-center gap-3">
                      <ProvenanceLabel type={provenance} compact />
                      <span className="font-mono text-xs text-emerald-300 tabular-nums">
                        Total {totalRuntimeSeconds}s
                      </span>
                    </div>
                  </div>

                  <div>
                    <label htmlFor="dir-screenplay" className="block text-xs font-medium text-slate-400">
                      Guion cinematográfico resumido
                    </label>
                    <textarea
                      id="dir-screenplay"
                      rows={3}
                      value={screenplaySummary}
                      onChange={(e) => setScreenplaySummary(e.target.value)}
                      className="mt-1.5 w-full rounded-xl border border-slate-800 bg-[#06070d] p-3 text-xs leading-relaxed text-slate-200"
                    />
                  </div>

                  <div className="border-t border-slate-800/80 pt-4">
                    <h3 className="text-xs font-semibold text-violet-300">
                      Sistema de continuidad visual entre escenas
                    </h3>
                    <div className="mt-3 grid gap-3 sm:grid-cols-2">
                      <div>
                        <label className="block text-[11px] text-slate-400">
                          Personajes y vestimenta
                        </label>
                        <textarea
                          rows={2}
                          value={continuityBible.characterTraits}
                          onChange={(e) =>
                            setContinuityBible((b) => ({ ...b, characterTraits: e.target.value }))
                          }
                          className="mt-1 w-full rounded-lg border border-slate-800 bg-[#06070d] p-2.5 text-xs text-slate-200"
                        />
                      </div>
                      <div>
                        <label className="block text-[11px] text-slate-400">
                          Arquitectura y espacios
                        </label>
                        <textarea
                          rows={2}
                          value={continuityBible.architectureAndSpaces}
                          onChange={(e) =>
                            setContinuityBible((b) => ({
                              ...b,
                              architectureAndSpaces: e.target.value,
                            }))
                          }
                          className="mt-1 w-full rounded-lg border border-slate-800 bg-[#06070d] p-2.5 text-xs text-slate-200"
                        />
                      </div>
                      <div>
                        <label className="block text-[11px] text-slate-400">
                          Iluminación y paleta
                        </label>
                        <textarea
                          rows={2}
                          value={continuityBible.lightingAndPalette}
                          onChange={(e) =>
                            setContinuityBible((b) => ({ ...b, lightingAndPalette: e.target.value }))
                          }
                          className="mt-1 w-full rounded-lg border border-slate-800 bg-[#06070d] p-2.5 text-xs text-slate-200"
                        />
                      </div>
                      <div>
                        <label className="block text-[11px] text-slate-400">
                          Posiciones y eje espacial
                        </label>
                        <textarea
                          rows={2}
                          value={continuityBible.spatialContinuity}
                          onChange={(e) =>
                            setContinuityBible((b) => ({ ...b, spatialContinuity: e.target.value }))
                          }
                          className="mt-1 w-full rounded-lg border border-slate-800 bg-[#06070d] p-2.5 text-xs text-slate-200"
                        />
                      </div>
                    </div>
                  </div>
                </div>

                {/* Scene Cards */}
                <div className="space-y-4">
                  <div className="flex items-center justify-between">
                    <h3 className="font-editorial text-2xl font-semibold text-white">
                      Desglose por escenas y storyboard
                    </h3>
                    <button
                      type="button"
                      onClick={() =>
                        setScenes((prev) => [
                          ...prev,
                          createEmptyScene(prev.length + 1, defaultDuration),
                        ])
                      }
                      className="inline-flex min-h-[40px] items-center gap-1.5 rounded-xl border border-slate-700 px-3 text-xs font-medium text-slate-200 hover:border-violet-400"
                    >
                      <Plus className="h-3.5 w-3.5" aria-hidden="true" />
                      Añadir escena
                    </button>
                  </div>

                  {scenes.map((scene, index) => (
                    <article
                      key={scene.id}
                      className="rounded-2xl border border-slate-800/80 bg-[#0b1020]/90 p-5 space-y-4"
                    >
                      <div className="flex flex-wrap items-center justify-between gap-3 border-b border-slate-800/80 pb-3">
                        <div className="flex items-center gap-3">
                          <span className="font-mono text-xs text-violet-300 tabular-nums">
                            0{index + 1}.
                          </span>
                          <input
                            type="text"
                            value={scene.title}
                            onChange={(e) => updateScene(scene.id, { title: e.target.value })}
                            aria-label={`Título escena ${index + 1}`}
                            className="bg-transparent text-base font-semibold text-white focus:outline-none"
                          />
                        </div>

                        <div className="flex items-center gap-2">
                          <div className="flex items-center gap-1" role="group" aria-label={`Duración escena ${index + 1}`}>
                            {DURATIONS.map((sec) => (
                              <button
                                key={sec}
                                type="button"
                                onClick={() => updateScene(scene.id, { durationSeconds: sec })}
                                className={`min-h-[34px] rounded-md px-2 font-mono text-xs tabular-nums ${
                                  scene.durationSeconds === sec
                                    ? 'bg-emerald-500/25 text-emerald-200 border border-emerald-400/50'
                                    : 'bg-[#06070d] text-slate-400 hover:text-white'
                                }`}
                              >
                                {sec}s
                              </button>
                            ))}
                          </div>
                          {scenes.length > 1 && (
                            <button
                              type="button"
                              aria-label={`Eliminar escena ${index + 1}`}
                              onClick={() =>
                                setScenes((prev) => prev.filter((item) => item.id !== scene.id))
                              }
                              className="p-2 text-slate-500 hover:text-rose-300"
                            >
                              <Trash2 className="h-4 w-4" />
                            </button>
                          )}
                        </div>
                      </div>

                      <div className="grid gap-3 sm:grid-cols-2">
                        <div>
                          <label className="block text-[11px] text-slate-400">
                            Storyboard / Encuadre visual
                          </label>
                          <textarea
                            rows={2}
                            value={scene.storyboardFrame}
                            onChange={(e) =>
                              updateScene(scene.id, { storyboardFrame: e.target.value })
                            }
                            className="mt-1 w-full rounded-lg border border-slate-800 bg-[#06070d] p-2.5 text-xs text-slate-200"
                          />
                        </div>
                        <div>
                          <label className="block text-[11px] text-slate-400">
                            Dirección de personajes y gesticulaciones
                          </label>
                          <textarea
                            rows={2}
                            value={`${scene.characterDirection}${scene.gestures ? ` · Gestos: ${scene.gestures}` : ''}`}
                            onChange={(e) =>
                              updateScene(scene.id, {
                                characterDirection: e.target.value,
                                gestures: '',
                              })
                            }
                            className="mt-1 w-full rounded-lg border border-slate-800 bg-[#06070d] p-2.5 text-xs text-slate-200"
                          />
                        </div>
                        <div>
                          <label className="block text-[11px] text-slate-400">
                            Movimiento de cámara e iluminación
                          </label>
                          <input
                            type="text"
                            value={`${scene.cameraMovement} | ${scene.lighting}`}
                            onChange={(e) => {
                              const [cam, light] = e.target.value.split('|');
                              updateScene(scene.id, {
                                cameraMovement: cam?.trim() ?? '',
                                lighting: light?.trim() ?? scene.lighting,
                              });
                            }}
                            className="mt-1 min-h-[38px] w-full rounded-lg border border-slate-800 bg-[#06070d] px-2.5 text-xs text-slate-200"
                          />
                        </div>
                        <div>
                          <label className="block text-[11px] text-slate-400">
                            Diálogo / Música y efectos sonoros
                          </label>
                          <input
                            type="text"
                            value={`${scene.dialogue || '(Silencio)'} · Música: ${scene.musicCue} · SFX: ${scene.sfxCue}`}
                            onChange={(e) => updateScene(scene.id, { dialogue: e.target.value })}
                            className="mt-1 min-h-[38px] w-full rounded-lg border border-slate-800 bg-[#06070d] px-2.5 text-xs text-slate-200"
                          />
                        </div>
                      </div>

                      <p className="text-[11px] text-emerald-300/90">
                        Continuidad: {scene.continuityNote}
                      </p>

                      {/* External Generation Prompt */}
                      <div className="rounded-xl border border-slate-800 bg-[#06070d] p-3 space-y-2">
                        <div className="flex items-center justify-between gap-2">
                          <span className="text-[11px] font-medium text-violet-300">
                            Prompt optimizado para generación audiovisual externa
                          </span>
                          <div className="flex items-center gap-2">
                            <button
                              type="button"
                              onClick={() =>
                                updateScene(scene.id, {
                                  externalPrompt: buildExternalPrompt(scene, continuityBible),
                                })
                              }
                              className="text-[11px] text-slate-400 hover:text-white"
                            >
                              Sincronizar
                            </button>
                            <button
                              type="button"
                              onClick={() => handleCopyPrompt(scene)}
                              className="inline-flex items-center gap-1 rounded-md border border-slate-700 px-2.5 py-1 text-[11px] text-slate-200 hover:border-violet-400"
                            >
                              {copiedId === scene.id ? (
                                <>
                                  <Check className="h-3 w-3 text-emerald-300" />
                                  Copiado
                                </>
                              ) : (
                                <>
                                  <Copy className="h-3 w-3" />
                                  Copiar
                                </>
                              )}
                            </button>
                          </div>
                        </div>
                        <textarea
                          rows={2}
                          value={scene.externalPrompt}
                          onChange={(e) =>
                            updateScene(scene.id, { externalPrompt: e.target.value })
                          }
                          className="w-full bg-transparent font-mono text-[11px] leading-relaxed text-slate-300 focus:outline-none"
                        />
                      </div>
                    </article>
                  ))}
                </div>
              </>
            )}
          </section>
        </div>
      )}
    </div>
  );
};
