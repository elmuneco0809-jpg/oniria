/**
 * ONIRIA LOCAL INTELLIGENCE — dream processing without external AI.
 *
 * Produces the same structured result the archive already understands
 * (`SanitizedDreamIntelligence`), but every field is derived from rules over the user's
 * own words. Fields that would require generative writing (cinematic proposal, creative
 * adaptations, interpretation) are left EMPTY instead of being invented.
 */
import type { DreamEntryLevel, MemoryCategory } from '../types/oniria';
import { detectEntryLevelLocal, sanitizeDreamIntelligenceResult, type SanitizedDreamIntelligence } from '../utils/dreamIntelligence';
import {
  ANIMAL_LEXICON,
  CATEGORY_CUES,
  EMOTION_LEXICON,
  FALSE_AWAKENING_RE,
  OBJECT_LEXICON,
  PERSON_LEXICON,
  PHENOMENA_LEXICON,
  PLACE_LEXICON,
  SCENE_JUMP_RE,
} from './lexicon';
import {
  correctSpanishText,
  cosineSimilarity,
  extractDialogues,
  extractProperNames,
  fold,
  isKnownPlaceName,
  organizeParagraphs,
  sharedTokens,
  splitSentences,
} from './textTools';

export const LOCAL_PROTOCOL_LABEL = 'ONIRIA Local Intelligence 1.0 (reglas locales, sin IA externa)';

export interface LocalProcessInput {
  originalNarrative: string;
  explicitEntryLevel?: DreamEntryLevel;
  existingMemories?: Array<{ id: string; name: string; category: MemoryCategory; description?: string; nicknames?: string[] }>;
  priorDreams?: Array<{ title: string; date: string; excerpt: string }>;
  customCategories?: string[];
}

const FEAR_RE = /\b(miedo|terror|panico|angustia|aterrad|asustad|pesadilla|me perseguia|amenaza|peligro|horror|espanto|escalofrio|morir|asesin)/;
const ACTION_RE =
  /\b(\w+(aba|aban|abamos|ia|ian|iamos|e|o|aron|ieron|imos|amos))\b/;

function unique<T>(arr: T[]): T[] {
  return Array.from(new Set(arr));
}

const TITLE_TRAILING_STOPWORDS = new Set(
  'en de del la el los las y e o u con a al por para que un una unos unas mi mis tu su sus muy como cuando pero sin sobre entre hasta desde hacia se me le lo'.split(' ')
);

/** Words that, after «en/hacia/desde», usually introduce a place name. */
function placePrepositionRe(name: string): RegExp {
  const escaped = name.replace(/[.*+?^${}()|[\]\\]/g, '\\$&').replace(/\s+/g, '\\s+');
  return new RegExp(`(?:^|[\\s,(])(?:en|hacia|desde|rumbo\\s+a|pueblo\\s+de|ciudad\\s+de|estado\\s+de)\\s+${escaped}(?![\\p{L}])`, 'iu');
}

export function titleFromText(text: string): string {
  const first = splitSentences(text)[0] ?? text;
  const cleaned = first
    .replace(/^(anoche|hoy|ayer)?\s*,?\s*(so[ñn][eé]|tuve un sue[ñn]o( en el)?)\s*(que|con)?\s*/i, '')
    .replace(/[.!?¿¡«»"“”—–]+/g, '')
    .replace(/,.*$/, '')
    .trim();
  const words = cleaned.split(/\s+/).filter(Boolean).slice(0, 8);
  while (words.length > 1 && TITLE_TRAILING_STOPWORDS.has(words[words.length - 1].toLowerCase())) words.pop();
  const title = words.join(' ');
  return title ? title[0].toUpperCase() + title.slice(1) : 'Sueño sin título';
}

function sentenceMentions(sentences: string[], re: RegExp): string[] {
  return sentences.filter((s) => re.test(fold(s)));
}

export function analyzeDreamLocally(input: LocalProcessInput): {
  raw: Record<string, unknown>;
  corrections: ReturnType<typeof correctSpanishText>['changes'];
} {
  const original = input.originalNarrative.trim();
  const folded = fold(original);
  const correction = correctSpanishText(original);
  const corrected = correction.text;
  const sentences = splitSentences(corrected);
  const entryLevel = detectEntryLevelLocal(original, input.explicitEntryLevel);

  // --- Entities ---
  const entities: Array<Record<string, unknown>> = [];
  const pushEntity = (name: string, category: MemoryCategory, description: string, origin = 'desconocido', confirm = false) => {
    if (entities.some((e) => fold(String(e.name)) === fold(name))) return;
    entities.push({ name, category, description, entityOrigin: origin, requiresConfirmation: confirm });
  };

  const memories = input.existingMemories ?? [];
  const recurringMatches: string[] = [];
  for (const m of memories) {
    const names = [m.name, ...(m.nicknames ?? [])].filter(Boolean);
    if (names.some((n) => fold(n).length > 2 && new RegExp(`\\b${fold(n).replace(/\s+/g, '\\s+')}\\b`).test(folded))) {
      recurringMatches.push(m.name);
      pushEntity(m.name, m.category, m.description || 'Ya registrado en tu Biblioteca de Recuerdos.', 'real');
    }
  }

  const characters: string[] = [];
  const namedPlaces: Array<{ name: string; known: boolean }> = [];
  for (const name of extractProperNames(corrected)) {
    const isKnown = memories.some((m) => fold(m.name) === fold(name));
    const knownPlace = isKnownPlaceName(name);
    const placeByContext = placePrepositionRe(name).test(corrected);
    if (knownPlace || placeByContext) {
      namedPlaces.push({ name, known: knownPlace });
      continue;
    }
    characters.push(name);
    if (!isKnown) {
      pushEntity(name, 'personas', 'Nombre mencionado en el relato. Confirma si es una persona, un lugar u otra cosa.', 'ambiguo', true);
    }
  }
  for (const [re, role] of PERSON_LEXICON) {
    if (re.test(folded)) {
      characters.push(role);
      pushEntity(role.charAt(0).toUpperCase() + role.slice(1), 'personas', 'Persona mencionada por su relación o rol.', 'desconocido');
    }
  }

  const animals: string[] = [];
  for (const a of ANIMAL_LEXICON) {
    if (a.re.test(folded)) {
      animals.push(a.name);
      pushEntity(a.name.charAt(0).toUpperCase() + a.name.slice(1), 'animales', 'Animal mencionado en el relato.');
    }
  }

  const locations: string[] = [];
  for (const p of PLACE_LEXICON) {
    if (p.re.test(folded)) {
      locations.push(p.name);
      pushEntity(p.name.charAt(0).toUpperCase() + p.name.slice(1), p.category, 'Lugar mencionado en el relato.');
    }
  }

  for (const place of namedPlaces) {
    locations.push(place.name);
    const isKnown = memories.some((m) => fold(m.name) === fold(place.name));
    if (isKnown) continue;
    if (place.known) {
      pushEntity(place.name, 'ciudades', 'Lugar mencionado por su nombre en el relato.', 'desconocido');
    } else {
      pushEntity(
        place.name,
        'ciudades',
        'Parece un lugar (aparece después de «en», «hacia» o «desde»). Confirma si es un lugar, una persona u otra cosa.',
        'ambiguo',
        true
      );
    }
  }

  const keyObjects: string[] = [];
  for (const o of OBJECT_LEXICON) {
    if (o.re.test(folded)) {
      keyObjects.push(o.name);
      pushEntity(o.name.charAt(0).toUpperCase() + o.name.slice(1), 'objetos', 'Objeto mencionado en el relato.');
    }
  }

  const phenomena: string[] = [];
  for (const ph of PHENOMENA_LEXICON) {
    if (ph.re.test(folded)) {
      phenomena.push(ph.label);
      if (ph.label !== 'despertar') pushEntity(ph.label.charAt(0).toUpperCase() + ph.label.slice(1), 'fenomenos', 'Fenómeno onírico descrito en el relato.');
    }
  }

  // --- Emotions: only those explicitly written ---
  const explicitEmotions = unique(EMOTION_LEXICON.filter(([re]) => re.test(folded)).map(([, label]) => label));

  // --- Categories ---
  const hasFear = FEAR_RE.test(folded);
  const cats = unique(CATEGORY_CUES.filter(([re]) => re.test(folded)).map(([, c]) => c));
  let primaryCategory = 'normal';
  if (hasFear && /\b(pesadilla|terror|horror|me perseguia|morir|asesin)/.test(folded)) primaryCategory = 'pesadilla';
  else if (cats.includes('surrealista')) primaryCategory = 'surrealista';
  else if (cats.length) primaryCategory = cats[0];
  if (entryLevel === 'fragmento_pequeno' || entryLevel === 'fragmento') cats.push('fragmentado');
  if (!cats.includes('surrealista') && !phenomena.length && sentences.length > 1) cats.push('realista');
  if (locations.length === 0) cats.push('lugares_desconocidos');
  if (recurringMatches.some((r) => memories.find((m) => m.name === r)?.category === 'casas')) cats.push('lugares_conocidos');
  const secondaryCategories = unique(cats.filter((c) => c !== primaryCategory)).slice(0, 5);

  // --- Scenes, events, jumps ---
  const scenes: string[] = [];
  let current: string[] = [];
  const sceneJumps: string[] = [];
  for (const s of sentences) {
    const f = fold(s);
    if (current.length && SCENE_JUMP_RE.test(f.slice(0, 40))) {
      scenes.push(current.join(' ').slice(0, 220));
      sceneJumps.push(s.slice(0, 180));
      current = [];
    }
    current.push(s);
  }
  if (current.length) scenes.push(current.join(' ').slice(0, 220));

  const events = sentences.filter((s) => ACTION_RE.test(fold(s))).map((s) => s.slice(0, 200)).slice(0, 12);
  const dialogues = extractDialogues(corrected);

  const wakeIdx = sentences.findIndex((s) => /\b(me desperte|desperte)\b/.test(fold(s)));
  const preAwakeningMoment = wakeIdx > 0 ? sentences[wakeIdx - 1] : undefined;
  const perspective = /\b(yo|me |mi |estaba|desperte|sone)\b/.test(folded)
    ? /\b(lo veia desde fuera|me veia a mi mism)/.test(folded)
      ? 'mixta'
      : 'primera_persona'
    : 'no_especificada';

  // --- Connections with prior dreams (suggested, with concrete reasons) ---
  const priorDreamConnections = (input.priorDreams ?? [])
    .map((d) => ({ d, score: cosineSimilarity(original, `${d.title} ${d.excerpt}`) }))
    .filter((x) => x.score >= 0.18)
    .sort((a, b) => b.score - a.score)
    .slice(0, 5)
    .map(({ d, score }) => ({
      dreamTitle: d.title,
      status: 'suggested',
      connectionNote: `Coincidencias de palabras: ${sharedTokens(original, `${d.title} ${d.excerpt}`, 6).join(', ')} (similitud ${(score * 100).toFixed(0)} %). Sugerencia automática, confírmala tú.`,
    }));

  // --- Non-suggestive follow-up questions about what is missing ---
  const followUpQuestions: string[] = [];
  if (!locations.length) followUpQuestions.push('¿Recuerdas en qué lugar ocurría el sueño?');
  if (!characters.length && !animals.length) followUpQuestions.push('¿Había alguien más contigo en el sueño?');
  if (!explicitEmotions.length) followUpQuestions.push('¿Qué sentías durante el sueño?');
  if (wakeIdx < 0 && entryLevel === 'sueno_completo') followUpQuestions.push('¿Recuerdas qué pasó justo antes de despertar?');

  const screenplayDraft = scenes
    .map((sc, i) => {
      const loc = locations[i] ?? locations[0] ?? 'LUGAR SIN ESPECIFICAR';
      return `ESCENA ${i + 1} — ${loc.toUpperCase()}\n${sc}`;
    })
    .join('\n\n');

  const intensity = Math.min(10, 3 + explicitEmotions.length + (hasFear ? 3 : 0) + Math.min(2, phenomena.length));

  return {
    corrections: correction.changes,
    raw: {
      entryLevel,
      suggestedTitle: entryLevel === 'sin_recuerdo' ? 'Día sin recuerdo onírico' : titleFromText(corrected),
      alternativeTitles: unique(
        [locations[0] && `El sueño de ${locations[0]}`, animals[0] && `El ${animals[0]} del sueño`, characters[0] && `Sueño con ${characters[0]}`].filter(
          (t): t is string => Boolean(t)
        )
      ).slice(0, 3),
      primaryCategory,
      secondaryCategories,
      correctedNarrative: corrected,
      organizedFragments: organizeParagraphs(corrected, SCENE_JUMP_RE),
      narrativeAdaptation: '',
      screenplayDraft,
      events,
      explicitEmotions,
      suggestedEmotions: [],
      extractedEntities: entities.slice(0, 20),
      recurringMatches,
      priorDreamConnections,
      decomposition: {
        scenes,
        locations,
        characters: unique(characters),
        animals,
        keyObjects,
        dialogues,
        phenomena,
        perspective,
        perspectiveShifts: [],
        sceneJumps,
        falseAwakening: FALSE_AWAKENING_RE.test(folded),
        preAwakeningMoment,
      },
      followUpQuestions: followUpQuestions.slice(0, 4),
      fearLevelSuggested: hasFear ? 6 : 1,
      emotionalIntensitySuggested: intensity,
      clarityLevelSuggested: entryLevel === 'sueno_completo' ? 7 : entryLevel === 'fragmento' ? 5 : 3,
    },
  };
}

/** Full local processing → the archive's sanitized structure (guardrails still apply). */
export function processDreamLocally(input: LocalProcessInput): SanitizedDreamIntelligence {
  const { raw } = analyzeDreamLocally(input);
  const result = sanitizeDreamIntelligenceResult(raw, {
    originalNarrative: input.originalNarrative,
    explicitEntryLevel: input.explicitEntryLevel,
    existingMemories: (input.existingMemories ?? []).map((m) => ({
      id: m.id,
      name: m.name,
      category: m.category,
      description: m.description ?? '',
      nicknames: m.nicknames,
      visualContinuityNotes: '',
      referenceImages: [],
      provenance: 'confirmed_memory',
      createdAt: '',
      updatedAt: '',
    })),
    customCategories: input.customCategories,
  });
  return {
    ...result,
    protocolVersion: '0.5.3-local',
    disclaimer:
      'Procesado localmente en tu dispositivo con reglas lingüísticas y diccionarios de ONIRIA (sin IA externa). La corrección es conservadora, las categorías y conexiones son sugerencias, y no se generan interpretaciones ni contenido inventado.',
  };
}
