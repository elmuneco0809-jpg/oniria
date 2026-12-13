import React, { useEffect, useMemo, useRef, useState } from 'react';
import {
  Download,
  Loader2,
  Moon,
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
  NarrationRecord,
  NarratorSettings,
  ProvenanceType,
  SoundscapeType,
} from '../types/oniria';
import { generateId } from '../utils/dreamLogic';
import { aiClient } from '../services/aiClient';
import { audioEngine } from '../utils/audioEngine';
import { base64WavToObjectUrl } from '../utils/voiceEngine';
import {
  GEMINI_NEURAL_VOICES,
  NARRATOR_VOICE_STYLES,
  type GeminiVoiceName,
} from '../utils/voiceCatalog';
import { ProvenanceLabel } from './ProvenanceLabel';

interface NightNarratorViewProps {
  dreams: DreamRecord[];
  memories: MemoryItem[];
  narrations: NarrationRecord[];
  onSaveNarration: (record: NarrationRecord) => Promise<void>;
  onDeleteNarration: (id: string) => Promise<void>;
  onRequestAIConsent: (action: () => Promise<void>) => void;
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
  const [voiceMode, setVoiceMode] = useState<'gemini_neural' | 'local_browser'>('gemini_neural');
  const [geminiVoiceName, setGeminiVoiceName] = useState<GeminiVoiceName>('Zephyr');
  const [narratorStyleId, setNarratorStyleId] = useState<string>(NARRATOR_VOICE_STYLES[0].id);
  const [customVoiceStyle, setCustomVoiceStyle] = useState<string>('');
  const [neuralAudioUrl, setNeuralAudioUrl] = useState<string | null>(null);
  const [neuralAudioSourceText, setNeuralAudioSourceText] = useState<string>('');
  const [neuralModelUsed, setNeuralModelUsed] = useState<string | null>(null);
  const [neuralProgressPct, setNeuralProgressPct] = useState<number>(0);
  const [synthesizingVoice, setSynthesizingVoice] = useState<boolean>(false);

  const [playbackState, setPlaybackState] = useState<'idle' | 'playing' | 'paused'>('idle');
  const [ambientActive, setAmbientActive] = useState(false);
  const [ambientVolume, setAmbientVolume] = useState(0.32);
  const [sleepMode, setSleepMode] = useState(false);

  const [generating, setGenerating] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [notice, setNotice] = useState<string | null>(null);

  const utteranceRef = useRef<SpeechSynthesisUtterance | null>(null);
  const neuralAudioRef = useRef<HTMLAudioElement | null>(null);
  const neuralAudioUrlRef = useRef<string | null>(null);
  const baseOffsetRef = useRef(0);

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
      if (neuralAudioRef.current) {
        neuralAudioRef.current.pause();
        neuralAudioRef.current = null;
      }
      if (neuralAudioUrlRef.current) {
        URL.revokeObjectURL(neuralAudioUrlRef.current);
        neuralAudioUrlRef.current = null;
      }
      audioEngine.stop();
    };
  }, [speechSupported]);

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

  const stopNeuralAudio = () => {
    if (neuralAudioRef.current) {
      neuralAudioRef.current.pause();
      neuralAudioRef.current.currentTime = 0;
    }
    setNeuralProgressPct(0);
  };

  const handleStopAll = () => {
    if (speechSupported) {
      window.speechSynthesis.cancel();
    }
    stopNeuralAudio();
    audioEngine.stop();
    setAmbientActive(false);
    setPlaybackState('idle');
    setSleepMode(false);
  };

  const playNeuralAudioFromUrl = async (url: string) => {
    if (speechSupported) {
      window.speechSynthesis.cancel();
    }
    if (neuralAudioRef.current) {
      neuralAudioRef.current.pause();
    }
    const audio = new Audio(url);
    audio.playbackRate = Math.max(0.75, Math.min(1.35, settings.readingSpeed));
    audio.ontimeupdate = () => {
      if (audio.duration && Number.isFinite(audio.duration)) {
        const pct = Math.min(100, Math.round((audio.currentTime / audio.duration) * 100));
        setNeuralProgressPct(pct);
      }
    };
    audio.onended = () => {
      setPlaybackState('idle');
      setNeuralProgressPct(0);
    };
    audio.onerror = () => {
      setPlaybackState('idle');
      setError('No se pudo reproducir el archivo WAV generado.');
    };
    neuralAudioRef.current = audio;

    if (settings.soundscape !== 'silencio' && !ambientActive) {
      audioEngine.setVolume(ambientVolume);
      audioEngine.start(settings.soundscape);
      setAmbientActive(true);
    }
    await audio.play();
    setPlaybackState('playing');
  };

  const handleGenerateAndPlayNeural = () => {
    const cleanContent = content.trim();
    if (!cleanContent) {
      setError('Escribe o genera una historia antes de sintetizar la voz neuronal.');
      return;
    }

    onRequestAIConsent(async () => {
      setSynthesizingVoice(true);
      setError(null);
      setNotice(null);
      try {
        const preset =
          NARRATOR_VOICE_STYLES.find((s) => s.id === narratorStyleId) ?? NARRATOR_VOICE_STYLES[0];
        const stylePrompt = customVoiceStyle.trim() || preset.stylePrompt;

        const res = await aiClient.synthesizeVoice({
          text: cleanContent,
          voiceName: geminiVoiceName,
          stylePrompt,
          language: 'es-MX',
          rate: settings.readingSpeed,
          mode: 'design',
          useVoiceDesign: true,
        });

        const url = base64WavToObjectUrl(res.audioBase64, res.mimeType);
        if (neuralAudioUrlRef.current) {
          URL.revokeObjectURL(neuralAudioUrlRef.current);
        }
        neuralAudioUrlRef.current = url;
        setNeuralAudioUrl(url);
        setNeuralAudioSourceText(cleanContent);
        setNeuralModelUsed(res.modelUsed);
        setNotice(
          `Voz neuronal ${res.voiceName} (${res.modelUsed}) lista. Puedes pausar, escuchar en modo nocturno o descargar el WAV.`
        );
        await playNeuralAudioFromUrl(url);
      } catch (err) {
        setError(
          err instanceof Error
            ? err.message
            : 'No se pudo generar la voz neuronal con Gemini TTS.'
        );
      } finally {
        setSynthesizingVoice(false);
      }
    });
  };

  const startSpeakingFrom = (offset: number) => {
    if (!speechSupported || !content.trim()) {
      setError('No hay narración disponible o la síntesis de voz no es compatible en este navegador.');
      return;
    }
    stopNeuralAudio();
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
    if (voiceMode === 'gemini_neural') {
      if (!content.trim()) {
        setError('Escribe o genera una historia antes de reproducir.');
        return;
      }
      const hasCurrentClip = Boolean(neuralAudioUrl && neuralAudioSourceText === content.trim());
      if (playbackState === 'playing' && neuralAudioRef.current) {
        neuralAudioRef.current.pause();
        setPlaybackState('paused');
        return;
      }
      if (playbackState === 'paused' && neuralAudioRef.current && hasCurrentClip) {
        neuralAudioRef.current.playbackRate = Math.max(0.75, Math.min(1.35, settings.readingSpeed));
        neuralAudioRef.current.play().catch(() => {
          setError('No se pudo reanudar el audio neuronal.');
        });
        setPlaybackState('playing');
        return;
      }
      if (hasCurrentClip && neuralAudioUrl) {
        void playNeuralAudioFromUrl(neuralAudioUrl);
        return;
      }
      handleGenerateAndPlayNeural();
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

  const handleGenerateWithGemini = () => {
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
        const res = await aiClient.generateNarratorStory({
          dreams: chosen,
          settings,
        });
        setTitle(res.result.title || 'Relato nocturno');
        setContent(res.result.story || '');
        setProvenance(res.provenance);
        setProgressCharIndex(0);
        setActiveNarrationId(null);
        setNotice('Historia nocturna generada. Puedes escucharla ahora o guardar tu progreso.');
      } catch (err) {
        setError(err instanceof Error ? err.message : 'No se pudo generar la narración con Gemini.');
      } finally {
        setGenerating(false);
      }
    });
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
      progressCharIndex,
      provenance,
      createdAt: existing?.createdAt ?? now,
      updatedAt: now,
    };
    await onSaveNarration(record);
    setActiveNarrationId(record.id);
    setNotice('Historia y punto de lectura guardados en IndexedDB.');
  };

  const progressPercent =
    voiceMode === 'gemini_neural'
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
            <p className="font-editorial text-2xl leading-relaxed text-amber-100/75 whitespace-pre-line">
              {content || 'Sin texto cargado.'}
            </p>
          </div>

          <div className="mx-auto flex w-full max-w-md flex-col items-center gap-4">
            <div className="h-1 w-full overflow-hidden rounded-full bg-amber-950/60">
              <div
                className="h-full bg-amber-300/60 transition-all"
                style={{ width: `${progressPercent}%` }}
              />
            </div>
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
            Crea historias extensas desde uno o varios sueños, escúchalas con voz sintetizada y
            descansa en el modo nocturno con sonido ambiental.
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
                onClick={handleGenerateWithGemini}
                disabled={generating || selectedDreamIds.length === 0}
                className="inline-flex min-h-[46px] w-full items-center justify-center gap-2 rounded-xl bg-violet-600 px-4 text-xs font-semibold text-white hover:bg-violet-500 disabled:opacity-40"
              >
                <Sparkles className="h-4 w-4" aria-hidden="true" />
                {generating ? 'Tejiendo historia nocturna…' : 'Tejer historia con Gemini'}
              </button>
              <button
                type="button"
                disabled={selectedDreamIds.length === 0}
                onClick={handleWeaveManual}
                className="min-h-[42px] w-full rounded-xl border border-slate-700 bg-[#06070d] text-xs font-medium text-slate-200 hover:border-slate-500 disabled:opacity-40"
              >
                Ensamblar lectura directa (sin IA)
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

          {/* Voice Playback Bar (Gemini Neural TTS + Local Browser Fallback) */}
          <div className="space-y-3 rounded-xl border border-slate-800 bg-[#06070d] p-4">
            <div className="flex flex-wrap items-center justify-between gap-2.5">
              <div className="inline-flex rounded-lg border border-slate-800 bg-[#0b1020] p-1">
                <button
                  type="button"
                  onClick={() => {
                    handleStopAll();
                    setVoiceMode('gemini_neural');
                  }}
                  className={`inline-flex min-h-[34px] items-center gap-1.5 rounded-md px-3 text-xs font-semibold transition-colors ${
                    voiceMode === 'gemini_neural'
                      ? 'bg-violet-600 text-white'
                      : 'text-slate-400 hover:text-white'
                  }`}
                >
                  <Sparkles className="h-3.5 w-3.5" aria-hidden="true" />
                  Voz neuronal Gemini
                </button>
                <button
                  type="button"
                  onClick={() => {
                    handleStopAll();
                    setVoiceMode('local_browser');
                  }}
                  className={`inline-flex min-h-[34px] items-center gap-1.5 rounded-md px-3 text-xs font-medium transition-colors ${
                    voiceMode === 'local_browser'
                      ? 'bg-emerald-600 text-white'
                      : 'text-slate-400 hover:text-white'
                  }`}
                >
                  <Volume2 className="h-3.5 w-3.5" aria-hidden="true" />
                  Voz local
                </button>
              </div>

              <div className="flex flex-wrap items-center gap-2">
                <button
                  type="button"
                  onClick={handlePlayPause}
                  disabled={!content.trim() || synthesizingVoice}
                  className="inline-flex min-h-[42px] items-center gap-2 rounded-xl bg-emerald-600 px-4 text-xs font-semibold text-white hover:bg-emerald-500 disabled:opacity-40"
                >
                  {synthesizingVoice ? (
                    <>
                      <Loader2 className="h-4 w-4 animate-spin" aria-hidden="true" /> Sintetizando…
                    </>
                  ) : playbackState === 'playing' ? (
                    <>
                      <Pause className="h-4 w-4" aria-hidden="true" /> Pausar voz
                    </>
                  ) : playbackState === 'paused' ? (
                    <>
                      <Play className="h-4 w-4" aria-hidden="true" /> Continuar
                    </>
                  ) : (
                    <>
                      <Play className="h-4 w-4" aria-hidden="true" />
                      {voiceMode === 'gemini_neural' && neuralAudioSourceText !== content.trim()
                        ? 'Generar y escuchar'
                        : 'Reproducir voz'}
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
                {voiceMode === 'gemini_neural' && neuralAudioUrl && (
                  <a
                    href={neuralAudioUrl}
                    download={`${(title || 'oniria-narracion').toLowerCase().replace(/[^a-z0-9]+/g, '-')}.wav`}
                    className="inline-flex min-h-[42px] items-center gap-1.5 rounded-xl border border-violet-400/50 bg-violet-500/15 px-3 text-xs font-medium text-violet-100 hover:bg-violet-500/25"
                  >
                    <Download className="h-3.5 w-3.5" aria-hidden="true" /> WAV
                  </a>
                )}
              </div>
            </div>

            {voiceMode === 'gemini_neural' ? (
              <div className="space-y-2.5 border-t border-slate-800/80 pt-3">
                <div className="grid gap-2.5 sm:grid-cols-2">
                  <label className="block text-[11px] text-slate-300">
                    Voz neuronal Gemini
                    <select
                      value={geminiVoiceName}
                      onChange={(e) => {
                        setGeminiVoiceName(e.target.value as GeminiVoiceName);
                        setNeuralAudioSourceText('');
                      }}
                      aria-label="Seleccionar voz neuronal Gemini"
                      className="mt-1 min-h-[38px] w-full rounded-lg border border-slate-800 bg-[#0b1020] px-2.5 text-xs text-slate-100"
                    >
                      {GEMINI_NEURAL_VOICES.map((v) => (
                        <option key={v.id} value={v.id}>
                          {v.label} ({v.timbre})
                        </option>
                      ))}
                    </select>
                  </label>
                  <label className="block text-[11px] text-slate-300">
                    Estilo de interpretación
                    <select
                      value={narratorStyleId}
                      onChange={(e) => {
                        const nextId = e.target.value;
                        setNarratorStyleId(nextId);
                        const preset = NARRATOR_VOICE_STYLES.find((s) => s.id === nextId);
                        if (preset) setGeminiVoiceName(preset.defaultVoice);
                        setNeuralAudioSourceText('');
                      }}
                      aria-label="Estilo de interpretación neuronal"
                      className="mt-1 min-h-[38px] w-full rounded-lg border border-slate-800 bg-[#0b1020] px-2.5 text-xs text-slate-100"
                    >
                      {NARRATOR_VOICE_STYLES.map((st) => (
                        <option key={st.id} value={st.id}>
                          {st.label}
                        </option>
                      ))}
                    </select>
                  </label>
                </div>
                <div className="flex flex-wrap items-center gap-2">
                  <input
                    type="text"
                    value={customVoiceStyle}
                    onChange={(e) => {
                      setCustomVoiceStyle(e.target.value);
                      setNeuralAudioSourceText('');
                    }}
                    maxLength={240}
                    placeholder="Diseño de voz opcional (ej. susurro cálido mexicano con pausas lentas…)"
                    aria-label="Instrucción personalizada de estilo vocal"
                    className="min-h-[36px] min-w-[200px] flex-1 rounded-lg border border-slate-800 bg-[#0b1020] px-3 text-xs text-slate-200 placeholder:text-slate-500"
                  />
                  <span className="font-mono text-xs text-violet-300 tabular-nums">
                    {progressPercent}%{neuralModelUsed ? ` · ${neuralModelUsed}` : ''}
                  </span>
                </div>
              </div>
            ) : (
              <div className="flex flex-wrap items-center justify-between gap-3 border-t border-slate-800/80 pt-2.5">
                {voices.length > 0 && (
                  <select
                    value={selectedVoiceURI}
                    onChange={(e) => setSelectedVoiceURI(e.target.value)}
                    aria-label="Seleccionar voz de lectura local"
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
            placeholder="Selecciona uno o más sueños y pulsa «Tejer historia con Gemini» o «Ensamblar lectura directa» para comenzar tu sesión nocturna…"
            aria-label="Texto de la narración nocturna"
            className="w-full rounded-xl border border-slate-800 bg-[#06070d] p-5 text-base leading-relaxed text-slate-200 placeholder:text-slate-600 focus:border-violet-500 focus:outline-none"
          />
        </section>
      </div>
    </div>
  );
};
