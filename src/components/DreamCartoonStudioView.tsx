import React, { useEffect, useMemo, useRef, useState } from 'react';
import {
  AlertTriangle,
  Clapperboard,
  Eye,
  Layers,
  Maximize2,
  Minimize2,
  Pause,
  Play,
  Plus,
  RotateCcw,
  Sparkles,
  Trash2,
  Users,
  Volume2,
  VolumeX,
} from 'lucide-react';
import type {
  DreamRecord,
  ExplorerSceneState,
  GraphicsQuality,
  MemoryItem,
} from '../types/oniria';
import type {
  CartoonAnimationId,
  CartoonAspectRatio,
  CartoonCharacterProfile,
  CartoonExpressionId,
  CartoonLightingMood,
  CartoonPerspective,
  CartoonPhonemeMark,
  CartoonProduction,
  CartoonSceneId,
  CartoonViseme,
} from '../engine2d/types';
import {
  createArtisticDemoProduction,
  createDefaultCartoonCharacter,
  createSignatureCharacters,
} from '../engine2d/demoProduction';
import { DreamCartoonRenderer } from '../engine2d/renderer2d';
import { CARTOON_SCENE_SPECS } from '../engine2d/sceneRenderer';
import {
  adaptLivingDreamToCartoon,
  evaluateCartoonAtTime,
} from '../engine2d/timelineEngine';
import { CartoonVoiceController, retimeEventsForAudio } from '../engine2d/voiceAdapter';
import { importPreparedJson, localIntelligence } from '../services/localIntelligence';
import { useImmersiveFullscreen } from '../hooks/useImmersiveFullscreen';
import { CartoonCharacterEditor } from './CartoonCharacterEditor';

interface DreamCartoonStudioViewProps {
  dreams: DreamRecord[];
  memories: MemoryItem[];
  scenes3d: ExplorerSceneState[];
  cartoonCharacters: CartoonCharacterProfile[];
  cartoonProductions: CartoonProduction[];
  initialDreamId?: string | null;
  graphicsQuality: GraphicsQuality;
  reducedEffects: boolean;
  onChangeGraphicsQuality: (q: GraphicsQuality) => void;
  onSaveCartoonCharacter: (char: CartoonCharacterProfile) => Promise<void>;
  onDeleteCartoonCharacter: (id: string) => Promise<void>;
  onSaveCartoonProduction: (prod: CartoonProduction) => Promise<void>;
  onDeleteCartoonProduction: (id: string) => Promise<void>;
  onRequestAIConsent: (action: () => Promise<void>) => void;
  onFullscreenChange?: (active: boolean) => void;
}

const SCENE_LIST = Object.values(CARTOON_SCENE_SPECS);

const LIGHTING_OPTIONS: Array<{ id: CartoonLightingMood; label: string }> = [
  { id: 'calido_restaurante', label: 'Cálido restaurante' },
  { id: 'noche_onirica', label: 'Noche onírica' },
  { id: 'amanecer_suave', label: 'Amanecer suave' },
  { id: 'atardecer_dorado', label: 'Atardecer dorado' },
  { id: 'luz_dia', label: 'Luz de día' },
  { id: 'penumbra_azul', label: 'Penumbra azul' },
];

const INSPECT_PERSPECTIVES: Array<{ id: CartoonPerspective; label: string }> = [
  { id: 'frontal', label: 'Frontal' },
  { id: 'tres_cuartos', label: '3/4' },
  { id: 'lateral', label: 'Lateral' },
  { id: 'trasera', label: 'Trasera' },
];

const INSPECT_ANIMATIONS: Array<{ id: CartoonAnimationId; label: string }> = [
  { id: 'reposo', label: 'Reposo' },
  { id: 'caminar', label: 'Caminar' },
  { id: 'sentarse', label: 'Sentarse' },
  { id: 'levantarse', label: 'Levantarse' },
  { id: 'conversar', label: 'Conversar' },
  { id: 'senalar', label: 'Señalar' },
  { id: 'cruzar_brazos', label: 'Cruzar brazos' },
  { id: 'sujetar_objeto', label: 'Sujetar' },
  { id: 'entregar_objeto', label: 'Entregar' },
  { id: 'girar', label: 'Girar' },
  { id: 'respiracion', label: 'Respiración' },
  { id: 'parpadeo', label: 'Parpadeo' },
];

const INSPECT_EXPRESSIONS: Array<{ id: CartoonExpressionId; label: string }> = [
  { id: 'neutral', label: 'Neutral' },
  { id: 'feliz', label: 'Feliz' },
  { id: 'risa', label: 'Risa' },
  { id: 'sorprendido', label: 'Sorprendido' },
  { id: 'triste', label: 'Triste' },
  { id: 'enojado', label: 'Enojado' },
  { id: 'asustado', label: 'Asustado' },
  { id: 'confundido', label: 'Confundido' },
  { id: 'preocupado', label: 'Preocupado' },
  { id: 'cansado', label: 'Cansado' },
];

type StudioMode = 'production' | 'inspection';
type DrawerTab = 'producciones' | 'personajes' | 'escenario';

const InspectionMiniCard: React.FC<{
  profile: CartoonCharacterProfile;
  perspective: CartoonPerspective;
  animation: CartoonAnimationId;
  expression: CartoonExpressionId;
  viseme: CartoonViseme;
  lightingMood: CartoonLightingMood;
  animate: boolean;
  selected?: boolean;
  onSelect: () => void;
}> = ({
  profile,
  perspective,
  animation,
  expression,
  viseme,
  lightingMood,
  animate,
  selected,
  onSelect,
}) => {
  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const rendererRef = useRef<DreamCartoonRenderer | null>(null);
  const stateRef = useRef({ profile, perspective, animation, expression, viseme, lightingMood, animate });
  stateRef.current = { profile, perspective, animation, expression, viseme, lightingMood, animate };

  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    const renderer = new DreamCartoonRenderer(canvas, { quality: 'medium', reducedEffects: false });
    rendererRef.current = renderer;
    return () => {
      renderer.dispose();
      rendererRef.current = null;
    };
  }, []);

  useEffect(() => {
    const renderer = rendererRef.current;
    if (!renderer) return;

    const drawAt = (sec: number) => {
      const s = stateRef.current;
      renderer.renderCharacterPreview({
        profile: s.profile,
        perspective: s.perspective,
        facing: 1,
        animation: s.animation,
        expression: s.expression,
        viseme: s.viseme,
        lightingMood: s.lightingMood,
        time: sec,
        animationProgress: s.animation === 'sentarse' ? 1 : 0.45,
        showGuideGrid: true,
      });
    };

    if (!animate) {
      drawAt(0.7);
      return;
    }

    let raf = 0;
    const t0 = performance.now();
    let lastDraw = 0;
    const tick = (now: number) => {
      if (!document.hidden && now - lastDraw >= 55) {
        lastDraw = now;
        drawAt((now - t0) / 1000);
      }
      raf = window.requestAnimationFrame(tick);
    };
    raf = window.requestAnimationFrame(tick);
    return () => {
      window.cancelAnimationFrame(raf);
    };
  }, [profile, perspective, animation, expression, viseme, lightingMood, animate]);

  return (
    <button
      type="button"
      onClick={onSelect}
      className={`overflow-hidden rounded-xl border text-left transition-colors ${
        selected
          ? 'border-violet-400 bg-violet-950/25'
          : 'border-slate-800 bg-[#080b18] hover:border-slate-600'
      }`}
    >
      <canvas ref={canvasRef} className="block h-[240px] w-full sm:h-[270px]" />
      <div className="border-t border-slate-800/80 px-3 py-2">
        <p className="truncate text-xs font-semibold text-white">{profile.name}</p>
        <p className="truncate text-[11px] text-slate-400">
          {profile.role || `${profile.ageGroup} · ${profile.hairStyle}`}
        </p>
      </div>
    </button>
  );
};

export const DreamCartoonStudioView: React.FC<DreamCartoonStudioViewProps> = ({
  dreams,
  memories,
  scenes3d,
  cartoonCharacters,
  cartoonProductions,
  initialDreamId,
  graphicsQuality,
  reducedEffects,
  onChangeGraphicsQuality,
  onSaveCartoonCharacter,
  onDeleteCartoonCharacter,
  onSaveCartoonProduction,
  onDeleteCartoonProduction,
  onRequestAIConsent,
  onFullscreenChange,
}) => {
  const stageWrapperRef = useRef<HTMLDivElement | null>(null);
  const stageCanvasRef = useRef<HTMLCanvasElement | null>(null);
  const rendererRef = useRef<DreamCartoonRenderer | null>(null);
  const voiceRef = useRef<CartoonVoiceController | null>(null);

  const signatureCharacters = useMemo(() => createSignatureCharacters(), []);
  const demoProduction = useMemo(() => createArtisticDemoProduction(), []);

  // Merge signature benchmark cast + saved standalone 2D characters + Biblioteca personas with 2D profiles
  const allCharacters = useMemo(() => {
    const map = new Map<string, CartoonCharacterProfile>();
    for (const c of signatureCharacters) map.set(c.id, c);
    for (const c of cartoonCharacters) map.set(c.id, c);
    for (const m of memories) {
      if (m.cartoonCharacter) {
        map.set(m.cartoonCharacter.id, {
          ...m.cartoonCharacter,
          name: m.cartoonCharacter.name || m.name,
          linkedMemoryId: m.id,
        });
      }
    }
    return Array.from(map.values());
  }, [signatureCharacters, cartoonCharacters, memories]);

  const [studioMode, setStudioMode] = useState<StudioMode>('production');
  const [drawerTab, setDrawerTab] = useState<DrawerTab>('producciones');
  const [activeProduction, setActiveProduction] = useState<CartoonProduction>(demoProduction);
  const [aspectRatio, setAspectRatio] = useState<CartoonAspectRatio>('16:9');
  const [currentTime, setCurrentTime] = useState<number>(0);
  const [isPlaying, setIsPlaying] = useState<boolean>(true);
  const [playbackSpeed, setPlaybackSpeed] = useState<number>(1);
  const [voicePreviewEnabled, setVoicePreviewEnabled] = useState<boolean>(false);

  // Dream to Cartoon AI direction state
  const [selectedDreamId, setSelectedDreamId] = useState<string>(
    initialDreamId || dreams[0]?.id || ''
  );
  const [directingLoading, setDirectingLoading] = useState<boolean>(false);
  const [synthesizingVoices, setSynthesizingVoices] = useState<boolean>(false);
  const [voiceSynthProgress, setVoiceSynthProgress] = useState<string | null>(null);
  const [studioNotice, setStudioNotice] = useState<string | null>(null);
  const [studioError, setStudioError] = useState<string | null>(null);

  // Character Editor modal/inline state
  const [editingCharacter, setEditingCharacter] = useState<CartoonCharacterProfile | null>(null);

  // Inspection & Comparison mode state
  const [inspectPerspective, setInspectPerspective] = useState<CartoonPerspective>('tres_cuartos');
  const [inspectAnimation, setInspectAnimation] = useState<CartoonAnimationId>('reposo');
  const [inspectExpression, setInspectExpression] = useState<CartoonExpressionId>('neutral');
  const [inspectViseme, setInspectViseme] = useState<CartoonViseme>('rest');
  const [inspectLighting, setInspectLighting] = useState<CartoonLightingMood>('calido_restaurante');
  const [inspectAnimate, setInspectAnimate] = useState<boolean>(false);
  const [focusedInspectId, setFocusedInspectId] = useState<string>(signatureCharacters[0].id);

  const { isFullscreen, toggleFullscreen, exitFullscreen } = useImmersiveFullscreen(
    stageWrapperRef,
    onFullscreenChange
  );

  // Keep refs synchronized for zero-stutter requestAnimationFrame playback
  const prodRef = useRef(activeProduction);
  prodRef.current = activeProduction;
  const aspectRef = useRef(aspectRatio);
  aspectRef.current = aspectRatio;
  const playingRef = useRef(isPlaying);
  playingRef.current = isPlaying;
  const speedRef = useRef(playbackSpeed);
  speedRef.current = playbackSpeed;
  const timeRef = useRef(currentTime);
  timeRef.current = currentTime;
  const voiceEnabledRef = useRef(voicePreviewEnabled);
  voiceEnabledRef.current = voicePreviewEnabled;
  const needsRenderRef = useRef(true);

  useEffect(() => {
    needsRenderRef.current = true;
  }, [activeProduction, aspectRatio, graphicsQuality, reducedEffects, isFullscreen]);

  useEffect(() => {
    voiceRef.current = new CartoonVoiceController();
    return () => {
      voiceRef.current?.dispose();
    };
  }, []);

  useEffect(() => {
    if (rendererRef.current) {
      rendererRef.current.setQuality({ quality: graphicsQuality, reducedEffects });
    }
  }, [graphicsQuality, reducedEffects]);

  // Main Canvas 2D deterministic render & playback loop
  useEffect(() => {
    if (studioMode !== 'production') return;
    const canvas = stageCanvasRef.current;
    if (!canvas) return;
    const renderer = new DreamCartoonRenderer(canvas, {
      quality: graphicsQuality,
      reducedEffects,
    });
    rendererRef.current = renderer;

    let rafId = 0;
    let lastTs = performance.now();
    let lastUiSync = 0;
    needsRenderRef.current = true;

    const tick = (now: number) => {
      const dt = Math.min(0.06, Math.max(0, (now - lastTs) / 1000));
      lastTs = now;

      if (!document.hidden && (playingRef.current || needsRenderRef.current)) {
        const prod = prodRef.current;
        if (playingRef.current) {
          let nextT = timeRef.current + dt * speedRef.current;
          if (nextT >= prod.duration) {
            nextT = 0;
            voiceRef.current?.resetTrigger();
          }
          timeRef.current = nextT;
          if (now - lastUiSync > 70) {
            lastUiSync = now;
            setCurrentTime(nextT);
          }
        }

        const frame = evaluateCartoonAtTime(prod, timeRef.current);
        renderer.renderFrame(frame, aspectRef.current);
        needsRenderRef.current = false;

        if (voiceEnabledRef.current && playingRef.current && frame.activeDialogue) {
          voiceRef.current?.speakPreview(frame.activeDialogue, 0.8);
        }
      }

      rafId = window.requestAnimationFrame(tick);
    };

    rafId = window.requestAnimationFrame(tick);
    return () => {
      window.cancelAnimationFrame(rafId);
      renderer.dispose();
      rendererRef.current = null;
    };
  }, [studioMode, graphicsQuality, reducedEffects]);

  // Evaluate active frame snapshot for HUD subtitles, shot label & chapter progress
  const evaluatedFrame = useMemo(
    () => evaluateCartoonAtTime(activeProduction, currentTime),
    [activeProduction, currentTime]
  );

  const seekTo = (t: number) => {
    const clamped = Math.max(0, Math.min(activeProduction.duration, t));
    timeRef.current = clamped;
    setCurrentTime(clamped);
    voiceRef.current?.resetTrigger();
    if (rendererRef.current && studioMode === 'production') {
      const frame = evaluateCartoonAtTime(activeProduction, clamped);
      rendererRef.current.renderFrame(frame, aspectRatio);
    }
  };

  const handleTogglePlay = () => {
    setIsPlaying((prev) => {
      const next = !prev;
      if (!next) voiceRef.current?.stop();
      return next;
    });
  };

  const handleReset = () => {
    voiceRef.current?.stop();
    voiceRef.current?.resetTrigger();
    seekTo(0);
    setIsPlaying(true);
  };

  const handleOverrideScene = (sceneId: CartoonSceneId) => {
    const spec = CARTOON_SCENE_SPECS[sceneId];
    setActiveProduction((prev) => ({
      ...prev,
      sceneId,
      lightingMood: spec.defaultMood,
    }));
  };

  const handleSynthesizeNeuralCartoonVoices = () => {
    const dialogueEvents = activeProduction.events.filter((ev) => Boolean(ev.dialogue?.text?.trim()));
    if (dialogueEvents.length === 0) {
      setStudioNotice('Esta producción 2D no tiene diálogos para sintetizar.');
      return;
    }

    void (async () => {
      setSynthesizingVoices(true);
      setStudioError(null);
      setStudioNotice(null);
      const controller = voiceRef.current ?? new CartoonVoiceController();
      voiceRef.current = controller;

      try {
        const audioByEventId = new Map<string, { url: string; phonemes: CartoonPhonemeMark[] }>();
        const durations = new Map<string, number>();
        const substitutedNames = new Set<string>();
        const usedNames = new Set<string>();
        let done = 0;

        // 1) Generate every line's audio FIRST (one model in memory, cached on the device).
        for (const ev of dialogueEvents) {
          const cue = ev.dialogue!;
          done += 1;
          setVoiceSynthProgress(`${done}/${dialogueEvents.length}`);

          const castChar = activeProduction.characters.find((c) => c.id === cue.speakerActorId);
          const linkedMem = memories.find(
            (m) =>
              (castChar?.linkedMemoryId && m.id === castChar.linkedMemoryId) ||
              m.name.toLowerCase() === cue.speakerName.toLowerCase()
          );

          const res = await controller.synthesizeCue(cue, {
            profile: linkedMem?.voiceIdentity ?? castChar?.voiceIdentity,
            ageGroup: castChar?.ageGroup,
            expressionHint: ev.expressions?.[cue.speakerActorId],
          });
          audioByEventId.set(ev.id, { url: res.audioUrl, phonemes: res.phonemes });
          durations.set(ev.id, res.duration);
          usedNames.add(res.identityName);
          if (res.substituted) substitutedNames.add(cue.speakerName);
        }

        // 2) Then fix the final timing from the real audio durations.
        setActiveProduction((prev) => {
          const withAudio = prev.events.map((ev) => {
            const a = audioByEventId.get(ev.id);
            if (!a || !ev.dialogue) return ev;
            return { ...ev, dialogue: { ...ev.dialogue, audioUrl: a.url, phonemes: a.phonemes } };
          });
          const retimed = retimeEventsForAudio(withAudio, durations);
          return { ...prev, events: retimed.events, duration: Math.max(prev.duration, retimed.totalDuration) };
        });

        setVoicePreviewEnabled(true);
        controller.resetTrigger();
        setStudioNotice(
          `Voces neuronales FER generadas en tu dispositivo para ${dialogueEvents.length} diálogo(s) (${[...usedNames].join(', ')}). ` +
            'La duración de cada escena se ajustó al audio real.' +
            (substitutedNames.size
              ? ` Sin la voz elegida instalada para: ${[...substitutedNames].join(', ')} (se usó otra identidad instalada).`
              : '')
        );
      } catch (err) {
        setStudioError(
          err instanceof Error ? err.message : 'No se pudieron generar las voces neuronales en el dispositivo.'
        );
      } finally {
        setSynthesizingVoices(false);
        setVoiceSynthProgress(null);
      }
    })();
  };

  const handleOverrideLighting = (lightingMood: CartoonLightingMood) => {
    setActiveProduction((prev) => ({ ...prev, lightingMood }));
  };

  const handleDirectDreamToCartoon = () => {
    const dream = dreams.find((d) => d.id === selectedDreamId);
    if (!dream) {
      setStudioError('Selecciona un sueño registrado en tu Diario para dirigirlo en 2D.');
      return;
    }
    setStudioError(null);
    setStudioNotice(null);

    onRequestAIConsent(async () => {
      setDirectingLoading(true);
      try {
        const res = await localIntelligence.generateDreamCartoon({
          dream,
          characters: allCharacters,
          aspectRatio,
        });
        await onSaveCartoonProduction(res.production);
        setActiveProduction(res.production);
        setStudioMode('production');
        seekTo(0);
        setIsPlaying(true);
        setStudioNotice(
          `Producción 2D «${res.production.title}» generada y guardada en tu estudio.`
        );
      } catch (err) {
        setStudioError(
          err instanceof Error ? err.message : 'No se pudo generar la dirección 2D local.'
        );
      } finally {
        setDirectingLoading(false);
      }
    });
  };

  /** Imports a 2D production JSON the user prepared on their own; it is validated with the same strict allowlists. */
  const handleImportPreparedCartoon = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    e.target.value = '';
    if (!file) return;
    const dream = dreams.find((d) => d.id === selectedDreamId);
    setStudioError(null);
    setStudioNotice(null);
    void file
      .text()
      .then(async (text) => {
        const res = importPreparedJson('cartoon_2d', text, {
          dreamId: dream?.id,
          dreamTitle: dream?.title ?? file.name.replace(/\.json$/i, ''),
          characters: allCharacters,
        });
        if (res.kind !== 'cartoon_2d') return;
        await onSaveCartoonProduction(res.production);
        setActiveProduction(res.production);
        setStudioMode('production');
        seekTo(0);
        setStudioNotice(
          `Producción «${res.production.title}» importada desde JSON y validada (personajes, animaciones y cámaras fuera de lista se descartaron).`
        );
      })
      .catch((err: unknown) => {
        setStudioError(err instanceof Error ? err.message : 'No se pudo importar el JSON 2D.');
      });
  };

  const handleAdapt3DSceneToCartoon = async (scene: ExplorerSceneState) => {
    const adapted = adaptLivingDreamToCartoon(scene, allCharacters, memories);
    await onSaveCartoonProduction(adapted);
    setActiveProduction(adapted);
    setStudioMode('production');
    seekTo(0);
    setIsPlaying(true);
    setStudioNotice(`Escena 3D «${scene.name}» adaptada a animación 2D sin modificar el mundo 3D.`);
  };

  return (
    <div data-testid="dream-cartoon-studio" className="space-y-4 pb-6">
      {/* Compact Studio Header (Hidden in Fullscreen) */}
      {!isFullscreen && (
        <header className="flex flex-wrap items-center justify-between gap-3 border-b border-slate-800/80 pb-3.5">
          <div>
            <p className="text-[11px] font-medium tracking-[0.2em] text-emerald-300/90">
              ONIRIA v0.5 · DREAM CARTOON STUDIO
            </p>
            <h1 className="font-editorial text-3xl font-semibold text-white">
              Estudio de Animación 2D
            </h1>
          </div>

          <div className="flex flex-wrap items-center gap-2">
            {/* Primary Mode Switch: Producción vs Inspección */}
            <div className="flex rounded-xl border border-slate-800 bg-[#080b18] p-1">
              <button
                type="button"
                data-testid="cartoon-mode-production"
                onClick={() => setStudioMode('production')}
                className={`inline-flex min-h-[36px] items-center gap-1.5 rounded-lg px-3 text-xs font-medium transition-colors ${
                  studioMode === 'production'
                    ? 'bg-violet-600 text-white'
                    : 'text-slate-400 hover:text-white'
                }`}
              >
                <Clapperboard className="h-3.5 w-3.5" aria-hidden="true" />
                Escenario 2D
              </button>
              <button
                type="button"
                data-testid="cartoon-mode-inspection"
                onClick={() => {
                  setIsPlaying(false);
                  voiceRef.current?.stop();
                  setStudioMode('inspection');
                }}
                className={`inline-flex min-h-[36px] items-center gap-1.5 rounded-lg px-3 text-xs font-medium transition-colors ${
                  studioMode === 'inspection'
                    ? 'bg-violet-600 text-white'
                    : 'text-slate-400 hover:text-white'
                }`}
              >
                <Eye className="h-3.5 w-3.5" aria-hidden="true" />
                Inspección artística
              </button>
            </div>

            {/* Aspect Ratio Selector 16:9 / 9:16 */}
            {studioMode === 'production' && (
              <div className="flex rounded-xl border border-slate-800 bg-[#080b18] p-1">
                {(['16:9', '9:16'] as const).map((ratio) => (
                  <button
                    key={ratio}
                    type="button"
                    data-testid={`aspect-${ratio}`}
                    onClick={() => setAspectRatio(ratio)}
                    className={`min-h-[36px] rounded-lg px-2.5 font-mono text-xs transition-colors ${
                      aspectRatio === ratio
                        ? 'bg-emerald-600/30 text-emerald-100'
                        : 'text-slate-400 hover:text-white'
                    }`}
                  >
                    {ratio}
                  </button>
                ))}
              </div>
            )}

            {/* Graphics Quality Selector */}
            <select
              aria-label="Calidad gráfica 2D"
              value={graphicsQuality}
              onChange={(e) => onChangeGraphicsQuality(e.target.value as GraphicsQuality)}
              className="min-h-[38px] max-w-full rounded-xl border border-slate-800 bg-[#080b18] px-3 pr-7 text-xs text-slate-200"
            >
              <option value="low">Calidad: Baja</option>
              <option value="medium">Calidad: Media</option>
              <option value="high">Calidad: Alta</option>
            </select>
          </div>
        </header>
      )}

      {!isFullscreen && studioNotice && (
        <div
          role="status"
          className="rounded-xl border border-emerald-500/40 bg-emerald-950/30 px-4 py-2.5 text-xs text-emerald-200"
        >
          {studioNotice}
        </div>
      )}
      {!isFullscreen && studioError && (
        <div
          role="alert"
          className="rounded-xl border border-rose-500/40 bg-rose-950/35 px-4 py-2.5 text-xs text-rose-200"
        >
          {studioError}
        </div>
      )}

      {/* ================================================================= */}
      {/* MODE A: CINEMATIC 2D PRODUCTION WORKSPACE                         */}
      {/* ================================================================= */}
      {studioMode === 'production' && (
        <div className={isFullscreen ? '' : 'grid gap-4 xl:grid-cols-12'}>
          {/* Cinema Stage + Compact Deterministic Timeline */}
          <div className={isFullscreen ? '' : 'space-y-3 xl:col-span-8'}>
            <div
              ref={stageWrapperRef}
              data-testid="cartoon-stage-wrapper"
              data-fullscreen={isFullscreen ? 'true' : 'false'}
              className={
                isFullscreen
                  ? 'fixed inset-0 z-50 flex h-dvh w-dvw items-center justify-center bg-black'
                  : 'relative flex items-center justify-center overflow-hidden rounded-2xl border border-slate-700/50 bg-[#05060c]'
              }
            >
              <div
                className={
                  isFullscreen
                    ? aspectRatio === '9:16'
                      ? 'relative h-full aspect-[9/16] max-w-full'
                      : 'relative h-full w-full'
                    : aspectRatio === '9:16'
                      ? 'relative mx-auto my-2 h-[540px] aspect-[9/16] overflow-hidden rounded-xl border border-slate-700/60'
                      : 'relative aspect-[16/9] w-full'
                }
              >
                <canvas
                  ref={stageCanvasRef}
                  data-testid="cartoon-stage-canvas"
                  className="block h-full w-full"
                />

                {/* Subtitle Overlay (Clean cinematic captions for active speaker) */}
                {evaluatedFrame.activeDialogue && (
                  <div
                    data-testid="cartoon-subtitle"
                    className="pointer-events-none absolute inset-x-4 bottom-4 flex justify-center"
                  >
                    <div className="max-w-xl rounded-xl border border-white/15 bg-black/72 px-4 py-2 text-center backdrop-blur-sm">
                      <span className="mr-1.5 text-[11px] font-semibold text-amber-300">
                        {evaluatedFrame.activeDialogue.speakerName}:
                      </span>
                      <span className="text-sm font-medium text-white">
                        «{evaluatedFrame.activeDialogue.text}»
                      </span>
                    </div>
                  </div>
                )}

                {/* Minimal Top Stage Controls: Fullscreen Exit ONLY in Fullscreen; compact bar otherwise */}
                {isFullscreen ? (
                  <div className="absolute right-3 top-3 z-20 flex items-center gap-2 pt-safe pr-safe">
                    <button
                      type="button"
                      onClick={handleTogglePlay}
                      aria-label={isPlaying ? 'Pausar animación' : 'Reproducir animación'}
                      className="flex h-10 w-10 items-center justify-center rounded-xl border border-white/20 bg-black/65 text-white hover:bg-black/85"
                    >
                      {isPlaying ? <Pause className="h-4 w-4" /> : <Play className="h-4 w-4" />}
                    </button>
                    <button
                      type="button"
                      data-testid="cartoon-exit-fullscreen"
                      onClick={exitFullscreen}
                      aria-label="Salir de pantalla completa"
                      className="inline-flex h-10 items-center gap-1.5 rounded-xl border border-white/20 bg-black/70 px-3 text-xs font-semibold text-white hover:bg-black/90"
                    >
                      <Minimize2 className="h-4 w-4" aria-hidden="true" />
                      Salir
                    </button>
                  </div>
                ) : (
                  <div className="absolute inset-x-3 top-3 flex items-center justify-between gap-2">
                    <div className="rounded-lg border border-white/10 bg-black/60 px-2.5 py-1 text-[11px] text-slate-200 backdrop-blur-sm">
                      <span className="font-semibold text-white">{activeProduction.title}</span>
                      {activeProduction.isDemo && (
                        <span className="ml-2 font-mono text-[10px] text-emerald-300">
                          DEMO ARTÍSTICA
                        </span>
                      )}
                    </div>
                    <button
                      type="button"
                      data-testid="cartoon-enter-fullscreen"
                      onClick={toggleFullscreen}
                      aria-label="Pantalla completa"
                      className="inline-flex h-9 items-center gap-1.5 rounded-lg border border-white/15 bg-black/65 px-2.5 text-xs font-medium text-white backdrop-blur-sm hover:border-violet-400"
                    >
                      <Maximize2 className="h-3.5 w-3.5" aria-hidden="true" />
                      <span className="hidden sm:inline">Pantalla completa</span>
                    </button>
                  </div>
                )}
              </div>
            </div>

            {/* Compact Deterministic Timeline Bar (Hidden in Fullscreen) */}
            {!isFullscreen && (
              <div className="space-y-2.5 rounded-2xl border border-slate-800/80 bg-[#090d1a]/95 p-3.5">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <div className="flex items-center gap-2">
                    <button
                      type="button"
                      data-testid="cartoon-play-toggle"
                      onClick={handleTogglePlay}
                      className="inline-flex min-h-[40px] items-center gap-1.5 rounded-xl bg-violet-600 px-3.5 text-xs font-semibold text-white hover:bg-violet-500"
                    >
                      {isPlaying ? (
                        <>
                          <Pause className="h-3.5 w-3.5" aria-hidden="true" />
                          Pausar
                        </>
                      ) : (
                        <>
                          <Play className="h-3.5 w-3.5" aria-hidden="true" />
                          Reproducir
                        </>
                      )}
                    </button>
                    <button
                      type="button"
                      onClick={handleReset}
                      aria-label="Reiniciar animación"
                      className="flex h-10 w-10 items-center justify-center rounded-xl border border-slate-700 bg-[#06070d] text-slate-300 hover:text-white"
                    >
                      <RotateCcw className="h-4 w-4" aria-hidden="true" />
                    </button>
                    <button
                      type="button"
                      onClick={() => {
                        setVoicePreviewEnabled((v) => {
                          if (v) voiceRef.current?.stop();
                          return !v;
                        });
                      }}
                      title="Activar/silenciar voces (neuronales FER si se generaron; si no, voz del sistema)"
                      className={`inline-flex min-h-[40px] items-center gap-1.5 rounded-xl border px-3 text-xs ${
                        voicePreviewEnabled
                          ? 'border-emerald-500/50 bg-emerald-600/20 text-emerald-100'
                          : 'border-slate-700 bg-[#06070d] text-slate-400 hover:text-slate-200'
                      }`}
                    >
                      {voicePreviewEnabled ? (
                        <Volume2 className="h-3.5 w-3.5" aria-hidden="true" />
                      ) : (
                        <VolumeX className="h-3.5 w-3.5" aria-hidden="true" />
                      )}
                      <span>
                        {activeProduction.events.some((e) => Boolean(e.dialogue?.audioUrl))
                          ? 'Voz neuronal'
                          : 'Voz'}
                      </span>
                    </button>
                    <button
                      type="button"
                      disabled={synthesizingVoices}
                      onClick={handleSynthesizeNeuralCartoonVoices}
                      title="Generar voces neuronales FER en tu dispositivo para los personajes de esta escena"
                      className="inline-flex min-h-[40px] items-center gap-1.5 rounded-xl border border-violet-400/50 bg-violet-600/20 px-3 text-xs font-semibold text-violet-100 hover:bg-violet-600/35 disabled:opacity-50"
                    >
                      <Sparkles className="h-3.5 w-3.5" aria-hidden="true" />
                      <span>
                        {synthesizingVoices
                          ? `Voces ${voiceSynthProgress ?? '…'}`
                          : 'Voces FER'}
                      </span>
                    </button>
                  </div>

                  <div className="flex items-center gap-2 text-xs">
                    <span className="hidden text-slate-400 sm:inline">
                      {evaluatedFrame.camera.label}
                    </span>
                    <span className="font-mono text-slate-200 tabular-nums">
                      {currentTime.toFixed(1)}s / {activeProduction.duration.toFixed(1)}s
                    </span>
                    <select
                      aria-label="Velocidad de reproducción"
                      value={playbackSpeed}
                      onChange={(e) => setPlaybackSpeed(Number(e.target.value))}
                      className="min-h-[34px] rounded-lg border border-slate-700 bg-[#06070d] px-2 font-mono text-xs text-slate-200"
                    >
                      <option value={0.5}>0.5×</option>
                      <option value={1}>1.0×</option>
                      <option value={1.5}>1.5×</option>
                    </select>
                  </div>
                </div>

                {/* Scrubber */}
                <input
                  type="range"
                  aria-label="Línea temporal de animación 2D"
                  data-testid="cartoon-timeline-scrubber"
                  min={0}
                  max={activeProduction.duration}
                  step={0.05}
                  value={currentTime}
                  onChange={(e) => {
                    setIsPlaying(false);
                    voiceRef.current?.stop();
                    seekTo(Number(e.target.value));
                  }}
                  className="w-full accent-violet-500"
                />

                {/* Clickable Event Beats */}
                <div className="flex flex-wrap gap-1.5">
                  {activeProduction.events.map((ev) => {
                    const active = evaluatedFrame.activeEvent?.id === ev.id;
                    return (
                      <button
                        key={ev.id}
                        type="button"
                        onClick={() => {
                          setIsPlaying(false);
                          seekTo(ev.startTime + 0.35);
                        }}
                        className={`rounded-lg border px-2.5 py-1 text-[11px] transition-colors ${
                          active
                            ? 'border-violet-400/70 bg-violet-600/25 text-white'
                            : 'border-slate-800 bg-[#06070d] text-slate-400 hover:text-slate-200'
                        }`}
                      >
                        <span className="mr-1.5 font-mono text-[10px] opacity-70">
                          {ev.startTime.toFixed(1)}s
                        </span>
                        {ev.title}
                      </button>
                    );
                  })}
                </div>
              </div>
            )}
          </div>

          {/* Collapsible Right Studio Drawer (Hidden in Fullscreen) */}
          {!isFullscreen && (
            <aside className="space-y-4 rounded-2xl border border-slate-800/80 bg-[#090d1a]/95 p-4 xl:col-span-4">
              <div className="grid grid-cols-3 gap-1.5" role="tablist">
                {(
                  [
                    { id: 'producciones', label: 'Escenas', Icon: Clapperboard },
                    { id: 'personajes', label: 'Personajes', Icon: Users },
                    { id: 'escenario', label: 'Entorno', Icon: Layers },
                  ] as const
                ).map(({ id, label, Icon }) => (
                  <button
                    key={id}
                    type="button"
                    role="tab"
                    aria-selected={drawerTab === id}
                    onClick={() => setDrawerTab(id)}
                    className={`inline-flex min-h-[38px] items-center justify-center gap-1.5 rounded-lg text-xs font-medium transition-colors ${
                      drawerTab === id
                        ? 'bg-violet-600 text-white'
                        : 'bg-[#06070d] text-slate-400 hover:text-white'
                    }`}
                  >
                    <Icon className="h-3.5 w-3.5" aria-hidden="true" />
                    {label}
                  </button>
                ))}
              </div>

              {/* TAB 1: PRODUCCIONES & DREAM TO CARTOON */}
              {drawerTab === 'producciones' && (
                <div className="space-y-4">
                  {/* Benchmark Artistic Demo Card */}
                  <div className="space-y-2 rounded-xl border border-emerald-500/30 bg-emerald-950/15 p-3">
                    <div className="flex items-center justify-between gap-2">
                      <span className="text-xs font-semibold text-emerald-200">
                        Demostración artística v0.5.0
                      </span>
                      <span className="font-mono text-[10px] text-emerald-300">13.5 s</span>
                    </div>
                    <p className="text-[11px] leading-relaxed text-slate-300">
                      Escena demostrativa independiente con Tomás, Valeria y Haneul en restaurante
                      ilustrado. No modifica ni sustituye sueños reales.
                    </p>
                    <button
                      type="button"
                      onClick={() => {
                        setActiveProduction(demoProduction);
                        seekTo(0);
                        setIsPlaying(true);
                      }}
                      className="min-h-[36px] w-full rounded-lg border border-emerald-400/40 bg-emerald-600/20 text-xs font-semibold text-emerald-100 hover:bg-emerald-600/35"
                    >
                      Cargar demostración artística
                    </button>
                  </div>

                  {/* Dream to Cartoon (Local Director) */}
                  <div className="space-y-2.5 border-t border-slate-800 pt-3">
                    <div className="flex items-center gap-1.5">
                      <Sparkles className="h-3.5 w-3.5 text-violet-300" aria-hidden="true" />
                      <h2 className="text-xs font-semibold text-white">
                        Dream to Cartoon (Director local)
                      </h2>
                    </div>
                    {dreams.length === 0 ? (
                      <p className="text-[11px] text-slate-400">
                        Registra un sueño en tu Diario para transformarlo en una secuencia animada
                        en 2D con personajes de tu biblioteca.
                      </p>
                    ) : (
                      <>
                        <select
                          aria-label="Elegir sueño para dirigir en 2D"
                          value={selectedDreamId}
                          onChange={(e) => setSelectedDreamId(e.target.value)}
                          className="min-h-[38px] w-full rounded-lg border border-slate-700 bg-[#06070d] px-2.5 text-xs text-slate-100"
                        >
                          {dreams.map((d) => (
                            <option key={d.id} value={d.id}>
                              {d.date} · {d.title}
                            </option>
                          ))}
                        </select>
                        <button
                          type="button"
                          disabled={directingLoading}
                          onClick={handleDirectDreamToCartoon}
                          className="inline-flex min-h-[40px] w-full items-center justify-center gap-2 rounded-xl bg-violet-600 px-3 text-xs font-semibold text-white hover:bg-violet-500 disabled:opacity-50"
                        >
                          <Sparkles className="h-3.5 w-3.5" aria-hidden="true" />
                          {directingLoading ? 'Dirigiendo animación 2D…' : 'Dirigir sueño en 2D'}
                        </button>
                        <label
                          className="inline-flex min-h-[40px] w-full cursor-pointer items-center justify-center gap-2 rounded-xl border border-slate-700 bg-slate-950/60 px-3 text-xs text-slate-200 hover:bg-slate-800/80"
                          title="Importa una producción 2D en JSON que hayas preparado por tu cuenta. ONIRIA no envía nada: solo valida el archivo."
                        >
                          Importar JSON preparado
                          <input
                            type="file"
                            accept=".json,application/json"
                            className="hidden"
                            onChange={handleImportPreparedCartoon}
                          />
                        </label>
                      </>
                    )}
                  </div>

                  {/* Missing Assets Reporting (Strict Honesty) */}
                  {activeProduction.missingAssets && activeProduction.missingAssets.length > 0 && (
                    <div className="space-y-1.5 rounded-xl border border-amber-500/35 bg-amber-950/20 p-3">
                      <div className="flex items-center gap-1.5 text-xs font-semibold text-amber-200">
                        <AlertTriangle className="h-3.5 w-3.5" aria-hidden="true" />
                        Recursos faltantes detectados
                      </div>
                      <ul className="space-y-1 text-[11px] text-amber-100/85">
                        {activeProduction.missingAssets.map((ma, idx) => (
                          <li key={idx}>
                            <strong>{ma.name}</strong> ({ma.kind}): {ma.reason} Sustituto:{' '}
                            <em>{ma.suggestedFallback}</em>.
                          </li>
                        ))}
                      </ul>
                    </div>
                  )}

                  {/* Saved 2D Productions */}
                  {cartoonProductions.length > 0 && (
                    <div className="space-y-2 border-t border-slate-800 pt-3">
                      <h3 className="text-[11px] font-semibold text-slate-400">
                        Producciones 2D guardadas ({cartoonProductions.length})
                      </h3>
                      <div className="max-h-40 space-y-1.5 overflow-y-auto">
                        {cartoonProductions.map((prod) => (
                          <div
                            key={prod.id}
                            className="flex items-center justify-between gap-2 rounded-lg border border-slate-800 bg-[#06070d] px-2.5 py-2"
                          >
                            <button
                              type="button"
                              onClick={() => {
                                setActiveProduction(prod);
                                seekTo(0);
                                setIsPlaying(true);
                              }}
                              className="min-w-0 flex-1 text-left"
                            >
                              <p className="truncate text-xs font-medium text-white">{prod.title}</p>
                              <p className="font-mono text-[10px] text-slate-500">
                                {prod.sceneId} · {prod.duration.toFixed(0)}s
                              </p>
                            </button>
                            <button
                              type="button"
                              onClick={() => onDeleteCartoonProduction(prod.id)}
                              aria-label={`Eliminar ${prod.title}`}
                              className="p-1.5 text-slate-500 hover:text-rose-300"
                            >
                              <Trash2 className="h-3.5 w-3.5" />
                            </button>
                          </div>
                        ))}
                      </div>
                    </div>
                  )}

                  {/* Optional Non-Destructive Bridge from v0.4 3D Scenes */}
                  {scenes3d.length > 0 && (
                    <div className="space-y-1.5 border-t border-slate-800 pt-3">
                      <h3 className="text-[11px] font-semibold text-slate-400">
                        Adaptar escena 3D existente a 2D
                      </h3>
                      {scenes3d.slice(0, 3).map((s3d) => (
                        <button
                          key={s3d.id}
                          type="button"
                          onClick={() => handleAdapt3DSceneToCartoon(s3d)}
                          className="w-full rounded-lg border border-slate-800 bg-[#06070d] px-3 py-2 text-left text-xs text-slate-200 hover:border-violet-400"
                        >
                          Adaptar «{s3d.name}» → 2D
                        </button>
                      ))}
                    </div>
                  )}
                </div>
              )}

              {/* TAB 2: PERSONAJES 2D */}
              {drawerTab === 'personajes' && (
                <div className="space-y-3">
                  <button
                    type="button"
                    onClick={() => setEditingCharacter(createDefaultCartoonCharacter('Nuevo personaje 2D'))}
                    className="inline-flex min-h-[40px] w-full items-center justify-center gap-1.5 rounded-xl bg-violet-600 px-3 text-xs font-semibold text-white hover:bg-violet-500"
                  >
                    <Plus className="h-4 w-4" aria-hidden="true" />
                    Crear personaje 2D
                  </button>

                  <div className="max-h-[360px] space-y-2 overflow-y-auto">
                    {allCharacters.map((ch) => {
                      const isBuiltIn = signatureCharacters.some((s) => s.id === ch.id);
                      return (
                        <div
                          key={ch.id}
                          className="flex items-center justify-between gap-2 rounded-xl border border-slate-800 bg-[#06070d] p-2.5"
                        >
                          <div className="min-w-0 flex-1">
                            <p className="truncate text-xs font-semibold text-white">{ch.name}</p>
                            <p className="truncate text-[11px] text-slate-400">
                              {ch.ageGroup.replace('_', ' ')} · {ch.hairStyle} · {ch.wardrobe.top}
                            </p>
                          </div>
                          <div className="flex items-center gap-1">
                            <button
                              type="button"
                              onClick={() => setEditingCharacter(ch)}
                              className="min-h-[32px] rounded-lg border border-slate-700 px-2.5 text-[11px] text-slate-200 hover:border-violet-400"
                            >
                              Editar
                            </button>
                            {!isBuiltIn && !ch.linkedMemoryId && (
                              <button
                                type="button"
                                onClick={() => onDeleteCartoonCharacter(ch.id)}
                                aria-label={`Eliminar ${ch.name}`}
                                className="p-1.5 text-slate-500 hover:text-rose-300"
                              >
                                <Trash2 className="h-3.5 w-3.5" />
                              </button>
                            )}
                          </div>
                        </div>
                      );
                    })}
                  </div>
                </div>
              )}

              {/* TAB 3: ESCENARIO E ILUMINACIÓN */}
              {drawerTab === 'escenario' && (
                <div className="space-y-4">
                  <div className="space-y-1.5">
                    <span className="text-[11px] font-semibold text-slate-400">
                      Escenario ilustrado multicapa (8 base)
                    </span>
                    <div className="grid grid-cols-2 gap-1.5">
                      {SCENE_LIST.map((sc) => (
                        <button
                          key={sc.id}
                          type="button"
                          onClick={() => handleOverrideScene(sc.id)}
                          className={`min-h-[38px] rounded-lg border px-2.5 text-left text-xs transition-colors ${
                            activeProduction.sceneId === sc.id
                              ? 'border-emerald-400/70 bg-emerald-600/20 text-emerald-100'
                              : 'border-slate-800 bg-[#06070d] text-slate-300 hover:border-slate-600'
                          }`}
                        >
                          {sc.label}
                        </button>
                      ))}
                    </div>
                  </div>

                  <div className="space-y-1.5 border-t border-slate-800 pt-3">
                    <span className="text-[11px] font-semibold text-slate-400">
                      Iluminación atmosférica
                    </span>
                    <div className="grid grid-cols-2 gap-1.5">
                      {LIGHTING_OPTIONS.map((lm) => (
                        <button
                          key={lm.id}
                          type="button"
                          onClick={() => handleOverrideLighting(lm.id)}
                          className={`min-h-[36px] rounded-lg border px-2.5 text-left text-xs transition-colors ${
                            activeProduction.lightingMood === lm.id
                              ? 'border-violet-400/70 bg-violet-600/25 text-white'
                              : 'border-slate-800 bg-[#06070d] text-slate-300 hover:border-slate-600'
                          }`}
                        >
                          {lm.label}
                        </button>
                      ))}
                    </div>
                  </div>

                  <p className="rounded-xl border border-slate-800 bg-[#06070d] p-3 text-[11px] leading-relaxed text-slate-400">
                    <strong className="text-slate-200">Arquitectura vocal:</strong> sincronización
                    labial de 9 visemas con un solo hablante activo, lista para conectar pistas de
                    audio y fonemas del futuro motor de voz neuronal ANIMA.
                  </p>
                </div>
              )}
            </aside>
          )}
        </div>
      )}

      {/* ================================================================= */}
      {/* INLINE CHARACTER EDITOR PANEL WHEN EDITING A 2D CHARACTER         */}
      {/* ================================================================= */}
      {!isFullscreen && editingCharacter && (
        <section className="space-y-2.5">
          <div className="flex items-center justify-between">
            <h2 className="font-editorial text-2xl font-semibold text-white">
              Editando: {editingCharacter.name}
            </h2>
            <button
              type="button"
              onClick={() => setEditingCharacter(null)}
              className="min-h-[36px] rounded-lg border border-slate-700 px-3 text-xs text-slate-300 hover:text-white"
            >
              Cerrar editor
            </button>
          </div>
          <CartoonCharacterEditor
            value={editingCharacter}
            onChange={setEditingCharacter}
            onSave={async (profile) => {
              await onSaveCartoonCharacter(profile);
              // Update active production cast live if this character is onstage!
              setActiveProduction((prev) => ({
                ...prev,
                characters: prev.characters.map((c) => (c.id === profile.id ? profile : c)),
              }));
              setStudioNotice(`Personaje 2D «${profile.name}» guardado en tu biblioteca.`);
            }}
            onDuplicate={async (profile) => {
              const copy: CartoonCharacterProfile = {
                ...profile,
                id: `char2d_${Date.now()}_${Math.random().toString(36).slice(2, 6)}`,
                name: `${profile.name} (copia)`,
                linkedMemoryId: undefined,
                createdAt: new Date().toISOString(),
                updatedAt: new Date().toISOString(),
              };
              await onSaveCartoonCharacter(copy);
              setEditingCharacter(copy);
              setStudioNotice(`Copia «${copy.name}» creada.`);
            }}
          />
        </section>
      )}

      {/* ================================================================= */}
      {/* MODE B: ARTISTIC INSPECTION & 3-CHARACTER COMPARISON MODE         */}
      {/* ================================================================= */}
      {!isFullscreen && studioMode === 'inspection' && (
        <section data-testid="cartoon-inspection-mode" className="space-y-4">
          {/* Unified Controls applied simultaneously to all characters for direct artistic comparison */}
          <div className="grid gap-3 rounded-2xl border border-slate-800/80 bg-[#090d1a]/95 p-4 md:grid-cols-6">
            <div className="space-y-1">
              <span className="text-[11px] text-slate-400">Perspectiva</span>
              <div className="grid grid-cols-2 gap-1">
                {INSPECT_PERSPECTIVES.map((p) => (
                  <button
                    key={p.id}
                    type="button"
                    data-testid={`inspect-persp-${p.id}`}
                    onClick={() => setInspectPerspective(p.id)}
                    className={`min-h-[34px] rounded-lg border text-xs ${
                      inspectPerspective === p.id
                        ? 'border-violet-400 bg-violet-600/25 text-white'
                        : 'border-slate-800 bg-[#06070d] text-slate-400'
                    }`}
                  >
                    {p.label}
                  </button>
                ))}
              </div>
            </div>

            <label className="space-y-1 text-[11px] text-slate-400">
              <span>Animación simultánea</span>
              <select
                data-testid="inspect-animation-select"
                value={inspectAnimation}
                onChange={(e) => setInspectAnimation(e.target.value as CartoonAnimationId)}
                className="min-h-[40px] w-full rounded-lg border border-slate-700 bg-[#06070d] px-2.5 text-xs text-white"
              >
                {INSPECT_ANIMATIONS.map((a) => (
                  <option key={a.id} value={a.id}>
                    {a.label}
                  </option>
                ))}
              </select>
            </label>

            <label className="space-y-1 text-[11px] text-slate-400">
              <span>Expresión facial (10)</span>
              <select
                data-testid="inspect-expression-select"
                value={inspectExpression}
                onChange={(e) => setInspectExpression(e.target.value as CartoonExpressionId)}
                className="min-h-[40px] w-full rounded-lg border border-slate-700 bg-[#06070d] px-2.5 text-xs text-white"
              >
                {INSPECT_EXPRESSIONS.map((ex) => (
                  <option key={ex.id} value={ex.id}>
                    {ex.label}
                  </option>
                ))}
              </select>
            </label>

            <label className="space-y-1 text-[11px] text-slate-400">
              <span>Visema labial</span>
              <select
                value={inspectViseme}
                onChange={(e) => setInspectViseme(e.target.value as CartoonViseme)}
                className="min-h-[40px] w-full rounded-lg border border-slate-700 bg-[#06070d] px-2.5 text-xs text-white"
              >
                {(['rest', 'A', 'E', 'I', 'O', 'U', 'MBP', 'FV', 'CONS'] as const).map((v) => (
                  <option key={v} value={v}>
                    {v === 'rest' ? 'Reposo' : `Visema ${v}`}
                  </option>
                ))}
              </select>
            </label>

            <label className="space-y-1 text-[11px] text-slate-400">
              <span>Iluminación de estudio</span>
              <select
                value={inspectLighting}
                onChange={(e) => setInspectLighting(e.target.value as CartoonLightingMood)}
                className="min-h-[40px] w-full rounded-lg border border-slate-700 bg-[#06070d] px-2.5 text-xs text-white"
              >
                {LIGHTING_OPTIONS.map((lm) => (
                  <option key={lm.id} value={lm.id}>
                    {lm.label}
                  </option>
                ))}
              </select>
            </label>

            <div className="flex flex-col justify-end space-y-1">
              <span className="text-[11px] text-slate-400">Movimiento</span>
              <button
                type="button"
                onClick={() => setInspectAnimate((v) => !v)}
                className={`inline-flex min-h-[40px] items-center justify-center gap-1.5 rounded-lg border px-3 text-xs font-medium transition-colors ${
                  inspectAnimate
                    ? 'border-emerald-400/60 bg-emerald-600/20 text-emerald-100'
                    : 'border-slate-700 bg-[#06070d] text-slate-200 hover:border-violet-400'
                }`}
              >
                {inspectAnimate ? (
                  <>
                    <Pause className="h-3.5 w-3.5" aria-hidden="true" />
                    Pausar
                  </>
                ) : (
                  <>
                    <Play className="h-3.5 w-3.5" aria-hidden="true" />
                    Animar vista
                  </>
                )}
              </button>
            </div>
          </div>

          {/* 3-Column Visual Comparison Grid (Personaje A, B, C + Custom Characters) */}
          <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
            {allCharacters.map((ch) => (
              <InspectionMiniCard
                key={ch.id}
                profile={ch}
                perspective={inspectPerspective}
                animation={inspectAnimation}
                expression={inspectExpression}
                viseme={inspectViseme}
                lightingMood={inspectLighting}
                animate={inspectAnimate}
                selected={focusedInspectId === ch.id}
                onSelect={() => {
                  setFocusedInspectId(ch.id);
                  setEditingCharacter(ch);
                }}
              />
            ))}
          </div>
        </section>
      )}
    </div>
  );
};
