/** Dev tool: real neural synthesis in Node with the same code path the browser worker uses. */
import fs from 'node:fs';
import * as ort from 'onnxruntime-web';
import { PiperVitsBackend, parsePiperConfig } from '../src/engineVoice/inference/piperVitsBackend';
import { synthesizeWithBackend } from '../src/engineVoice/core/synthesizer';
import { encodeWavPcm16 } from '../src/engineVoice/audio/wav';
(ort as any).env.wasm.numThreads = 1;
const [modelPath, configPath, outPath, ...words] = process.argv.slice(2);
const text = words.join(' ') || 'Anoche soñé que caminaba por una ciudad llena de lluvia y mi abuela me esperaba en la esquina.';
const cfg = parsePiperConfig(JSON.parse(fs.readFileSync(configPath, 'utf8')));
const t0 = Date.now();
const be = await PiperVitsBackend.create(ort as any, new Uint8Array(fs.readFileSync(modelPath)), cfg);
const loadMs = Date.now() - t0;
const r = await synthesizeWithBackend(be, cfg.defaults, { voiceId: 'smoke', text });
fs.writeFileSync(outPath, encodeWavPcm16(r.samples, r.sampleRate));
console.log(JSON.stringify({ loadMs, inferenceMs: r.inferenceMs, duration: +r.duration.toFixed(2), rtf: +(r.inferenceMs / 1000 / r.duration).toFixed(3), phonemes: r.sentences.map((s) => s.phonemes) }));
await be.dispose();
