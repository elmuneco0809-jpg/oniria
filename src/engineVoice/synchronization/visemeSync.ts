/**
 * FER NEURAL VOICE ENGINE — audiovisual synchronization.
 *
 * Piper/VITS ONNX exports do not output phoneme durations, so lip-sync is built by:
 *   1. measuring the real amplitude envelope of the generated audio (voiced vs silent frames),
 *   2. distributing the sentence's phonemes across its voiced frames, proportionally,
 *   3. mapping phonemes to the visemes used by the ONIRIA 2D/3D engines.
 * Silent frames always produce `rest`, so mouths close during real pauses.
 */
import type { SentenceTiming } from '../core/types';

export type FerViseme = 'rest' | 'A' | 'E' | 'I' | 'O' | 'U' | 'MBP' | 'FV' | 'CONS';

export interface VisemeMark {
  time: number;
  duration: number;
  viseme: FerViseme;
  /** 0..1 mouth opening from the measured amplitude. */
  intensity: number;
}

export interface AmplitudeFrame {
  time: number;
  rms: number;
}

/** RMS envelope in frames of `frameSec` seconds. */
export function computeAmplitudeEnvelope(samples: Float32Array, sampleRate: number, frameSec = 0.02): AmplitudeFrame[] {
  const frameLen = Math.max(1, Math.round(frameSec * sampleRate));
  const frames: AmplitudeFrame[] = [];
  for (let start = 0; start < samples.length; start += frameLen) {
    let acc = 0;
    const end = Math.min(samples.length, start + frameLen);
    for (let i = start; i < end; i++) acc += samples[i] * samples[i];
    frames.push({ time: start / sampleRate, rms: Math.sqrt(acc / Math.max(1, end - start)) });
  }
  return frames;
}

const PHONE_TO_VISEME: Record<string, FerViseme> = {
  a: 'A',
  e: 'E',
  ɛ: 'E',
  i: 'I',
  j: 'I',
  ɪ: 'I',
  o: 'O',
  u: 'U',
  w: 'U',
  ʊ: 'U',
  m: 'MBP',
  b: 'MBP',
  p: 'MBP',
  β: 'MBP',
  f: 'FV',
  v: 'FV',
};

/** Phoneme string → viseme sequence (stress marks, spaces and punctuation removed). */
export function phonemesToVisemes(phonemes: string): FerViseme[] {
  const out: FerViseme[] = [];
  for (const ch of Array.from(phonemes)) {
    if (/[ˈˌ\s,.;:!?]/.test(ch)) continue;
    out.push(PHONE_TO_VISEME[ch] ?? 'CONS');
  }
  return out;
}

/**
 * Builds viseme marks for a whole synthesized clip using sentence timings and the real envelope.
 */
export function buildVisemeTrack(
  samples: Float32Array,
  sampleRate: number,
  sentences: SentenceTiming[],
  frameSec = 0.02
): VisemeMark[] {
  const env = computeAmplitudeEnvelope(samples, sampleRate, frameSec);
  if (!env.length) return [];
  const peak = env.reduce((m, f) => Math.max(m, f.rms), 0) || 1;
  const threshold = peak * 0.08;
  const marks: VisemeMark[] = [];

  const pushMark = (time: number, duration: number, viseme: FerViseme, intensity: number) => {
    const prev = marks[marks.length - 1];
    if (prev && prev.viseme === viseme && Math.abs(prev.time + prev.duration - time) < 1e-6) {
      prev.duration += duration;
      prev.intensity = Math.max(prev.intensity, intensity);
    } else {
      marks.push({ time, duration, viseme, intensity });
    }
  };

  for (const sentence of sentences) {
    const frames = env.filter((f) => f.time >= sentence.start && f.time < sentence.end);
    const voiced = frames.filter((f) => f.rms >= threshold);
    const visemes = phonemesToVisemes(sentence.phonemes);
    let vIdx = 0;
    let voicedSeen = 0;
    for (const f of frames) {
      if (f.rms < threshold || !visemes.length) {
        pushMark(f.time, frameSec, 'rest', 0);
        continue;
      }
      // Map this voiced frame proportionally to the phoneme sequence.
      vIdx = Math.min(visemes.length - 1, Math.floor((voicedSeen / Math.max(1, voiced.length)) * visemes.length));
      voicedSeen++;
      pushMark(f.time, frameSec, visemes[vIdx], Math.min(1, f.rms / peak / 0.6));
    }
  }
  return marks;
}

/** Viseme active at time t (binary search). */
export function visemeAt(marks: VisemeMark[], t: number): VisemeMark | null {
  let lo = 0;
  let hi = marks.length - 1;
  while (lo <= hi) {
    const mid = (lo + hi) >> 1;
    const m = marks[mid];
    if (t < m.time) hi = mid - 1;
    else if (t >= m.time + m.duration) lo = mid + 1;
    else return m;
  }
  return null;
}
