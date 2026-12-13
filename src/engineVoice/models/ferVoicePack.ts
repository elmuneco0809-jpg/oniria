/**
 * FER NEURAL VOICE ENGINE — `.ferVoice` portable voice package format (v1).
 *
 * Binary layout (little-endian):
 *   0   8 bytes   ASCII magic "FERVOICE"
 *   8   uint32    format version (1)
 *   12  uint32    manifest byte length (M)
 *   16  M bytes   UTF-8 JSON manifest (FerVoicePackManifest)
 *   ..  payload   files concatenated in `manifest.files` order, each exactly `size` bytes
 *
 * Security: the package is DATA ONLY. Allowed roles are model/config/lexicon/card with fixed
 * extensions (.onnx .json .txt .md). Nothing inside a package is ever executed or evaluated:
 * JSON is parsed with JSON.parse and validated field by field, ONNX bytes are handed to the
 * ONNX Runtime parser, and every file is verified against its SHA-256 before installation.
 */
import type { FerVoiceFileEntry, FerVoiceFileRole, FerVoicePackManifest } from '../core/types';
import type { SpanishDialect } from '../normalization/spanishNormalizer';

export const FER_VOICE_MAGIC = 'FERVOICE';
export const FER_VOICE_FORMAT_VERSION = 1;
export const FER_VOICE_EXTENSION = '.ferVoice';

const MAX_MANIFEST_BYTES = 256 * 1024;
const MAX_MODEL_BYTES = 400 * 1024 * 1024;
const MAX_AUX_BYTES = 8 * 1024 * 1024;

const ROLE_EXTENSIONS: Record<FerVoiceFileRole, RegExp> = {
  model: /\.onnx$/i,
  config: /\.json$/i,
  lexicon: /\.json$/i,
  card: /\.(md|txt)$/i,
};

const ALLOWED_DIALECTS: SpanishDialect[] = ['es_MX', 'es_MX_michoacan', 'es_AR', 'es_CO', 'es_419'];

export interface ParsedFerVoicePack {
  manifest: FerVoicePackManifest;
  files: Record<string, Uint8Array>;
}

export class FerVoicePackError extends Error {
  constructor(message: string) {
    super(message);
    this.name = 'FerVoicePackError';
  }
}

export async function sha256Hex(bytes: Uint8Array): Promise<string> {
  const subtle = globalThis.crypto?.subtle;
  if (!subtle) throw new FerVoicePackError('Este navegador no permite verificar sumas SHA-256 (se requiere HTTPS).');
  const digest = await subtle.digest('SHA-256', bytes as unknown as ArrayBuffer);
  return Array.from(new Uint8Array(digest))
    .map((b) => b.toString(16).padStart(2, '0'))
    .join('');
}

function str(v: unknown, field: string, max = 500): string {
  if (typeof v !== 'string' || !v.trim()) throw new FerVoicePackError(`Campo inválido en el paquete: ${field}`);
  return v.trim().slice(0, max);
}

function num(v: unknown, field: string, min: number, max: number): number {
  const n = Number(v);
  if (!Number.isFinite(n) || n < min || n > max) throw new FerVoicePackError(`Valor fuera de rango: ${field}`);
  return n;
}

/** Strict structural validation of an untrusted manifest. Returns a clean copy. */
export function validateManifest(raw: unknown): FerVoicePackManifest {
  if (!raw || typeof raw !== 'object' || Array.isArray(raw)) throw new FerVoicePackError('Manifiesto ausente.');
  const m = raw as Record<string, any>;
  if (m.format !== 'fer-voice-pack') throw new FerVoicePackError('No es un paquete FER Voice.');
  if (m.formatVersion !== FER_VOICE_FORMAT_VERSION) throw new FerVoicePackError('Versión de formato no compatible.');
  const id = str(m.id, 'id', 80);
  if (!/^[a-z0-9][a-z0-9._-]{2,79}$/.test(id)) throw new FerVoicePackError('Identificador de voz inválido.');
  if (m.architecture !== 'piper-vits') throw new FerVoicePackError('Arquitectura neuronal no compatible.');
  if (m.phonemizer !== 'fer-es-g2p-1') throw new FerVoicePackError('Fonemizador no compatible.');
  if (m.language !== 'es') throw new FerVoicePackError('Solo se admiten voces en español.');
  if (!ALLOWED_DIALECTS.includes(m.dialect)) throw new FerVoicePackError('Variante de español no reconocida.');
  if (!['masculine', 'feminine', 'neutral'].includes(m.gender)) throw new FerVoicePackError('Género vocal inválido.');
  if (!['x_low', 'low', 'medium', 'high'].includes(m.quality)) throw new FerVoicePackError('Calidad inválida.');
  if (!Array.isArray(m.files) || m.files.length < 2 || m.files.length > 8) {
    throw new FerVoicePackError('Lista de archivos inválida.');
  }
  const seen = new Set<string>();
  const files: FerVoiceFileEntry[] = m.files.map((f: any, i: number) => {
    const path = str(f?.path, `files[${i}].path`, 120);
    if (!/^[A-Za-z0-9._-]+$/.test(path)) throw new FerVoicePackError(`Ruta no permitida: ${path}`);
    if (seen.has(path)) throw new FerVoicePackError(`Archivo duplicado: ${path}`);
    seen.add(path);
    const role = f?.role as FerVoiceFileRole;
    if (!(role in ROLE_EXTENSIONS)) throw new FerVoicePackError(`Tipo de archivo no permitido: ${path}`);
    if (!ROLE_EXTENSIONS[role].test(path)) throw new FerVoicePackError(`Extensión no permitida: ${path}`);
    const size = num(f?.size, `files[${i}].size`, 1, role === 'model' ? MAX_MODEL_BYTES : MAX_AUX_BYTES);
    const sha256 = str(f?.sha256, `files[${i}].sha256`, 64).toLowerCase();
    if (!/^[0-9a-f]{64}$/.test(sha256)) throw new FerVoicePackError(`Suma SHA-256 inválida: ${path}`);
    return { path, role, size, sha256 };
  });
  if (files.filter((f) => f.role === 'model').length !== 1) throw new FerVoicePackError('Debe incluir exactamente un modelo.');
  if (files.filter((f) => f.role === 'config').length !== 1) throw new FerVoicePackError('Debe incluir una configuración.');

  const controls = Array.isArray(m.supportedControls)
    ? m.supportedControls.filter((c: unknown) =>
        ['speed', 'expressiveness', 'rhythmVariation', 'sentenceSilence'].includes(c as string)
      )
    : [];
  const lic = m.license ?? {};
  const prov = m.provenance ?? {};
  return {
    format: 'fer-voice-pack',
    formatVersion: 1,
    id,
    version: str(m.version, 'version', 20),
    name: str(m.name, 'name', 80),
    description: str(m.description, 'description', 600),
    language: 'es',
    dialect: m.dialect,
    accentLabel: str(m.accentLabel, 'accentLabel', 80),
    gender: m.gender,
    architecture: 'piper-vits',
    phonemizer: 'fer-es-g2p-1',
    sampleRate: num(m.sampleRate, 'sampleRate', 8000, 48000),
    quality: m.quality,
    defaults: {
      lengthScale: num(m.defaults?.lengthScale, 'defaults.lengthScale', 0.3, 3),
      noiseScale: num(m.defaults?.noiseScale, 'defaults.noiseScale', 0, 2),
      noiseW: num(m.defaults?.noiseW, 'defaults.noiseW', 0, 2),
    },
    supportedControls: controls,
    license: {
      model: str(lic.model, 'license.model', 60),
      dataset: str(lic.dataset, 'license.dataset', 120),
      attribution: str(lic.attribution, 'license.attribution', 600),
      urls: Array.isArray(lic.urls) ? lic.urls.filter((u: unknown) => typeof u === 'string').slice(0, 6) : [],
      notes: typeof lic.notes === 'string' ? lic.notes.slice(0, 800) : undefined,
    },
    provenance: {
      sourceModel: str(prov.sourceModel, 'provenance.sourceModel', 120),
      trainedBy: str(prov.trainedBy, 'provenance.trainedBy', 200),
      finetunedFrom: typeof prov.finetunedFrom === 'string' ? prov.finetunedFrom.slice(0, 200) : undefined,
      obtainedFrom: str(prov.obtainedFrom, 'provenance.obtainedFrom', 300),
      packagedBy: str(prov.packagedBy, 'provenance.packagedBy', 120),
      packagedAt: str(prov.packagedAt, 'provenance.packagedAt', 40),
    },
    files,
  };
}

/** Parses and fully verifies a `.ferVoice` file. Throws FerVoicePackError on any problem. */
export async function parseFerVoicePack(bytes: Uint8Array, verifyChecksums = true): Promise<ParsedFerVoicePack> {
  if (bytes.length < 16) throw new FerVoicePackError('Archivo demasiado pequeño.');
  const magic = String.fromCharCode(...bytes.subarray(0, 8));
  if (magic !== FER_VOICE_MAGIC) throw new FerVoicePackError('El archivo no es un paquete .ferVoice.');
  const view = new DataView(bytes.buffer, bytes.byteOffset, bytes.byteLength);
  const version = view.getUint32(8, true);
  if (version !== FER_VOICE_FORMAT_VERSION) throw new FerVoicePackError('Versión de paquete no compatible.');
  const manifestLen = view.getUint32(12, true);
  if (manifestLen < 2 || manifestLen > MAX_MANIFEST_BYTES || 16 + manifestLen > bytes.length) {
    throw new FerVoicePackError('Manifiesto dañado.');
  }
  let rawManifest: unknown;
  try {
    rawManifest = JSON.parse(new TextDecoder('utf-8', { fatal: true }).decode(bytes.subarray(16, 16 + manifestLen)));
  } catch {
    throw new FerVoicePackError('El manifiesto no es JSON válido.');
  }
  const manifest = validateManifest(rawManifest);
  let offset = 16 + manifestLen;
  const total = manifest.files.reduce((n, f) => n + f.size, 0);
  if (offset + total !== bytes.length) throw new FerVoicePackError('El tamaño del paquete no coincide con el manifiesto.');
  const files: Record<string, Uint8Array> = {};
  for (const f of manifest.files) {
    const slice = bytes.subarray(offset, offset + f.size);
    offset += f.size;
    if (verifyChecksums) {
      const hash = await sha256Hex(slice);
      if (hash !== f.sha256) throw new FerVoicePackError(`Suma de verificación incorrecta en ${f.path}. El paquete está dañado o fue modificado.`);
    }
    files[f.path] = slice;
  }
  // Config must be valid JSON with a phoneme map; validated again by the backend.
  const cfgEntry = manifest.files.find((f) => f.role === 'config')!;
  try {
    const cfg = JSON.parse(new TextDecoder().decode(files[cfgEntry.path]));
    if (!cfg || typeof cfg !== 'object' || !(cfg.phoneme_id_map || cfg.phonemeIdMap)) throw new Error();
  } catch {
    throw new FerVoicePackError('La configuración del modelo es inválida.');
  }
  return { manifest, files };
}

/** Builds a `.ferVoice` file (used by tools/build-fervoice-pack.mts and by FER Voice Studio export). */
export async function buildFerVoicePack(
  manifestBase: Omit<FerVoicePackManifest, 'files' | 'format' | 'formatVersion'>,
  inputs: Array<{ path: string; role: FerVoiceFileRole; bytes: Uint8Array }>
): Promise<Uint8Array> {
  const files: FerVoiceFileEntry[] = [];
  for (const f of inputs) files.push({ path: f.path, role: f.role, size: f.bytes.length, sha256: await sha256Hex(f.bytes) });
  const manifest: FerVoicePackManifest = { format: 'fer-voice-pack', formatVersion: 1, ...manifestBase, files };
  validateManifest(manifest);
  const manifestBytes = new TextEncoder().encode(JSON.stringify(manifest, null, 2));
  const total = 16 + manifestBytes.length + inputs.reduce((n, f) => n + f.bytes.length, 0);
  const out = new Uint8Array(total);
  out.set(new TextEncoder().encode(FER_VOICE_MAGIC), 0);
  const view = new DataView(out.buffer);
  view.setUint32(8, FER_VOICE_FORMAT_VERSION, true);
  view.setUint32(12, manifestBytes.length, true);
  out.set(manifestBytes, 16);
  let offset = 16 + manifestBytes.length;
  for (const f of inputs) {
    out.set(f.bytes, offset);
    offset += f.bytes.length;
  }
  return out;
}

/** Reads only the manifest (fast, no checksum) — used to preview a package before installing. */
export function peekFerVoiceManifest(bytes: Uint8Array): FerVoicePackManifest {
  if (String.fromCharCode(...bytes.subarray(0, 8)) !== FER_VOICE_MAGIC) {
    throw new FerVoicePackError('El archivo no es un paquete .ferVoice.');
  }
  const view = new DataView(bytes.buffer, bytes.byteOffset, bytes.byteLength);
  const len = view.getUint32(12, true);
  if (len > MAX_MANIFEST_BYTES || 16 + len > bytes.length) throw new FerVoicePackError('Manifiesto dañado.');
  return validateManifest(JSON.parse(new TextDecoder().decode(bytes.subarray(16, 16 + len))));
}
