import { describe, it, before, after } from 'node:test';
import assert from 'node:assert/strict';
import type { DreamRecord, MemoryItem, NarratorSettings } from '../types/oniria';
import { correctSpanishText, extractDialogues, extractProperNames, isKnownPlaceName } from './textTools';
import { processDreamLocally, titleFromText } from './dreamProcessor';
import {
  compareDreamsLocally,
  dreamFusionLocally,
  dreamToCartoonLocally,
  dreamToExperienceLocally,
  dreamToWorldLocally,
  narratorStoryLocally,
  semanticSearchLocally,
} from './producers';
import { dreamProcessingTemplate, importPreparedJson, localIntelligence } from '../services/localIntelligence';
import { createDefaultCartoonCharacter } from '../engine2d/demoProduction';

const SAMPLE =
  'anoche soñe que estaba en la casa de mi abuela en Patzcuaro con mi hermana Valeria y un perro negro. —¿Donde estas? —pregunto mi mamá. Tenia mucho miedo, que pinche susto. Luego de repente estaba en una playa.';

function dream(id: string, title: string, narrative: string, extra: Partial<DreamRecord> = {}): DreamRecord {
  const now = '2026-12-01T08:00:00.000Z';
  return {
    id,
    title,
    date: '2026-12-01',
    classification: 'normal',
    originalNarrative: narrative,
    correctedNarrative: '',
    fragments: [],
    memoryIds: [],
    events: [],
    emotions: [],
    emotionalIntensity: 5,
    clarityLevel: 5,
    fearLevel: 3,
    referenceImages: [],
    provenance: 'confirmed_memory',
    disturbingFlag: false,
    createdAt: now,
    updatedAt: now,
    ...extra,
  } as DreamRecord;
}

const SETTINGS: NarratorSettings = {
  duration: 'medio',
  readingSpeed: 1,
  genre: 'calma',
  emotionalIntensity: 4,
  creativity: 3,
  pov: 'first',
  selectedCharacters: [],
  soundscape: 'silencio',
};

describe('ONIRIA Local Intelligence — corrección conservadora', () => {
  it('fixes accents, interrogatives, place names and dialogue verbs without touching meaning', () => {
    const { text } = correctSpanishText(SAMPLE);
    assert.match(text, /^Anoche soñé que/);
    assert.match(text, /en Pátzcuaro/);
    assert.match(text, /—¿Dónde estás\? —preguntó mi mamá\./);
    assert.match(text, /Tenía mucho miedo/);
    // Legitimate personal language is never censored.
    assert.match(text, /pinche susto/);
  });

  it('accents question words after ¿ (also with a preposition) and the pronoun tú', () => {
    assert.equal(correctSpanishText('¿por que no viniste?').text, '¿Por qué no viniste?');
    assert.equal(correctSpanishText('¿Quien eres tu?').text, '¿Quién eres tú?');
    assert.equal(correctSpanishText('¿como llegaste?').text, '¿Cómo llegaste?');
    // "que" outside a question stays as typed.
    assert.equal(correctSpanishText('Pensé que era tarde').text, 'Pensé que era tarde.');
  });

  it('does not split words that start or end with accented letters', () => {
    const { text } = correctSpanishText('Él dijo que mamá estaba en el jardín');
    assert.equal(text, 'Él dijo que mamá estaba en el jardín.');
  });
});

describe('ONIRIA Local Intelligence — diálogos y nombres', () => {
  it('extracts inline dash dialogue with the speaker from the inciso', () => {
    const d = extractDialogues(correctSpanishText(SAMPLE).text);
    assert.deepEqual(d, [{ speaker: 'mi mamá', text: '¿Dónde estás?' }]);
  });

  it('handles closing dashes, first person and multi-line exchanges', () => {
    const d = extractDialogues('—Hola —dijo Ana—. ¿Vienes conmigo?\n—No puedo —le contesté.\n—¿Por qué no? —insistió ella.');
    assert.deepEqual(d, [
      { speaker: 'Ana', text: 'Hola. ¿Vienes conmigo?' },
      { speaker: 'Yo', text: 'No puedo' },
      { speaker: 'ella', text: '¿Por qué no?' },
    ]);
  });

  it('handles hyphen-written dialogue and reported speech in quotes', () => {
    const d = extractDialogues('- ¿Qué hora es?\n- Ya es tarde -respondió el señor del reloj.');
    assert.equal(d.length, 2);
    assert.equal(d[1].speaker, 'el señor del reloj');
    const q = extractDialogues('Mi papá me dijo: "no tengas miedo".');
    assert.deepEqual(q, [{ speaker: 'Mi papá', text: 'no tengas miedo' }]);
  });

  it('ignores parenthetical dashes inside narration', () => {
    assert.deepEqual(extractDialogues('Fuimos al lago —que estaba helado— y nadamos.'), []);
  });

  it('finds proper names and recognises well-known places', () => {
    const names = extractProperNames(correctSpanishText(SAMPLE).text);
    assert.ok(names.includes('Valeria'));
    assert.ok(names.includes('Pátzcuaro'));
    assert.equal(isKnownPlaceName('Patzcuaro'), true);
    assert.equal(isKnownPlaceName('Valeria'), false);
  });

  it('builds titles without dangling prepositions', () => {
    assert.equal(titleFromText('Estaba en la casa de mi abuela en Pátzcuaro con mi hermana Valeria y un perro.'), 'Estaba en la casa de mi abuela');
    assert.equal(titleFromText('Soñé que volaba sobre el mar.'), 'Volaba sobre el mar');
  });
});

describe('ONIRIA Local Intelligence — procesamiento honesto', () => {
  it('labels the result as local, keeps only written emotions and classifies places correctly', () => {
    const r = processDreamLocally({ originalNarrative: SAMPLE });
    assert.equal(r.protocolVersion, '0.5.3-local');
    assert.match(r.disclaimer, /sin IA externa/);
    assert.deepEqual(r.explicitEmotions, ['miedo']);
    const byName = new Map(r.extractedEntities.map((e) => [e.name, e]));
    assert.equal(byName.get('Pátzcuaro')?.category, 'ciudades');
    assert.equal(byName.get('Valeria')?.category, 'personas');
    assert.equal(byName.get('Valeria')?.requiresConfirmation, true);
    assert.ok(byName.has('Perro'));
    assert.equal(r.suggestedTitle, 'Estaba en la casa de mi abuela');
    assert.ok(!r.optionalInterpretation, 'local mode never invents interpretations');
  });

  it('marks an unknown capitalised word after «en» as a place that needs confirmation', () => {
    const r = processDreamLocally({ originalNarrative: 'Soñé que caminaba en Valdoria con mi primo Tadeo.' });
    const place = r.extractedEntities.find((e) => e.name === 'Valdoria');
    assert.equal(place?.category, 'ciudades');
    assert.equal(place?.requiresConfirmation, true);
    assert.equal(r.extractedEntities.find((e) => e.name === 'Tadeo')?.category, 'personas');
  });

  it('never mutates the original narrative', () => {
    const original = `${SAMPLE}`;
    const payload = { originalNarrative: original };
    processDreamLocally(payload);
    assert.equal(payload.originalNarrative, SAMPLE);
  });

  it('recognises dreams already linked to memories', () => {
    const r = processDreamLocally({
      originalNarrative: 'Volví a ver a Canela corriendo en el patio.',
      existingMemories: [{ id: 'm1', name: 'Canela', category: 'animales', description: 'Mi perrita' }],
    });
    assert.ok(r.recurringMatches.includes('Canela'));
  });
});

describe('ONIRIA Local Intelligence — búsqueda, comparación y narración', () => {
  const dreams = [
    dream('a', 'El perrito', 'Un perro me seguía por la calle y yo corría con miedo.'),
    dream('b', 'Playa', 'El mar estaba tranquilo y el agua era tibia.'),
    dream('c', 'La escuela', 'Tenía examen en la escuela y no había estudiado.'),
  ];

  it('semantic search expands synonyms locally', () => {
    const r = semanticSearchLocally({
      query: 'agua',
      dreams: dreams.map((d) => ({ id: d.id, title: d.title, date: d.date, excerpt: d.originalNarrative })),
    });
    assert.equal(r.matches[0]?.dreamId, 'b');
    assert.ok(!r.matches.some((m) => m.dreamId === 'c'));
  });

  it('compares dreams with a non-interpretive disclaimer', () => {
    const r = compareDreamsLocally(dreams.slice(0, 2));
    assert.match(r.disclaimer, /No es una interpretación/);
    assert.equal(r.result.narrativeConnections.length, 1);
  });

  it('narrator story uses only the user’s own text plus a fixed intro and closing', () => {
    const r = narratorStoryLocally({ dreams: dreams.slice(0, 2), settings: SETTINGS });
    assert.equal(r.provenance, 'confirmed_memory');
    for (const d of dreams.slice(0, 2)) assert.ok(r.result.story.includes(d.originalNarrative));
    assert.ok(!r.result.story.includes(dreams[2].originalNarrative));
  });

  it('dream fusion is labelled fictional and preserves each narrative', () => {
    const r = dreamFusionLocally({
      dreams: dreams.map((d) => ({ title: d.title, date: d.date, narrative: d.originalNarrative })),
      format: 'historia',
    });
    assert.equal(r.provenance, 'fictional');
    for (const d of dreams) assert.ok(r.result.combinedNarrative.includes(d.originalNarrative));
  });
});

describe('ONIRIA Local Intelligence — 3D y 2D validados', () => {
  const d = dream('w1', 'Bosque', 'Caminaba por un bosque de noche con mi perro. —¡Corre! —gritó mi hermana. Luego estaba en una casa.');
  const memories: MemoryItem[] = [];

  it('builds a validated 3D world and a living experience', () => {
    const world = dreamToWorldLocally({ dream: d, memories });
    assert.ok(world.scene.objects.length > 0);
    const exp = dreamToExperienceLocally({ dream: d, memories });
    assert.ok((exp.scene.events?.length ?? 0) > 0);
  });

  it('builds a validated 2D production using the provided cast', () => {
    const ana = createDefaultCartoonCharacter('Ana');
    const r = dreamToCartoonLocally({ dream: d, characters: [ana] });
    assert.ok(r.production.events.length > 0);
    assert.ok(r.production.characters.some((c) => c.id === ana.id));
  });
});

describe('ONIRIA Local Intelligence — importación de JSON preparado', () => {
  it('rejects text that is not JSON', () => {
    assert.throws(() => importPreparedJson('world_3d', '{no es json'), /JSON válido/);
  });

  it('requires the original narrative for dream processing imports and sanitises the result', () => {
    assert.throws(() => importPreparedJson('dream_processing', '{}'), /relato original/);
    const r = importPreparedJson(
      'dream_processing',
      JSON.stringify({ suggestedTitle: 'Título importado', correctedNarrative: 'Texto', extractedEntities: [{ name: 'Ana', category: 'categoria_inventada' }] }),
      { originalNarrative: 'Soñé con Ana.' }
    );
    assert.equal(r.kind, 'dream_processing');
    if (r.kind === 'dream_processing') {
      assert.equal(r.result.protocolVersion, '0.5.3-import');
      assert.equal(r.result.suggestedTitle, 'Título importado');
      assert.notEqual(r.result.extractedEntities[0]?.category, 'categoria_inventada');
    }
  });

  it('the downloadable template re-imports cleanly with the same narrative', () => {
    const template = dreamProcessingTemplate(SAMPLE);
    const r = importPreparedJson('dream_processing', template, { originalNarrative: SAMPLE });
    assert.equal(r.kind, 'dream_processing');
    if (r.kind === 'dream_processing') {
      assert.equal(r.result.suggestedTitle, 'Estaba en la casa de mi abuela');
      assert.ok(r.result.extractedEntities.some((e) => e.name === 'Pátzcuaro' && e.category === 'ciudades'));
    }
  });

  it('validates imported 3D worlds', () => {
    const world = dreamToWorldLocally({ dream: dream('x', 'Casa', 'Estaba en una casa con un gato.'), memories: [] });
    const r = importPreparedJson('world_3d', JSON.stringify(world.scene), { dreamId: 'x', dreamTitle: 'Casa' });
    assert.equal(r.kind, 'world_3d');
  });
});

describe('ONIRIA Local Intelligence — sin red', () => {
  const calls: string[] = [];
  const saved: Record<string, unknown> = {};
  const g = globalThis as Record<string, unknown>;

  before(() => {
    for (const key of ['fetch', 'XMLHttpRequest', 'WebSocket', 'EventSource']) saved[key] = g[key];
    g.fetch = (input: unknown) => {
      calls.push(`fetch ${String(input)}`);
      throw new Error('network disabled in test');
    };
    g.XMLHttpRequest = class {
      constructor() {
        calls.push('XMLHttpRequest');
        throw new Error('network disabled in test');
      }
    };
    g.WebSocket = class {
      constructor(url: string) {
        calls.push(`WebSocket ${url}`);
        throw new Error('network disabled in test');
      }
    };
    g.EventSource = class {
      constructor(url: string) {
        calls.push(`EventSource ${url}`);
        throw new Error('network disabled in test');
      }
    };
  });

  after(() => {
    for (const [key, value] of Object.entries(saved)) {
      if (value === undefined) delete g[key];
      else g[key] = value;
    }
  });

  it('every local intelligence method completes without any network primitive', async () => {
    const d = dream('n1', 'Noche', SAMPLE);
    const d2 = dream('n2', 'Mar', 'Nadaba en el mar con mi tía. —¡Mira! —gritó ella.');
    const status = await localIntelligence.getStatus();
    assert.equal(status.configured, true);
    await localIntelligence.processDream({ originalNarrative: SAMPLE });
    await localIntelligence.analyzeDream({ originalNarrative: SAMPLE, fragments: [], existingEntities: [], classification: 'normal' });
    await localIntelligence.compareDreams([d, d2]);
    await localIntelligence.semanticSearch({ query: 'mar', dreams: [d, d2].map((x) => ({ id: x.id, title: x.title, date: x.date, excerpt: x.originalNarrative })) });
    await localIntelligence.generateNarratorStory({ dreams: [d], settings: SETTINGS });
    await localIntelligence.generateDreamFusion({ dreams: [d, d2].map((x) => ({ title: x.title, date: x.date, narrative: x.originalNarrative })), format: 'guion' });
    await localIntelligence.reconstructAlternative({ originalNarrative: SAMPLE, instructions: '', lightingMood: 'cálida', removedElements: ['perro'], restoredCharacters: [] });
    await localIntelligence.generateDirectorScript({ dream: d, memories: [], defaultDuration: 6 as never, visualStyle: 'cine' });
    await localIntelligence.generateDreamWorld({ dream: d, memories: [] });
    await localIntelligence.generateDreamExperience({ dream: d, memories: [] });
    await localIntelligence.generateDreamCartoon({ dream: d2, characters: [createDefaultCartoonCharacter('Tía')] });
    await assert.rejects(localIntelligence.transcribeAudio({ audioDataUrl: 'data:audio/webm;base64,AAAA' }), /grabación se conservó/);
    assert.deepEqual(calls, []);
  });
});
