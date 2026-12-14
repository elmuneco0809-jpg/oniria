/**
 * FER voice settings in the ONIRIA JSON backup (v0.5.3) — pure schema, validation and merge.
 * Device I/O lives in ferVoiceBackup.ts.
 *
 * The full backup includes the user's FER Voice Studio profiles and custom pronunciations.
 * Voice packs (tens of MB each) and the cached audio are NOT included: packs are reinstalled
 * from their `.ferVoice` files and audio is regenerated on demand. The own-voice dataset is
 * exported separately as a ZIP from FER Voice Studio.
 *
 * Restoring is additive and non-destructive: existing profiles with the same id are kept
 * unless the imported one is newer, and existing pronunciations are never removed.
 */
import type { PerformanceStyle, VitsInferenceParams } from '../engineVoice/core/types';
import type { SpanishDialect } from '../engineVoice/normalization/spanishNormalizer';
import { PERFORMANCE_PRESETS } from '../engineVoice/prosody/performance';

/** Same shape as voiceEngine's PronunciationEntry (kept here so this module stays pure). */
export type PronunciationEntry = { word: string; respelling?: string; ipa?: string };

export interface FerVoiceProfileRecord {
  id: string;
  kind: 'fer-voice-profile';
  name: string;
  identityId: string;
  style: PerformanceStyle;
  speed: number;
  dialect: SpanishDialect;
  pitchSemitones: number;
  gain: number;
  whisper: number;
  inference?: Partial<VitsInferenceParams>;
  sentenceSilence?: number;
  createdAt: string;
  updatedAt: string;
}

export interface FerVoiceBackupSection {
  profiles: FerVoiceProfileRecord[];
  pronunciations: PronunciationEntry[];
}

const DIALECTS: SpanishDialect[] = ['es_MX', 'es_MX_michoacan', 'es_AR', 'es_CO', 'es_419'];
const STYLES = new Set<string>(PERFORMANCE_PRESETS.map((p) => p.id));

function clampNum(v: unknown, min: number, max: number, fallback: number): number {
  const n = typeof v === 'number' ? v : Number.NaN;
  return Number.isFinite(n) ? Math.min(max, Math.max(min, n)) : fallback;
}

function text(v: unknown, max: number): string | null {
  return typeof v === 'string' && v.trim() ? v.trim().slice(0, max) : null;
}

export function sanitizeFerVoiceProfile(raw: unknown): FerVoiceProfileRecord | null {
  if (!raw || typeof raw !== 'object' || Array.isArray(raw)) return null;
  const p = raw as Record<string, unknown>;
  const id = text(p.id, 80);
  const name = text(p.name, 80);
  const identityId = text(p.identityId, 40);
  if (!id || !name || !identityId || !/^[a-z0-9_-]+$/i.test(id) || !/^[a-z0-9_-]+$/.test(identityId)) return null;
  const inf = p.inference && typeof p.inference === 'object' ? (p.inference as Record<string, unknown>) : null;
  const inference: Partial<VitsInferenceParams> | undefined = inf
    ? {
        ...(typeof inf.lengthScale === 'number' ? { lengthScale: clampNum(inf.lengthScale, 0.3, 3, 1) } : {}),
        ...(typeof inf.noiseScale === 'number' ? { noiseScale: clampNum(inf.noiseScale, 0, 2, 0.667) } : {}),
        ...(typeof inf.noiseW === 'number' ? { noiseW: clampNum(inf.noiseW, 0, 2, 0.8) } : {}),
      }
    : undefined;
  const now = new Date().toISOString();
  return {
    id,
    kind: 'fer-voice-profile',
    name,
    identityId,
    style: (STYLES.has(String(p.style)) ? p.style : 'conversacion') as PerformanceStyle,
    speed: clampNum(p.speed, 0.5, 2, 1),
    dialect: DIALECTS.includes(p.dialect as SpanishDialect) ? (p.dialect as SpanishDialect) : 'es_MX',
    pitchSemitones: clampNum(p.pitchSemitones, -6, 6, 0),
    gain: clampNum(p.gain, 0, 2, 1),
    whisper: clampNum(p.whisper, 0, 1, 0),
    inference: inference && Object.keys(inference).length ? inference : undefined,
    sentenceSilence: typeof p.sentenceSilence === 'number' ? clampNum(p.sentenceSilence, 0, 3, 0.35) : undefined,
    createdAt: text(p.createdAt, 40) ?? now,
    updatedAt: text(p.updatedAt, 40) ?? now,
  };
}

function sanitizePronunciation(raw: unknown): PronunciationEntry | null {
  if (!raw || typeof raw !== 'object') return null;
  const e = raw as Record<string, unknown>;
  const word = text(e.word, 60);
  const respelling = text(e.respelling, 120) ?? undefined;
  const ipa = text(e.ipa, 160) ?? undefined;
  if (!word || (!respelling && !ipa)) return null;
  return { word, respelling, ipa };
}

/** Strict validation of an untrusted backup section. Returns null when absent or unusable. */
export function sanitizeFerVoiceSection(raw: unknown): FerVoiceBackupSection | null {
  if (!raw || typeof raw !== 'object' || Array.isArray(raw)) return null;
  const r = raw as Record<string, unknown>;
  const profiles = (Array.isArray(r.profiles) ? r.profiles : [])
    .slice(0, 200)
    .map(sanitizeFerVoiceProfile)
    .filter((p): p is FerVoiceProfileRecord => p !== null);
  const pronunciations = (Array.isArray(r.pronunciations) ? r.pronunciations : [])
    .slice(0, 500)
    .map(sanitizePronunciation)
    .filter((p): p is PronunciationEntry => p !== null);
  if (!profiles.length && !pronunciations.length) return null;
  return { profiles, pronunciations };
}

/** Merges pronunciations: existing entries win, imported ones only fill words not yet defined. */
export function mergePronunciations(existing: PronunciationEntry[], imported: PronunciationEntry[]): PronunciationEntry[] {
  const known = new Set(existing.map((e) => e.word.toLowerCase()));
  return [...existing, ...imported.filter((e) => !known.has(e.word.toLowerCase()))];
}

