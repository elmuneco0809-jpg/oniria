/// <reference lib="webworker" />
/**
 * FER NEURAL VOICE ENGINE — inference worker.
 *
 * Runs ONNX Runtime (WebAssembly, single thread for Safari/iPhone) off the main thread so the
 * UI, 2D and 3D engines stay fluid. Only ONE model is kept in memory at a time.
 * The ONNX Runtime .wasm binary is served from the app's own origin (no CDN, works offline).
 */
import * as ort from 'onnxruntime-web/wasm';
// Served from the app's own origin (package.json "exports" does not expose the .wasm file).
import ortWasmUrl from '../../../node_modules/onnxruntime-web/dist/ort-wasm-simd-threaded.wasm?url';
import { PiperVitsBackend, parsePiperConfig } from '../inference/piperVitsBackend';
import { synthesizeWithBackend } from '../core/synthesizer';
import type { SynthesisRequest, VitsInferenceParams } from '../core/types';
import type { WorkerRequest, WorkerResponse } from './protocol';

ort.env.wasm.numThreads = 1;
ort.env.wasm.proxy = false;
ort.env.wasm.wasmPaths = { wasm: ortWasmUrl };

let backend: PiperVitsBackend | null = null;
let loadedPackId: string | null = null;
let defaults: VitsInferenceParams | null = null;
const cancelled = new Set<string>();

const post = (msg: WorkerResponse, transfer: Transferable[] = []) =>
  (self as unknown as DedicatedWorkerGlobalScope).postMessage(msg, transfer);

async function handle(msg: WorkerRequest) {
  switch (msg.type) {
    case 'load': {
      if (loadedPackId === msg.packId && backend) {
        post({ type: 'loaded', requestId: msg.requestId, packId: msg.packId, loadMs: 0 });
        return;
      }
      if (backend) await backend.dispose();
      backend = null;
      loadedPackId = null;
      const t0 = performance.now();
      const config = parsePiperConfig(JSON.parse(new TextDecoder().decode(new Uint8Array(msg.config))));
      backend = await PiperVitsBackend.create(ort as never, new Uint8Array(msg.model), config);
      loadedPackId = msg.packId;
      defaults = msg.defaults ?? config.defaults;
      post({ type: 'loaded', requestId: msg.requestId, packId: msg.packId, loadMs: Math.round(performance.now() - t0) });
      return;
    }
    case 'synthesize': {
      if (!backend || loadedPackId !== msg.packId || !defaults) {
        throw new Error('El modelo de voz no está cargado.');
      }
      const controller = new AbortController();
      const timer = setInterval(() => {
        if (cancelled.has(msg.requestId)) controller.abort();
      }, 30);
      try {
        const result = await synthesizeWithBackend(backend, defaults, msg.request as SynthesisRequest, {
          signal: controller.signal,
          onProgress: (p) => post({ type: 'progress', requestId: msg.requestId, ...p }),
        });
        const samples = result.samples;
        post({ type: 'result', requestId: msg.requestId, result: { ...result, samples } }, [samples.buffer]);
      } finally {
        clearInterval(timer);
        cancelled.delete(msg.requestId);
      }
      return;
    }
    case 'cancel':
      cancelled.add(msg.targetId);
      return;
    case 'warmup': {
      const res = await fetch(ortWasmUrl);
      const buf = await res.arrayBuffer();
      post({ type: 'warmed', requestId: msg.requestId, bytes: buf.byteLength });
      return;
    }
    case 'unload': {
      if (backend) await backend.dispose();
      backend = null;
      loadedPackId = null;
      defaults = null;
      post({ type: 'unloaded', requestId: msg.requestId });
      return;
    }
  }
}

// Jobs run strictly one after another (a load can never replace the model during an inference).
// Cancellation messages bypass the queue so they take effect between sentences.
let queue: Promise<void> = Promise.resolve();

self.onmessage = (event: MessageEvent<WorkerRequest>) => {
  const msg = event.data;
  if (msg.type === 'cancel') {
    cancelled.add(msg.targetId);
    return;
  }
  queue = queue.then(() =>
    handle(msg).catch((err: unknown) => {
      const name = err instanceof Error ? err.name : 'Error';
      post({
        type: 'error',
        requestId: 'requestId' in msg ? msg.requestId : '',
        name,
        message: err instanceof Error ? err.message : String(err),
      });
    })
  );
};
