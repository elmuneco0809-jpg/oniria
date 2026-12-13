import type { ApparentAgeGroup, VoiceEmotion, VoiceIdentityProfile } from '../types/oniria';

export type GeminiVoiceName = 'Kore' | 'Puck' | 'Charon' | 'Fenrir' | 'Zephyr';

export const TTS_FAST_MODEL = 'gemini-3.8-flash-lite-tts';
export const TTS_DESIGN_MODEL = 'gemini-3.8-flash-tts';

export const GEMINI_VOICE_NAMES: readonly GeminiVoiceName[] = [
  'Kore',
  'Puck',
  'Charon',
  'Fenrir',
  'Zephyr',
] as const;

export interface GeminiVoiceOption {
  id: GeminiVoiceName;
  label: string;
  timbre: string;
  description: string;
  recommendedFor: string;
}

export const GEMINI_NEURAL_VOICES: readonly GeminiVoiceOption[] = [
  {
    id: 'Kore',
    label: 'Kore · Cálida y firme',
    timbre: 'Femenina clara',
    description: 'Voz equilibrada, expresiva y natural para narración o personajes cercanos.',
    recommendedFor: 'Narración cálida, hermana, protagonista serena',
  },
  {
    id: 'Zephyr',
    label: 'Zephyr · Suave y etérea',
    timbre: 'Femenina suave',
    description: 'Timbre ligero, melódico y relajante ideal para atmósferas nocturnas.',
    recommendedFor: 'Narrador nocturno, recuerdos nostálgicos, susurros',
  },
  {
    id: 'Puck',
    label: 'Puck · Juvenil y dinámica',
    timbre: 'Masculina ágil',
    description: 'Voz expresiva, espontánea y ágil con excelente naturalidad conversacional.',
    recommendedFor: 'Protagonista joven, diálogos cotidianos, humor',
  },
  {
    id: 'Charon',
    label: 'Charon · Serena y profunda',
    timbre: 'Masculina grave',
    description: 'Voz pausada, cinematográfica y envolvente con gran presencia narrativa.',
    recommendedFor: 'Narrador cinematográfico, figuras sabias, misterio',
  },
  {
    id: 'Fenrir',
    label: 'Fenrir · Intensa y resonante',
    timbre: 'Masculina enérgica',
    description: 'Voz con carácter marcado, contundente y dramática para escenas intensas.',
    recommendedFor: 'Tensión dramática, personajes imponentes, exclamaciones',
  },
] as const;

export interface NarratorVoiceStylePreset {
  id: string;
  label: string;
  defaultVoice: GeminiVoiceName;
  stylePrompt: string;
}

export const NARRATOR_VOICE_STYLES: readonly NarratorVoiceStylePreset[] = [
  {
    id: 'nocturno_intimo',
    label: 'Susurro nocturno relajante',
    defaultVoice: 'Zephyr',
    stylePrompt:
      'Habla en español latinoamericano suave, pausado, cálido y reconfortante, como un cuento nocturno para descansar con calma y respiración serena.',
  },
  {
    id: 'cinematografico',
    label: 'Narrador cinematográfico',
    defaultVoice: 'Charon',
    stylePrompt:
      'Habla en español natural con dicción cinematográfica, tono profundo, ritmo pausado e inmersivo, cuidando las pausas dramáticas.',
  },
  {
    id: 'cercano_mexicano',
    label: 'Voz cercana mexicana',
    defaultVoice: 'Puck',
    stylePrompt:
      'Habla en español mexicano natural y conversacional, cercano y expresivo, sin sonar robótico ni exageradamente teatral.',
  },
  {
    id: 'misterio_onirico',
    label: 'Misterio onírico',
    defaultVoice: 'Kore',
    stylePrompt:
      'Habla en español claro con tono introspectivo y ligeramente misterioso, ritmo lento y atmósfera envolvente.',
  },
] as const;

export function isValidGeminiVoiceName(value: unknown): value is GeminiVoiceName {
  return typeof value === 'string' && (GEMINI_VOICE_NAMES as readonly string[]).includes(value);
}

const LANGUAGE_ACCENT_DESCRIPTIONS: Record<string, string> = {
  'es-MX': 'español de México natural y expresivo',
  'es-ES': 'español de España claro y natural',
  'es-AR': 'español rioplatense natural',
  'en-US': 'natural conversational American English',
};

const EMOTION_STYLE_DESCRIPTIONS: Record<VoiceEmotion, string> = {
  neutral: 'tono natural y equilibrado',
  sereno: 'tono sereno, pausado y tranquilo',
  nostalgico: 'tono nostálgico, suave y reflexivo',
  alegre: 'tono alegre, cálido y espontáneo',
  triste: 'tono melancólico, bajo y emotivo',
  tenso: 'tono tenso, alerta y contenido',
  susurro: 'voz baja, íntima y casi en susurro',
};

/**
 * Picks a consistent, distinct Gemini neural voice for a character when none is explicitly set.
 */
export function pickDefaultGeminiVoice(
  name: string,
  ageGroup?: ApparentAgeGroup | string,
  roleHint?: string
): GeminiVoiceName {
  const normalized = `${name} ${roleHint ?? ''}`.toLowerCase();
  if (/(hermana|mamá|mama|madre|abuela|valeria|elena|sofia|sofía|maría|maria|novia|amiga|mujer|chica|niña)/.test(normalized)) {
    return /(abuela|madre|mamá|mama|sueño|etérea|nocturn)/.test(normalized) ? 'Zephyr' : 'Kore';
  }
  if (/(narrador|anciano|abuelo|misterio|sombra|guardián|guardian)/.test(normalized)) {
    return 'Charon';
  }
  if (/(jefe|cocinero|coreano|haneul|vendedor|empleado|oficial|padre|papá|papa|hombre)/.test(normalized)) {
    return /(coreano|haneul|empleado|cocinero)/.test(normalized) ? 'Charon' : 'Fenrir';
  }
  if (ageGroup === 'mayor') return 'Charon';
  if (ageGroup === 'nino' || ageGroup === 'joven') return 'Puck';

  // Deterministic hash across the 5 voices so different characters naturally sound distinct
  let hash = 0;
  for (let i = 0; i < normalized.length; i++) {
    hash = (hash * 31 + normalized.charCodeAt(i)) >>> 0;
  }
  return GEMINI_VOICE_NAMES[hash % GEMINI_VOICE_NAMES.length];
}

/**
 * Builds the `speechMetadata.style` direction for Gemini 3.8 TTS.
 * Combines language/accent, emotion, vocal speed/pitch cues, and optional Voice Design instructions.
 */
export function buildNeuralStylePrompt(params: {
  profile?: Partial<VoiceIdentityProfile>;
  emotionOverride?: VoiceEmotion;
  customStyle?: string;
  speakerName?: string;
}): string {
  const parts: string[] = [];
  const lang = params.profile?.language || 'es-MX';
  const accentDesc =
    LANGUAGE_ACCENT_DESCRIPTIONS[lang] ||
    (params.profile?.accent ? `español con acento ${params.profile.accent}` : 'español natural');
  parts.push(`Habla en ${accentDesc}`);

  const emotion = params.emotionOverride ?? params.profile?.emotion ?? 'sereno';
  parts.push(EMOTION_STYLE_DESCRIPTIONS[emotion] || EMOTION_STYLE_DESCRIPTIONS.neutral);

  const rate = params.profile?.rate;
  if (typeof rate === 'number') {
    if (rate <= 0.82) parts.push('ritmo lento y pausado');
    else if (rate >= 1.15) parts.push('ritmo ágil y enérgico');
  }

  const pitch = params.profile?.pitch;
  if (typeof pitch === 'number') {
    if (pitch <= 0.85) parts.push('timbre ligeramente grave');
    else if (pitch >= 1.15) parts.push('timbre ligeramente agudo y juvenil');
  }

  const custom = (params.customStyle ?? params.profile?.voiceDesignStyle ?? '').trim();
  if (custom) {
    parts.push(custom.slice(0, 260));
  }

  return parts.join(', ').slice(0, 360) + '.';
}

export interface DualSpeakerLine {
  speaker: string;
  text: string;
  style?: string;
}

export interface DualSpeakerConfig {
  speakers: [
    { speaker: string; voiceName: GeminiVoiceName },
    { speaker: string; voiceName: GeminiVoiceName },
  ];
  lines: DualSpeakerLine[];
}

export interface SanitizedTtsRequest {
  text: string;
  voiceName: GeminiVoiceName;
  stylePrompt: string;
  mode: 'fast' | 'design';
  model: typeof TTS_FAST_MODEL | typeof TTS_DESIGN_MODEL;
  dualSpeaker?: DualSpeakerConfig;
}

export interface TtsValidationResult {
  valid: boolean;
  error?: string;
  data?: SanitizedTtsRequest;
}

const MAX_TTS_TEXT_LENGTH = 4000;
const MAX_STYLE_LENGTH = 360;

/**
 * Validates and sanitizes incoming `/api/voice/synthesize` payloads on the server.
 */
export function sanitizeTtsRequest(raw: unknown): TtsValidationResult {
  if (!raw || typeof raw !== 'object') {
    return { valid: false, error: 'Solicitud de síntesis vocal inválida.' };
  }
  const body = raw as Record<string, unknown>;

  // Dual-speaker screenplay mode (strictly 2 speakers for gemini-3.8-flash-tts)
  if (body.dualSpeaker && typeof body.dualSpeaker === 'object') {
    const ds = body.dualSpeaker as Record<string, unknown>;
    const rawSpeakers = Array.isArray(ds.speakers) ? ds.speakers : [];
    const rawLines = Array.isArray(ds.lines) ? ds.lines : [];

    if (rawSpeakers.length !== 2) {
      return {
        valid: false,
        error: 'El modo de diálogo dual requiere exactamente 2 hablantes configurados.',
      };
    }

    const spk0 = rawSpeakers[0] as Record<string, unknown>;
    const spk1 = rawSpeakers[1] as Record<string, unknown>;
    const name0 = typeof spk0?.speaker === 'string' ? spk0.speaker.trim().slice(0, 48) : '';
    const name1 = typeof spk1?.speaker === 'string' ? spk1.speaker.trim().slice(0, 48) : '';
    if (!name0 || !name1 || name0 === name1) {
      return {
        valid: false,
        error: 'Los 2 hablantes del diálogo dual deben tener nombres válidos y distintos.',
      };
    }

    const voice0: GeminiVoiceName = isValidGeminiVoiceName(spk0?.voiceName) ? spk0.voiceName : 'Puck';
    const voice1: GeminiVoiceName = isValidGeminiVoiceName(spk1?.voiceName) ? spk1.voiceName : 'Kore';

    const cleanLines: DualSpeakerLine[] = [];
    let totalChars = 0;
    for (const item of rawLines.slice(0, 30)) {
      if (!item || typeof item !== 'object') continue;
      const rec = item as Record<string, unknown>;
      const spk = typeof rec.speaker === 'string' ? rec.speaker.trim().slice(0, 48) : '';
      const txt = typeof rec.text === 'string' ? rec.text.trim().slice(0, 500) : '';
      if (!txt) continue;
      const matchedSpeaker = spk === name1 ? name1 : name0;
      totalChars += txt.length;
      if (totalChars > MAX_TTS_TEXT_LENGTH) break;
      const lineStyle =
        typeof rec.style === 'string' && rec.style.trim()
          ? rec.style.trim().slice(0, 180)
          : undefined;
      cleanLines.push({ speaker: matchedSpeaker, text: txt, style: lineStyle });
    }

    if (cleanLines.length === 0) {
      return { valid: false, error: 'Se requiere al menos una línea de diálogo para sintetizar.' };
    }

    const globalStyle =
      typeof body.stylePrompt === 'string' ? body.stylePrompt.trim().slice(0, MAX_STYLE_LENGTH) : '';

    return {
      valid: true,
      data: {
        text: cleanLines.map((l) => `${l.speaker}: ${l.text}`).join('\n'),
        voiceName: voice0,
        stylePrompt: globalStyle,
        mode: 'design',
        model: TTS_DESIGN_MODEL,
        dualSpeaker: {
          speakers: [
            { speaker: name0, voiceName: voice0 },
            { speaker: name1, voiceName: voice1 },
          ],
          lines: cleanLines,
        },
      },
    };
  }

  // Standard single-speaker mode
  const rawText = typeof body.text === 'string' ? body.text.trim() : '';
  if (!rawText) {
    return { valid: false, error: 'Se requiere texto para generar la voz neuronal.' };
  }

  const text = rawText.slice(0, MAX_TTS_TEXT_LENGTH);
  const voiceName: GeminiVoiceName = isValidGeminiVoiceName(body.voiceName)
    ? body.voiceName
    : 'Kore';

  const customStyleRaw =
    typeof body.stylePrompt === 'string' ? body.stylePrompt.trim().slice(0, MAX_STYLE_LENGTH) : '';

  const emotion = (
    typeof body.emotion === 'string' && body.emotion in EMOTION_STYLE_DESCRIPTIONS
      ? body.emotion
      : undefined
  ) as VoiceEmotion | undefined;

  const language = typeof body.language === 'string' ? body.language.trim().slice(0, 16) : 'es-MX';

  const stylePrompt =
    customStyleRaw ||
    buildNeuralStylePrompt({
      profile: {
        language,
        emotion: emotion ?? 'sereno',
        rate: typeof body.rate === 'number' ? body.rate : undefined,
        pitch: typeof body.pitch === 'number' ? body.pitch : undefined,
      },
      emotionOverride: emotion,
    });

  const wantsDesign =
    body.mode === 'design' ||
    Boolean(body.useVoiceDesign) ||
    customStyleRaw.length > 0;

  return {
    valid: true,
    data: {
      text,
      voiceName,
      stylePrompt,
      mode: wantsDesign ? 'design' : 'fast',
      model: wantsDesign ? TTS_DESIGN_MODEL : TTS_FAST_MODEL,
    },
  };
}
