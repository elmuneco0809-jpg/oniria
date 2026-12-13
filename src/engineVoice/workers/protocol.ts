/** Message protocol between the main thread and the neural voice worker. */
import type { SynthesisRequest, SynthesisResult, VitsInferenceParams } from '../core/types';

export type WorkerRequest =
  | {
      type: 'load';
      requestId: string;
      packId: string;
      model: ArrayBuffer;
      config: ArrayBuffer;
      defaults?: VitsInferenceParams;
    }
  | { type: 'synthesize'; requestId: string; packId: string; request: SynthesisRequest }
  | { type: 'cancel'; targetId: string }
  | { type: 'unload'; requestId: string };

export type WorkerResponse =
  | { type: 'loaded'; requestId: string; packId: string; loadMs: number }
  | { type: 'progress'; requestId: string; sentenceIndex: number; sentenceCount: number }
  | { type: 'result'; requestId: string; result: SynthesisResult }
  | { type: 'unloaded'; requestId: string }
  | { type: 'error'; requestId: string; name: string; message: string };
