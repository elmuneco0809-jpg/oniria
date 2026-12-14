/**
 * ONIRIA voice playback manager (v0.5.3).
 *
 * - Neural path: FER Neural Voice Engine (real ONNX/WASM inference on this device, cached locally).
 * - Optional system-voice path: the browser's Web Speech API. It is always labelled as the device's
 *   system voice — never as a neural or FER identity.
 * - Tracks ONE active speaker so lip-sync only drives the actor who is speaking. For neural audio the
 *   mouth follows the real viseme/amplitude track measured from the generated waveform.
 * - Nothing here contacts external services.
 */
import type { VoiceEmotion, VoiceIdentityProfile } from '../types/oniria';
import { ferNeuralVoiceEngine, type EngineSynthesisOutput } from '../engineVoice/core/ferNeuralVoiceEngine';
import { visemeAt, type VisemeMark } from '../engineVoice/synchronization/visemeSync';
import { voiceStore } from '../engineVoice/cache/voiceStore';
import type { FerVoiceIdentity } from '../engineVoice/voices/identityCatalog';
import {
  FER_NEURAL_DISCLOSURE,
  SYSTEM_VOICE_DISCLOSURE,
  getFerIdentity,
  normalizeVoiceProfile,
  profileToSynthesisParams,
  synthesizableIdentities,
} from './voiceCatalog';

export { DEFAULT_VOICE_IDENTITY } from './voiceCatalog';

const EMOTION_MODIFIERS: Record<VoiceEmotion, { rateMul: number; pitchOffset: number }> = {
  neutral: { rateMul: 1.0, pitchOffset: 0 },
  sereno: { rateMul: 0.9, pitchOffset: -0.05 },
  nostalgico: { rateMul: 0.86, pitchOffset: -0.08 },
  alegre: { rateMul: 1.08, pitchOffset: 0.1 },
  triste: { rateMul: 0.84, pitchOffset: -0.14 },
  tenso: { rateMul: 1.12, pitchOffset: 0.06 },
  susurro: { rateMul: 0.82, pitchOffset: -0.12 },
  enojo: { rateMul: 1.1, pitchOffset: 0.04 },
  sorpresa: { rateMul: 1.06, pitchOffset: 0.12 },
  cansancio: { rateMul: 0.82, pitchOffset: -0.1 },
};

export type VoiceEngineUsed = 'fer_neural' | 'local_browser';

export interface ActiveSpeechState {
  utteranceKey: string | null;
  speakerActorId: string | null;
  speakerName: string | null;
  text: string;
  isSpeaking: boolean;
  engineUsed: VoiceEngineUsed;
  identityName: string | null;
  disclosureLabel: string;
  isRealPersonRecreation: boolean;
}

export interface ResolvedVoiceTarget {
  requestedIdentityId: string;
  identity: FerVoiceIdentity;
  packId: string;
  /** True when the requested identity is not installed and another installed one was used. */
  substituted: boolean;
}

export interface NeuralClip extends EngineSynthesisOutput {
  identityId: string;
  identityName: string;
  substituted: boolean;
  requestedIdentityId: string;
}

export class NoNeuralVoiceInstalledError extends Error {
  constructor() {
    super(
      'No hay voces neuronales instaladas. Abre FER Voice Studio e instala un paquete .ferVoice (por ejemplo MATEO o ELENA).'
    );
    this.name = 'NoNeuralVoiceInstalledError';
  }
}

/** Finds the installed pack for an identity, or a same-gender installed substitute (disclosed). */
export async function resolveVoiceTarget(requestedIdentityId: string): Promise<ResolvedVoiceTarget> {
  const packs = await ferNeuralVoiceEngine.listInstalledPacks();
  const installed = new Set(packs.map((p) => p.id));
  const requested = getFerIdentity(requestedIdentityId);
  if (requested?.basePackId && installed.has(requested.basePackId)) {
    return { requestedIdentityId, identity: requested, packId: requested.basePackId, substituted: false };
  }
  const candidates = synthesizableIdentities().filter((v) => v.basePackId && installed.has(v.basePackId));
  // Prefer light models first (VALENTINA's model is heavy), then same gender.
  const ordered = candidates.sort((a, b) => {
    const g = Number(b.gender === requested?.gender) - Number(a.gender === requested?.gender);
    if (g !== 0) return g;
    return Number(a.id === 'valentina') - Number(b.id === 'valentina');
  });
  const pick = ordered[0];
  if (!pick || !pick.basePackId) throw new NoNeuralVoiceInstalledError();
  return { requestedIdentityId, identity: pick, packId: pick.basePackId, substituted: true };
}

export type PronunciationEntry = { word: string; respelling?: string; ipa?: string };

let globalLexicon: PronunciationEntry[] | null = null;
const LEXICON_KEY = 'pronunciation-lexicon';

/** User pronunciations (FER Voice Studio), stored on this device and applied to every line. */
export async function getGlobalLexicon(): Promise<PronunciationEntry[]> {
  if (globalLexicon) return globalLexicon;
  try {
    globalLexicon = ((await voiceStore.getKv<PronunciationEntry[]>(LEXICON_KEY)) ?? []).filter((e) => e && e.word);
  } catch {
    globalLexicon = [];
  }
  return globalLexicon;
}

export async function setGlobalLexicon(entries: PronunciationEntry[]): Promise<void> {
  const clean = entries
    .map((e) => ({ word: e.word.trim().slice(0, 60), respelling: e.respelling?.trim().slice(0, 120) || undefined, ipa: e.ipa?.trim().slice(0, 160) || undefined }))
    .filter((e) => e.word && (e.respelling || e.ipa))
    .slice(0, 500);
  await voiceStore.putKv(LEXICON_KEY, clean);
  globalLexicon = clean;
}

/**
 * Synthesizes a line with the profile's FER identity. Returns the WAV clip, timings and visemes.
 * Used by the 2D studio and the Night Narrator to generate audio BEFORE final timing.
 */
export async function synthesizeNeuralClip(params: {
  text: string;
  profile?: Partial<VoiceIdentityProfile>;
  speakerName?: string;
  ageGroup?: string;
  emotionOverride?: VoiceEmotion;
  identityIdOverride?: string;
  styleOverride?: Parameters<typeof ferNeuralVoiceEngine.synthesize>[1]['style'];
  speedOverride?: number;
  sentenceSilence?: number;
  signal?: AbortSignal;
  onProgress?: (done: number, total: number) => void;
}): Promise<NeuralClip> {
  const prof = normalizeVoiceProfile(params.profile);
  const p = profileToSynthesisParams({
    profile: prof,
    speakerName: params.speakerName,
    ageGroup: params.ageGroup,
    emotionOverride: params.emotionOverride,
  });
  const target = await resolveVoiceTarget(params.identityIdOverride ?? p.identityId);
  const out = await ferNeuralVoiceEngine.synthesize(
    target.packId,
    {
      text: params.text,
      voiceId: target.packId,
      dialect: p.dialect,
      speed: params.speedOverride ?? p.speed,
      style: params.styleOverride ?? p.style,
      sentenceSilence: params.sentenceSilence,
      post: p.pitchSemitones ? { pitchSemitones: p.pitchSemitones } : undefined,
      inference: prof.ferInference,
      lexicon: await mergedLexicon(prof.pronunciations),
    },
    {
      signal: params.signal,
      onProgress: params.onProgress
        ? (pr) => params.onProgress!(pr.sentenceIndex + 1, pr.sentenceCount)
        : undefined,
    }
  );
  return {
    ...out,
    identityId: target.identity.id,
    identityName: target.identity.name,
    substituted: target.substituted,
    requestedIdentityId: target.requestedIdentityId,
  };
}

async function mergedLexicon(own?: PronunciationEntry[]): Promise<PronunciationEntry[] | undefined> {
  const global = await getGlobalLexicon();
  const merged = [...global, ...(own ?? [])];
  return merged.length ? merged : undefined;
}

const IDLE_STATE: ActiveSpeechState = {
  utteranceKey: null,
  speakerActorId: null,
  speakerName: null,
  text: '',
  isSpeaking: false,
  engineUsed: 'fer_neural',
  identityName: null,
  disclosureLabel: FER_NEURAL_DISCLOSURE,
  isRealPersonRecreation: false,
};

class OniriaVoiceEngine {
  private currentKey: string | null = null;
  private activeAudio: HTMLAudioElement | null = null;
  private activeVisemes: VisemeMark[] = [];
  private pendingAbort: AbortController | null = null;
  private activeState: ActiveSpeechState = { ...IDLE_STATE };
  private speechStartedAt = 0;

  /** Web Speech availability (system voice). */
  public isSupported(): boolean {
    return typeof window !== 'undefined' && 'speechSynthesis' in window;
  }

  public isNeuralSupported(): boolean {
    return ferNeuralVoiceEngine.isSupported();
  }

  public getActiveState(): ActiveSpeechState {
    return { ...this.activeState };
  }

  /** Kept for API compatibility: neural audio is cached in IndexedDB by the FER engine. */
  public clearCache(): void {
    void ferNeuralVoiceEngine.clearAudioCache().catch(() => undefined);
  }

  /**
   * Mouth opening (0..1) for an actor. Only the active speaker moves.
   * Neural audio → real amplitude/viseme track. System voice → estimated rhythm (no audio access).
   */
  public getMouthOpenLevel(actorId: string, nowMs = Date.now()): number {
    if (!this.activeState.isSpeaking || this.activeState.speakerActorId !== actorId) return 0;
    if (this.activeAudio && this.activeVisemes.length) {
      const mark = visemeAt(this.activeVisemes, this.activeAudio.currentTime);
      if (!mark || mark.viseme === 'rest') return 0;
      return Math.max(0.12, Math.min(1, mark.intensity));
    }
    const elapsed = (nowMs - this.speechStartedAt) / 1000;
    const syllable = Math.abs(Math.sin(elapsed * 14.5)) * 0.65 + Math.abs(Math.sin(elapsed * 8.2)) * 0.35;
    const phrasePause = Math.sin(elapsed * 2.1) > -0.68 ? 1 : 0.15;
    return Math.min(1, syllable * phrasePause);
  }

  /** Current viseme for the active neural speaker (2D/3D rigs that support visemes). */
  public getActiveViseme(actorId: string): VisemeMark['viseme'] {
    if (!this.activeState.isSpeaking || this.activeState.speakerActorId !== actorId) return 'rest';
    if (!this.activeAudio || !this.activeVisemes.length) return 'rest';
    return visemeAt(this.activeVisemes, this.activeAudio.currentTime)?.viseme ?? 'rest';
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
        const src = this.activeAudio.src;
        if (src.startsWith('blob:')) URL.revokeObjectURL(src);
      } catch {
        // ignore
      }
      this.activeAudio = null;
    }
    this.activeVisemes = [];
    this.activeState = { ...IDLE_STATE };
    if (this.isSupported()) {
      try {
        window.speechSynthesis.cancel();
      } catch {
        // Ignore Safari cancellation edge errors
      }
    }
  }

  private buildDisclosure(prof: VoiceIdentityProfile, engine: VoiceEngineUsed, identityName?: string, substituted?: boolean): string {
    const base =
      engine === 'fer_neural'
        ? `Voz neuronal sintética${identityName ? ` ${identityName}` : ''} · FER Neural Voice Engine${substituted ? ' (sustituta: la identidad elegida no está instalada)' : ''}`
        : SYSTEM_VOICE_DISCLOSURE;
    if (prof.isRealPersonRecreation) {
      return prof.authorizationConfirmed
        ? `${base} · recreación autorizada, no es una grabación real`
        : `${base} · voz genérica (sin autorización para imitar a una persona real)`;
    }
    return base;
  }

  /** System voice (Web Speech). Explicitly NOT neural. */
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

    const prof = normalizeVoiceProfile(params.profile);
    const emotion = params.emotionOverride ?? prof.emotion ?? 'neutral';
    const mod = EMOTION_MODIFIERS[emotion] ?? EMOTION_MODIFIERS.neutral;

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
      identityName: null,
      disclosureLabel: this.buildDisclosure(prof, 'local_browser'),
      isRealPersonRecreation: Boolean(prof.isRealPersonRecreation),
    };

    const effectiveVolume = Math.max(
      0,
      Math.min(1, prof.volume * (params.channelVolume ?? 0.85) * (params.distanceAttenuation ?? 1))
    );
    if (!this.isSupported() || effectiveVolume <= 0.01) return;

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
      const done = () => {
        if (this.currentKey === params.utteranceKey) this.activeState = { ...this.activeState, isSpeaking: false };
      };
      utterance.onend = done;
      utterance.onerror = done;
      window.speechSynthesis.speak(utterance);
    } catch {
      // Subtitles + lip-sync stay driven by the timeline event window.
    }
  }

  /**
   * Neural playback with the FER Neural Voice Engine (generated on this device and cached).
   * When `fallbackToLocal` is true and no neural voice can be used, the system voice is used and
   * the state is labelled accordingly.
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
  }): Promise<{ engineUsed: VoiceEngineUsed; identityName: string | null; fromCache: boolean; substituted: boolean }> {
    const cleanText = params.text.trim();
    if (!cleanText) throw new Error('No hay texto para sintetizar.');
    const prof = normalizeVoiceProfile(params.profile);
    const effectiveVolume = Math.max(
      0,
      Math.min(1, prof.volume * (params.channelVolume ?? 0.9) * (params.distanceAttenuation ?? 1))
    );

    this.stop();
    this.currentKey = params.utteranceKey;
    const abortCtrl = new AbortController();
    this.pendingAbort = abortCtrl;

    try {
      const clip = await synthesizeNeuralClip({
        text: cleanText,
        profile: prof,
        speakerName: params.speakerName,
        emotionOverride: params.emotionOverride,
        signal: abortCtrl.signal,
      });
      if (this.currentKey !== params.utteranceKey) {
        URL.revokeObjectURL(clip.url);
        return { engineUsed: 'fer_neural', identityName: clip.identityName, fromCache: clip.fromCache, substituted: clip.substituted };
      }
      const audio = new Audio(clip.url);
      audio.volume = effectiveVolume;
      this.activeAudio = audio;
      this.activeVisemes = clip.visemes;
      this.speechStartedAt = Date.now();
      this.activeState = {
        utteranceKey: params.utteranceKey,
        speakerActorId: params.speakerActorId,
        speakerName: params.speakerName,
        text: cleanText,
        isSpeaking: true,
        engineUsed: 'fer_neural',
        identityName: clip.identityName,
        disclosureLabel: this.buildDisclosure(prof, 'fer_neural', clip.identityName, clip.substituted),
        isRealPersonRecreation: Boolean(prof.isRealPersonRecreation),
      };
      const finish = () => {
        if (this.currentKey === params.utteranceKey) {
          this.activeState = { ...this.activeState, isSpeaking: false };
          this.activeAudio = null;
          this.activeVisemes = [];
          URL.revokeObjectURL(clip.url);
        }
      };
      audio.onended = finish;
      audio.onerror = finish;
      await audio.play();
      return { engineUsed: 'fer_neural', identityName: clip.identityName, fromCache: clip.fromCache, substituted: clip.substituted };
    } catch (err) {
      if (abortCtrl.signal.aborted || (err as Error)?.name === 'AbortError' || (err as Error)?.name === 'SynthesisCancelledError') {
        return { engineUsed: 'fer_neural', identityName: null, fromCache: false, substituted: false };
      }
      if (params.fallbackToLocal) {
        this.currentKey = null;
        this.speakDialogue(params);
        return { engineUsed: 'local_browser', identityName: null, fromCache: false, substituted: false };
      }
      throw err;
    } finally {
      if (this.pendingAbort === abortCtrl) this.pendingAbort = null;
    }
  }

  /** System-voice preview (explicitly labelled as not neural). */
  public previewVoice(profile: VoiceIdentityProfile, sampleName: string): void {
    const sampleText = `Hola, soy ${sampleName || 'un personaje de tu archivo onírico'}. Esta es la voz del sistema de tu dispositivo.`;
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
  ): Promise<{ engineUsed: VoiceEngineUsed; identityName: string | null; fromCache: boolean; substituted: boolean }> {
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
