/**
 * ONIRIA voice catalog (v0.5.3) — maps character voice profiles to FER Neural Voice Engine identities.
 *
 * - Everything here is pure and runs offline. There are no external voices or providers.
 * - Old v0.5.2 profiles that stored a Gemini voice name are migrated on read (never rewritten
 *   destructively): Kore/Zephyr → ELENA, Puck/Charon/Fenrir → MATEO.
 * - Only identities that have a real neural model pack can be chosen for synthesis; pending
 *   identities (no model yet) are listed by the FER Voice Studio with their reason.
 */
import type { ApparentAgeGroup, VoiceEmotion, VoiceIdentityProfile } from '../types/oniria';
import type { PerformanceStyle, VoiceGender } from '../engineVoice/core/types';
import type { SpanishDialect } from '../engineVoice/normalization/spanishNormalizer';
import { FER_VOICE_IDENTITIES, type FerVoiceIdentity } from '../engineVoice/voices/identityCatalog';

export type LegacyGeminiVoiceName = 'Kore' | 'Puck' | 'Charon' | 'Fenrir' | 'Zephyr';

/** Read-only migration table for profiles saved by ONIRIA v0.5.2. */
export const LEGACY_GEMINI_TO_FER: Record<LegacyGeminiVoiceName, string> = {
  Kore: 'elena',
  Zephyr: 'elena',
  Puck: 'mateo',
  Charon: 'mateo',
  Fenrir: 'mateo',
};

export const EMOTION_TO_STYLE: Record<VoiceEmotion, PerformanceStyle> = {
  neutral: 'conversacion',
  sereno: 'narracion_tranquila',
  nostalgico: 'nostalgia',
  alegre: 'alegria',
  triste: 'tristeza',
  tenso: 'miedo',
  susurro: 'susurro',
  enojo: 'enojo',
  sorpresa: 'sorpresa',
  cansancio: 'cansancio',
};

export const VOICE_EMOTION_OPTIONS: Array<{ id: VoiceEmotion; label: string }> = [
  { id: 'sereno', label: 'Narración tranquila' },
  { id: 'neutral', label: 'Conversación' },
  { id: 'susurro', label: 'Susurro' },
  { id: 'alegre', label: 'Alegría' },
  { id: 'triste', label: 'Tristeza' },
  { id: 'tenso', label: 'Miedo / tensión' },
  { id: 'enojo', label: 'Enojo' },
  { id: 'sorpresa', label: 'Sorpresa' },
  { id: 'cansancio', label: 'Cansancio' },
  { id: 'nostalgico', label: 'Nostalgia' },
];

/** Maps free-form expression hints (2D/3D directors) to a profile emotion. */
const EXPRESSION_HINTS: Record<string, VoiceEmotion> = {
  neutral: 'neutral',
  calma: 'sereno',
  alegria: 'alegre',
  feliz: 'alegre',
  sorpresa: 'sorpresa',
  tristeza: 'triste',
  miedo: 'tenso',
  tension: 'tenso',
  enojo: 'enojo',
  nostalgia: 'nostalgico',
  cansancio: 'cansancio',
  susurro: 'susurro',
};

export function emotionFromHint(hint?: string | null): VoiceEmotion | undefined {
  if (!hint) return undefined;
  return EXPRESSION_HINTS[hint.toLowerCase()] ?? (hint in EMOTION_TO_STYLE ? (hint as VoiceEmotion) : undefined);
}

export function emotionToStyle(emotion?: VoiceEmotion | string | null): PerformanceStyle {
  if (emotion && emotion in EMOTION_TO_STYLE) return EMOTION_TO_STYLE[emotion as VoiceEmotion];
  return 'conversacion';
}

export function isLegacyGeminiVoiceName(value: unknown): value is LegacyGeminiVoiceName {
  return typeof value === 'string' && value in LEGACY_GEMINI_TO_FER;
}

export function getFerIdentity(id?: string | null): FerVoiceIdentity | undefined {
  if (!id) return undefined;
  return FER_VOICE_IDENTITIES.find((v) => v.id === id);
}

/** Identities backed by a real model pack (installed or not). */
export function synthesizableIdentities(): FerVoiceIdentity[] {
  return FER_VOICE_IDENTITIES.filter((v) => Boolean(v.basePackId));
}

const FEMININE_CUES =
  /(hermana|mamá|mama|madre|abuela|tía|tia|prima|hija|esposa|novia|amiga|mujer|chica|niña|señora|doña|valeria|elena|sofia|sofía|maría|maria|lucía|lucia|valentina|ana\b)/;
const MASCULINE_CUES =
  /(hermano|papá|papa|padre|abuelo|tío|tio|primo|hijo|esposo|novio|amigo|hombre|chico|niño|señor|don\b|jefe|cocinero|vendedor|empleado|oficial|narrador|guardián|guardian)/;

export function guessGenderFromName(name: string, roleHint?: string): VoiceGender | null {
  const normalized = `${name} ${roleHint ?? ''}`.toLowerCase();
  if (FEMININE_CUES.test(normalized)) return 'feminine';
  if (MASCULINE_CUES.test(normalized)) return 'masculine';
  return null;
}

/**
 * Picks a consistent default FER identity for a character without an explicit choice.
 * Only identities with a real model are considered; the caller resolves installation.
 */
export function pickDefaultFerIdentity(
  name: string,
  _ageGroup?: ApparentAgeGroup | string,
  roleHint?: string
): string {
  const gender = guessGenderFromName(name, roleHint);
  if (gender === 'feminine') return 'elena';
  if (gender === 'masculine') return 'mateo';
  const normalized = `${name} ${roleHint ?? ''}`.toLowerCase();
  let hash = 0;
  for (let i = 0; i < normalized.length; i++) hash = (hash * 31 + normalized.charCodeAt(i)) >>> 0;
  return hash % 2 === 0 ? 'mateo' : 'elena';
}

/** Resolves which FER identity a profile wants, migrating legacy Gemini names. */
export function resolveProfileIdentityId(
  profile: Partial<VoiceIdentityProfile> | undefined,
  speakerName = '',
  ageGroup?: ApparentAgeGroup | string
): string {
  if (profile?.ferVoiceId && getFerIdentity(profile.ferVoiceId)) return profile.ferVoiceId;
  if (isLegacyGeminiVoiceName(profile?.geminiVoiceName)) return LEGACY_GEMINI_TO_FER[profile.geminiVoiceName];
  return pickDefaultFerIdentity(speakerName, ageGroup);
}

export function languageToDialect(language?: string, accent?: string): SpanishDialect {
  const acc = (accent ?? '').toLowerCase();
  if (/michoac|purépecha|purepecha|morelia|uruapan|pátzcuaro|patzcuaro/.test(acc)) return 'es_MX_michoacan';
  const lang = (language ?? '').toLowerCase();
  if (lang.startsWith('es-ar') || /argentin|rioplat/.test(acc)) return 'es_AR';
  if (lang.startsWith('es-co') || /colombia/.test(acc)) return 'es_CO';
  if (lang.startsWith('es-mx') || /mexic/.test(acc)) return 'es_MX';
  return 'es_419';
}

/** Converts the legacy 0.5–1.65 pitch multiplier to semitones (post effect, clamped ±6). */
export function pitchToSemitones(pitch?: number): number {
  if (typeof pitch !== 'number' || !Number.isFinite(pitch) || pitch <= 0) return 0;
  const st = 12 * Math.log2(pitch);
  return Math.max(-6, Math.min(6, Math.round(st * 10) / 10));
}

export interface ProfileSynthesisParams {
  identityId: string;
  dialect: SpanishDialect;
  speed: number;
  style: PerformanceStyle;
  pitchSemitones: number;
}

export function profileToSynthesisParams(params: {
  profile?: Partial<VoiceIdentityProfile>;
  speakerName?: string;
  ageGroup?: ApparentAgeGroup | string;
  emotionOverride?: VoiceEmotion;
}): ProfileSynthesisParams {
  const identityId = resolveProfileIdentityId(params.profile, params.speakerName, params.ageGroup);
  const identity = getFerIdentity(identityId);
  const emotion = params.emotionOverride ?? params.profile?.emotion;
  const style = (params.profile?.ferStyle as PerformanceStyle | undefined) && !params.emotionOverride
    ? (params.profile!.ferStyle as PerformanceStyle)
    : emotion
      ? emotionToStyle(emotion)
      : identity?.defaultStyle ?? 'conversacion';
  const rate = typeof params.profile?.rate === 'number' ? params.profile.rate : 1;
  return {
    identityId,
    dialect: params.profile?.dialect
      ? (params.profile.dialect as SpanishDialect)
      : params.profile?.language || params.profile?.accent
        ? languageToDialect(params.profile?.language, params.profile?.accent)
        : identity?.dialect ?? 'es_MX',
    speed: Math.max(0.5, Math.min(2, rate * (identity?.speed ?? 1))),
    style,
    pitchSemitones: pitchToSemitones(params.profile?.pitch) + (identity?.pitchSemitones ?? 0),
  };
}

export interface NarratorVoiceStylePreset {
  id: string;
  label: string;
  identityId: string;
  style: PerformanceStyle;
  speed: number;
}

export const NARRATOR_VOICE_STYLES: readonly NarratorVoiceStylePreset[] = [
  { id: 'nocturno_intimo', label: 'Narración nocturna tranquila', identityId: 'elena', style: 'narracion_tranquila', speed: 0.92 },
  { id: 'susurro_nocturno', label: 'Susurro para dormir', identityId: 'elena', style: 'susurro', speed: 0.9 },
  { id: 'cercano_mexicano', label: 'Voz cercana mexicana', identityId: 'mateo', style: 'conversacion', speed: 1 },
  { id: 'nostalgia', label: 'Nostalgia', identityId: 'mateo', style: 'nostalgia', speed: 0.94 },
  { id: 'rioplatense', label: 'Narración rioplatense (pesada)', identityId: 'valentina', style: 'narracion_tranquila', speed: 0.95 },
] as const;

export const FER_NEURAL_DISCLOSURE = 'Voz neuronal sintética · FER Neural Voice Engine (en tu dispositivo)';
export const SYSTEM_VOICE_DISCLOSURE = 'Voz del sistema del dispositivo (no neuronal, no es una identidad FER)';

export const DEFAULT_VOICE_IDENTITY: VoiceIdentityProfile = {
  language: 'es-MX',
  accent: 'Español mexicano',
  rate: 0.96,
  pitch: 1.0,
  volume: 0.85,
  emotion: 'sereno',
  engine: 'fer_neural',
  voiceDesignStyle: '',
  isRealPersonRecreation: false,
  authorizationConfirmed: false,
  disclosureLabel: FER_NEURAL_DISCLOSURE,
};

/** Reads a stored profile (possibly from v0.5.2) without mutating it. */
export function normalizeVoiceProfile(profile?: Partial<VoiceIdentityProfile>): VoiceIdentityProfile {
  const merged: VoiceIdentityProfile = { ...DEFAULT_VOICE_IDENTITY, ...(profile ?? {}) };
  if (merged.engine === 'gemini_neural' || !merged.engine) merged.engine = 'fer_neural';
  if (!merged.ferVoiceId && isLegacyGeminiVoiceName(merged.geminiVoiceName)) {
    merged.ferVoiceId = LEGACY_GEMINI_TO_FER[merged.geminiVoiceName];
  }
  if (merged.disclosureLabel && /gemini/i.test(merged.disclosureLabel)) {
    merged.disclosureLabel = FER_NEURAL_DISCLOSURE;
  }
  return merged;
}
