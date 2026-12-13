/**
 * FER NEURAL VOICE ENGINE — post-inference effects.
 *
 * These operate on the waveform AFTER the neural model produced it. FER Voice Studio
 * labels them as "efectos posteriores" so they are never confused with model capabilities.
 */
import type { VoicePostEffects } from '../core/types';

/** Linear-interpolation resampler. ratio > 1 raises pitch (and shortens the clip). */
export function resampleForPitch(samples: Float32Array, ratio: number): Float32Array {
  if (Math.abs(ratio - 1) < 1e-3) return samples;
  const outLen = Math.max(1, Math.floor(samples.length / ratio));
  const out = new Float32Array(outLen);
  for (let i = 0; i < outLen; i++) {
    const pos = i * ratio;
    const i0 = Math.floor(pos);
    const frac = pos - i0;
    const a = samples[i0] ?? 0;
    const b = samples[i0 + 1] ?? a;
    out[i] = a + (b - a) * frac;
  }
  return out;
}

/** Deterministic pseudo-random noise so renders are reproducible (cache-friendly). */
function makeNoise(seed: number): () => number {
  let s = seed >>> 0 || 1;
  return () => {
    s ^= s << 13;
    s ^= s >>> 17;
    s ^= s << 5;
    return ((s >>> 0) / 0xffffffff) * 2 - 1;
  };
}

/**
 * Whisper-like effect: removes low-frequency voicing (one-pole high-pass) and blends
 * envelope-shaped noise. amount 0..1.
 */
export function applyWhisper(samples: Float32Array, sampleRate: number, amount: number): Float32Array {
  if (amount <= 0) return samples;
  const out = new Float32Array(samples.length);
  const rc = 1 / (2 * Math.PI * 900);
  const dt = 1 / sampleRate;
  const alpha = rc / (rc + dt);
  let prevIn = 0;
  let prevOut = 0;
  let env = 0;
  const attack = Math.exp(-1 / (0.005 * sampleRate));
  const release = Math.exp(-1 / (0.05 * sampleRate));
  const noise = makeNoise(samples.length);
  for (let i = 0; i < samples.length; i++) {
    const x = samples[i];
    const hp = alpha * (prevOut + x - prevIn);
    prevIn = x;
    prevOut = hp;
    const mag = Math.abs(x);
    env = mag > env ? attack * env + (1 - attack) * mag : release * env + (1 - release) * mag;
    const breath = noise() * env * 0.9;
    out[i] = (1 - amount) * x + amount * (hp * 0.7 + breath);
  }
  return out;
}

export function applyGain(samples: Float32Array, gain: number): Float32Array {
  if (Math.abs(gain - 1) < 1e-3) return samples;
  const out = new Float32Array(samples.length);
  for (let i = 0; i < samples.length; i++) out[i] = Math.max(-1, Math.min(1, samples[i] * gain));
  return out;
}

export function applyPostEffects(samples: Float32Array, sampleRate: number, post: VoicePostEffects): Float32Array {
  let out = samples;
  if (post.pitchSemitones) out = resampleForPitch(out, Math.pow(2, post.pitchSemitones / 12));
  if (post.whisper) out = applyWhisper(out, sampleRate, post.whisper);
  out = applyGain(out, post.gain);
  return out;
}
