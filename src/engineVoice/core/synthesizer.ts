/**
 * FER NEURAL VOICE ENGINE — synthesis pipeline (architecture-agnostic, pure).
 *
 * text → normalization → sentence split → phonemization → neural inference (per sentence)
 *      → trim/fade → natural pauses → post effects → SynthesisResult
 *
 * Processing is sentence-by-sentence so long dreams can be cancelled between chunks and memory
 * stays bounded on iPhone.
 */
import { applyFades, concatFloat32, silence, trimSilence } from '../audio/wav';
import { applyPostEffects } from '../audio/postEffects';
import type {
  NeuralBackend,
  SentenceTiming,
  SynthesisProgress,
  SynthesisRequest,
  SynthesisResult,
  VitsInferenceParams,
} from './types';
import { prepareSpanishSentences } from '../normalization/spanishNormalizer';
import { phonemizeSpanishSentence } from '../phonetics/spanishG2P';
import { pauseAfterSentence, resolvePerformance } from '../prosody/performance';

export class SynthesisCancelledError extends Error {
  constructor() {
    super('Síntesis cancelada.');
    this.name = 'SynthesisCancelledError';
  }
}

export interface SynthesizeOptions {
  signal?: AbortSignal;
  onProgress?: (p: SynthesisProgress) => void;
}

export async function synthesizeWithBackend(
  backend: NeuralBackend,
  defaults: VitsInferenceParams,
  request: SynthesisRequest,
  options: SynthesizeOptions = {}
): Promise<SynthesisResult> {
  const started = Date.now();
  const sentences = prepareSpanishSentences(request.text, { dialect: request.dialect, lexicon: request.lexicon });
  const { inference, post, sentenceSilence } = resolvePerformance(defaults, request);
  const sr = backend.sampleRate;
  const pitchRatio = Math.pow(2, post.pitchSemitones / 12);

  const parts: Float32Array[] = [];
  const timings: SentenceTiming[] = [];
  let cursor = 0;
  const lead = silence(0.12, sr);
  parts.push(lead);
  cursor += lead.length;

  for (let i = 0; i < sentences.length; i++) {
    if (options.signal?.aborted) throw new SynthesisCancelledError();
    options.onProgress?.({ sentenceIndex: i, sentenceCount: sentences.length });
    const s = sentences[i];
    const phonemes = phonemizeSpanishSentence(s.text);
    let audio = await backend.synthesizePhonemes(phonemes, inference);
    if (options.signal?.aborted) throw new SynthesisCancelledError();
    audio = applyFades(trimSilence(audio, sr), sr);
    audio = applyPostEffects(audio, sr, post);
    // Durations are measured after pitch resampling so timings match the final file.
    const startSec = cursor / sr;
    parts.push(audio);
    cursor += audio.length;
    timings.push({ text: s.text, phonemes, start: startSec, end: cursor / sr });
    const pause = i < sentences.length - 1 ? pauseAfterSentence(s.kind, sentenceSilence) : 0.15;
    const gap = silence(pause, sr);
    parts.push(gap);
    cursor += gap.length;
  }
  options.onProgress?.({ sentenceIndex: sentences.length, sentenceCount: sentences.length });

  const samples = concatFloat32(parts);
  return {
    samples,
    sampleRate: sr,
    duration: samples.length / sr,
    sentences: timings,
    voiceId: request.voiceId,
    inference,
    post,
    inferenceMs: Date.now() - started,
    provenance: 'neural_inference',
  };
}
