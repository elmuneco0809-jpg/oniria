/**
 * Dev tool: packages an open Piper/VITS Spanish model into a verified `.ferVoice` file.
 *   npx tsx tools/build-fervoice-pack.mts <spec.json> <out.ferVoice>
 * spec.json: { model, config, card?, manifest: {...FerVoicePackManifest without files} }
 */
import fs from 'node:fs';
import path from 'node:path';
import { buildFerVoicePack, parseFerVoicePack } from '../src/engineVoice/models/ferVoicePack';

const [specPath, outPath] = process.argv.slice(2);
const spec = JSON.parse(fs.readFileSync(specPath, 'utf8'));
const base = path.dirname(specPath);
const rd = (p: string) => new Uint8Array(fs.readFileSync(path.resolve(base, p)));
const inputs = [
  { path: 'model.onnx', role: 'model' as const, bytes: rd(spec.model) },
  { path: 'config.json', role: 'config' as const, bytes: rd(spec.config) },
];
if (spec.card) inputs.push({ path: 'MODEL_CARD.md', role: 'card' as const, bytes: rd(spec.card) } as any);
const manifest = { ...spec.manifest, provenance: { ...spec.manifest.provenance, packagedAt: new Date().toISOString().slice(0, 10) } };
const bytes = await buildFerVoicePack(manifest, inputs);
await parseFerVoicePack(bytes, true); // round-trip verification
fs.writeFileSync(outPath, bytes);
console.log(`${outPath}  ${(bytes.length / 1e6).toFixed(1)} MB  verified`);
