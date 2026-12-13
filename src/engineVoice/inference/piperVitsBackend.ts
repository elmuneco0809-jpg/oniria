/**
 * FER NEURAL VOICE ENGINE — Piper/VITS backend running on ONNX Runtime (WebAssembly).
 *
 * The ONNX Runtime module is injected so the same code runs in:
 *   - the browser worker (`onnxruntime-web/wasm`, single-threaded for Safari/iPhone),
 *   - Node tests (`onnxruntime-web` Node build).
 * No network access is performed here: model bytes are provided by the caller.
 */
import type { NeuralBackend, PiperRuntimeConfig, VitsInferenceParams } from '../core/types';
import { phonemesToIds } from '../phonetics/phonemeIds';

/** Minimal structural type of the onnxruntime-web namespace we rely on. */
export interface OrtLike {
  InferenceSession: {
    create(model: Uint8Array, options?: Record<string, unknown>): Promise<OrtSessionLike>;
  };
  Tensor: new (type: string, data: unknown, dims: number[]) => unknown;
}

export interface OrtSessionLike {
  run(feeds: Record<string, unknown>): Promise<Record<string, { data: unknown; dims?: readonly number[] }>>;
  release?(): Promise<void>;
  inputNames?: readonly string[];
}

/** Parses a Piper `.onnx.json` config into the runtime subset. */
export function parsePiperConfig(raw: unknown): PiperRuntimeConfig {
  if (!raw || typeof raw !== 'object') throw new Error('Configuración de voz inválida.');
  const cfg = raw as Record<string, any>;
  const sampleRate = Number(cfg.audio?.sample_rate ?? cfg.sampleRate);
  const map = cfg.phoneme_id_map ?? cfg.phonemeIdMap;
  if (!Number.isFinite(sampleRate) || sampleRate < 8000 || sampleRate > 48000) {
    throw new Error('Frecuencia de muestreo inválida en la configuración de voz.');
  }
  if (!map || typeof map !== 'object') throw new Error('La configuración no contiene phoneme_id_map.');
  const phonemeIdMap: Record<string, number[]> = {};
  for (const [k, v] of Object.entries(map)) {
    if (typeof k !== 'string' || Array.from(k).length !== 1) continue;
    if (!Array.isArray(v) || !v.every((n) => Number.isInteger(n) && n >= 0 && n < 4096)) continue;
    phonemeIdMap[k] = v as number[];
  }
  if (Object.keys(phonemeIdMap).length < 20) throw new Error('phoneme_id_map incompleto.');
  const inf = cfg.inference ?? cfg.defaults ?? {};
  return {
    sampleRate,
    phonemeIdMap,
    numSpeakers: Number(cfg.num_speakers ?? 1) || 1,
    defaults: {
      noiseScale: clampNum(inf.noise_scale ?? inf.noiseScale, 0, 2, 0.667),
      lengthScale: clampNum(inf.length_scale ?? inf.lengthScale, 0.3, 3, 1),
      noiseW: clampNum(inf.noise_w ?? inf.noiseW, 0, 2, 0.8),
    },
  };
}

function clampNum(v: unknown, min: number, max: number, fallback: number): number {
  const n = Number(v);
  if (!Number.isFinite(n)) return fallback;
  return Math.min(max, Math.max(min, n));
}

export class PiperVitsBackend implements NeuralBackend {
  readonly architecture = 'piper-vits' as const;
  readonly sampleRate: number;
  private session: OrtSessionLike | null;
  private readonly ort: OrtLike;
  private readonly config: PiperRuntimeConfig;

  private constructor(ort: OrtLike, session: OrtSessionLike, config: PiperRuntimeConfig) {
    this.ort = ort;
    this.session = session;
    this.config = config;
    this.sampleRate = config.sampleRate;
  }

  static async create(ort: OrtLike, modelBytes: Uint8Array, config: PiperRuntimeConfig): Promise<PiperVitsBackend> {
    const session = await ort.InferenceSession.create(modelBytes, {
      executionProviders: ['wasm'],
      graphOptimizationLevel: 'all',
      enableCpuMemArena: true,
    });
    return new PiperVitsBackend(ort, session, config);
  }

  get runtimeConfig(): PiperRuntimeConfig {
    return this.config;
  }

  async synthesizePhonemes(phonemes: string, params: VitsInferenceParams): Promise<Float32Array> {
    if (!this.session) throw new Error('El modelo de voz fue liberado de memoria.');
    const { ids } = phonemesToIds(phonemes, this.config.phonemeIdMap);
    if (ids.length <= 3) return new Float32Array(0);
    const input = new this.ort.Tensor('int64', BigInt64Array.from(ids.map((n) => BigInt(n))), [1, ids.length]);
    const inputLengths = new this.ort.Tensor('int64', BigInt64Array.from([BigInt(ids.length)]), [1]);
    const scales = new this.ort.Tensor(
      'float32',
      Float32Array.from([params.noiseScale, params.lengthScale, params.noiseW]),
      [3]
    );
    const feeds: Record<string, unknown> = { input, input_lengths: inputLengths, scales };
    if (this.config.numSpeakers > 1) {
      feeds.sid = new this.ort.Tensor('int64', BigInt64Array.from([0n]), [1]);
    }
    const results = await this.session.run(feeds);
    const out = results.output ?? Object.values(results)[0];
    const data = out.data as Float32Array;
    return Float32Array.from(data);
  }

  async dispose(): Promise<void> {
    const s = this.session;
    this.session = null;
    if (s?.release) await s.release();
  }
}
