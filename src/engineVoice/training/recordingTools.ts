/**
 * Browser-only helpers to turn microphone recordings into training-ready WAV (mono PCM16).
 * Everything happens locally with the Web Audio API.
 */
import { encodeWavPcm16, normalizePeak, trimSilence } from '../audio/wav';

export const DATASET_SAMPLE_RATE = 22050;

export async function recordingToMonoWav(
  blob: Blob,
  targetRate = DATASET_SAMPLE_RATE
): Promise<{ wav: Uint8Array; durationSec: number; peak: number }> {
  const Ctx: typeof AudioContext | undefined =
    (globalThis as unknown as { AudioContext?: typeof AudioContext; webkitAudioContext?: typeof AudioContext }).AudioContext ??
    (globalThis as unknown as { webkitAudioContext?: typeof AudioContext }).webkitAudioContext;
  if (!Ctx) throw new Error('Este navegador no permite procesar audio.');
  const ctx = new Ctx();
  try {
    const decoded = await ctx.decodeAudioData(await blob.arrayBuffer());
    const length = Math.max(1, Math.ceil(decoded.duration * targetRate));
    const offline = new OfflineAudioContext(1, length, targetRate);
    const src = offline.createBufferSource();
    src.buffer = decoded;
    src.connect(offline.destination);
    src.start();
    const rendered = await offline.startRendering();
    let samples: Float32Array = rendered.getChannelData(0).slice();
    let peak = 0;
    for (let i = 0; i < samples.length; i++) peak = Math.max(peak, Math.abs(samples[i]));
    samples = trimSilence(samples, targetRate, 0.012, 0.15);
    samples = normalizePeak(samples, 0.9, 3);
    return { wav: encodeWavPcm16(samples, targetRate), durationSec: samples.length / targetRate, peak };
  } finally {
    void ctx.close().catch(() => undefined);
  }
}
