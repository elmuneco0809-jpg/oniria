/**
 * FER NEURAL VOICE ENGINE — catalog of FER STUDIOS vocal identities.
 *
 * An identity is a named performance profile on top of a real neural model pack.
 * Rule: an identity is only AVAILABLE when the pack it needs is installed. Identities whose
 * model does not exist yet are listed as "pendiente" and can never be selected for synthesis.
 */
import type { PerformanceStyle, VoiceGender } from '../core/types';
import type { SpanishDialect } from '../normalization/spanishNormalizer';

export interface FerVoiceIdentity {
  id: string;
  name: string;
  description: string;
  gender: VoiceGender;
  dialect: SpanishDialect;
  accentLabel: string;
  /** Pack id that provides the neural model, or null when no compatible model exists yet. */
  basePackId: string | null;
  defaultStyle: PerformanceStyle;
  /** Default speed multiplier and post effects that give the identity its character. */
  speed: number;
  pitchSemitones: number;
  /** Explanation shown when the identity is pending. */
  pendingReason?: string;
}

export const FER_VOICE_IDENTITIES: readonly FerVoiceIdentity[] = [
  {
    id: 'mateo',
    name: 'MATEO',
    description: 'Voz masculina mexicana juvenil.',
    gender: 'masculine',
    dialect: 'es_MX',
    accentLabel: 'Español mexicano',
    basePackId: 'fer.es-mx.ald.medium',
    defaultStyle: 'conversacion',
    speed: 1,
    pitchSemitones: 0,
  },
  {
    id: 'elena',
    name: 'ELENA',
    description: 'Voz femenina mexicana natural.',
    gender: 'feminine',
    dialect: 'es_MX',
    accentLabel: 'Español mexicano',
    basePackId: 'fer.es-mx.claude.high',
    defaultStyle: 'conversacion',
    speed: 1,
    pitchSemitones: 0,
  },
  {
    id: 'oniria',
    name: 'ONIRIA',
    description: 'Narrador cinematográfico de tono cálido y profundo.',
    gender: 'masculine',
    dialect: 'es_MX',
    accentLabel: 'Español mexicano (narración)',
    basePackId: null,
    defaultStyle: 'narracion_tranquila',
    speed: 0.92,
    pitchSemitones: 0,
    pendingReason:
      'Identidad neuronal propia pendiente de entrenamiento. Mientras tanto, el Narrador Nocturno usa el estilo «Narración tranquila» con MATEO o ELENA (no se simula otra identidad cambiando el tono).',
  },
  {
    id: 'valentina',
    name: 'VALENTINA',
    description: 'Voz femenina argentina cálida (modelo pesado: experimental en iPhone).',
    gender: 'feminine',
    dialect: 'es_AR',
    accentLabel: 'Español rioplatense',
    basePackId: 'fer.es-ar.daniela.high',
    defaultStyle: 'conversacion',
    speed: 1,
    pitchSemitones: 0,
  },
  {
    id: 'santiago',
    name: 'SANTIAGO',
    description: 'Voz masculina argentina expresiva.',
    gender: 'masculine',
    dialect: 'es_AR',
    accentLabel: 'Español rioplatense',
    basePackId: null,
    defaultStyle: 'conversacion',
    speed: 1,
    pitchSemitones: 0,
    pendingReason: 'No existe todavía un modelo abierto masculino argentino con licencia compatible.',
  },
  {
    id: 'vicente',
    name: 'VICENTE',
    description: 'Voz masculina adulta de acento michoacano.',
    gender: 'masculine',
    dialect: 'es_MX_michoacan',
    accentLabel: 'Español michoacano',
    basePackId: null,
    defaultStyle: 'conversacion',
    speed: 1,
    pitchSemitones: 0,
    pendingReason:
      'Requiere grabaciones autorizadas de un hablante michoacano y entrenamiento propio (ver VOICE_TRAINING_GUIDE.md).',
  },
  {
    id: 'lucia',
    name: 'LUCÍA',
    description: 'Voz femenina adulta de acento michoacano.',
    gender: 'feminine',
    dialect: 'es_MX_michoacan',
    accentLabel: 'Español michoacano',
    basePackId: null,
    defaultStyle: 'conversacion',
    speed: 1,
    pitchSemitones: 0,
    pendingReason:
      'Requiere grabaciones autorizadas de una hablante michoacana y entrenamiento propio (ver VOICE_TRAINING_GUIDE.md).',
  },
  {
    id: 'efrain',
    name: 'EFRAÍN',
    description: 'Voz masculina mayor, tranquila y reflexiva.',
    gender: 'masculine',
    dialect: 'es_MX',
    accentLabel: 'Español mexicano',
    basePackId: null,
    defaultStyle: 'narracion_tranquila',
    speed: 1,
    pitchSemitones: 0,
    pendingReason:
      'Una voz mayor auténtica necesita un modelo entrenado con un hablante mayor; bajar el tono de MATEO no la convierte en otra identidad.',
  },
];

export interface IdentityAvailability {
  identity: FerVoiceIdentity;
  available: boolean;
  reason: string;
}

export function resolveIdentityAvailability(installedPackIds: string[]): IdentityAvailability[] {
  return FER_VOICE_IDENTITIES.map((identity) => {
    if (!identity.basePackId) {
      return { identity, available: false, reason: identity.pendingReason ?? 'Modelo pendiente.' };
    }
    const installed = installedPackIds.includes(identity.basePackId);
    return {
      identity,
      available: installed,
      reason: installed ? 'Modelo neuronal instalado.' : `Instala el paquete ${identity.basePackId}.ferVoice para activarla.`,
    };
  });
}
