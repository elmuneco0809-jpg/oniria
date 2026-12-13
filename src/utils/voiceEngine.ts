import type { VoiceEmotion, VoiceIdentityProfile } from '../types/oniria';
import { aiClient } from '../services/aiClient';
import {
  buildNeuralStylePrompt,
  pickDefaultGeminiVoice,
  type GeminiVoiceName,
} from './voiceCatalog';

export const DEFAULT_VOICE_IDENTITY: VoiceIdentityProfile = {
  language: 'es-MX',
  accent: 'Español neutro',
  rate: 0.96,
  pitch: 1.0,
  volume: 0.85,
  emotion: 'sereno',
  engine: 'gemini_neural',
  geminiVoiceName: 'Kore',
  voiceDesignStyle: '',
  useVoiceDesign: false,
  isRealPersonRecreation: false,
  authorizationConfirmed: false,
  disclosureLabel: 'Recreación vocal sintética (Gemini Neural TTS / local)',
};

const EMOTION_MODIFIERS: Record<VoiceEmotion, { rateMul: number; pitchOffset: number }> = {
  neutral: { rateMul: 1.0, pitchOffset: 0 },
  sereno: { rateMul: 0.9, pitchOffset: -0.05 },
  nostalgico: { rateMul: 0.86, pitchOffset: -0.08 },
  alegre: { rateMul: 1.08, pitchOffset: 0.1 },
  triste: { rateMul: 0.84, pitchOffset: -0.14 },
  tenso: { rateMul: 1.12, pitchOffset: 0.06 },
  susurro: { rateMul: 0.82, pitchOffset: -0.12 },
};

export interface ActiveSpeechState {
  utteranceKey: string | null;
  speakerActorId: string | null;
  speakerName: string | null;
  text: string;
  isSpeaking: boolean;
  engineUsed: 'gemini_neural' | 'local_browser';
  disclosureLabel: string;
  isRealPersonRecreation: boolean;
}

/**
 * Converts base64 WAV audio returned by Gemini 3.8 TTS directly into a Blob URL.
 * Gemini 3.8 unary TTS already outputs a complete RIFF WAV file — do NOT double-wrap.
 */
export function base64WavToObjectUrl(audioBase64: string, mimeType = 'audio/wav'): string {
  const binary = atob(audioBase64);
  const bytes = new Uint8Array(binary.length);
  for (let i = 0; i < binary.length; i++) {
    bytes[i] = binary.charCodeAt(i);
  }
  const blob = new Blob([bytes], { type: mimeType || 'audio/wav' });
  return URL.createObjectURL(blob);
}

const MAX_CACHED_CLIPS = 24;

/**
 * Reusable ONIRIA Neural & Local Voice Synthesis Manager.
 * - Connects to server-side Google Gemini 3.8 Neural TTS (`gemini-3.8-flash-lite-tts` & `gemini-3.8-flash-tts`)
 *   with bounded in-memory WAV caching (iPhone 11 memory-safe).
 * - Keeps native Web Speech API as instant offline/local fallback.
 * - Tracks a single active speaker so lip-sync ONLY drives the actor currently speaking.
 * - Never fabricates unauthorized real-person voice clones: enforces explicit disclosure.
 */
class OniriaVoiceEngine {
  private currentKey: string | null = null;
  private activeAudio: HTMLAudioElement | null = null;
  private pendingAbort: AbortController | null = null;
  private clipCache = new Map<string, string>();
  private activeState: ActiveSpeechState = {
    utteranceKey: null,
    speakerActorId: null,
    speakerName: null,
    text: '',
    isSpeaking: false,
    engineUsed: 'local_browser',
    disclosureLabel: DEFAULT_VOICE_IDENTITY.disclosureLabel ?? 'Recreación vocal sintética',
    isRealPersonRecreation: false,
  };
  private speechStartedAt = 0;

  public isSupported(): boolean {
    return typeof window !== 'undefined' && 'speechSynthesis' in window;
  }

  public getActiveState(): ActiveSpeechState {
    return { ...this.activeState };
  }

  private putCache(cacheKey: string, blobUrl: string): void {
    if (this.clipCache.has(cacheKey)) {
      const old = this.clipCache.get(cacheKey);
      if (old && old !== blobUrl) URL.revokeObjectURL(old);
      this.clipCache.delete(cacheKey);
    }
    this.clipCache.set(cacheKey, blobUrl);
    if (this.clipCache.size > MAX_CACHED_CLIPS) {
      const oldestKey = this.clipCache.keys().next().value;
      if (oldestKey) {
        const oldestUrl = this.clipCache.get(oldestKey);
        if (oldestUrl) URL.revokeObjectURL(oldestUrl);
        this.clipCache.delete(oldestKey);
      }
    }
  }

  public clearCache(): void {
    for (const url of this.clipCache.values()) {
      try {
        URL.revokeObjectURL(url);
      } catch {
        // ignore
      }
    }
    this.clipCache.clear();
  }

  public getMouthOpenLevel(actorId: string, nowMs = Date.now()): number {
    if (!this.activeState.isSpeaking || this.activeState.speakerActorId !== actorId) {
      return 0;
    }
    const elapsed = (nowMs - this.speechStartedAt) / 1000;
    const syllable =
      Math.abs(Math.sin(elapsed * 14.5)) * 0.65 + Math.abs(Math.sin(elapsed * 8.2)) * 0.35;
    const phrasePause = Math.sin(elapsed * 2.1) > -0.68 ? 1 : 0.15;
    return Math.min(1, syllable * phrasePause);
  }

  public stop(): void {
    this.currentKey = null;
    if (this.pendingAbort) {
      this.pendingAbort.abort();
      this.pendingAbort = null;
    }
    if (this.activeAudio) {
      try {
        this.activeAudio.pause();
        this.activeAudio.currentTime = 0;
      } catch {
        // ignore
      }
      this.activeAudio = null;
    }
    this.activeState = {
      utteranceKey: null,
      speakerActorId: null,
      speakerName: null,
      text: '',
      isSpeaking: false,
      engineUsed: 'local_browser',
      disclosureLabel: DEFAULT_VOICE_IDENTITY.disclosureLabel ?? 'Recreación vocal sintética',
      isRealPersonRecreation: false,
    };
    if (this.isSupported()) {
      try {
        window.speechSynthesis.cancel();
      } catch {
        // Ignore Safari cancellation edge errors
      }
    }
  }

  private buildDisclosure(prof: VoiceIdentityProfile, isNeural: boolean): string {
    if (prof.isRealPersonRecreation) {
      return prof.authorizationConfirmed
        ? isNeural
          ? 'Recreación vocal neuronal autorizada (Gemini TTS · no es una grabación real)'
          : 'Recreación vocal sintética autorizada (no es una grabación real)'
        : 'Voz sintética genérica (sin autorización para imitar a una persona real)';
    }
    if (isNeural) {
      return 'Voz neuronal generada con Gemini TTS (recreación sintética)';
    }
    return prof.disclosureLabel || 'Recreación vocal sintética local';
  }

  /**
   * Synchronous local Web Speech API playback (offline-ready fallback).
   */
  public speakDialogue(params: {
    utteranceKey: string;
    speakerActorId: string;
    speakerName: string;
    text: string;
    profile?: VoiceIdentityProfile;
    emotionOverride?: VoiceEmotion;
    channelVolume?: number;
    distanceAttenuation?: number;
  }): void {
    const cleanText = params.text.trim();
    if (!cleanText) return;
    if (this.currentKey === params.utteranceKey) return;

    const prof: VoiceIdentityProfile = {
      ...DEFAULT_VOICE_IDENTITY,
      ...(params.profile ?? {}),
    };
    const emotion = params.emotionOverride ?? prof.emotion ?? 'neutral';
    const mod = EMOTION_MODIFIERS[emotion] ?? EMOTION_MODIFIERS.neutral;
    const disclosure = this.buildDisclosure(prof, false);

    this.stop();
    this.currentKey = params.utteranceKey;
    this.speechStartedAt = Date.now();
    this.activeState = {
      utteranceKey: params.utteranceKey,
      speakerActorId: params.speakerActorId,
      speakerName: params.speakerName,
      text: cleanText,
      isSpeaking: true,
      engineUsed: 'local_browser',
      disclosureLabel: disclosure,
      isRealPersonRecreation: Boolean(prof.isRealPersonRecreation),
    };

    const effectiveVolume = Math.max(
      0,
      Math.min(1, prof.volume * (params.channelVolume ?? 0.85) * (params.distanceAttenuation ?? 1))
    );

    if (!this.isSupported() || effectiveVolume <= 0.01) {
      return;
    }

    try {
      window.speechSynthesis.cancel();
      const utterance = new SpeechSynthesisUtterance(cleanText);
      utterance.lang = prof.language || 'es-MX';
      utterance.rate = Math.max(0.55, Math.min(1.65, prof.rate * mod.rateMul));
      utterance.pitch = Math.max(0.5, Math.min(1.65, prof.pitch + mod.pitchOffset));
      utterance.volume = effectiveVolume;

      const voices = window.speechSynthesis.getVoices();
      const langPrefix = (prof.language || 'es').slice(0, 2).toLowerCase();
      const matched =
        voices.find((v) => v.lang.toLowerCase() === (prof.language || '').toLowerCase()) ||
        voices.find((v) => v.lang.toLowerCase().startsWith(langPrefix));
      if (matched) utterance.voice = matched;

      utterance.onend = () => {
        if (this.currentKey === params.utteranceKey) {
          this.activeState = { ...this.activeState, isSpeaking: false };
        }
      };
      utterance.onerror = () => {
        if (this.currentKey === params.utteranceKey) {
          this.activeState = { ...this.activeState, isSpeaking: false };
        }
      };

      window.speechSynthesis.speak(utterance);
    } catch {
      // Fallback: subtitle + lip-sync remains driven by timeline event window
    }
  }

  /**
   * Real Google Gemini 3.8 Neural TTS playback with WAV caching and optional local fallback.
   */
  public async speakDialogueNeural(params: {
    utteranceKey: string;
    speakerActorId: string;
    speakerName: string;
    text: string;
    profile?: VoiceIdentityProfile;
    emotionOverride?: VoiceEmotion;
    channelVolume?: number;
    distanceAttenuation?: number;
    fallbackToLocal?: boolean;
  }): Promise<{ modelUsed: string; voiceName: GeminiVoiceName; fromCache: boolean }> {
    const cleanText = params.text.trim();
    if (!cleanText) {
      throw new Error('No hay texto para sintetizar.');
    }

    const prof: VoiceIdentityProfile = {
      ...DEFAULT_VOICE_IDENTITY,
      ...(params.profile ?? {}),
    };

    const voiceName: GeminiVoiceName =
      prof.geminiVoiceName || pickDefaultGeminiVoice(params.speakerName);
    const stylePrompt = buildNeuralStylePrompt({
      profile: prof,
      emotionOverride: params.emotionOverride,
      speakerName: params.speakerName,
    });
    const useDesign = Boolean(prof.useVoiceDesign || (prof.voiceDesignStyle && prof.voiceDesignStyle.trim()));
    const cacheKey = `${voiceName}|${useDesign ? 'design' : 'fast'}|${stylePrompt}|${cleanText}`;

    const effectiveVolume = Math.max(
      0,
      Math.min(1, prof.volume * (params.channelVolume ?? 0.9) * (params.distanceAttenuation ?? 1))
    );

    this.stop();
    this.currentKey = params.utteranceKey;
    const abortCtrl = new AbortController();
    this.pendingAbort = abortCtrl;

    try {
      let audioUrl = this.clipCache.get(cacheKey);
      let modelUsed = useDesign ? 'gemini-3.8-flash-tts' : 'gemini-3.8-flash-lite-tts';
      let fromCache = Boolean(audioUrl);

      if (!audioUrl) {
        const res = await aiClient.synthesizeVoice(
          {
            text: cleanText,
            voiceName,
            stylePrompt,
            emotion: params.emotionOverride ?? prof.emotion,
            language: prof.language,
            rate: prof.rate,
            pitch: prof.pitch,
            mode: useDesign ? 'design' : 'fast',
            useVoiceDesign: useDesign,
          },
          abortCtrl.signal
        );
        if (this.currentKey !== params.utteranceKey) {
          return { modelUsed: res.modelUsed, voiceName: res.voiceName, fromCache: false };
        }
        audioUrl = base64WavToObjectUrl(res.audioBase64, res.mimeType);
        this.putCache(cacheKey, audioUrl);
        modelUsed = res.modelUsed;
        fromCache = false;
      }

      if (this.currentKey !== params.utteranceKey) {
        return { modelUsed, voiceName, fromCache };
      }

      const audio = new Audio(audioUrl);
      audio.volume = effectiveVolume;
      this.activeAudio = audio;
      this.speechStartedAt = Date.now();
      this.activeState = {
        utteranceKey: params.utteranceKey,
        speakerActorId: params.speakerActorId,
        speakerName: params.speakerName,
        text: cleanText,
        isSpeaking: true,
        engineUsed: 'gemini_neural',
        disclosureLabel: this.buildDisclosure(prof, true),
        isRealPersonRecreation: Boolean(prof.isRealPersonRecreation),
      };

      audio.onended = () => {
        if (this.currentKey === params.utteranceKey) {
          this.activeState = { ...this.activeState, isSpeaking: false };
          this.activeAudio = null;
        }
      };
      audio.onerror = () => {
        if (this.currentKey === params.utteranceKey) {
          this.activeState = { ...this.activeState, isSpeaking: false };
          this.activeAudio = null;
        }
      };

      await audio.play();
      return { modelUsed, voiceName, fromCache };
    } catch (err) {
      if (abortCtrl.signal.aborted) {
        return { modelUsed: 'aborted', voiceName, fromCache: false };
      }
      if (params.fallbackToLocal) {
        this.speakDialogue(params);
        return { modelUsed: 'local_browser', voiceName, fromCache: false };
      }
      throw err;
    } finally {
      if (this.pendingAbort === abortCtrl) {
        this.pendingAbort = null;
      }
    }
  }

  public previewVoice(profile: VoiceIdentityProfile, sampleName: string): void {
    const sampleText = `Hola, soy ${sampleName || 'un personaje de tu archivo onírico'}. Esta es una voz sintética de prueba.`;
    this.stop();
    this.speakDialogue({
      utteranceKey: `preview_${Date.now()}`,
      speakerActorId: 'preview',
      speakerName: sampleName || 'Prueba',
      text: sampleText,
      profile,
      channelVolume: 0.9,
      distanceAttenuation: 1,
    });
  }

  public previewNeuralVoice(
    profile: VoiceIdentityProfile,
    sampleName: string,
    customSampleText?: string
  ): Promise<{ modelUsed: string; voiceName: GeminiVoiceName; fromCache: boolean }> {
    const sampleText =
      customSampleText?.trim() ||
      `Hola, soy ${sampleName || 'un personaje de tu archivo onírico'}. Así suena mi voz neuronal en Oniria.`;
    return this.speakDialogueNeural({
      utteranceKey: `neural_preview_${Date.now()}`,
      speakerActorId: 'preview',
      speakerName: sampleName || 'Prueba',
      text: sampleText,
      profile,
      channelVolume: 0.95,
      distanceAttenuation: 1,
      fallbackToLocal: false,
    });
  }
}

export const voiceEngine = new OniriaVoiceEngine();
