import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { integerToSpanish, decimalToSpanish, ordinalToSpanish } from './normalization/spanishNumbers.ts';
import { normalizeSpanishText, splitIntoSentences } from './normalization/spanishNormalizer.ts';
import { phonemizeSpanishSentence } from './phonetics/spanishG2P.ts';
import { phonemesToIds } from './phonetics/phonemeIds.ts';
import { decodeWavPcm16, encodeWavPcm16 } from './audio/wav.ts';
import { resampleForPitch } from './audio/postEffects.ts';
import { PERFORMANCE_PRESETS, resolvePerformance } from './prosody/performance.ts';
import { buildFerVoicePack, parseFerVoicePack, FerVoicePackError } from './models/ferVoicePack.ts';
import { buildVisemeTrack, phonemesToVisemes, visemeAt } from './synchronization/visemeSync.ts';
import { resolveIdentityAvailability } from './voices/identityCatalog.ts';
import { synthesizeWithBackend, SynthesisCancelledError } from './core/synthesizer.ts';
import type { NeuralBackend } from './core/types.ts';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '../..');

describe('FER Neural Voice — números en español', () => {
  it('convierte enteros con concordancia', () => {
    assert.equal(integerToSpanish(0), 'cero');
    assert.equal(integerToSpanish(21), 'veintiuno');
    assert.equal(integerToSpanish(21, 'apocopated'), 'veintiún');
    assert.equal(integerToSpanish(100), 'cien');
    assert.equal(integerToSpanish(115), 'ciento quince');
    assert.equal(integerToSpanish(1998), 'mil novecientos noventa y ocho');
    assert.equal(integerToSpanish(2026), 'dos mil veintiséis');
    assert.equal(integerToSpanish(1_000_000), 'un millón');
    assert.equal(integerToSpanish(2_500_000), 'dos millones quinientos mil');
    assert.equal(integerToSpanish(200, 'feminine'), 'doscientas');
  });
  it('decimales y ordinales', () => {
    assert.equal(decimalToSpanish('3.14'), 'tres punto catorce');
    assert.equal(decimalToSpanish('0,05'), 'cero coma cero cinco');
    assert.equal(ordinalToSpanish(1), 'primero');
    assert.equal(ordinalToSpanish(3, false, true), 'tercer');
    assert.equal(ordinalToSpanish(2, true), 'segunda');
  });
});

describe('FER Neural Voice — normalización', () => {
  it('fechas, horas, dinero y porcentajes', () => {
    assert.equal(normalizeSpanishText('El 12/12/2026'), 'El doce de diciembre de dos mil veintiséis');
    assert.equal(normalizeSpanishText('A las 3:45 pm'), 'A las tres cuarenta y cinco de la tarde');
    assert.equal(normalizeSpanishText('Me levanté a las 7:30 am'), 'Me levanté a las siete y media de la mañana');
    assert.equal(normalizeSpanishText('Costó $1,250.50'), 'Costó mil doscientos cincuenta pesos con cincuenta centavos');
    assert.equal(normalizeSpanishText('Un 50% de batería'), 'Un cincuenta por ciento de batería');
    assert.equal(normalizeSpanishText('Caminé 3 km'), 'Caminé tres kilómetros');
  });
  it('no confunde "5 o 6" con un ordinal', () => {
    assert.equal(normalizeSpanishText('Había 5 o 6 perros'), 'Había cinco o seis perros');
  });
  it('lee separadores de miles según la variante', () => {
    assert.equal(normalizeSpanishText('1.500 personas', { dialect: 'es_AR' }), 'mil quinientos personas');
    assert.equal(normalizeSpanishText('1,500 personas', { dialect: 'es_MX' }), 'mil quinientos personas');
  });
  it('abreviaturas y regionalismos', () => {
    assert.match(normalizeSpanishText('El Dr. López vive en la CDMX'), /doctor López vive en la Ciudad de méjico/);
    assert.match(normalizeSpanishText('Fuimos a Pátzcuaro'), /pátscuaro/);
  });
  it('NO censura groserías ni expresiones mexicanas', () => {
    const t = 'No manches güey, qué pinche sueño tan chingón, neta.';
    assert.equal(normalizeSpanishText(t), t);
  });
  it('quita emojis y doma risas largas', () => {
    assert.equal(normalizeSpanishText('JAJAJAJAJAJA 😂 qué risa'), 'jajaja qué risa');
  });
  it('aplica pronunciaciones personalizadas', () => {
    const out = normalizeSpanishText('Soñé con Firulais', { lexicon: [{ word: 'Firulais', respelling: 'firuláis' }] });
    assert.equal(out, 'Soñé con firuláis');
  });
  it('divide oraciones e identifica preguntas y exclamaciones', () => {
    const s = splitIntoSentences('Hola. ¿Cómo estás? ¡Qué bien!');
    assert.deepEqual(s.map((x) => x.kind), ['statement', 'question', 'exclamation']);
  });
});

describe('FER Neural Voice — fonemizador español', () => {
  it('produce IPA estilo eSpeak es-419', () => {
    assert.equal(phonemizeSpanishSentence('Hola, ¿cómo estás?'), 'ˈola, kˈomo estˈas?');
    assert.equal(phonemizeSpanishSentence('la calle llena de lluvia'), 'la kˈajje ʝˈena ðe ʝˈuβja');
    assert.equal(phonemizeSpanishSentence('un vaso'), 'ˈum bˈaso');
    assert.equal(phonemizeSpanishSentence('tengo un gato'), 'tˈɛŋɡo ˈuŋ ɡˈato');
    assert.equal(phonemizeSpanishSentence('rápidamente'), 'rˈapiðamˈente');
    assert.equal(phonemizeSpanishSentence('Michoacán'), 'mˌitʃoakˈan');
    assert.equal(phonemizeSpanishSentence('hoy muy bien'), 'ˈoɪ mˈuj βjˈen');
  });
  it('coincide ≥98 % por palabra con el corpus de referencia', () => {
    const corpusPath = path.join(ROOT, 'tools/g2p-reference-corpus.json');
    const rows: Array<{ text: string; ipa: string }> = JSON.parse(fs.readFileSync(corpusPath, 'utf8'));
    const strip = (s: string) => s.replace(/[,.;:!?]/g, ' ').split(/\s+/).filter(Boolean);
    let total = 0;
    let ok = 0;
    for (const r of rows) {
      const norm = normalizeSpanishText(r.text);
      if (norm.toLowerCase() !== r.text.toLowerCase().replace(/\s+/g, ' ').trim()) continue;
      const mine = strip(phonemizeSpanishSentence(norm));
      const ref = strip(r.ipa);
      if (mine.length !== ref.length) continue;
      ref.forEach((w, i) => {
        total++;
        if (w === mine[i]) ok++;
      });
    }
    assert.ok(total > 2000, `corpus demasiado pequeño (${total})`);
    assert.ok(ok / total >= 0.98, `precisión ${(100 * ok / total).toFixed(2)}%`);
  });
  it('mapea fonemas a ids Piper (BOS, PAD intercalado, EOS)', () => {
    const map: Record<string, number[]> = { _: [0], '^': [1], $: [2], a: [14], ˈ: [120], ' ': [3] };
    const r = phonemesToIds('ˈa a', map);
    assert.deepEqual(r.ids, [1, 0, 120, 0, 14, 0, 3, 0, 14, 0, 2]);
    assert.deepEqual(phonemesToIds('aZ', map).unknown, ['Z']);
  });
});

describe('FER Neural Voice — audio, prosodia y sincronía', () => {
  it('WAV PCM16 ida y vuelta', () => {
    const s = new Float32Array(2205).map((_, i) => Math.sin(i / 10) * 0.5);
    const { samples, sampleRate } = decodeWavPcm16(encodeWavPcm16(s, 22050));
    assert.equal(sampleRate, 22050);
    assert.equal(samples.length, s.length);
    assert.ok(Math.abs(samples[100] - s[100]) < 1e-3);
  });
  it('el cambio de tono es un efecto posterior que compensa duración', () => {
    const r = resolvePerformance({ lengthScale: 1, noiseScale: 0.667, noiseW: 0.8 }, { post: { pitchSemitones: 6 } });
    assert.ok(Math.abs(r.inference.lengthScale - Math.SQRT2) < 1e-6);
    assert.equal(resampleForPitch(new Float32Array(1000), 2).length, 500);
  });
  it('cada estilo declara honestamente su nivel de soporte', () => {
    assert.equal(PERFORMANCE_PRESETS.length, 10);
    for (const p of PERFORMANCE_PRESETS) assert.ok(p.limitation.length > 10, p.id);
    assert.ok(PERFORMANCE_PRESETS.filter((p) => p.support === 'aproximacion_limitada').length >= 6);
  });
  it('visemas: boca cerrada en silencio, abierta al hablar', () => {
    const sr = 1000;
    const samples = new Float32Array(1000);
    for (let i = 300; i < 700; i++) samples[i] = Math.sin(i) * 0.6;
    const marks = buildVisemeTrack(samples, sr, [{ text: 'ma', phonemes: 'mˈa', start: 0, end: 1 }]);
    assert.equal(visemeAt(marks, 0.1)?.viseme, 'rest');
    assert.notEqual(visemeAt(marks, 0.5)?.viseme, 'rest');
    assert.deepEqual(phonemesToVisemes('mˈa'), ['MBP', 'A']);
  });
});

describe('FER Neural Voice — paquetes .ferVoice', () => {
  const manifest = {
    id: 'fer.test.voice',
    version: '1.0.0',
    name: 'Prueba',
    description: 'Paquete de prueba',
    language: 'es' as const,
    dialect: 'es_MX' as const,
    accentLabel: 'Español mexicano',
    gender: 'neutral' as const,
    architecture: 'piper-vits' as const,
    phonemizer: 'fer-es-g2p-1' as const,
    sampleRate: 22050,
    quality: 'low' as const,
    defaults: { lengthScale: 1, noiseScale: 0.667, noiseW: 0.8 },
    supportedControls: ['speed' as const],
    license: { model: 'MIT', dataset: 'CC0', attribution: 'Prueba', urls: [] },
    provenance: {
      sourceModel: 'test',
      trainedBy: 'test',
      obtainedFrom: 'test',
      packagedBy: 'FER',
      packagedAt: '2026-12-13',
    },
  };
  const cfg = new TextEncoder().encode(JSON.stringify({ audio: { sample_rate: 22050 }, phoneme_id_map: { a: [1] } }));
  const model = new Uint8Array([8, 1, 2, 3, 4, 5]);

  it('construye y verifica un paquete', async () => {
    const bytes = await buildFerVoicePack(manifest, [
      { path: 'model.onnx', role: 'model', bytes: model },
      { path: 'config.json', role: 'config', bytes: cfg },
    ]);
    const parsed = await parseFerVoicePack(bytes);
    assert.equal(parsed.manifest.id, 'fer.test.voice');
    assert.deepEqual([...parsed.files['model.onnx']], [...model]);
  });
  it('rechaza paquetes alterados (suma SHA-256)', async () => {
    const bytes = await buildFerVoicePack(manifest, [
      { path: 'model.onnx', role: 'model', bytes: model },
      { path: 'config.json', role: 'config', bytes: cfg },
    ]);
    bytes[bytes.length - cfg.length - 2] ^= 0xff; // corrupt the model payload
    await assert.rejects(parseFerVoicePack(bytes), FerVoicePackError);
  });
  it('rechaza archivos ejecutables o rutas peligrosas', async () => {
    await assert.rejects(
      buildFerVoicePack(manifest, [
        { path: 'model.onnx', role: 'model', bytes: model },
        { path: 'config.json', role: 'config', bytes: cfg },
        { path: 'hack.js', role: 'card', bytes: new Uint8Array([1]) },
      ]),
      FerVoicePackError
    );
    await assert.rejects(
      buildFerVoicePack(manifest, [
        { path: '../model.onnx', role: 'model', bytes: model },
        { path: 'config.json', role: 'config', bytes: cfg },
      ]),
      FerVoicePackError
    );
  });
  it('identidades sin modelo nunca aparecen como disponibles', () => {
    const none = resolveIdentityAvailability([]);
    assert.equal(none.filter((v) => v.available).length, 0);
    const some = resolveIdentityAvailability(['fer.es-mx.ald.medium']);
    assert.deepEqual(some.filter((v) => v.available).map((v) => v.identity.id), ['mateo']);
    assert.ok(some.find((v) => v.identity.id === 'efrain')?.reason.length);
  });
});

describe('FER Neural Voice — tubería de síntesis', () => {
  const fakeBackend = (calls: string[]): NeuralBackend => ({
    architecture: 'piper-vits',
    sampleRate: 1000,
    async synthesizePhonemes(ph) {
      calls.push(ph);
      return new Float32Array(500).fill(0.3);
    },
    async dispose() {},
  });
  it('sintetiza por oración con pausas y marcas de tiempo', async () => {
    const calls: string[] = [];
    const r = await synthesizeWithBackend(fakeBackend(calls), { lengthScale: 1, noiseScale: 0.6, noiseW: 0.8 }, {
      voiceId: 'x',
      text: 'Hola. ¿Cómo estás?',
    });
    assert.equal(calls.length, 2);
    assert.equal(r.sentences.length, 2);
    assert.ok(r.sentences[1].start > r.sentences[0].end);
    assert.equal(r.provenance, 'neural_inference');
  });
  it('se puede cancelar entre oraciones', async () => {
    const ctrl = new AbortController();
    const calls: string[] = [];
    const be = fakeBackend(calls);
    const original = be.synthesizePhonemes.bind(be);
    be.synthesizePhonemes = async (ph, p) => {
      ctrl.abort();
      return original(ph, p);
    };
    await assert.rejects(
      synthesizeWithBackend(be, { lengthScale: 1, noiseScale: 0.6, noiseW: 0.8 }, { voiceId: 'x', text: 'Uno. Dos. Tres.' }, { signal: ctrl.signal }),
      SynthesisCancelledError
    );
    assert.equal(calls.length, 1);
  });
});

// Real neural inference on NEW text (runs only when the MATEO pack is present locally).
const PACK = path.join(ROOT, 'voice-packs/fer.es-mx.ald.medium.ferVoice');
describe('FER Neural Voice — inferencia neuronal real', { skip: !fs.existsSync(PACK) && 'paquete MATEO no presente' }, () => {
  it('genera audio nuevo con el modelo instalado', async () => {
    const ort = await import('onnxruntime-web');
    (ort as any).env.wasm.numThreads = 1;
    const { PiperVitsBackend, parsePiperConfig } = await import('./inference/piperVitsBackend.ts');
    const parsed = await parseFerVoicePack(new Uint8Array(fs.readFileSync(PACK)));
    const cfg = parsePiperConfig(JSON.parse(new TextDecoder().decode(parsed.files['config.json'])));
    const be = await PiperVitsBackend.create(ort as any, parsed.files['model.onnx'], cfg);
    const text = `Prueba número ${Date.now() % 1000}: soñé que volaba sobre Morelia.`;
    const r = await synthesizeWithBackend(be, cfg.defaults, { voiceId: 'mateo', text });
    await be.dispose();
    assert.ok(r.duration > 1.5 && r.duration < 10, `duración ${r.duration}`);
    let energy = 0;
    for (const s of r.samples) energy += s * s;
    assert.ok(Math.sqrt(energy / r.samples.length) > 0.02, 'el audio no debe ser silencio');
    assert.equal(r.provenance, 'neural_inference');
  });
});

describe('FER audio cache bounds', () => {
  it('evicts the oldest clips first until the cache fits', async () => {
    const { selectAudioEvictions } = await import('./cache/voiceStore.ts');
    const mb = 1024 * 1024;
    const entries = [
      { key: 'c', createdAt: '2026-12-03T00:00:00Z', bytes: 50 * mb },
      { key: 'a', createdAt: '2026-12-01T00:00:00Z', bytes: 50 * mb },
      { key: 'b', createdAt: '2026-12-02T00:00:00Z', bytes: 50 * mb },
    ];
    assert.deepEqual(selectAudioEvictions(entries, 200 * mb), []);
    assert.deepEqual(selectAudioEvictions(entries, 120 * mb), ['a']);
    assert.deepEqual(selectAudioEvictions(entries, 60 * mb), ['a', 'b']);
  });
});
