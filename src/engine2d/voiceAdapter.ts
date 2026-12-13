import type { CartoonDialogueCue, CartoonPhonemeMark, CartoonViseme } from './types';
import type { VoiceEmotion, VoiceIdentityProfile } from '../types/oniria';
import { aiClient } from '../services/aiClient';
import { buildNeuralStylePrompt, pickDefaultGeminiVoice, type GeminiVoiceName } from '../utils/voiceCatalog';
import { base64WavToObjectUrl } from '../utils/voiceEngine';

/**
 * Modular Voice & Lip-Sync Architecture for ONIRIA Dream Cartoon 2D.
 *
 * Connected to Google Gemini 3.8 Neural TTS (`gemini-3.8-flash-lite-tts` & `gemini-3.8-flash-tts`)
 * while preserving deterministic offline text-to-viseme alignment and local browser fallback:
 *  - Plays neural WAV audio tracks attached to `cue.audioUrl` (synthesized on demand or cached).
 *  - Supports deterministic Spanish text-to-viseme estimation so scrubbing & preview stay in sync.
 *  - Enforces STRICT single-speaker ownership: only the active speaker moves their mouth.
 */
export interface VoiceEngineAdapter {
  readonly id: 'gemini_neural' | 'local_preview';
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

const EMOTION_MAP: Record<string, VoiceEmotion> = {
  neutral: 'neutral',
  calma: 'sereno',
  alegria: 'alegre',
  sorpresa: 'alegre',
  tristeza: 'triste',
  miedo: 'tenso',
  tension: 'tenso',
  enojo: 'tenso',
  nostalgia: 'nostalgico',
};

/**
 * Gemini 3.8 Neural + Local Fallback Voice Controller for 2D Dream Cartoon.
 */
export class CartoonVoiceController implements VoiceEngineAdapter {
  readonly id = 'gemini_neural' as const;
  readonly displayName = 'Voz neuronal Gemini 3.8 (con respaldo local)';
  readonly isNeuralReady = true;

  private activeAudio: HTMLAudioElement | null = null;
  private lastSpokenKey: string | null = null;
  private neuralAudioUrls = new Map<string, string>();

  /**
   * Synthesizes a dialogue cue via server-side Gemini 3.8 TTS and caches its WAV Object URL.
   */
  async synthesizeCue(
    cue: CartoonDialogueCue,
    options?: {
      profile?: Partial<VoiceIdentityProfile>;
      voiceName?: GeminiVoiceName;
      ageGroup?: string;
      expressionHint?: string;
    }
  ): Promise<{ audioUrl: string; voiceName: GeminiVoiceName; modelUsed: string }> {
    const key = `${cue.speakerActorId}:${cue.text.trim()}`;
    const voiceName: GeminiVoiceName =
      options?.voiceName ||
      options?.profile?.geminiVoiceName ||
      pickDefaultGeminiVoice(cue.speakerName, options?.ageGroup);

    const existing = this.neuralAudioUrls.get(key);
    if (existing) {
      return { audioUrl: existing, voiceName, modelUsed: 'cache' };
    }

    const mappedEmotion =
      (options?.expressionHint && EMOTION_MAP[options.expressionHint]) ||
      options?.profile?.emotion ||
      'neutral';
    const stylePrompt = buildNeuralStylePrompt({
      profile: options?.profile,
      emotionOverride: mappedEmotion,
      speakerName: cue.speakerName,
    });
    const useDesign = Boolean(
      options?.profile?.useVoiceDesign ||
        (options?.profile?.voiceDesignStyle && options.profile.voiceDesignStyle.trim())
    );

    const res = await aiClient.synthesizeVoice({
      text: cue.text.trim(),
      voiceName,
      stylePrompt,
      emotion: mappedEmotion,
      language: options?.profile?.language || 'es-MX',
      mode: useDesign ? 'design' : 'fast',
      useVoiceDesign: useDesign,
    });

    const audioUrl = base64WavToObjectUrl(res.audioBase64, res.mimeType);
    this.neuralAudioUrls.set(key, audioUrl);
    return { audioUrl, voiceName: res.voiceName, modelUsed: res.modelUsed };
  }

  getCachedAudioUrl(cue: CartoonDialogueCue): string | undefined {
    return this.neuralAudioUrls.get(`${cue.speakerActorId}:${cue.text.trim()}`);
  }

  speakPreview(cue: CartoonDialogueCue, volume = 0.85): void {
    if (typeof window === 'undefined') return;
    const key = `${cue.speakerActorId}:${cue.text.trim()}`;
    if (this.lastSpokenKey === key) return;
    this.stop();
    this.lastSpokenKey = key;

    const audioUrl = cue.audioUrl || this.neuralAudioUrls.get(key);
    if (audioUrl) {
      const audio = new Audio(audioUrl);
      audio.volume = Math.max(0, Math.min(1, volume));
      audio.play().catch(() => {
        // Ignore autoplay blocks gracefully
      });
      this.activeAudio = audio;
      return;
    }

    // Lightweight offline browser Web Speech API fallback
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
    for (const url of this.neuralAudioUrls.values()) {
      try {
        URL.revokeObjectURL(url);
      } catch {
        // ignore
      }
    }
    this.neuralAudioUrls.clear();
  }
}
