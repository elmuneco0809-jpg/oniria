/**
 * FER NEURAL VOICE ENGINE — shared types.
 *
 * Designed to be reusable by other FER STUDIOS projects (ANIMA 3D STUDIO, etc.):
 * nothing in this folder imports ONIRIA UI code.
 */
import type { SpanishDialect } from '../normalization/spanishNormalizer';

/** Neural architectures the engine knows how to run. New ones plug in via `NeuralBackend`. */
export type NeuralArchitecture = 'piper-vits';

/** Phonemizers bundled with the engine (pure TypeScript, no external binaries). */
export type PhonemizerId = 'fer-es-g2p-1';

export type VoiceGender = 'masculine' | 'feminine' | 'neutral';

export interface VoiceLicenseInfo {
  /** SPDX-like identifier of the model weights license, e.g. "Unlicense", "Apache-2.0", "CC-BY-SA-4.0". */
  model: string;
  /** License of the training dataset. */
  dataset: string;
  /** Attribution text that must accompany any distribution of audio/model. */
  attribution: string;
  /** Source URL(s) for verification. */
  urls: string[];
  /** Personal/commercial notes in Spanish for the user. */
  notes?: string;
}

export interface VoiceProvenanceInfo {
  /** Original public model name, e.g. "Piper es_MX-ald-medium". */
  sourceModel: string;
  trainedBy: string;
  finetunedFrom?: string;
  /** Where the packaged file was obtained (download mirror). */
  obtainedFrom: string;
  packagedBy: string;
  packagedAt: string;
}

export type FerVoiceFileRole = 'model' | 'config' | 'lexicon' | 'card';

export interface FerVoiceFileEntry {
  path: string;
  role: FerVoiceFileRole;
  size: number;
  /** Lowercase hex SHA-256 of the file bytes. */
  sha256: string;
}

/** Inference parameters a Piper/VITS model really accepts. */
export interface VitsInferenceParams {
  /** Speaking duration multiplier (>1 = slower). Real model input. */
  lengthScale: number;
  /** Variance of the acoustic latent (expressiveness / breathiness). Real model input. */
  noiseScale: number;
  /** Variance of predicted durations (rhythm irregularity). Real model input. */
  noiseW: number;
}

export interface FerVoicePackManifest {
  format: 'fer-voice-pack';
  formatVersion: 1;
  id: string;
  version: string;
  name: string;
  description: string;
  language: 'es';
  dialect: SpanishDialect;
  accentLabel: string;
  gender: VoiceGender;
  architecture: NeuralArchitecture;
  phonemizer: PhonemizerId;
  sampleRate: number;
  quality: 'x_low' | 'low' | 'medium' | 'high';
  defaults: VitsInferenceParams;
  /** Controls the model truly supports — the UI must not show others as model features. */
  supportedControls: Array<'speed' | 'expressiveness' | 'rhythmVariation' | 'sentenceSilence'>;
  license: VoiceLicenseInfo;
  provenance: VoiceProvenanceInfo;
  files: FerVoiceFileEntry[];
}

/** Piper config subset needed at inference time. */
export interface PiperRuntimeConfig {
  sampleRate: number;
  phonemeIdMap: Record<string, number[]>;
  defaults: VitsInferenceParams;
  numSpeakers: number;
}

/** Post-processing applied to the waveform AFTER inference. Shown separately in the UI. */
export interface VoicePostEffects {
  /** Linear gain 0..2. */
  gain: number;
  /** Pitch shift in semitones (-6..6) via resampling with duration compensation. */
  pitchSemitones: number;
  /** Soft whisper-like filter (high-pass + noise blend). Post effect, not a model capability. */
  whisper: number;
}

export type PerformanceStyle =
  | 'narracion_tranquila'
  | 'conversacion'
  | 'susurro'
  | 'alegria'
  | 'tristeza'
  | 'miedo'
  | 'enojo'
  | 'sorpresa'
  | 'cansancio'
  | 'nostalgia';

export interface SynthesisRequest {
  text: string;
  voiceId: string;
  dialect?: SpanishDialect;
  /** 0.5..2 user speed (1 = model default). Mapped to lengthScale. */
  speed?: number;
  style?: PerformanceStyle;
  /** Extra seconds of silence between sentences. */
  sentenceSilence?: number;
  /** Explicit overrides of the real model parameters. */
  inference?: Partial<VitsInferenceParams>;
  post?: Partial<VoicePostEffects>;
  lexicon?: Array<{ word: string; respelling?: string; ipa?: string }>;
}

export interface SentenceTiming {
  text: string;
  phonemes: string;
  start: number;
  end: number;
}

export interface SynthesisResult {
  samples: Float32Array;
  sampleRate: number;
  duration: number;
  sentences: SentenceTiming[];
  voiceId: string;
  /** Effective real model parameters used. */
  inference: VitsInferenceParams;
  post: VoicePostEffects;
  /** Wall-clock inference time in ms (for performance measurements). */
  inferenceMs: number;
  /** Always 'neural_inference': produced by running the installed model on new text. */
  provenance: 'neural_inference';
}

export interface SynthesisProgress {
  sentenceIndex: number;
  sentenceCount: number;
}

/** Interface every neural architecture implements so the engine can swap them. */
export interface NeuralBackend {
  readonly architecture: NeuralArchitecture;
  readonly sampleRate: number;
  /** Synthesizes one phoneme string (one sentence) into mono float samples. */
  synthesizePhonemes(phonemes: string, params: VitsInferenceParams): Promise<Float32Array>;
  dispose(): Promise<void>;
}
