/**
 * FER NEURAL VOICE ENGINE — vocal direction mapped ONLY to controls the model really has.
 *
 * Piper/VITS single-speaker voices expose three real inference inputs:
 *   lengthScale (tempo), noiseScale (acoustic variation), noiseW (rhythm variation).
 * They have NO emotion embedding. Each performance style below therefore reports:
 *   - which real model parameters it changes,
 *   - which post-effects (applied to the waveform afterwards) it adds,
 *   - an honest `limitation` text shown in FER Voice Studio.
 */
import type { PerformanceStyle, VitsInferenceParams, VoicePostEffects } from '../core/types';

export interface PerformancePreset {
  id: PerformanceStyle;
  label: string;
  /** Multipliers over the voice defaults (real model inputs). */
  lengthMul: number;
  noiseMul: number;
  noiseWMul: number;
  /** Extra pause between sentences (seconds). */
  sentenceSilence: number;
  post: Partial<VoicePostEffects>;
  support: 'prosodia_real' | 'prosodia_y_efecto' | 'aproximacion_limitada';
  limitation: string;
}

export const PERFORMANCE_PRESETS: readonly PerformancePreset[] = [
  {
    id: 'narracion_tranquila',
    label: 'Narración tranquila',
    lengthMul: 1.12,
    noiseMul: 0.85,
    noiseWMul: 0.75,
    sentenceSilence: 0.55,
    post: {},
    support: 'prosodia_real',
    limitation: 'Ritmo pausado y estable mediante parámetros reales del modelo.',
  },
  {
    id: 'conversacion',
    label: 'Conversación cotidiana',
    lengthMul: 1,
    noiseMul: 1,
    noiseWMul: 1,
    sentenceSilence: 0.3,
    post: {},
    support: 'prosodia_real',
    limitation: 'Valores por defecto del modelo.',
  },
  {
    id: 'susurro',
    label: 'Susurro',
    lengthMul: 1.1,
    noiseMul: 0.7,
    noiseWMul: 0.7,
    sentenceSilence: 0.5,
    post: { gain: 0.55, whisper: 0.75 },
    support: 'prosodia_y_efecto',
    limitation:
      'El modelo no tiene modo susurro: se usa ritmo suave + filtro de susurro aplicado DESPUÉS de la inferencia.',
  },
  {
    id: 'alegria',
    label: 'Alegría',
    lengthMul: 0.93,
    noiseMul: 1.15,
    noiseWMul: 1.1,
    sentenceSilence: 0.25,
    post: { pitchSemitones: 0.8 },
    support: 'aproximacion_limitada',
    limitation:
      'Aproximación: tempo más ágil y más variación acústica (real) + leve subida de tono (efecto posterior). El modelo no tiene control emocional.',
  },
  {
    id: 'tristeza',
    label: 'Tristeza',
    lengthMul: 1.18,
    noiseMul: 0.75,
    noiseWMul: 0.7,
    sentenceSilence: 0.65,
    post: { pitchSemitones: -0.8, gain: 0.85 },
    support: 'aproximacion_limitada',
    limitation:
      'Aproximación: tempo lento y voz más plana (real) + leve bajada de tono y volumen (efecto posterior).',
  },
  {
    id: 'miedo',
    label: 'Miedo',
    lengthMul: 0.97,
    noiseMul: 1.25,
    noiseWMul: 1.35,
    sentenceSilence: 0.4,
    post: { gain: 0.8, whisper: 0.25 },
    support: 'aproximacion_limitada',
    limitation:
      'Aproximación: ritmo irregular y más variación (real) + respiración suave (efecto posterior). No es una emoción entrenada.',
  },
  {
    id: 'enojo',
    label: 'Enojo',
    lengthMul: 0.92,
    noiseMul: 1.1,
    noiseWMul: 0.9,
    sentenceSilence: 0.2,
    post: { gain: 1.15, pitchSemitones: -0.4 },
    support: 'aproximacion_limitada',
    limitation: 'Aproximación: tempo rápido (real) + más volumen y tono algo más grave (efecto posterior).',
  },
  {
    id: 'sorpresa',
    label: 'Sorpresa',
    lengthMul: 0.95,
    noiseMul: 1.2,
    noiseWMul: 1.15,
    sentenceSilence: 0.3,
    post: { pitchSemitones: 1.2 },
    support: 'aproximacion_limitada',
    limitation: 'Aproximación: mayor variación (real) + tono más agudo (efecto posterior).',
  },
  {
    id: 'cansancio',
    label: 'Cansancio',
    lengthMul: 1.25,
    noiseMul: 0.7,
    noiseWMul: 0.6,
    sentenceSilence: 0.7,
    post: { gain: 0.8, pitchSemitones: -0.6 },
    support: 'aproximacion_limitada',
    limitation: 'Aproximación: tempo lento y plano (real) + menos volumen y tono más bajo (efecto posterior).',
  },
  {
    id: 'nostalgia',
    label: 'Nostalgia',
    lengthMul: 1.15,
    noiseMul: 0.8,
    noiseWMul: 0.8,
    sentenceSilence: 0.6,
    post: { gain: 0.9, pitchSemitones: -0.3 },
    support: 'aproximacion_limitada',
    limitation: 'Aproximación: tempo pausado (real) + matiz más cálido por tono levemente bajo (efecto posterior).',
  },
];

export const DEFAULT_POST_EFFECTS: VoicePostEffects = { gain: 1, pitchSemitones: 0, whisper: 0 };

export function getPerformancePreset(style: PerformanceStyle | undefined): PerformancePreset {
  return PERFORMANCE_PRESETS.find((p) => p.id === style) ?? PERFORMANCE_PRESETS[1];
}

function clamp(n: number, min: number, max: number): number {
  return Math.min(max, Math.max(min, n));
}

/** Resolves the effective real model params + post effects for a request. */
export function resolvePerformance(
  defaults: VitsInferenceParams,
  options: {
    style?: PerformanceStyle;
    speed?: number;
    inference?: Partial<VitsInferenceParams>;
    post?: Partial<VoicePostEffects>;
    sentenceSilence?: number;
  }
): { inference: VitsInferenceParams; post: VoicePostEffects; sentenceSilence: number } {
  const preset = getPerformancePreset(options.style);
  const speed = clamp(options.speed ?? 1, 0.5, 2);
  const post: VoicePostEffects = {
    gain: clamp(options.post?.gain ?? preset.post.gain ?? 1, 0, 2),
    pitchSemitones: clamp(options.post?.pitchSemitones ?? preset.post.pitchSemitones ?? 0, -6, 6),
    whisper: clamp(options.post?.whisper ?? preset.post.whisper ?? 0, 0, 1),
  };
  // Pitch shifting by resampling shortens audio by `ratio`; pre-compensate tempo in the model
  // so the final duration matches what the user asked for.
  const pitchRatio = Math.pow(2, post.pitchSemitones / 12);
  const inference: VitsInferenceParams = {
    lengthScale: clamp(
      (options.inference?.lengthScale ?? defaults.lengthScale * preset.lengthMul / speed) * pitchRatio,
      0.3,
      3
    ),
    noiseScale: clamp(options.inference?.noiseScale ?? defaults.noiseScale * preset.noiseMul, 0, 1.5),
    noiseW: clamp(options.inference?.noiseW ?? defaults.noiseW * preset.noiseWMul, 0, 1.5),
  };
  return {
    inference,
    post,
    sentenceSilence: clamp(options.sentenceSilence ?? preset.sentenceSilence, 0, 3),
  };
}

/** Pause after a sentence depending on its punctuation (natural silences). */
export function pauseAfterSentence(kind: 'statement' | 'question' | 'exclamation', base: number): number {
  if (kind === 'question') return base * 1.15;
  if (kind === 'exclamation') return base * 0.95;
  return base;
}
