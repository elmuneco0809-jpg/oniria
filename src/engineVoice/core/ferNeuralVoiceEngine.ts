/**
 * FER NEURAL VOICE ENGINE — main-thread API (browser).
 *
 *   installPackFromFile / installPackFromSameOrigin → verify .ferVoice, store in IndexedDB
 *   synthesize(request)  → cache lookup → worker inference → WAV + timings + visemes → cache
 *   cancel / unload      → stop work, free model memory
 *
 * Network policy: this module never contacts third-party servers. `installPackFromSameOrigin`
 * only accepts URLs on the app's own origin (packs hosted next to the PWA).
 */
import type { FerVoicePackManifest, SynthesisProgress, SynthesisRequest, SynthesisResult } from './types';
import { encodeWavPcm16 } from '../audio/wav';
import { parseFerVoicePack, peekFerVoiceManifest } from '../models/ferVoicePack';
import {
  type CachedAudio,
  type StoredPack,
  estimateStorage,
  hashSynthesisKey,
  requestPersistentStorage,
  voiceStore,
} from '../cache/voiceStore';
import { buildVisemeTrack, type VisemeMark } from '../synchronization/visemeSync';
import type { WorkerRequest, WorkerResponse } from '../workers/protocol';
import { FER_VOICE_IDENTITIES, resolveIdentityAvailability, type FerVoiceIdentity } from '../voices/identityCatalog';

export const FER_NEURAL_VOICE_ENGINE_VERSION = '1.0.0';

export interface EngineSynthesisOutput {
  wav: Blob;
  url: string;
  duration: number;
  sampleRate: number;
  sentences: SynthesisResult['sentences'];
  visemes: VisemeMark[];
  inference: SynthesisResult['inference'];
  post: SynthesisResult['post'];
  fromCache: boolean;
  inferenceMs: number;
  provenance: 'neural_inference';
  packId: string;
  cacheKey: string;
}

export interface EngineStatus {
  loadedPackId: string | null;
  busy: boolean;
  lastLoadMs: number | null;
}

type Pending = {
  resolve: (v: any) => void;
  reject: (e: Error) => void;
  onProgress?: (p: SynthesisProgress) => void;
};

const IDLE_UNLOAD_MS = 4 * 60 * 1000;

function uid(): string {
  return Math.random().toString(36).slice(2) + Date.now().toString(36);
}

export class FerNeuralVoiceEngine {
  private worker: Worker | null = null;
  private pending = new Map<string, Pending>();
  private loadedPackId: string | null = null;
  private loadingPromise: Promise<void> | null = null;
  private idleTimer: ReturnType<typeof setTimeout> | null = null;
  private busyCount = 0;
  private lastLoadMs: number | null = null;
  private listeners = new Set<(s: EngineStatus) => void>();

  // ---------- status ----------
  getStatus(): EngineStatus {
    return { loadedPackId: this.loadedPackId, busy: this.busyCount > 0, lastLoadMs: this.lastLoadMs };
  }

  subscribe(fn: (s: EngineStatus) => void): () => void {
    this.listeners.add(fn);
    return () => this.listeners.delete(fn);
  }

  private emit() {
    const s = this.getStatus();
    this.listeners.forEach((fn) => fn(s));
  }

  isSupported(): boolean {
    return typeof Worker !== 'undefined' && typeof WebAssembly !== 'undefined' && typeof indexedDB !== 'undefined';
  }

  // ---------- packs ----------
  async listInstalledPacks(): Promise<StoredPack[]> {
    try {
      return await voiceStore.listPacks();
    } catch {
      return [];
    }
  }

  async listIdentities(): Promise<ReturnType<typeof resolveIdentityAvailability>> {
    const packs = await this.listInstalledPacks();
    return resolveIdentityAvailability(packs.map((p) => p.id));
  }

  getIdentity(id: string): FerVoiceIdentity | undefined {
    return FER_VOICE_IDENTITIES.find((v) => v.id === id);
  }

  previewPack(bytes: Uint8Array): FerVoicePackManifest {
    return peekFerVoiceManifest(bytes);
  }

  async installPackFromBytes(bytes: Uint8Array): Promise<StoredPack> {
    const parsed = await parseFerVoicePack(bytes, true);
    const files: Record<string, Blob> = {};
    for (const [path, data] of Object.entries(parsed.files)) {
      files[path] = new Blob([data as unknown as BlobPart], {
        type: path.endsWith('.json') ? 'application/json' : 'application/octet-stream',
      });
    }
    const pack: StoredPack = {
      id: parsed.manifest.id,
      manifest: parsed.manifest,
      installedAt: new Date().toISOString(),
      totalBytes: parsed.manifest.files.reduce((n, f) => n + f.size, 0),
      files,
    };
    await requestPersistentStorage();
    await voiceStore.putPack(pack);
    if (this.loadedPackId === pack.id) await this.unload();
    // Keep the inference runtime available offline from now on (best effort).
    void this.warmRuntime().catch(() => undefined);
    return pack;
  }

  async installPackFromFile(file: File): Promise<StoredPack> {
    return this.installPackFromBytes(new Uint8Array(await file.arrayBuffer()));
  }

  /** Installs a pack hosted on the SAME origin as the app (e.g. /voices/x.ferVoice). */
  async installPackFromSameOrigin(path: string, onProgress?: (loaded: number, total: number) => void): Promise<StoredPack> {
    const url = new URL(path, window.location.href);
    if (url.origin !== window.location.origin) {
      throw new Error('Por privacidad, solo se instalan paquetes alojados junto a la propia aplicación o importados como archivo.');
    }
    const res = await fetch(url.href);
    if (!res.ok || !res.body) throw new Error(`No se encontró el paquete (${res.status}).`);
    const total = Number(res.headers.get('content-length') ?? 0);
    const reader = res.body.getReader();
    const chunks: Uint8Array[] = [];
    let loaded = 0;
    for (;;) {
      const { done, value } = await reader.read();
      if (done) break;
      chunks.push(value);
      loaded += value.length;
      onProgress?.(loaded, total);
    }
    const bytes = new Uint8Array(loaded);
    let o = 0;
    for (const c of chunks) {
      bytes.set(c, o);
      o += c.length;
    }
    return this.installPackFromBytes(bytes);
  }

  async uninstallPack(id: string): Promise<void> {
    if (this.loadedPackId === id) await this.unload();
    await voiceStore.deletePack(id);
  }

  storageEstimate() {
    return estimateStorage();
  }

  // ---------- worker ----------
  private ensureWorker(): Worker {
    if (this.worker) return this.worker;
    const w = new Worker(new URL('../workers/neuralVoice.worker.ts', import.meta.url), { type: 'module' });
    w.onmessage = (e: MessageEvent<WorkerResponse>) => this.onWorkerMessage(e.data);
    w.onerror = (e) => {
      const err = new Error(`El motor de voz se detuvo: ${e.message || 'error desconocido'}`);
      this.pending.forEach((p) => p.reject(err));
      this.pending.clear();
      this.worker?.terminate();
      this.worker = null;
      this.loadedPackId = null;
      this.emit();
    };
    this.worker = w;
    return w;
  }

  private onWorkerMessage(msg: WorkerResponse) {
    const p = this.pending.get(msg.requestId);
    if (!p) return;
    switch (msg.type) {
      case 'progress':
        p.onProgress?.({ sentenceIndex: msg.sentenceIndex, sentenceCount: msg.sentenceCount });
        return;
      case 'loaded':
        this.lastLoadMs = msg.loadMs;
        this.pending.delete(msg.requestId);
        p.resolve(msg);
        return;
      case 'result':
      case 'unloaded':
      case 'warmed':
        this.pending.delete(msg.requestId);
        p.resolve(msg);
        return;
      case 'error': {
        this.pending.delete(msg.requestId);
        const err = new Error(msg.message);
        err.name = msg.name;
        p.reject(err);
      }
    }
  }

  private call<T>(msg: WorkerRequest, transfer: Transferable[] = [], onProgress?: Pending['onProgress']): Promise<T> {
    const w = this.ensureWorker();
    return new Promise<T>((resolve, reject) => {
      if ('requestId' in msg) this.pending.set(msg.requestId, { resolve, reject, onProgress });
      w.postMessage(msg, transfer);
    });
  }

  private exclusiveChain: Promise<unknown> = Promise.resolve();

  private exclusive<T>(fn: () => Promise<T>): Promise<T> {
    const run = this.exclusiveChain.catch(() => undefined).then(fn);
    this.exclusiveChain = run.catch(() => undefined);
    return run;
  }

  /**
   * Downloads the ONNX Runtime binary from this app's own origin once, so the service worker
   * keeps it and voices work offline afterwards. Does not load any model into memory.
   */
  async warmRuntime(): Promise<number> {
    if (!this.isSupported()) return 0;
    const msg = await this.call<{ bytes: number }>({ type: 'warmup', requestId: uid() });
    return msg.bytes;
  }

  private touchIdle() {
    if (this.idleTimer) clearTimeout(this.idleTimer);
    this.idleTimer = setTimeout(() => {
      if (this.busyCount === 0) void this.unload();
    }, IDLE_UNLOAD_MS);
  }

  async ensureLoaded(packId: string): Promise<void> {
    if (this.loadedPackId === packId) return;
    if (this.loadingPromise) await this.loadingPromise.catch(() => undefined);
    if (this.loadedPackId === packId) return;
    this.loadingPromise = (async () => {
      const pack = await voiceStore.getPack(packId);
      if (!pack) throw new Error(`La voz «${packId}» no está instalada.`);
      const modelEntry = pack.manifest.files.find((f) => f.role === 'model')!;
      const cfgEntry = pack.manifest.files.find((f) => f.role === 'config')!;
      const model = await pack.files[modelEntry.path].arrayBuffer();
      const config = await pack.files[cfgEntry.path].arrayBuffer();
      // Loading a new model releases the previous one inside the worker (one network in memory).
      await this.call(
        { type: 'load', requestId: uid(), packId, model, config, defaults: pack.manifest.defaults },
        [model, config]
      );
      this.loadedPackId = packId;
      this.emit();
    })();
    try {
      await this.loadingPromise;
    } finally {
      this.loadingPromise = null;
    }
  }

  /** Frees the model memory (terminates the worker). Waits for any job in progress. */
  async unload(): Promise<void> {
    return this.exclusive(async () => {
      if (!this.worker) return;
      try {
        await this.call({ type: 'unload', requestId: uid() });
      } catch {
        /* ignore */
      }
      this.worker?.terminate();
      this.worker = null;
      this.loadedPackId = null;
      this.emit();
    });
  }

  // ---------- synthesis ----------
  cacheKeyFor(packId: string, request: SynthesisRequest): string {
    return hashSynthesisKey({
      engine: FER_NEURAL_VOICE_ENGINE_VERSION,
      packId,
      text: request.text,
      dialect: request.dialect ?? null,
      speed: request.speed ?? 1,
      style: request.style ?? null,
      sentenceSilence: request.sentenceSilence ?? null,
      inference: request.inference ?? null,
      post: request.post ?? null,
      lexicon: request.lexicon ?? null,
    });
  }

  /**
   * Synthesizes NEW text with the installed neural model of `packId`.
   * Results are cached locally so the same line is never synthesized twice.
   */
  async synthesize(
    packId: string,
    request: SynthesisRequest,
    options: { signal?: AbortSignal; onProgress?: (p: SynthesisProgress) => void; useCache?: boolean } = {}
  ): Promise<EngineSynthesisOutput> {
    const key = this.cacheKeyFor(packId, request);
    if (options.useCache !== false) {
      const cached = await voiceStore.getAudio(key).catch(() => undefined);
      if (cached) return this.fromCached(cached, packId);
    }
    if (!request.text.trim()) throw new Error('No hay texto para sintetizar.');
    this.busyCount++;
    this.emit();
    const requestId = uid();
    const onAbort = () => this.worker?.postMessage({ type: 'cancel', targetId: requestId } satisfies WorkerRequest);
    options.signal?.addEventListener('abort', onAbort);
    try {
      // One job at a time: a model switch can never happen in the middle of another request.
      const msg = await this.exclusive(async () => {
        if (options.signal?.aborted) throw new DOMException('Cancelado', 'AbortError');
        await this.ensureLoaded(packId);
        if (options.signal?.aborted) throw new DOMException('Cancelado', 'AbortError');
        return this.call<{ result: SynthesisResult }>(
          { type: 'synthesize', requestId, packId, request },
          [],
          options.onProgress
        );
      });
      const r = msg.result;
      const wavBytes = encodeWavPcm16(r.samples, r.sampleRate);
      const wav = new Blob([wavBytes as unknown as BlobPart], { type: 'audio/wav' });
      const visemes = buildVisemeTrack(r.samples, r.sampleRate, r.sentences);
      const entry: CachedAudio = {
        key,
        voiceId: packId,
        textPreview: request.text.slice(0, 160),
        createdAt: new Date().toISOString(),
        duration: r.duration,
        sampleRate: r.sampleRate,
        wav,
        sentences: r.sentences,
        visemes,
        inference: r.inference,
        post: r.post,
        bytes: wavBytes.length,
      };
      voiceStore
        .putAudio(entry)
        .then(() => this.schedulePrune())
        .catch(() => undefined);
      return {
        wav,
        url: URL.createObjectURL(wav),
        duration: r.duration,
        sampleRate: r.sampleRate,
        sentences: r.sentences,
        visemes,
        inference: r.inference,
        post: r.post,
        fromCache: false,
        inferenceMs: r.inferenceMs,
        provenance: 'neural_inference',
        packId,
        cacheKey: key,
      };
    } finally {
      options.signal?.removeEventListener('abort', onAbort);
      this.busyCount--;
      this.touchIdle();
      this.emit();
    }
  }

  private fromCached(c: CachedAudio, packId: string): EngineSynthesisOutput {
    return {
      wav: c.wav,
      url: URL.createObjectURL(c.wav),
      duration: c.duration,
      sampleRate: c.sampleRate,
      sentences: c.sentences,
      visemes: c.visemes,
      inference: c.inference,
      post: c.post,
      fromCache: true,
      inferenceMs: 0,
      provenance: 'neural_inference',
      packId,
      cacheKey: c.key,
    };
  }

  private pruneTimer: ReturnType<typeof setTimeout> | null = null;

  /** Keeps the audio cache bounded on small devices (oldest clips go first). */
  private schedulePrune(): void {
    if (this.pruneTimer) return;
    this.pruneTimer = setTimeout(() => {
      this.pruneTimer = null;
      void voiceStore.pruneAudio().catch(() => undefined);
    }, 3000);
  }

  async getCachedAudio(key: string): Promise<CachedAudio | undefined> {
    return voiceStore.getAudio(key).catch(() => undefined);
  }

  async listCachedAudio(): Promise<CachedAudio[]> {
    return voiceStore.listAudio().catch(() => []);
  }

  async clearAudioCache(): Promise<void> {
    await voiceStore.clearAudio();
  }
}

export const ferNeuralVoiceEngine = new FerNeuralVoiceEngine();
