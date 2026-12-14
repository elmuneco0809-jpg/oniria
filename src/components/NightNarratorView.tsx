import React, { useEffect, useMemo, useRef, useState } from 'react';
import {
  Bookmark,
  Download,
  Loader2,
  Moon,
  Timer,
  Pause,
  Play,
  Save,
  Sparkles,
  Square,
  Trash2,
  Volume2,
  VolumeX,
  X,
} from 'lucide-react';
import type {
  DreamRecord,
  MemoryItem,
  NarrationBookmark,
  NarrationRecord,
  NarratorSettings,
  ProvenanceType,
  SoundscapeType,
} from '../types/oniria';
import { generateId } from '../utils/dreamLogic';
import { localIntelligence } from '../services/localIntelligence';
import { audioEngine } from '../utils/audioEngine';
import { NARRATOR_VOICE_STYLES } from '../utils/voiceCatalog';
import { ferNeuralVoiceEngine } from '../engineVoice/core/ferNeuralVoiceEngine';
import { PERFORMANCE_PRESETS, getPerformancePreset } from '../engineVoice/prosody/performance';
import type { PerformanceStyle } from '../engineVoice/core/types';
import type { IdentityAvailability } from '../engineVoice/voices/identityCatalog';
import {
  chapterForCharIndex,
  charIndexForPosition,
  formatClock,
  splitNarrationIntoChapters,
} from '../utils/narratorChapters';
import {
  NeuralNarrationPlayer,
  mediaVolumeIsAdjustable,
  type NarratorPlayerState,
} from '../utils/narratorPlayer';
import { ProvenanceLabel } from './ProvenanceLabel';

interface NightNarratorViewProps {
  dreams: DreamRecord[];
  memories: MemoryItem[];
  narrations: NarrationRecord[];
  onSaveNarration: (record: NarrationRecord) => Promise<void>;
  onDeleteNarration: (id: string) => Promise<void>;
  onRequestAIConsent: (action: () => Promise<void>) => void;
  /** Opens FER Voice Studio to install a voice (shown when none is installed). */
  onOpenVoiceStudio?: () => void;
}

const GENRES = [
  'Poético nocturno',
  'Misterio sereno',
  'Ciencia ficción contemplativa',
  'Fantasía atmosférica',
  'Surrealismo suave',
  'Crónica introspectiva',
];

const SOUNDSCAPES: Array<{ id: SoundscapeType; label: string }> = [
  { id: 'silencio', label: 'Silencio' },
  { id: 'lluvia', label: 'Lluvia nocturna' },
  { id: 'brisa_cosmica', label: 'Brisa cósmica' },
  { id: 'dron_armonic', label: 'Dron armónico' },
];

export const NightNarratorView: React.FC<NightNarratorViewProps> = ({
  dreams,
  memories,
  narrations,
  onSaveNarration,
  onDeleteNarration,
  onRequestAIConsent,
  onOpenVoiceStudio,
}) => {
  const [selectedDreamIds, setSelectedDreamIds] = useState<string[]>(
    dreams[0] ? [dreams[0].id] : []
  );
  const [activeNarrationId, setActiveNarrationId] = useState<string | null>(
    narrations[0]?.id ?? null
  );

  const [title, setTitle] = useState(narrations[0]?.title ?? '');
  const [content, setContent] = useState(narrations[0]?.content ?? '');
  const [provenance, setProvenance] = useState<ProvenanceType>(
    narrations[0]?.provenance ?? 'ai_inference'
  );
  const [progressCharIndex, setProgressCharIndex] = useState<number>(
    narrations[0]?.progressCharIndex ?? 0
  );

  const [settings, setSettings] = useState<NarratorSettings>(
    narrations[0]?.settings ?? {
      duration: 'medio',
      readingSpeed: 0.9,
      genre: 'Poético nocturno',
      emotionalIntensity: 5,
      creativity: 6,
      pov: 'first',
      selectedCharacters: [],
      soundscape: 'lluvia',
    }
  );

  const [voices, setVoices] = useState<SpeechSynthesisVoice[]>([]);
  const [selectedVoiceURI, setSelectedVoiceURI] = useState('');
  const [voiceMode, setVoiceMode] = useState<'fer_neural' | 'local_browser'>(
    narrations[0]?.voice?.mode ?? 'fer_neural'
  );
  const [identities, setIdentities] = useState<IdentityAvailability[]>([]);
  const [narratorPresetId, setNarratorPresetId] = useState<string>(
    narrations[0]?.voice?.presetId ?? NARRATOR_VOICE_STYLES[0].id
  );
  const [narratorIdentityId, setNarratorIdentityId] = useState<string>(
    narrations[0]?.voice?.identityId ?? NARRATOR_VOICE_STYLES[0].identityId
  );
  const [narratorStyle, setNarratorStyle] = useState<PerformanceStyle>(
    (narrations[0]?.voice?.style as PerformanceStyle | undefined) ?? NARRATOR_VOICE_STYLES[0].style
  );
  const [neuralState, setNeuralState] = useState<NarratorPlayerState>('idle');
  const [currentChapter, setCurrentChapter] = useState<number>(narrations[0]?.progressChapterIndex ?? 0);
  const [chapterSeconds, setChapterSeconds] = useState<number>(narrations[0]?.progressSeconds ?? 0);
  const [chapterDuration, setChapterDuration] = useState<number>(0);
  const [readyChapters, setReadyChapters] = useState<Set<number>>(new Set());
  const [lastClipInfo, setLastClipInfo] = useState<string | null>(null);
  const [bookmarks, setBookmarks] = useState<NarrationBookmark[]>(narrations[0]?.bookmarks ?? []);
  const [voiceVolume, setVoiceVolume] = useState(1);
  const [sleepTimerMin, setSleepTimerMin] = useState<number>(0);
  const [sleepTimerEndsAt, setSleepTimerEndsAt] = useState<number | null>(null);
  const [sleepTimerLeft, setSleepTimerLeft] = useState<number>(0);
  const [exportProgress, setExportProgress] = useState<string | null>(null);
  const volumeAdjustable = useMemo(() => mediaVolumeIsAdjustable(), []);

  const [playbackState, setPlaybackState] = useState<'idle' | 'playing' | 'paused'>('idle');
  const [ambientActive, setAmbientActive] = useState(false);
  const [ambientVolume, setAmbientVolume] = useState(0.32);
  const [sleepMode, setSleepMode] = useState(false);

  const [generating, setGenerating] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [notice, setNotice] = useState<string | null>(null);

  const utteranceRef = useRef<SpeechSynthesisUtterance | null>(null);
  const playerRef = useRef<NeuralNarrationPlayer | null>(null);
  const baseOffsetRef = useRef(0);
  const positionRef = useRef({ chapter: currentChapter, seconds: chapterSeconds });

  const chapters = useMemo(() => splitNarrationIntoChapters(content), [content]);
  const availableIdentities = useMemo(() => identities.filter((x) => x.available), [identities]);

  const refreshIdentities = () => {
    void ferNeuralVoiceEngine.listIdentities().then(setIdentities).catch(() => setIdentities([]));
  };

  useEffect(() => {
    refreshIdentities();
  }, []);

  // If the chosen identity is not installed, select an installed one (same gender first) so the UI
  // always shows the voice that will really sound.
  useEffect(() => {
    if (identities.length === 0) return;
    const chosen = identities.find((x) => x.identity.id === narratorIdentityId);
    if (chosen?.available) return;
    const installed = identities.filter((x) => x.available);
    if (installed.length === 0) return;
    const sameGender = installed.find((x) => x.identity.gender === chosen?.identity.gender && x.identity.id !== 'valentina');
    setNarratorIdentityId((sameGender ?? installed.find((x) => x.identity.id !== 'valentina') ?? installed[0]).identity.id);
  }, [identities, narratorIdentityId]);

  const getPlayer = (): NeuralNarrationPlayer => {
    if (playerRef.current) return playerRef.current;
    const player = new NeuralNarrationPlayer({
      onState: (st) => {
        setNeuralState(st);
        setPlaybackState(st === 'playing' ? 'playing' : st === 'paused' ? 'paused' : 'idle');
      },
      onPosition: (chapter, seconds, duration) => {
        positionRef.current = { chapter, seconds };
        setCurrentChapter(chapter);
        setChapterSeconds(seconds);
        setChapterDuration(duration);
      },
      onChapterReady: (index, clip) => {
        setReadyChapters((prev) => new Set(prev).add(index));
        setLastClipInfo(
          `${clip.identityName}${clip.substituted ? ' (sustituta)' : ''} · ${clip.fromCache ? 'desde caché local' : `generado en ${(clip.inferenceMs / 1000).toFixed(1)} s`} · ${clip.duration.toFixed(1)} s de audio`
        );
      },
      onError: (msg) => setError(msg),
      onFinished: () => {
        positionRef.current = { chapter: 0, seconds: 0 };
        setCurrentChapter(0);
        setChapterSeconds(0);
        setNotice('Narración terminada. Que descanses.');
      },
    });
    playerRef.current = player;
    return player;
  };

  const narratorVoiceConfig = useMemo(() => {
    const identity = identities.find((x) => x.identity.id === narratorIdentityId)?.identity;
    return {
      identityId: narratorIdentityId,
      style: narratorStyle,
      speed: Math.max(0.5, Math.min(2, settings.readingSpeed)),
      dialect: identity?.dialect,
    };
  }, [identities, narratorIdentityId, narratorStyle, settings.readingSpeed]);

  // Any change of text or voice invalidates prepared chapters (the current one keeps sounding).
  useEffect(() => {
    setReadyChapters(new Set());
    if (playerRef.current) playerRef.current.load(chapters, narratorVoiceConfig, title || undefined);
  }, [chapters, narratorVoiceConfig]);

  useEffect(() => {
    playerRef.current?.setVoiceVolume(voiceVolume);
  }, [voiceVolume]);

  const characterMemories = useMemo(
    () =>
      memories.filter(
        (m) => m.category === 'personas' || m.category === 'entidades' || m.category === 'animales'
      ),
    [memories]
  );

  const speechSupported =
    typeof window !== 'undefined' && 'speechSynthesis' in window && typeof SpeechSynthesisUtterance !== 'undefined';

  useEffect(() => {
    if (!speechSupported) return;
    const loadVoices = () => {
      const list = window.speechSynthesis.getVoices();
      const sorted = [...list].sort((a, b) => {
        const aEs = a.lang.toLowerCase().startsWith('es') ? 0 : 1;
        const bEs = b.lang.toLowerCase().startsWith('es') ? 0 : 1;
        return aEs - bEs;
      });
      setVoices(sorted);
      if (!selectedVoiceURI && sorted[0]) {
        setSelectedVoiceURI(sorted[0].voiceURI);
      }
    };
    loadVoices();
    window.speechSynthesis.onvoiceschanged = loadVoices;
    return () => {
      window.speechSynthesis.cancel();
    };
  }, [speechSupported]);

  useEffect(() => {
    return () => {
      playerRef.current?.dispose();
      playerRef.current = null;
      audioEngine.stop();
    };
  }, []);

  const toggleSoundscape = (type: SoundscapeType) => {
    setSettings((s) => ({ ...s, soundscape: type }));
    if (type === 'silencio') {
      audioEngine.stop();
      setAmbientActive(false);
    } else if (ambientActive) {
      audioEngine.start(type);
    }
  };

  const handleToggleAmbient = () => {
    if (ambientActive) {
      audioEngine.stop();
      setAmbientActive(false);
    } else {
      const chosen = settings.soundscape === 'silencio' ? 'lluvia' : settings.soundscape;
      setSettings((s) => ({ ...s, soundscape: chosen }));
      audioEngine.setVolume(ambientVolume);
      audioEngine.start(chosen);
      setAmbientActive(true);
    }
  };

  const startAmbientIfChosen = () => {
    if (settings.soundscape !== 'silencio' && !ambientActive) {
      audioEngine.setVolume(ambientVolume);
      audioEngine.start(settings.soundscape);
      setAmbientActive(true);
    }
  };

  const persistProgress = async (silent = true) => {
    const existing = narrations.find((n) => n.id === activeNarrationId);
    if (!existing) return;
    const pos = positionRef.current;
    const frac = chapterDuration > 0 ? pos.seconds / chapterDuration : 0;
    const record: NarrationRecord = {
      ...existing,
      title: title.trim() || existing.title,
      content,
      settings,
      progressCharIndex:
        voiceMode === 'fer_neural' ? charIndexForPosition(chapters, pos.chapter, frac) : progressCharIndex,
      progressChapterIndex: pos.chapter,
      progressSeconds: Math.max(0, pos.seconds - 2),
      bookmarks,
      voice: { mode: voiceMode, identityId: narratorIdentityId, style: narratorStyle, presetId: narratorPresetId },
      updatedAt: new Date().toISOString(),
    };
    await onSaveNarration(record);
    if (!silent) setNotice('Punto de escucha guardado.');
  };

  const handleStopAll = () => {
    if (speechSupported) {
      window.speechSynthesis.cancel();
    }
    if (playerRef.current) {
      void persistProgress();
      playerRef.current.stop();
    }
    audioEngine.stop();
    setAmbientActive(false);
    setPlaybackState('idle');
    setSleepMode(false);
    setSleepTimerEndsAt(null);
  };

  const startNeuralFrom = (chapterIndex: number, seconds: number) => {
    if (!content.trim()) {
      setError('Escribe o genera una historia antes de reproducir.');
      return;
    }
    if (availableIdentities.length === 0) {
      setError(
        'No hay voces neuronales instaladas en este dispositivo. Abre «FER Voice Studio» e instala MATEO o ELENA (o usa la voz del sistema, que no es neuronal).'
      );
      return;
    }
    if (speechSupported) window.speechSynthesis.cancel();
    setError(null);
    const player = getPlayer();
    player.load(chapters, narratorVoiceConfig, title || 'Narración nocturna');
    player.setVoiceVolume(voiceVolume);
    startAmbientIfChosen();
    void player.playChapter(chapterIndex, seconds);
  };

  const startSpeakingFrom = (offset: number) => {
    if (!speechSupported || !content.trim()) {
      setError('No hay narración disponible o la síntesis de voz no es compatible en este navegador.');
      return;
    }
    playerRef.current?.stop();
    window.speechSynthesis.cancel();
    const safeOffset = Math.max(0, Math.min(offset, Math.max(0, content.length - 1)));
    const remainingText = content.slice(safeOffset);
    baseOffsetRef.current = safeOffset;

    const utter = new SpeechSynthesisUtterance(remainingText);
    utter.lang = 'es-MX';
    utter.rate = settings.readingSpeed;
    utter.pitch = 0.94;
    const chosenVoice = voices.find((v) => v.voiceURI === selectedVoiceURI);
    if (chosenVoice) utter.voice = chosenVoice;

    utter.onboundary = (ev) => {
      if (typeof ev.charIndex === 'number') {
        setProgressCharIndex(baseOffsetRef.current + ev.charIndex);
      }
    };
    utter.onend = () => {
      setPlaybackState('idle');
      setProgressCharIndex(0);
    };
    utter.onerror = () => {
      setPlaybackState('idle');
    };

    utteranceRef.current = utter;
    window.speechSynthesis.speak(utter);
    setPlaybackState('playing');
  };

  const handlePlayPause = () => {
    if (voiceMode === 'fer_neural') {
      const player = playerRef.current;
      if (player && neuralState === 'playing') {
        player.pause();
        void persistProgress();
        return;
      }
      if (player && neuralState === 'paused') {
        void player.resume();
        return;
      }
      if (neuralState === 'preparing') return;
      startNeuralFrom(currentChapter, chapterSeconds);
      return;
    }

    if (!speechSupported) {
      setError('La síntesis de voz Web Speech API no está disponible en este navegador.');
      return;
    }
    if (playbackState === 'playing') {
      window.speechSynthesis.pause();
      setPlaybackState('paused');
    } else if (playbackState === 'paused') {
      window.speechSynthesis.resume();
      setPlaybackState('playing');
    } else {
      startSpeakingFrom(progressCharIndex);
      if (settings.soundscape !== 'silencio' && !ambientActive) {
        audioEngine.setVolume(ambientVolume);
        audioEngine.start(settings.soundscape);
        setAmbientActive(true);
      }
    }
  };

  const handleWeaveManual = () => {
    const chosen = dreams.filter((d) => selectedDreamIds.includes(d.id));
    if (chosen.length === 0) {
      setError('Selecciona al menos un sueño para ensamblar una lectura nocturna.');
      return;
    }
    const merged = chosen
      .map((d) => `${d.title}.\n\n${d.correctedNarrative || d.originalNarrative}`)
      .join('\n\n—\n\n');
    setTitle(chosen.length === 1 ? `Lectura: ${chosen[0].title}` : `Travesía de ${chosen.length} sueños`);
    setContent(merged);
    setProvenance('confirmed_memory');
    setProgressCharIndex(0);
    setActiveNarrationId(null);
    setError(null);
    setNotice('Lectura ensamblada fielmente a partir de tus recuerdos seleccionados.');
  };

  const handleGenerateLocalStory = () => {
    const chosen = dreams.filter((d) => selectedDreamIds.includes(d.id));
    if (chosen.length === 0) {
      setError('Selecciona al menos un sueño para tejer una historia nocturna.');
      return;
    }
    onRequestAIConsent(async () => {
      setGenerating(true);
      setError(null);
      setNotice(null);
      try {
        const res = await localIntelligence.generateNarratorStory({
          dreams: chosen,
          settings,
        });
        setTitle(res.result.title || 'Relato nocturno');
        setContent(res.result.story || '');
        setProvenance(res.provenance);
        setProgressCharIndex(0);
        setActiveNarrationId(null);
        setCurrentChapter(0);
        setChapterSeconds(0);
        positionRef.current = { chapter: 0, seconds: 0 };
        setBookmarks([]);
        setNotice(
          'Lectura nocturna preparada en tu dispositivo a partir de tus propios relatos (sin inventar contenido). Puedes escucharla o guardarla.'
        );
      } catch (err) {
        setError(err instanceof Error ? err.message : 'No se pudo preparar la narración local.');
      } finally {
        setGenerating(false);
      }
    });
  };

  const handleAddBookmark = () => {
    if (voiceMode !== 'fer_neural' || chapters.length === 0) return;
    const pos = positionRef.current;
    const ch = chapters[pos.chapter];
    const bm: NarrationBookmark = {
      id: generateId('bm'),
      chapterIndex: pos.chapter,
      seconds: Math.max(0, pos.seconds - 1),
      label: `${ch?.title ?? `Capítulo ${pos.chapter + 1}`} · ${formatClock(pos.seconds)}`,
      createdAt: new Date().toISOString(),
    };
    setBookmarks((prev) => [...prev, bm].sort((a, b) => a.chapterIndex - b.chapterIndex || a.seconds - b.seconds));
    setNotice(`Marcador añadido: ${bm.label}. Guarda la historia para conservarlo.`);
  };

  const handleExportFullWav = async () => {
    if (availableIdentities.length === 0 || chapters.length === 0) {
      setError('Necesitas una voz neuronal instalada y texto para exportar.');
      return;
    }
    const player = getPlayer();
    player.load(chapters, narratorVoiceConfig, title || 'Narración nocturna');
    setExportProgress(`0/${chapters.length}`);
    setError(null);
    try {
      const blob = await player.exportFullWav((done, total) => setExportProgress(`${done}/${total}`));
      const url = URL.createObjectURL(blob);
      const a = document.createElement('a');
      a.href = url;
      a.download = `${(title || 'oniria-narracion').toLowerCase().replace(/[^a-z0-9]+/g, '-')}.wav`;
      document.body.appendChild(a);
      a.click();
      a.remove();
      setTimeout(() => URL.revokeObjectURL(url), 30_000);
      setNotice(`WAV completo exportado (${chapters.length} capítulos, generado en tu dispositivo).`);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'No se pudo exportar el WAV.');
    } finally {
      setExportProgress(null);
    }
  };

  // Sleep timer: fade voice and ambience during the last 30 s, then stop and remember the position.
  useEffect(() => {
    if (!sleepTimerEndsAt) return;
    const fadeLead = 30_000;
    const tick = setInterval(() => setSleepTimerLeft(Math.max(0, sleepTimerEndsAt - Date.now())), 1000);
    const fadeStart = setTimeout(() => {
      const startAmb = ambientVolume;
      let step = 0;
      const ambFade = setInterval(() => {
        step++;
        audioEngine.setVolume(Math.max(0, startAmb * (1 - step / 30)));
        if (step >= 30) clearInterval(ambFade);
      }, 1000);
      playerRef.current?.fadeOut(fadeLead / 1000, () => undefined);
    }, Math.max(0, sleepTimerEndsAt - Date.now() - fadeLead));
    const end = setTimeout(() => {
      if (speechSupported) window.speechSynthesis.cancel();
      playerRef.current?.pause();
      void persistProgress();
      audioEngine.stop();
      audioEngine.setVolume(ambientVolume);
      setAmbientActive(false);
      setSleepTimerEndsAt(null);
      setSleepTimerMin(0);
    }, Math.max(0, sleepTimerEndsAt - Date.now()));
    return () => {
      clearInterval(tick);
      clearTimeout(fadeStart);
      clearTimeout(end);
    };
  }, [sleepTimerEndsAt]);

  const handleSetSleepTimer = (minutes: number) => {
    setSleepTimerMin(minutes);
    setSleepTimerEndsAt(minutes > 0 ? Date.now() + minutes * 60_000 : null);
    setSleepTimerLeft(minutes * 60_000);
  };

  const handleSaveProgress = async () => {
    if (!content.trim()) {
      setError('Genera o escribe una historia antes de guardar.');
      return;
    }
    const now = new Date().toISOString();
    const existing = narrations.find((n) => n.id === activeNarrationId);
    const record: NarrationRecord = {
      id: existing?.id ?? generateId('nar'),
      title: title.trim() || 'Historia nocturna',
      sourceDreamIds: selectedDreamIds,
      content,
      settings,
      progressCharIndex:
        voiceMode === 'fer_neural'
          ? charIndexForPosition(chapters, positionRef.current.chapter, chapterDuration > 0 ? positionRef.current.seconds / chapterDuration : 0)
          : progressCharIndex,
      progressChapterIndex: positionRef.current.chapter,
      progressSeconds: positionRef.current.seconds,
      bookmarks,
      voice: { mode: voiceMode, identityId: narratorIdentityId, style: narratorStyle, presetId: narratorPresetId },
      provenance,
      createdAt: existing?.createdAt ?? now,
      updatedAt: now,
    };
    await onSaveNarration(record);
    setActiveNarrationId(record.id);
    setNotice('Historia, capítulo, punto de escucha y marcadores guardados en tu dispositivo.');
  };

  const neuralProgressPct =
    chapters.length > 0
      ? Math.min(
          100,
          Math.round(
            ((currentChapter + (chapterDuration > 0 ? chapterSeconds / chapterDuration : 0)) / chapters.length) * 100
          )
        )
      : 0;

  const progressPercent =
    voiceMode === 'fer_neural'
      ? neuralProgressPct
      : content.length > 0
        ? Math.min(100, Math.round((progressCharIndex / content.length) * 100))
        : 0;

  return (
    <div className="space-y-6 pb-8">
      {/* Bedside Night Mode Fullscreen Overlay */}
      {sleepMode && (
        <div
          role="dialog"
          aria-modal="true"
          aria-label="Modo Nocturno del Narrador"
          className="fixed inset-0 z-50 flex flex-col justify-between bg-[#020307] px-6 py-8 text-amber-100/85"
        >
          <div className="flex items-center justify-between">
            <div>
              <p className="text-xs tracking-[0.2em] text-amber-200/50">MODO NOCTURNO · ONIRIA</p>
              <h2 className="mt-1 font-editorial text-3xl text-amber-100/90">
                {title || 'Narración nocturna'}
              </h2>
            </div>
            <button
              type="button"
              onClick={() => setSleepMode(false)}
              aria-label="Salir del modo nocturno"
              className="flex min-h-[48px] min-w-[48px] items-center justify-center rounded-full border border-amber-200/20 text-amber-200/70 hover:text-amber-100"
            >
              <X className="h-5 w-5" />
            </button>
          </div>

          <div className="mx-auto max-w-2xl overflow-y-auto py-6 text-center">
            {voiceMode === 'fer_neural' && chapters[currentChapter] && (
              <p className="mb-3 text-xs tracking-[0.18em] text-amber-200/45">
                {chapters[currentChapter].title.toUpperCase()} · {currentChapter + 1}/{chapters.length}
              </p>
            )}
            <p className="font-editorial text-2xl leading-relaxed text-amber-100/75 whitespace-pre-line">
              {voiceMode === 'fer_neural' && chapters[currentChapter]
                ? chapters[currentChapter].text
                : content || 'Sin texto cargado.'}
            </p>
          </div>

          <div className="mx-auto flex w-full max-w-md flex-col items-center gap-4">
            <div className="h-1 w-full overflow-hidden rounded-full bg-amber-950/60">
              <div
                className="h-full bg-amber-300/60 transition-all"
                style={{ width: `${progressPercent}%` }}
              />
            </div>
            {sleepTimerEndsAt && (
              <p className="text-xs text-amber-200/50 tabular-nums">
                Temporizador: se apagará en {formatClock(sleepTimerLeft / 1000)}
              </p>
            )}
            <div className="flex items-center gap-4">
              <button
                type="button"
                onClick={handlePlayPause}
                className="inline-flex min-h-[54px] items-center gap-2 rounded-full border border-amber-200/30 bg-amber-200/10 px-8 text-sm font-medium text-amber-100"
              >
                {playbackState === 'playing' ? (
                  <>
                    <Pause className="h-5 w-5" /> Pausar
                  </>
                ) : (
                  <>
                    <Play className="h-5 w-5" /> Escuchar
                  </>
                )}
              </button>
              <button
                type="button"
                onClick={handleStopAll}
                className="inline-flex min-h-[54px] items-center gap-2 rounded-full border border-rose-400/25 px-5 text-sm text-rose-200/80"
              >
                <Square className="h-4 w-4" /> Detener
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Header */}
      <div className="flex flex-col gap-4 border-b border-slate-800/80 pb-5 sm:flex-row sm:items-end sm:justify-between">
        <div>
          <h1 className="font-editorial text-4xl font-semibold text-white">Narrador Nocturno</h1>
          <p className="mt-1 text-sm text-slate-400">
            Lecturas por capítulos desde tus sueños con voz neuronal generada en tu dispositivo:
            reanudación exacta, marcadores, temporizador de sueño y ambiente sonoro local.
          </p>
        </div>
        <div className="flex flex-wrap items-center gap-2.5">
          <button
            type="button"
            onClick={() => setSleepMode(true)}
            disabled={!content.trim()}
            className="inline-flex min-h-[44px] items-center gap-2 rounded-xl border border-amber-400/40 bg-amber-500/10 px-4 text-xs font-semibold text-amber-200 hover:bg-amber-500/20 disabled:opacity-40"
          >
            <Moon className="h-4 w-4" aria-hidden="true" />
            Modo nocturno
          </button>
          <button
            type="button"
            onClick={handleSaveProgress}
            disabled={!content.trim()}
            className="inline-flex min-h-[44px] items-center gap-2 rounded-xl bg-violet-600 px-4 text-xs font-semibold text-white hover:bg-violet-500 disabled:opacity-40"
          >
            <Save className="h-4 w-4" aria-hidden="true" />
            Guardar progreso
          </button>
        </div>
      </div>

      <div className="grid gap-6 lg:grid-cols-12">
        {/* Controls Sidebar */}
        <aside className="space-y-5 lg:col-span-5">
          <div className="rounded-2xl border border-slate-800/80 bg-[#0b1020]/90 p-5 space-y-4">
            <h2 className="font-editorial text-2xl font-semibold text-white">
              Semillas oníricas y dirección
            </h2>

            {/* Dream Multi-Select */}
            <div className="space-y-2">
              <span className="text-xs font-medium text-slate-300">
                Sueños incluidos ({selectedDreamIds.length})
              </span>
              {dreams.length === 0 ? (
                <p className="text-xs text-slate-500">
                  Registra sueños en tu Diario para tejer historias personalizadas. También puedes
                  escribir directamente en el editor.
                </p>
              ) : (
                <div className="max-h-40 space-y-1.5 overflow-y-auto pr-1">
                  {dreams.map((d) => {
                    const checked = selectedDreamIds.includes(d.id);
                    return (
                      <label
                        key={d.id}
                        className={`flex cursor-pointer items-center gap-2.5 rounded-lg border px-3 py-2 text-xs ${
                          checked
                            ? 'border-violet-500/60 bg-violet-500/10 text-white'
                            : 'border-slate-800 bg-[#06070d] text-slate-300'
                        }`}
                      >
                        <input
                          type="checkbox"
                          checked={checked}
                          onChange={(e) =>
                            setSelectedDreamIds((prev) =>
                              e.target.checked ? [...prev, d.id] : prev.filter((id) => id !== d.id)
                            )
                          }
                          className="h-4 w-4 accent-violet-500"
                        />
                        <span className="truncate">{d.title}</span>
                      </label>
                    );
                  })}
                </div>
              )}
            </div>

            {/* Duration & POV */}
            <div className="grid grid-cols-2 gap-3">
              <div>
                <label htmlFor="nar-dur" className="block text-xs text-slate-300">
                  Duración narrativa
                </label>
                <select
                  id="nar-dur"
                  value={settings.duration}
                  onChange={(e) =>
                    setSettings((s) => ({
                      ...s,
                      duration: e.target.value as NarratorSettings['duration'],
                    }))
                  }
                  className="mt-1 min-h-[42px] w-full rounded-xl border border-slate-700 bg-[#06070d] px-3 text-xs text-white"
                >
                  <option value="corto">Corta (~3 min)</option>
                  <option value="medio">Media (~6 min)</option>
                  <option value="extenso">Extensa (~10 min)</option>
                </select>
              </div>
              <div>
                <label htmlFor="nar-pov" className="block text-xs text-slate-300">
                  Perspectiva
                </label>
                <select
                  id="nar-pov"
                  value={settings.pov}
                  onChange={(e) =>
                    setSettings((s) => ({ ...s, pov: e.target.value as 'first' | 'third' }))
                  }
                  className="mt-1 min-h-[42px] w-full rounded-xl border border-slate-700 bg-[#06070d] px-3 text-xs text-white"
                >
                  <option value="first">Primera persona</option>
                  <option value="third">Tercera persona</option>
                </select>
              </div>
            </div>

            {/* Genre */}
            <div>
              <label htmlFor="nar-genre" className="block text-xs text-slate-300">
                Género narrativo
              </label>
              <select
                id="nar-genre"
                value={settings.genre}
                onChange={(e) => setSettings((s) => ({ ...s, genre: e.target.value }))}
                className="mt-1 min-h-[42px] w-full rounded-xl border border-slate-700 bg-[#06070d] px-3 text-xs text-white"
              >
                {GENRES.map((g) => (
                  <option key={g} value={g}>
                    {g}
                  </option>
                ))}
              </select>
            </div>

            {/* Sliders: Speed, Intensity, Creativity */}
            <div className="space-y-3">
              <div>
                <div className="flex justify-between text-xs">
                  <label htmlFor="nar-speed" className="text-slate-300">
                    Velocidad de lectura
                  </label>
                  <span className="font-mono text-emerald-300 tabular-nums">
                    {settings.readingSpeed.toFixed(2)}x
                  </span>
                </div>
                <input
                  id="nar-speed"
                  type="range"
                  min={0.6}
                  max={1.4}
                  step={0.05}
                  value={settings.readingSpeed}
                  onChange={(e) =>
                    setSettings((s) => ({ ...s, readingSpeed: Number(e.target.value) }))
                  }
                  className="mt-1 w-full accent-emerald-500"
                />
              </div>

              <div className="grid grid-cols-2 gap-3">
                <div>
                  <div className="flex justify-between text-xs">
                    <label htmlFor="nar-int" className="text-slate-300">
                      Intensidad
                    </label>
                    <span className="font-mono text-violet-300 tabular-nums">
                      {settings.emotionalIntensity}/10
                    </span>
                  </div>
                  <input
                    id="nar-int"
                    type="range"
                    min={1}
                    max={10}
                    value={settings.emotionalIntensity}
                    onChange={(e) =>
                      setSettings((s) => ({ ...s, emotionalIntensity: Number(e.target.value) }))
                    }
                    className="mt-1 w-full accent-violet-500"
                  />
                </div>
                <div>
                  <div className="flex justify-between text-xs">
                    <label htmlFor="nar-crea" className="text-slate-300">
                      Creatividad
                    </label>
                    <span className="font-mono text-amber-300 tabular-nums">
                      {settings.creativity}/10
                    </span>
                  </div>
                  <input
                    id="nar-crea"
                    type="range"
                    min={1}
                    max={10}
                    value={settings.creativity}
                    onChange={(e) =>
                      setSettings((s) => ({ ...s, creativity: Number(e.target.value) }))
                    }
                    className="mt-1 w-full accent-amber-500"
                  />
                </div>
              </div>
            </div>

            {/* Character selection */}
            {characterMemories.length > 0 && (
              <div className="space-y-1.5">
                <span className="text-xs text-slate-300">Personajes a incluir</span>
                <div className="flex flex-wrap gap-1.5">
                  {characterMemories.map((c) => {
                    const active = settings.selectedCharacters.includes(c.name);
                    return (
                      <button
                        key={c.id}
                        type="button"
                        onClick={() =>
                          setSettings((s) => ({
                            ...s,
                            selectedCharacters: active
                              ? s.selectedCharacters.filter((n) => n !== c.name)
                              : [...s.selectedCharacters, c.name],
                          }))
                        }
                        className={`min-h-[34px] rounded-lg border px-2.5 text-xs ${
                          active
                            ? 'border-emerald-400/60 bg-emerald-500/15 text-emerald-200'
                            : 'border-slate-800 bg-[#06070d] text-slate-400'
                        }`}
                      >
                        {c.name}
                      </button>
                    );
                  })}
                </div>
              </div>
            )}

            {/* Soundscape */}
            <div className="space-y-2 border-t border-slate-800/80 pt-3">
              <div className="flex items-center justify-between">
                <span className="text-xs font-medium text-slate-300">Ambiente sonoro</span>
                <button
                  type="button"
                  onClick={handleToggleAmbient}
                  className="inline-flex min-h-[36px] items-center gap-1.5 rounded-lg border border-slate-700 px-3 text-xs text-slate-200 hover:border-emerald-400"
                >
                  {ambientActive ? (
                    <>
                      <Volume2 className="h-3.5 w-3.5 text-emerald-300" /> Activo
                    </>
                  ) : (
                    <>
                      <VolumeX className="h-3.5 w-3.5 text-slate-400" /> Silenciado
                    </>
                  )}
                </button>
              </div>
              <div className="grid grid-cols-2 gap-1.5">
                {SOUNDSCAPES.map((sc) => (
                  <button
                    key={sc.id}
                    type="button"
                    onClick={() => toggleSoundscape(sc.id)}
                    className={`min-h-[38px] rounded-lg border text-xs ${
                      settings.soundscape === sc.id
                        ? 'border-emerald-400/60 bg-emerald-500/15 text-emerald-200'
                        : 'border-slate-800 bg-[#06070d] text-slate-400 hover:text-white'
                    }`}
                  >
                    {sc.label}
                  </button>
                ))}
              </div>
              <input
                type="range"
                min={0.05}
                max={0.75}
                step={0.05}
                value={ambientVolume}
                aria-label="Volumen del ambiente sonoro"
                onChange={(e) => {
                  const v = Number(e.target.value);
                  setAmbientVolume(v);
                  audioEngine.setVolume(v);
                }}
                className="w-full accent-emerald-500"
              />
            </div>

            <div className="flex flex-col gap-2 pt-1">
              <button
                type="button"
                onClick={handleGenerateLocalStory}
                disabled={generating || selectedDreamIds.length === 0}
                className="inline-flex min-h-[46px] w-full items-center justify-center gap-2 rounded-xl bg-violet-600 px-4 text-xs font-semibold text-white hover:bg-violet-500 disabled:opacity-40"
              >
                <Sparkles className="h-4 w-4" aria-hidden="true" />
                {generating ? 'Preparando lectura nocturna…' : 'Preparar lectura nocturna (local)'}
              </button>
              <button
                type="button"
                disabled={selectedDreamIds.length === 0}
                onClick={handleWeaveManual}
                className="min-h-[42px] w-full rounded-xl border border-slate-700 bg-[#06070d] text-xs font-medium text-slate-200 hover:border-slate-500 disabled:opacity-40"
              >
                Ensamblar lectura directa (texto exacto)
              </button>
            </div>
          </div>

          {/* Saved Narrations */}
          {narrations.length > 0 && (
            <div className="rounded-2xl border border-slate-800/80 bg-[#0b1020]/90 p-5 space-y-2.5">
              <h3 className="text-xs font-semibold text-slate-300">
                Historias guardadas ({narrations.length})
              </h3>
              {narrations.map((n) => (
                <div
                  key={n.id}
                  className="flex items-center justify-between gap-2 rounded-xl border border-slate-800 bg-[#06070d]/70 px-3 py-2"
                >
                  <button
                    type="button"
                    onClick={() => {
                      setActiveNarrationId(n.id);
                      setTitle(n.title);
                      setContent(n.content);
                      setSettings(n.settings);
                      setProgressCharIndex(n.progressCharIndex);
                      setProvenance(n.provenance);
                      playerRef.current?.stop();
                      const restoredChapters = splitNarrationIntoChapters(n.content);
                      const chapterIdx =
                        typeof n.progressChapterIndex === 'number'
                          ? n.progressChapterIndex
                          : chapterForCharIndex(restoredChapters, n.progressCharIndex);
                      setCurrentChapter(chapterIdx);
                      setChapterSeconds(n.progressSeconds ?? 0);
                      positionRef.current = { chapter: chapterIdx, seconds: n.progressSeconds ?? 0 };
                      setBookmarks(n.bookmarks ?? []);
                      if (n.voice?.mode) setVoiceMode(n.voice.mode);
                      if (n.voice?.identityId) setNarratorIdentityId(n.voice.identityId);
                      if (n.voice?.style) setNarratorStyle(n.voice.style as PerformanceStyle);
                      if (n.voice?.presetId) setNarratorPresetId(n.voice.presetId);
                    }}
                    className="min-w-0 flex-1 text-left"
                  >
                    <p className="truncate text-xs font-semibold text-slate-100">{n.title}</p>
                    <p className="font-mono text-[11px] text-slate-500 tabular-nums">
                      Progreso: {n.content.length ? Math.round((n.progressCharIndex / n.content.length) * 100) : 0}%
                    </p>
                  </button>
                  <button
                    type="button"
                    aria-label={`Eliminar narración ${n.title}`}
                    onClick={() => onDeleteNarration(n.id)}
                    className="p-2 text-slate-500 hover:text-rose-300"
                  >
                    <Trash2 className="h-3.5 w-3.5" />
                  </button>
                </div>
              ))}
            </div>
          )}
        </aside>

        {/* Right Column: Story Reader & Voice Player */}
        <section className="space-y-5 rounded-2xl border border-slate-800/80 bg-[#0b1020]/90 p-6 lg:col-span-7">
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

          {/* Voice Playback Bar (FER Neural Voice Engine + optional system voice) */}
          <div className="space-y-3 rounded-xl border border-slate-800 bg-[#06070d] p-4">
            <div className="flex flex-wrap items-center justify-between gap-2.5">
              <div className="inline-flex rounded-lg border border-slate-800 bg-[#0b1020] p-1">
                <button
                  type="button"
                  onClick={() => {
                    handleStopAll();
                    setVoiceMode('fer_neural');
                  }}
                  className={`inline-flex min-h-[34px] items-center gap-1.5 rounded-md px-3 text-xs font-semibold transition-colors ${
                    voiceMode === 'fer_neural' ? 'bg-violet-600 text-white' : 'text-slate-400 hover:text-white'
                  }`}
                >
                  <Sparkles className="h-3.5 w-3.5" aria-hidden="true" />
                  Voz neuronal FER
                </button>
                <button
                  type="button"
                  onClick={() => {
                    handleStopAll();
                    setVoiceMode('local_browser');
                  }}
                  className={`inline-flex min-h-[34px] items-center gap-1.5 rounded-md px-3 text-xs font-medium transition-colors ${
                    voiceMode === 'local_browser' ? 'bg-emerald-600 text-white' : 'text-slate-400 hover:text-white'
                  }`}
                  title="Voz del sistema del dispositivo: no es neuronal ni una identidad FER"
                >
                  <Volume2 className="h-3.5 w-3.5" aria-hidden="true" />
                  Voz del sistema
                </button>
              </div>

              <div className="flex flex-wrap items-center gap-2">
                <button
                  type="button"
                  onClick={handlePlayPause}
                  disabled={!content.trim() || (voiceMode === 'fer_neural' && neuralState === 'preparing')}
                  className="inline-flex min-h-[42px] items-center gap-2 rounded-xl bg-emerald-600 px-4 text-xs font-semibold text-white hover:bg-emerald-500 disabled:opacity-40"
                >
                  {voiceMode === 'fer_neural' && neuralState === 'preparing' ? (
                    <>
                      <Loader2 className="h-4 w-4 animate-spin" aria-hidden="true" /> Generando capítulo…
                    </>
                  ) : playbackState === 'playing' ? (
                    <>
                      <Pause className="h-4 w-4" aria-hidden="true" /> Pausar
                    </>
                  ) : playbackState === 'paused' ? (
                    <>
                      <Play className="h-4 w-4" aria-hidden="true" /> Continuar
                    </>
                  ) : (
                    <>
                      <Play className="h-4 w-4" aria-hidden="true" />
                      {voiceMode === 'fer_neural' && (currentChapter > 0 || chapterSeconds > 1)
                        ? `Reanudar (${currentChapter + 1}/${Math.max(1, chapters.length)})`
                        : 'Escuchar'}
                    </>
                  )}
                </button>
                <button
                  type="button"
                  onClick={handleStopAll}
                  aria-label="Detener reproducción y sonido"
                  className="inline-flex min-h-[42px] items-center gap-1.5 rounded-xl border border-slate-700 px-3 text-xs text-slate-300 hover:text-white"
                >
                  <Square className="h-3.5 w-3.5" aria-hidden="true" /> Detener
                </button>
                {voiceMode === 'fer_neural' && (
                  <>
                    <button
                      type="button"
                      onClick={handleAddBookmark}
                      disabled={playbackState === 'idle'}
                      className="inline-flex min-h-[42px] items-center gap-1.5 rounded-xl border border-amber-400/40 px-3 text-xs text-amber-100 disabled:opacity-40"
                    >
                      <Bookmark className="h-3.5 w-3.5" aria-hidden="true" /> Marcador
                    </button>
                    <button
                      type="button"
                      onClick={() => void handleExportFullWav()}
                      disabled={Boolean(exportProgress) || !content.trim()}
                      className="inline-flex min-h-[42px] items-center gap-1.5 rounded-xl border border-violet-400/50 bg-violet-500/15 px-3 text-xs font-medium text-violet-100 hover:bg-violet-500/25 disabled:opacity-40"
                    >
                      <Download className="h-3.5 w-3.5" aria-hidden="true" />
                      {exportProgress ? `WAV ${exportProgress}` : 'WAV completo'}
                    </button>
                  </>
                )}
              </div>
            </div>

            {voiceMode === 'fer_neural' ? (
              <div className="space-y-3 border-t border-slate-800/80 pt-3">
                {availableIdentities.length === 0 && (
                  <p className="rounded-lg border border-amber-500/30 bg-amber-950/20 px-3 py-2 text-[11px] text-amber-100">
                    No hay voces neuronales instaladas en este dispositivo. Abre <strong>FER Voice Studio</strong> e
                    instala un paquete .ferVoice (MATEO o ELENA). Mientras tanto puedes usar la voz del sistema
                    (no neuronal).
                    {onOpenVoiceStudio && (
                      <button
                        type="button"
                        onClick={onOpenVoiceStudio}
                        className="mt-2 flex min-h-[44px] items-center justify-center rounded-xl bg-violet-600 px-4 text-xs font-semibold text-white"
                      >
                        Instalar una voz
                      </button>
                    )}
                    <button type="button" onClick={refreshIdentities} className="ml-2 underline">
                      Volver a comprobar
                    </button>
                  </p>
                )}
                <div className="grid gap-2.5 sm:grid-cols-3">
                  <label className="block text-[11px] text-slate-300">
                    Preajuste nocturno
                    <select
                      value={narratorPresetId}
                      onChange={(e) => {
                        const preset = NARRATOR_VOICE_STYLES.find((st) => st.id === e.target.value);
                        setNarratorPresetId(e.target.value);
                        if (preset) {
                          setNarratorIdentityId(preset.identityId);
                          setNarratorStyle(preset.style);
                          setSettings((st) => ({ ...st, readingSpeed: preset.speed }));
                        }
                      }}
                      className="mt-1 min-h-[38px] w-full rounded-lg border border-slate-800 bg-[#0b1020] px-2.5 text-xs text-slate-100"
                    >
                      {NARRATOR_VOICE_STYLES.map((st) => (
                        <option key={st.id} value={st.id}>
                          {st.label}
                        </option>
                      ))}
                    </select>
                  </label>
                  <label className="block text-[11px] text-slate-300">
                    Identidad vocal
                    <select
                      value={narratorIdentityId}
                      onChange={(e) => setNarratorIdentityId(e.target.value)}
                      aria-label="Identidad vocal neuronal"
                      className="mt-1 min-h-[38px] w-full rounded-lg border border-slate-800 bg-[#0b1020] px-2.5 text-xs text-slate-100"
                    >
                      {identities.map((x) => (
                        <option key={x.identity.id} value={x.identity.id} disabled={!x.available}>
                          {x.identity.name} · {x.identity.accentLabel}
                          {x.available ? '' : x.identity.basePackId ? ' (no instalada)' : ' (pendiente)'}
                        </option>
                      ))}
                    </select>
                  </label>
                  <label className="block text-[11px] text-slate-300">
                    Dirección vocal
                    <select
                      value={narratorStyle}
                      onChange={(e) => setNarratorStyle(e.target.value as PerformanceStyle)}
                      aria-label="Estilo de interpretación"
                      className="mt-1 min-h-[38px] w-full rounded-lg border border-slate-800 bg-[#0b1020] px-2.5 text-xs text-slate-100"
                    >
                      {PERFORMANCE_PRESETS.map((pp) => (
                        <option key={pp.id} value={pp.id}>
                          {pp.label}
                        </option>
                      ))}
                    </select>
                  </label>
                </div>
                <p className="text-[10px] leading-relaxed text-slate-500">
                  {getPerformancePreset(narratorStyle).limitation}
                </p>

                <div className="grid gap-3 sm:grid-cols-2">
                  <label className="block text-[11px] text-slate-300">
                    Volumen de la voz {volumeAdjustable ? `${Math.round(voiceVolume * 100)}%` : ''}
                    {volumeAdjustable ? (
                      <input
                        type="range"
                        min={0}
                        max={1}
                        step={0.05}
                        value={voiceVolume}
                        onChange={(e) => setVoiceVolume(Number(e.target.value))}
                        className="mt-1 w-full accent-violet-500"
                      />
                    ) : (
                      <span className="mt-1 block text-[10px] text-slate-500">
                        En este navegador (iPhone/iPad) el volumen de la voz se controla con los botones del
                        dispositivo; el ambiente tiene su propio control independiente.
                      </span>
                    )}
                  </label>
                  <label className="block text-[11px] text-slate-300">
                    <span className="inline-flex items-center gap-1">
                      <Timer className="h-3 w-3" aria-hidden="true" /> Temporizador de sueño
                    </span>
                    <select
                      value={sleepTimerMin}
                      onChange={(e) => handleSetSleepTimer(Number(e.target.value))}
                      className="mt-1 min-h-[38px] w-full rounded-lg border border-slate-800 bg-[#0b1020] px-2.5 text-xs text-slate-100"
                    >
                      {[0, 10, 20, 30, 45, 60, 90].map((m) => (
                        <option key={m} value={m}>
                          {m === 0 ? 'Sin temporizador' : `${m} minutos`}
                        </option>
                      ))}
                    </select>
                    {sleepTimerEndsAt && (
                      <span className="mt-1 block font-mono text-[10px] text-amber-200/70 tabular-nums">
                        Se apagará en {formatClock(sleepTimerLeft / 1000)} (desvanecido final de 30 s)
                      </span>
                    )}
                  </label>
                </div>

                <div className="flex flex-wrap items-center justify-between gap-2 font-mono text-[11px] text-violet-200/80 tabular-nums">
                  <span>
                    {chapters.length > 0
                      ? `Capítulo ${currentChapter + 1}/${chapters.length} · ${formatClock(chapterSeconds)}${chapterDuration ? ` / ${formatClock(chapterDuration)}` : ''}`
                      : 'Sin capítulos'}
                  </span>
                  <span>{progressPercent}% total</span>
                </div>
                {lastClipInfo && (
                  <p className="text-[10px] text-slate-500">
                    Inferencia neuronal real en tu dispositivo · {lastClipInfo}
                  </p>
                )}

                {chapters.length > 0 && (
                  <div className="max-h-44 space-y-1 overflow-y-auto pr-1" aria-label="Capítulos">
                    {chapters.map((ch) => (
                      <button
                        key={ch.index}
                        type="button"
                        onClick={() => startNeuralFrom(ch.index, 0)}
                        className={`flex w-full items-center justify-between gap-2 rounded-lg border px-2.5 py-1.5 text-left text-[11px] ${
                          ch.index === currentChapter
                            ? 'border-violet-500/60 bg-violet-500/10 text-white'
                            : 'border-slate-800 bg-[#0b1020] text-slate-300 hover:border-slate-600'
                        }`}
                      >
                        <span className="truncate">
                          {ch.index + 1}. {ch.title}
                        </span>
                        <span className="shrink-0 text-[10px] text-slate-500">
                          {readyChapters.has(ch.index) ? 'listo' : `${ch.text.length} car.`}
                        </span>
                      </button>
                    ))}
                  </div>
                )}

                {bookmarks.length > 0 && (
                  <div className="space-y-1" aria-label="Marcadores">
                    <p className="text-[11px] font-medium text-amber-200/80">Marcadores</p>
                    {bookmarks.map((bm) => (
                      <div key={bm.id} className="flex items-center justify-between gap-2 text-[11px]">
                        <button
                          type="button"
                          onClick={() => startNeuralFrom(bm.chapterIndex, bm.seconds)}
                          className="min-h-[32px] flex-1 truncate rounded-lg border border-amber-400/20 px-2 text-left text-amber-100 hover:bg-amber-500/10"
                        >
                          {bm.label}
                        </button>
                        <button
                          type="button"
                          aria-label={`Eliminar marcador ${bm.label}`}
                          onClick={() => setBookmarks((prev) => prev.filter((b) => b.id !== bm.id))}
                          className="p-2 text-slate-500 hover:text-rose-300"
                        >
                          <Trash2 className="h-3 w-3" />
                        </button>
                      </div>
                    ))}
                  </div>
                )}
              </div>
            ) : (
              <div className="space-y-2 border-t border-slate-800/80 pt-2.5">
                <p className="text-[10px] text-slate-500">
                  Voz del sistema del dispositivo (Web Speech): no es neuronal ni una identidad FER, y su calidad
                  depende de las voces instaladas en tu equipo.
                </p>
                <div className="flex flex-wrap items-center justify-between gap-3">
                  {voices.length > 0 && (
                    <select
                      value={selectedVoiceURI}
                      onChange={(e) => setSelectedVoiceURI(e.target.value)}
                      aria-label="Seleccionar voz del sistema"
                      className="min-h-[38px] max-w-[240px] rounded-lg border border-slate-800 bg-[#0b1020] px-2.5 text-xs text-slate-200"
                    >
                      {voices.map((v) => (
                        <option key={v.voiceURI} value={v.voiceURI}>
                          {v.name} ({v.lang})
                        </option>
                      ))}
                    </select>
                  )}
                  <span className="font-mono text-xs text-slate-400 tabular-nums">{progressPercent}%</span>
                </div>
              </div>
            )}
          </div>

          <div className="flex flex-wrap items-center justify-between gap-2">
            <input
              type="text"
              value={title}
              onChange={(e) => setTitle(e.target.value)}
              placeholder="Título de la historia nocturna…"
              aria-label="Título de la narración"
              className="min-w-[200px] flex-1 bg-transparent font-editorial text-3xl font-semibold text-white placeholder:text-slate-600 focus:outline-none"
            />
            <ProvenanceLabel type={provenance} compact />
          </div>

          <textarea
            rows={14}
            value={content}
            onChange={(e) => setContent(e.target.value)}
            placeholder="Selecciona uno o más sueños y pulsa «Preparar lectura nocturna» o «Ensamblar lectura directa», o escribe aquí. Separa capítulos con una línea «—» o «Capítulo …»."
            aria-label="Texto de la narración nocturna"
            className="w-full rounded-xl border border-slate-800 bg-[#06070d] p-5 text-base leading-relaxed text-slate-200 placeholder:text-slate-600 focus:border-violet-500 focus:outline-none"
          />
        </section>
      </div>
    </div>
  );
};
