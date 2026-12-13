import test from 'node:test';
import assert from 'node:assert/strict';
import type { DreamRecord, MemoryItem } from '../types/oniria';
import {
  appendUserExtension,
  computeCrossDreamConnections,
  computeDetailedStatistics,
  computeDreamContentHash,
  createDreamFusionProject,
  detectEntryLevelLocal,
  detectIncomingIntent,
  isNoRecallText,
  mapCategoriesToLegacyClassification,
  mergeDuplicateMemories,
  parseMultiDreamDocument,
  sanitizeDreamIntelligenceResult,
} from './dreamIntelligence';
import { buildDreamAtlasGraph } from './dreamLogic';
import { validateAndSanitizeCartoonProduction } from '../engine2d/timelineEngine';
import { createSignatureCharacters } from '../engine2d/demoProduction';

function makeDream(overrides: Partial<DreamRecord> = {}): DreamRecord {
  const now = '2026-12-12T08:00:00.000Z';
  return {
    id: 'drm_test_1',
    title: 'El restaurante de sushi',
    date: '2025-01-20',
    classification: 'normal',
    entryLevel: 'sueno_completo',
    originalNarrative:
      'Me encontraba en lo que parecía ser un establecimiento de comida rápida, sentado sobre un banco de madera.',
    correctedNarrative: '',
    fragments: [],
    memoryIds: [],
    events: [],
    emotions: ['Curiosidad'],
    emotionalIntensity: 6,
    clarityLevel: 8,
    fearLevel: 1,
    referenceImages: [],
    provenance: 'confirmed_memory',
    disturbingFlag: false,
    createdAt: now,
    updatedAt: now,
    ...overrides,
  };
}

function makeMemory(overrides: Partial<MemoryItem> = {}): MemoryItem {
  const now = '2026-12-12T08:00:00.000Z';
  return {
    id: 'mem_test_1',
    name: 'Mi hermana',
    category: 'personas',
    description: 'Aparece en varios sueños familiares',
    visualContinuityNotes: 'Camiseta morada con un lobo y pantalón de mezclilla remangado',
    referenceImages: [],
    provenance: 'confirmed_memory',
    createdAt: now,
    updatedAt: now,
    ...overrides,
  };
}

// Scenario 1: Fragmento pequeño & Día sin recuerdo
test('Scenario 1: detects fragmento pequeño and distinguishes no-recall days from unrecorded calendar days', () => {
  assert.equal(detectEntryLevelLocal('Fragmento pequeño de lo que soñé hoy: un gato gris en el techo.'), 'fragmento_pequeno');
  assert.equal(isNoRecallText('Hoy no recuerdo nada de lo que soñé.'), true);
  assert.equal(detectEntryLevelLocal('Hoy no recuerdo nada de lo que soñé.'), 'sin_recuerdo');

  const d1 = makeDream({ id: 'd1', date: '2026-12-01', entryLevel: 'fragmento_pequeno' });
  const d2 = makeDream({
    id: 'd2',
    date: '2026-12-02',
    entryLevel: 'sin_recuerdo',
    originalNarrative: 'Hoy no recuerdo nada de lo que soñé.',
  });
  const d3 = makeDream({ id: 'd3', date: '2026-12-05', entryLevel: 'sueno_completo' });

  const stats = computeDetailedStatistics([d1, d2, d3], [], '2026-12-01', '2026-12-05');
  assert.equal(stats.spanCalendarDays, 5);
  assert.equal(stats.recordedDreamCount, 2);
  assert.equal(stats.noRecallDayCount, 1);
  assert.equal(stats.unrecordedCalendarDays, 2, 'Dec 3 and Dec 4 had no entry at all');
  assert.equal(stats.entryLevelCounts.fragmento_pequeno, 1);
  assert.equal(stats.entryLevelCounts.sin_recuerdo, 1);
});

// Scenario 2: Sueño extenso completo
test('Scenario 2: detects full dream and preserves structured narrative decomposition', () => {
  const longText =
    'Sueño del día de hoy: Estaba caminando por un pasillo largo de vitropiso blanco con manchas café claro. ' +
    'Mi hermana estaba sentada junto a la pared, cruzada de brazos, usando su camiseta morada de lobo. ' +
    'Un hombre coreano con mandil se acercó y me preguntó qué iba a llevar. Después trajo un plato con sushi crudo y yo le pedí que me lo trajera cocido. ' +
    'Finalmente regresó con el sushi envuelto en pan para hornear y desperté en primera persona.';

  assert.equal(detectEntryLevelLocal(longText), 'sueno_completo');

  const sanitized = sanitizeDreamIntelligenceResult(
    {
      entryLevel: 'sueno_completo',
      suggestedTitle: 'El restaurante de sushi',
      alternativeTitles: ['Sushi envuelto en pan', 'El local iluminado'],
      primaryCategory: 'cotidiano',
      secondaryCategories: ['familiar', 'humor'],
      correctedNarrative: longText,
      decomposition: {
        scenes: ['Llegada al local', 'Pedido de sushi', 'Regreso con sushi horneado'],
        locations: ['Establecimiento de comida rápida'],
        characters: ['Mi hermana', 'Hombre coreano'],
        animals: [],
        keyObjects: ['Plato de vidrio blanco', 'Banco de madera'],
        dialogues: [{ speaker: 'Hombre coreano', text: 'Hola, ¿qué va a llevar?' }],
        phenomena: [],
        perspective: 'primera_persona',
        perspectiveShifts: [],
        sceneJumps: [],
        falseAwakening: false,
        preAwakeningMoment: 'Exclamé que el sushi envuelto en pan sí se veía rico.',
      },
    },
    { originalNarrative: longText }
  );

  assert.equal(sanitized.entryLevel, 'sueno_completo');
  assert.equal(sanitized.decomposition.perspective, 'primera_persona');
  assert.equal(sanitized.decomposition.scenes.length, 3);
  assert.equal(sanitized.decomposition.dialogues.length, 1);
  assert.equal(sanitized.primaryCategory, 'cotidiano');
});

// Scenario 3: Errores ortográficos, voz mexicana, incertidumbre y no invención
test('Scenario 3: preserves Mexican voice, strips forbidden diagnostic/percentage claims, and flags ambiguous entities', () => {
  const rawTypo =
    'Estaba en un lugar q paresia la casa de mi abuela pero no estoy seguro si era su patio, y le grite q es esta madre!';
  const sanitized = sanitizeDreamIntelligenceResult(
    {
      suggestedTitle: 'Patio parecido al de mi abuela',
      primaryCategory: 'surrealista',
      correctedNarrative:
        'Estaba en un lugar que parecía la casa de mi abuela, aunque no estoy seguro si era su patio, y le grité: «¿Qué es esta madre?».',
      optionalInterpretation:
        'Refleja 87% de ansiedad y un diagnóstico clínico de estrés, aunque puede evocarse como memoria familiar.',
      extractedEntities: [
        {
          name: 'Casa de la abuela',
          category: 'casas',
          description: 'Parecía la casa de mi abuela pero no estoy seguro',
          entityOrigin: 'ambiguo',
        },
      ],
    },
    { originalNarrative: rawTypo }
  );

  assert.ok(sanitized.correctedNarrative.includes('Qué es esta madre'));
  assert.ok(!sanitized.optionalInterpretation?.includes('87%'));
  assert.ok(!/diagn[óo]stico/i.test(sanitized.optionalInterpretation ?? ''));
  assert.equal(sanitized.pendingEntityConfirmations.length, 1);
  assert.equal(sanitized.pendingEntityConfirmations[0].requiresConfirmation, true);
});

// Scenario 4: Pesadilla real vs sueño surrealista sin miedo
test('Scenario 4: nightmare guardrail allows pesadilla with real fear and strips it when no fear exists', () => {
  const surrealNoFear = sanitizeDreamIntelligenceResult(
    {
      primaryCategory: 'pesadilla',
      secondaryCategories: ['terror', 'surrealista'],
      fearLevelSuggested: 9,
      correctedNarrative: 'Una ballena azul volaba lentamente sobre los edificios de vidrio mientras tocaba música suave.',
    },
    {
      originalNarrative: 'Una ballena azul volaba lentamente sobre los edificios de vidrio mientras tocaba música suave.',
    }
  );
  assert.notEqual(surrealNoFear.primaryCategory, 'pesadilla');
  assert.notEqual(surrealNoFear.primaryCategory, 'terror');
  assert.equal(surrealNoFear.secondaryCategories.includes('pesadilla'), false);
  assert.equal(surrealNoFear.decomposition.nightmareConfirmed, false);
  assert.ok(surrealNoFear.fearLevelSuggested <= 3);

  const realNightmare = sanitizeDreamIntelligenceResult(
    {
      primaryCategory: 'pesadilla',
      secondaryCategories: ['terror'],
      fearLevelSuggested: 9,
      correctedNarrative: 'Sentí mucho miedo y pánico porque una sombra me perseguía en el corredor oscuro.',
    },
    {
      originalNarrative: 'Sentí mucho miedo y pánico porque una sombra me perseguía en el corredor oscuro.',
    }
  );
  assert.equal(realNightmare.primaryCategory, 'pesadilla');
  assert.equal(realNightmare.decomposition.nightmareConfirmed, true);
  assert.equal(mapCategoriesToLegacyClassification(realNightmare.primaryCategory, realNightmare.secondaryCategories), 'pesadilla');
});

// Scenario 5: Sueño lúcido real vs sueño vívido sin conciencia
test('Scenario 5: lucidity guardrail requires explicit dream-awareness cues', () => {
  const vividNotLucid = sanitizeDreamIntelligenceResult(
    {
      primaryCategory: 'lucido',
      secondaryCategories: ['realista'],
      correctedNarrative: 'Los colores del mercado se veían muy reales y nítidos, compré naranjas y regresé caminando.',
    },
    {
      originalNarrative: 'Los colores del mercado se veían muy reales y nítidos, compré naranjas y regresé caminando.',
    }
  );
  assert.notEqual(vividNotLucid.primaryCategory, 'lucido');
  assert.equal(vividNotLucid.decomposition.lucidityConfirmed, false);

  const confirmedLucid = sanitizeDreamIntelligenceResult(
    {
      primaryCategory: 'lucido',
      secondaryCategories: ['aventura'],
      correctedNarrative: 'Miré mis manos y me di cuenta de que estaba soñando, así que decidí saltar y volar sobre el patio.',
    },
    {
      originalNarrative: 'Miré mis manos y me di cuenta de que estaba soñando, así que decidí saltar y volar sobre el patio.',
    }
  );
  assert.equal(confirmedLucid.primaryCategory, 'lucido');
  assert.equal(confirmedLucid.decomposition.lucidityConfirmed, true);
});

// Scenario 6: Sueño histórico conservando fecha original independiente de importedAt
test('Scenario 6: historical dream preserves original date without inventing missing dates', () => {
  const historicalDoc = [
    'Título: El restaurante de sushi',
    'Fecha: 20 de enero de 2025',
    'Me encontraba en un local de comida rápida muy iluminado.',
    '---',
    'Título: Sueño sin fecha conocida',
    'Caminaba por una calle de adoquines bajo la lluvia sin recordar qué día fue.',
  ].join('\n');

  const parsed = parseMultiDreamDocument(historicalDoc, 'cuaderno_2025.txt', []);
  assert.equal(parsed.candidates.length, 2);
  assert.equal(parsed.candidates[0].date, '2025-01-20');
  assert.equal(parsed.candidates[0].dateKnown, true);
  assert.equal(parsed.candidates[1].date, '');
  assert.equal(parsed.candidates[1].dateKnown, false);
  assert.ok(parsed.warnings.length >= 1, 'Must warn about missing date without fabricating one');
});

// Scenario 7: Ampliación fechada conservando originalNarrative inmutable y versionHistory
test('Scenario 7: appendUserExtension keeps originalNarrative immutable, logs versionHistory, and updates contentHash', () => {
  const base = makeDream();
  const hashBefore = computeDreamContentHash(base.originalNarrative, base.fragments, base.userExtensions ?? []);
  const extended = appendUserExtension(
    base,
    'También recordé que había una puerta blanca al fondo por donde entraba el cocinero.',
    '¿Recuerdas algún detalle del lugar?'
  );

  assert.equal(extended.originalNarrative, base.originalNarrative);
  assert.equal(extended.userExtensions?.length, 1);
  assert.equal(extended.userExtensions?.[0].provenance, 'original_memory');
  assert.equal(extended.versionHistory?.length, 1);
  assert.equal(extended.versionHistory?.[0].versionType, 'user_extension');
  assert.notEqual(extended.contentHash, hashBefore);

  // Incoming extension intent detection
  const intent = detectIncomingIntent(
    'Olvidé agregar que en el sueño de hoy había un reloj roto en la pared.',
    base.date,
    [base]
  );
  assert.equal(intent.intent, 'extension_candidate');
  assert.equal(intent.targetDreamId, base.id);
});

// Scenario 8: Importación masiva con múltiples sueños, duplicados y exclusión de no-sueños
test('Scenario 8: bulk multi-dream import detects duplicates even with headers and excludes non-dream blocks', () => {
  const existing = makeDream({
    id: 'drm_existing',
    title: 'El restaurante de sushi',
    date: '2025-01-20',
    originalNarrative:
      'Me encontraba en lo que parecía ser un establecimiento de comida rápida, sentado sobre un banco de madera.',
  });

  const bulkText = [
    'Título: El restaurante de sushi',
    'Fecha: 2025-01-20',
    'Me encontraba en lo que parecía ser un establecimiento de comida rápida, sentado sobre un banco de madera.',
    '---',
    'Título: El bosque de pinos',
    'Fecha: 14 de marzo de 2024',
    'Corría entre pinos altos buscando una cabaña con luz cálida.',
    '---',
    'import React from "react";\nexport const App = () => null;',
    '---',
    'Lista de compras: leche, pan, café, huevos.',
  ].join('\n');

  const result = parseMultiDreamDocument(bulkText, 'notas_mezcladas.txt', [existing]);
  assert.equal(result.candidates.length, 2);
  const dup = result.candidates.find((c) => c.title.includes('sushi'));
  const fresh = result.candidates.find((c) => c.title.includes('bosque'));
  assert.ok(dup);
  assert.equal(dup.isDuplicate, true);
  assert.equal(dup.selected, false);
  assert.equal(dup.duplicateOfDreamId, 'drm_existing');

  assert.ok(fresh);
  assert.equal(fresh.isDuplicate, false);
  assert.equal(fresh.selected, true);
  assert.equal(fresh.date, '2024-03-14');

  assert.equal(result.excludedItems.length, 2, 'Source code and shopping list must be excluded');
});

// Scenario 9: Memoria permanente, fusión autorizada y conexiones confirmadas vs sugeridas
test('Scenario 9: merges duplicate memories non-destructively and builds confirmed vs suggested Atlas edges', () => {
  const mPrimary = makeMemory({ id: 'mem_sis', name: 'Mi hermana', nicknames: ['Ana'] });
  const mDup = makeMemory({
    id: 'mem_sis_dup',
    name: 'Hermana mayor',
    description: 'Llevaba sudadera gris en el segundo sueño',
    dreamVariations: [
      { dreamId: 'd2', dreamTitle: 'Viaje en tren', dreamDate: '2026-05-01', variationNote: 'Tenía el cabello corto', recordedAt: '2026-05-01T00:00:00Z' },
    ],
  });

  const d1 = makeDream({ id: 'd1', title: 'Sushi', memoryIds: ['mem_sis'], primaryCategory: 'familiar', emotions: ['Curiosidad'] });
  const d2 = makeDream({
    id: 'd2',
    title: 'Viaje en tren',
    memoryIds: ['mem_sis_dup'],
    primaryCategory: 'familiar',
    emotions: ['Curiosidad'],
    originalNarrative: 'Íbamos en un tren nocturno hacia el sur.',
  });
  const d3 = makeDream({
    id: 'd3',
    title: 'Cena familiar',
    memoryIds: [],
    primaryCategory: 'familiar',
    emotions: ['Curiosidad'],
    originalNarrative: 'Comíamos sopa caliente en una mesa larga.',
  });

  const { mergedMemory, updatedDreams } = mergeDuplicateMemories(mPrimary, mDup, [d1, d2, d3]);
  assert.ok(mergedMemory.nicknames?.includes('Hermana mayor'));
  assert.equal(mergedMemory.dreamVariations?.length, 1);
  assert.equal(updatedDreams.length, 1);
  assert.deepEqual(updatedDreams[0].memoryIds, ['mem_sis']);

  const allDreamsAfterMerge = [d1, updatedDreams[0], d3];
  const connections = computeCrossDreamConnections(d1, allDreamsAfterMerge, [mergedMemory]);
  const confirmed = connections.find((c) => c.targetDreamId === 'd2');
  const suggested = connections.find((c) => c.targetDreamId === 'd3');

  assert.ok(confirmed);
  assert.equal(confirmed.status, 'confirmed');
  assert.ok(confirmed.reasons.some((r) => r.includes('Mi hermana')));

  assert.ok(suggested);
  assert.equal(suggested.status, 'suggested');
  assert.ok(suggested.reasons.length >= 1);

  const d1WithLinks: DreamRecord = { ...d1, connections };
  const graph = buildDreamAtlasGraph([d1WithLinks, updatedDreams[0], d3], [mergedMemory], 'all');
  const suggestedEdge = graph.edges.find((e) => e.status === 'suggested');
  const confirmedDreamEdge = graph.edges.find(
    (e) => e.source === 'dream:d1' && e.target === 'dream:d2' && e.status === 'confirmed'
  );
  assert.ok(suggestedEdge, 'Atlas must expose suggested dashed dream-to-dream edges');
  assert.ok(confirmedDreamEdge, 'Atlas must expose confirmed solid dream-to-dream edges');
});

// Scenario 10: Flujo a producción 2D Cartoon validada y Dream Fusion ficticia trazable
test('Scenario 10: bridges safely to validated 2D Cartoon production and builds traceable fictional Dream Fusion', () => {
  const cast = createSignatureCharacters();
  const cartoon = validateAndSanitizeCartoonProduction(
    {
      title: 'El restaurante de sushi (2D)',
      sceneId: 'restaurante',
      characterIds: [cast[0].id],
      events: [
        {
          title: 'Entrada al local',
          startTime: 0,
          duration: 5,
          animations: { [cast[0].id]: 'conversar' },
          expressions: { [cast[0].id]: 'curioso' },
        },
      ],
    },
    { fallbackTitle: 'El restaurante de sushi', availableCharacters: cast }
  );
  assert.equal(cartoon.sceneId, 'restaurante');
  assert.equal(cartoon.events.length, 1);

  const dA = makeDream({ id: 'dA', title: 'El restaurante de sushi', date: '2025-01-20' });
  const dB = makeDream({
    id: 'dB',
    title: 'La estación de tren azul',
    date: '2025-02-10',
    originalNarrative: 'Un tren azul entraba lentamente a una estación vacía.',
  });

  const fusion = createDreamFusionProject({
    title: 'Sushi en el expreso azul',
    format: 'guion',
    sourceDreams: [dA, dB],
    combinedNarrative: 'El restaurante de sushi se convierte en el vagón comedor del tren azul.',
  });

  assert.equal(fusion.provenance, 'fictional');
  assert.deepEqual(fusion.sourceDreamIds, ['dA', 'dB']);
  assert.equal(fusion.sourceFragments.length, 2);
  assert.equal(fusion.sourceFragments[0].dreamTitle, 'El restaurante de sushi');
  assert.equal(dA.provenance, 'confirmed_memory', 'Original source dreams stay untouched');
});
