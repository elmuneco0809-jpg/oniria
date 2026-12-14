import type { CartoonDialogueCue, CartoonPhonemeMark, CartoonViseme } from './types';
import type { VoiceIdentityProfile } from '../types/oniria';
import { emotionFromHint } from '../utils/voiceCatalog';
import { synthesizeNeuralClip } from '../utils/voiceEngine';
import type { VisemeMark } from '../engineVoice/synchronization/visemeSync';

/**
 * Modular Voice & Lip-Sync Architecture for ONIRIA Dream Cartoon 2D (v0.5.3).
 *
 * Connected to the FER Neural Voice Engine (on-device ONNX/WASM inference):
 *  - Audio for every dialogue cue is generated BEFORE final timing, so event durations follow the
 *    real audio length.
 *  - Each cue carries the measured viseme track (amplitude + phonemes) of its own waveform.
 *  - Without generated audio, a deterministic text-to-viseme estimate keeps scrubbing in sync.
 *  - STRICT single-speaker ownership: only the active speaker moves their mouth.
 */
export interface VoiceEngineAdapter {
  readonly id: 'fer_neural' | 'local_preview';
  readonly displayName: string;
  readonly isNeuralReady: boolean;
  speakPreview(cue: CartoonDialogueCue, volume?: number): void;
  stop(): void;
}

const CHAR_TO_VISEME: Record<string, CartoonViseme> = {
  a: 'A',
  á: 'A',
  e: 'E',
  é: 'E',
  i: 'I',
  í: 'I',
  y: 'I',
  o: 'O',
  ó: 'O',
  u: 'U',
  ú: 'U',
  ü: 'U',
  m: 'MBP',
  b: 'MBP',
  p: 'MBP',
  f: 'FV',
  v: 'FV',
};

/**
 * Generates deterministic phoneme/viseme marks from Spanish dialogue text
 * when an external phoneme alignment track is not attached.
 */
export function buildVisemeTrackFromText(text: string, durationSec: number): CartoonPhonemeMark[] {
  const cleaned = text
    .toLowerCase()
    .replace(/[^a-záéíóúüñ0-9\s,.!?¿¡]/g, '')
    .trim();
  if (!cleaned || durationSec <= 0.05) return [];

  const tokens = cleaned.split('');
  const step = Math.max(0.055, Math.min(0.11, (durationSec * 0.88) / Math.max(1, tokens.length)));
  const marks: CartoonPhonemeMark[] = [];
  let cursor = 0.05;

  for (let i = 0; i < tokens.length && cursor < durationSec - 0.04; i++) {
    const ch = tokens[i];
    if (ch === ' ' || ch === ',' || ch === '.' || ch === '!' || ch === '?') {
      const pause = ch === ' ' ? step * 0.65 : step * 1.65;
      marks.push({ time: cursor, duration: pause, viseme: 'rest' });
      cursor += pause;
      continue;
    }
    const viseme: CartoonViseme = CHAR_TO_VISEME[ch] ?? 'CONS';
    const prev = marks[marks.length - 1];
    if (prev && prev.viseme === viseme && Math.abs(prev.time + prev.duration - cursor) < 0.01) {
      prev.duration += step;
    } else {
      marks.push({ time: cursor, duration: step, viseme });
    }
    cursor += step;
  }

  return marks;
}

/**
 * Resolves the exact viseme for a specific actor at localTime within an active dialogue cue.
 * Enforces STRICT single-speaker lip-sync: any actor other than `cue.speakerActorId` returns `'rest'`.
 */
export function resolveActorViseme(
  actorId: string,
  cue: CartoonDialogueCue | null,
  localTime: number,
  cueDuration: number,
  liveAudioAmplitude?: number
): CartoonViseme {
  if (!cue || cue.speakerActorId !== actorId) {
    return 'rest';
  }
  if (localTime < 0 || localTime > cueDuration) {
    return 'rest';
  }

  const track =
    cue.phonemes && cue.phonemes.length > 0
      ? cue.phonemes
      : buildVisemeTrackFromText(cue.text, cueDuration);

  for (const mark of track) {
    if (localTime >= mark.time && localTime <= mark.time + mark.duration) {
      return mark.viseme;
    }
  }

  if (typeof liveAudioAmplitude === 'number' && liveAudioAmplitude > 0.06) {
    if (liveAudioAmplitude > 0.55) return 'A';
    if (liveAudioAmplitude > 0.3) return 'O';
    return 'E';
  }

  return 'rest';
}

/** Converts the engine's measured viseme track to 2D phoneme marks. */
export function visemeMarksToCartoon(marks: VisemeMark[]): CartoonPhonemeMark[] {
  const out: CartoonPhonemeMark[] = [];
  for (const m of marks) {
    const prev = out[out.length - 1];
    if (prev && prev.viseme === m.viseme && Math.abs(prev.time + prev.duration - m.time) < 0.005) {
      prev.duration += m.duration;
    } else {
      out.push({ time: m.time, duration: m.duration, viseme: m.viseme });
    }
  }
  return out;
}

export interface SynthesizedCue {
  audioUrl: string;
  duration: number;
  phonemes: CartoonPhonemeMark[];
  identityName: string;
  substituted: boolean;
  fromCache: boolean;
}

/**
 * FER Neural Voice controller for the 2D Dream Cartoon.
 */
export class CartoonVoiceController implements VoiceEngineAdapter {
  readonly id = 'fer_neural' as const;
  readonly displayName = 'FER Neural Voice Engine (en el dispositivo)';
  readonly isNeuralReady = true;

  private activeAudio: HTMLAudioElement | null = null;
  private lastSpokenKey: string | null = null;
  private neuralAudio = new Map<string, SynthesizedCue>();

  /** Generates (or reuses) the neural audio of a dialogue cue. */
  async synthesizeCue(
    cue: CartoonDialogueCue,
    options?: {
      profile?: Partial<VoiceIdentityProfile>;
      ageGroup?: string;
      expressionHint?: string;
      signal?: AbortSignal;
    }
  ): Promise<SynthesizedCue> {
    const key = `${cue.speakerActorId}:${cue.text.trim()}`;
    const existing = this.neuralAudio.get(key);
    if (existing) return existing;

    const clip = await synthesizeNeuralClip({
      text: cue.text.trim(),
      profile: options?.profile,
      speakerName: cue.speakerName,
      ageGroup: options?.ageGroup,
      emotionOverride: emotionFromHint(options?.expressionHint),
      signal: options?.signal,
    });
    const result: SynthesizedCue = {
      audioUrl: clip.url,
      duration: clip.duration,
      phonemes: visemeMarksToCartoon(clip.visemes),
      identityName: clip.identityName,
      substituted: clip.substituted,
      fromCache: clip.fromCache,
    };
    this.neuralAudio.set(key, result);
    return result;
  }

  getCachedAudioUrl(cue: CartoonDialogueCue): string | undefined {
    return this.neuralAudio.get(`${cue.speakerActorId}:${cue.text.trim()}`)?.audioUrl;
  }

  speakPreview(cue: CartoonDialogueCue, volume = 0.85): void {
    if (typeof window === 'undefined') return;
    const key = `${cue.speakerActorId}:${cue.text.trim()}`;
    if (this.lastSpokenKey === key) return;
    this.stop();
    this.lastSpokenKey = key;

    const audioUrl = cue.audioUrl || this.neuralAudio.get(key)?.audioUrl;
    if (audioUrl) {
      const audio = new Audio(audioUrl);
      audio.volume = Math.max(0, Math.min(1, volume));
      audio.play().catch(() => {
        // Ignore autoplay blocks gracefully
      });
      this.activeAudio = audio;
      return;
    }

    // No neural audio generated yet: device system voice (not neural) as a quick preview.
    if ('speechSynthesis' in window && cue.text.trim()) {
      try {
        window.speechSynthesis.cancel();
        const utt = new SpeechSynthesisUtterance(cue.text);
        utt.lang = 'es-MX';
        utt.rate = 1.02;
        utt.volume = Math.max(0, Math.min(1, volume));
        window.speechSynthesis.speak(utt);
      } catch {
        // Speech synthesis unavailable on some headless browsers
      }
    }
  }

  resetTrigger(): void {
    this.lastSpokenKey = null;
  }

  stop(): void {
    if (this.activeAudio) {
      this.activeAudio.pause();
      this.activeAudio.currentTime = 0;
      this.activeAudio = null;
    }
    if (typeof window !== 'undefined' && 'speechSynthesis' in window) {
      try {
        window.speechSynthesis.cancel();
      } catch {
        // ignore
      }
    }
  }

  dispose(): void {
    this.stop();
    for (const c of this.neuralAudio.values()) {
      try {
        URL.revokeObjectURL(c.audioUrl);
      } catch {
        // ignore
      }
    }
    this.neuralAudio.clear();
  }
}

/**
 * Re-times a production after its dialogue audio exists: every event that carries a dialogue lasts
 * at least `audioDuration + tail` seconds and later events shift accordingly. Pure function.
 */
export function retimeEventsForAudio<
  E extends { id: string; startTime: number; duration: number },
>(events: E[], audioDurations: Map<string, number>, tail = 0.45): { events: E[]; totalDuration: number } {
  const sorted = [...events].sort((a, b) => a.startTime - b.startTime);
  let shift = 0;
  const out: E[] = [];
  for (const ev of sorted) {
    const audio = audioDurations.get(ev.id);
    const needed = typeof audio === 'number' ? audio + tail : 0;
    const duration = Math.max(ev.duration, needed);
    out.push({ ...ev, startTime: ev.startTime + shift, duration: Number(duration.toFixed(3)) });
    shift += duration - ev.duration;
  }
  const totalDuration = out.reduce((m, e) => Math.max(m, e.startTime + e.duration), 0);
  return { events: out, totalDuration: Number(totalDuration.toFixed(3)) };
}
