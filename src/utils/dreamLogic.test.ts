import test from 'node:test';
import assert from 'node:assert/strict';
import type { DreamRecord, MemoryItem } from '../types/oniria';
import {
  buildBackupPayload,
  buildDreamAtlasGraph,
  computeArchiveStatistics,
  createAlternativeFromDream,
  parseImportedDreamText,
  safeUpdateDream,
  validateBackupPayload,
} from './dreamLogic';

function makeDream(overrides: Partial<DreamRecord> = {}): DreamRecord {
  const now = '2026-12-11T08:00:00.000Z';
  return {
    id: 'drm_1',
    title: 'La biblioteca inundada',
    date: '2026-12-11',
    classification: 'lucido',
    originalNarrative: 'Caminaba entre estanterías de piedra cubiertas de agua cristalina.',
    correctedNarrative: '',
    fragments: ['Un reloj sin manecillas'],
    memoryIds: ['mem_1', 'mem_2'],
    events: ['Abrir la puerta de bronce'],
    emotions: ['Asombro'],
    emotionalIntensity: 8,
    clarityLevel: 9,
    fearLevel: 2,
    referenceImages: [],
    provenance: 'confirmed_memory',
    disturbingFlag: false,
    createdAt: now,
    updatedAt: now,
    ...overrides,
  };
}

function makeMemory(overrides: Partial<MemoryItem> = {}): MemoryItem {
  const now = '2026-12-11T08:00:00.000Z';
  return {
    id: 'mem_1',
    name: 'Elena',
    category: 'personas',
    description: 'Amiga recurrente',
    visualContinuityNotes: 'Abrigo azul medianoche',
    referenceImages: [],
    provenance: 'confirmed_memory',
    createdAt: now,
    updatedAt: now,
    ...overrides,
  };
}

test('safeUpdateDream never overwrites originalNarrative unless explicitly unlocked', () => {
  const original = makeDream();
  const updated = safeUpdateDream(original, {
    originalNarrative: 'TEXTO SOBRESCRITO ACCIDENTALMENTE',
    correctedNarrative: 'Caminaba entre estanterías de piedra cubiertas por agua cristalina.',
  });

  assert.equal(updated.originalNarrative, original.originalNarrative);
  assert.equal(
    updated.correctedNarrative,
    'Caminaba entre estanterías de piedra cubiertas por agua cristalina.'
  );
  assert.equal(updated.provenance, 'confirmed_memory');

  const manuallyUnlocked = safeUpdateDream(
    original,
    { originalNarrative: 'Corrección manual explícita.' },
    true
  );
  assert.equal(manuallyUnlocked.originalNarrative, 'Corrección manual explícita.');
});

test('createAlternativeFromDream permanently tags content as fictional without mutating source', () => {
  const source = makeDream({ classification: 'pesadilla', fearLevel: 9 });
  const alt = createAlternativeFromDream(source, {
    lightingMood: 'Alba esmeralda serena',
  });

  assert.equal(alt.provenance, 'fictional');
  assert.equal(alt.sourceDreamId, source.id);
  assert.equal(source.classification, 'pesadilla');
  assert.equal(source.provenance, 'confirmed_memory');
});

test('computeArchiveStatistics calculates averages, classifications, and recurring memories accurately', () => {
  const m1 = makeMemory({ id: 'mem_1', name: 'Elena' });
  const m2 = makeMemory({ id: 'mem_2', name: 'Casa del Lago', category: 'casas' });
  const d1 = makeDream({ id: 'd1', clarityLevel: 8, emotionalIntensity: 6, fearLevel: 2, memoryIds: ['mem_1', 'mem_2'] });
  const d2 = makeDream({
    id: 'd2',
    classification: 'normal',
    clarityLevel: 6,
    emotionalIntensity: 4,
    fearLevel: 4,
    memoryIds: ['mem_1'],
  });

  const stats = computeArchiveStatistics([d1, d2], [m1, m2]);
  assert.equal(stats.totalDreams, 2);
  assert.equal(stats.avgClarity, 7);
  assert.equal(stats.avgEmotionalIntensity, 5);
  assert.equal(stats.avgFear, 3);
  assert.equal(stats.topRecurringMemories[0].memory.name, 'Elena');
  assert.equal(stats.topRecurringMemories[0].appearances, 2);
});

test('buildDreamAtlasGraph connects dreams, recurring memories, and events dynamically', () => {
  const m1 = makeMemory({ id: 'mem_1', name: 'Elena' });
  const d1 = makeDream({ id: 'd1', memoryIds: ['mem_1'] });
  const d2 = makeDream({ id: 'd2', title: 'Segundo encuentro', memoryIds: ['mem_1'], events: [] });

  const graph = buildDreamAtlasGraph([d1, d2], [m1], 'all');
  const elenaNode = graph.nodes.find((n) => n.id === 'memory:mem_1');
  assert.ok(elenaNode);
  assert.equal(elenaNode.isRecurring, true);
  assert.equal(graph.edges.filter((e) => e.target === 'memory:mem_1').length, 2);
});

test('backup payload validation accepts v0.3, v0.2 and legacy v0.1 ONIRIA exports and rejects malformed data', () => {
  const payload = buildBackupPayload({
    dreams: [makeDream()],
    memories: [makeMemory()],
    productions: [],
    narrations: [],
    reconstructions: [],
    scenes3d: [],
    settings: {
      id: 'user_preferences',
      aiConsentGranted: false,
      hideDisturbingContent: false,
      reducedIntensity: false,
      nightModeDim: false,
      graphicsQuality: 'medium',
      reducedEffects: false,
      experienceModePreference: 'auto',
      compressPhotos: true,
      cameraSensitivity: 1,
    },
  });

  const ok = validateBackupPayload(payload);
  assert.equal(ok.valid, true);
  assert.equal(ok.payload?.schemaVersion, '0.5.3');
  assert.equal(ok.payload?.dreams.length, 1);

  const legacyV01 = validateBackupPayload({
    schemaVersion: '0.1',
    app: 'ONIRIA',
    exportedAt: '2026-12-11T08:00:00.000Z',
    dreams: [makeDream()],
    memories: [makeMemory()],
    settings: {
      id: 'user_preferences',
      aiConsentGranted: true,
      hideDisturbingContent: false,
      reducedIntensity: false,
      nightModeDim: false,
    },
  });
  assert.equal(legacyV01.valid, true);
  assert.equal(legacyV01.payload?.settings.graphicsQuality, 'medium');
  assert.equal(legacyV01.payload?.settings.aiConsentGranted, true);

  const bad = validateBackupPayload({ app: 'OTHER', dreams: 'nope' });
  assert.equal(bad.valid, false);
});

test('parseImportedDreamText handles markdown headings and JSON dream files', () => {
  const md = parseImportedDreamText('noche.md', '# Puerta sobre el mar\nEl agua estaba inmóvil.');
  assert.equal(md.title, 'Puerta sobre el mar');
  assert.ok(md.originalNarrative.includes('inmóvil'));

  const json = parseImportedDreamText(
    'sueno.json',
    JSON.stringify({ title: 'Torre de vidrio', date: '2026-11-02', originalNarrative: 'Subía escaleras infinitas.' })
  );
  assert.equal(json.title, 'Torre de vidrio');
  assert.equal(json.date, '2026-11-02');
});

test('v0.5.3 backup carries FER voice profiles and pronunciations, validated strictly', async () => {
  const { sanitizeFerVoiceSection, mergePronunciations } = await import('./ferVoiceBackupSchema');
  const { DEFAULT_SETTINGS } = await import('../storage/db');
  const payload = buildBackupPayload({
    dreams: [makeDream()],
    memories: [],
    productions: [],
    narrations: [],
    reconstructions: [],
    scenes3d: [],
    ferVoice: {
      profiles: [
        {
          id: 'perfil1',
          kind: 'fer-voice-profile',
          name: 'Abuela narradora',
          identityId: 'elena',
          style: 'narracion_tranquila',
          speed: 0.9,
          dialect: 'es_MX_michoacan',
          pitchSemitones: -1,
          gain: 1,
          whisper: 0,
          createdAt: '2026-12-01T00:00:00.000Z',
          updatedAt: '2026-12-01T00:00:00.000Z',
        },
      ],
      pronunciations: [{ word: 'Pátzcuaro', respelling: 'pátskuaro' }],
    },
    settings: DEFAULT_SETTINGS,
  });
  const roundTrip = validateBackupPayload(JSON.parse(JSON.stringify(payload)));
  assert.equal(roundTrip.payload?.schemaVersion, '0.5.3');
  assert.equal(roundTrip.payload?.ferVoice?.profiles[0].name, 'Abuela narradora');
  assert.equal(roundTrip.payload?.ferVoice?.pronunciations[0].word, 'Pátzcuaro');

  // Hostile or malformed input is clamped or dropped, never trusted.
  const dirty = sanitizeFerVoiceSection({
    profiles: [
      { id: '../../etc', name: 'x', identityId: 'mateo' },
      { id: 'ok1', name: 'Rápida', identityId: 'mateo', speed: 99, pitchSemitones: -40, style: 'inventado', dialect: 'xx' },
    ],
    pronunciations: [{ word: 'sin pronunciación' }, { word: 'Janitzio', respelling: 'janítsio' }],
  });
  assert.equal(dirty?.profiles.length, 1);
  assert.equal(dirty?.profiles[0].speed, 2);
  assert.equal(dirty?.profiles[0].pitchSemitones, -6);
  assert.equal(dirty?.profiles[0].style, 'conversacion');
  assert.equal(dirty?.profiles[0].dialect, 'es_MX');
  assert.equal(dirty?.pronunciations.length, 1);
  assert.equal(sanitizeFerVoiceSection('nada'), null);

  // Restoring pronunciations never overwrites the user's existing entries.
  const merged = mergePronunciations([{ word: 'janitzio', respelling: 'mía' }], [{ word: 'Janitzio', respelling: 'importada' }, { word: 'Zirahuén', respelling: 'siraguén' }]);
  assert.deepEqual(merged.map((e) => e.respelling), ['mía', 'siraguén']);
});
