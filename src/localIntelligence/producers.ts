/**
 * ONIRIA LOCAL INTELLIGENCE — productions built from the user's own words (offline).
 *
 * These builders replace the former Gemini endpoints with deterministic rules:
 * they ORGANIZE, SELECT and LAY OUT what the dream says. They do not write new plot.
 * Anything added only to make a scene renderable is labelled `completed`/`completed_detail`.
 */
import type {
  AnimalSpecies,
  ContinuityBible,
  DreamRecord,
  EditableObjectKind,
  ExplorerSceneState,
  MemoryItem,
  NarratorSettings,
  SceneDuration,
} from '../types/oniria';
import type { CartoonAspectRatio, CartoonCharacterProfile, CartoonProduction } from '../engine2d/types';
import { validateAndSanitizeDreamWorld } from '../engine3d/dreamWorldValidator';
import { validateAndSanitizeDreamExperience } from '../engine3d/livingDreamEngine';
import { validateAndSanitizeCartoonProduction } from '../engine2d/timelineEngine';
import { ANIMAL_LEXICON, EMOTION_LEXICON, OBJECT_LEXICON, PERSON_LEXICON, PHENOMENA_LEXICON, PLACE_LEXICON, SCENE_JUMP_RE } from './lexicon';
import { cosineSimilarity, extractDialogues, extractProperNames, fold, sharedTokens, splitSentences } from './textTools';

const narrativeOf = (d: Pick<DreamRecord, 'correctedNarrative' | 'originalNarrative'>) =>
  (d.correctedNarrative || d.originalNarrative || '').trim();

function scenesOf(text: string): string[][] {
  const out: string[][] = [];
  let cur: string[] = [];
  for (const s of splitSentences(text)) {
    if (cur.length && (SCENE_JUMP_RE.test(fold(s).slice(0, 40)) || cur.length >= 3)) {
      out.push(cur);
      cur = [];
    }
    cur.push(s);
  }
  if (cur.length) out.push(cur);
  return out;
}

function lightingFromText(f: string): { world: string; words: string } {
  if (/\b(noche|oscur|luna|estrellas|medianoche)/.test(f)) return { world: 'medianoche_violeta', words: 'nocturna, azul y violeta' };
  if (/\b(atardecer|ocaso|tarde)/.test(f)) return { world: 'atardecer_ambar', words: 'cálida de atardecer' };
  if (/\b(amanecer|manana|madrugada)/.test(f)) return { world: 'alba_esmeralda', words: 'suave de amanecer' };
  if (/\b(eclipse|sombra|penumbra)/.test(f)) return { world: 'eclipse_profundo', words: 'de penumbra profunda' };
  if (/\b(niebla|neblina|bruma)/.test(f)) return { world: 'niebla_lunar', words: 'difusa con niebla' };
  if (/\b(cocina|restaurante|cuarto|sala|habitacion|oficina|salon)/.test(f)) return { world: 'interior_brillante', words: 'interior cálida' };
  return { world: 'niebla_lunar', words: 'onírica difusa (no especificada en el relato)' };
}

function weatherFromText(f: string): string {
  if (/\b(tormenta|rayos|truenos)/.test(f)) return 'tormenta';
  if (/\b(lluvia|llovia|llover|aguacero)/.test(f)) return 'lluvia';
  if (/\b(ceniza|humo|incendio)/.test(f)) return 'ceniza';
  if (/\b(niebla|neblina|bruma)/.test(f)) return 'niebla_densa';
  return 'despejado';
}

function emotionsOf(f: string): string[] {
  return EMOTION_LEXICON.filter(([re]) => re.test(f)).map(([, l]) => l);
}

// ------------------------------------------------------------------ analysis & comparison

export function compareDreamsLocally(dreams: DreamRecord[]) {
  const texts = dreams.map(narrativeOf);
  const pairs: string[] = [];
  const shared = new Set<string>();
  for (let i = 0; i < dreams.length; i++) {
    for (let j = i + 1; j < dreams.length; j++) {
      const tokens = sharedTokens(texts[i], texts[j], 10);
      tokens.forEach((t) => shared.add(t));
      const score = cosineSimilarity(texts[i], texts[j]);
      pairs.push(
        `«${dreams[i].title}» y «${dreams[j].title}»: similitud textual ${(score * 100).toFixed(0)} %${tokens.length ? ` (palabras en común: ${tokens.slice(0, 6).join(', ')})` : ''}.`
      );
    }
  }
  const contrasts = dreams.map((d, i) => {
    const f = fold(texts[i]);
    const emo = emotionsOf(f);
    const light = lightingFromText(f).words;
    return `«${d.title}»: emociones escritas ${emo.length ? emo.join(', ') : 'no especificadas'}; ambiente ${light}.`;
  });
  return {
    provenance: 'ai_inference' as const,
    disclaimer: 'Comparación calculada localmente por coincidencias de palabras, emociones y lugares escritos. No es una interpretación.',
    result: {
      overview: `Se compararon ${dreams.length} sueños con reglas locales de ONIRIA.`,
      sharedElements: [...shared].slice(0, 12),
      atmosphericContrasts: contrasts,
      narrativeConnections: pairs.slice(0, 12),
      reflectionPrompts: [
        '¿Reconoces algún lugar o persona que se repita entre estos sueños?',
        '¿Las emociones que escribiste se parecen entre ellos?',
        '¿Hay algún detalle que recuerdes ahora y no hayas anotado?',
      ],
    },
  };
}

const SEARCH_SYNONYMS: Record<string, string[]> = {
  agua: ['mar', 'rio', 'lago', 'lluvia', 'playa', 'olas', 'nadar'],
  miedo: ['terror', 'pesadilla', 'asustado', 'panico', 'angustia', 'perseguia'],
  familia: ['mama', 'papa', 'hermano', 'hermana', 'abuela', 'abuelo', 'tio', 'tia', 'primo'],
  volar: ['volaba', 'flotaba', 'flotar', 'cielo', 'aire'],
  casa: ['hogar', 'cuarto', 'cocina', 'sala', 'patio', 'habitacion'],
  escuela: ['maestro', 'maestra', 'clase', 'examen', 'salon'],
  animal: ['perro', 'gato', 'caballo', 'pajaro', 'vaca', 'serpiente'],
  muerte: ['muerto', 'morir', 'funeral', 'fantasma'],
  comida: ['comer', 'tacos', 'sushi', 'restaurante', 'cocina', 'pan'],
};

export function semanticSearchLocally(payload: {
  query: string;
  dreams: Array<{ id: string; title: string; date: string; excerpt: string; categories?: string[] }>;
}) {
  const qTokens = fold(payload.query).split(' ').filter((t) => t.length > 2);
  const expanded = new Set(qTokens);
  for (const t of qTokens) {
    for (const [k, syns] of Object.entries(SEARCH_SYNONYMS)) {
      if (t.startsWith(k.slice(0, 4)) || syns.some((s) => t.startsWith(s.slice(0, 5)))) {
        expanded.add(k);
        syns.forEach((s) => expanded.add(s));
      }
    }
  }
  const scored = payload.dreams
    .map((d) => {
      const f = fold(`${d.title} ${d.excerpt} ${(d.categories ?? []).join(' ')}`);
      const words = f.split(' ');
      const hits = [...expanded].filter((t) => words.some((w) => w.startsWith(t.slice(0, Math.max(4, t.length - 2)))));
      const direct = qTokens.filter((t) => words.some((w) => w.startsWith(t.slice(0, Math.max(4, t.length - 2))))).length;
      return { d, score: direct * 2 + hits.length, hits };
    })
    .filter((x) => x.score > 0)
    .sort((a, b) => b.score - a.score)
    .slice(0, 12);
  return {
    provenance: 'ai_inference' as const,
    matches: scored.map((x) => ({
      dreamId: x.d.id,
      reason: `Coincide con: ${x.hits.slice(0, 6).join(', ')} (búsqueda local por palabras y sinónimos).`,
    })),
  };
}

// ------------------------------------------------------------------ fusion / narration / alt

export function dreamFusionLocally(payload: {
  dreams: Array<{ title: string; date: string; narrative: string }>;
  format: 'historia' | 'guion' | 'base_2d';
  creativeDirection?: string;
}) {
  const title = `Fusión: ${payload.dreams.map((d) => d.title).slice(0, 3).join(' + ')}`;
  let combined = '';
  if (payload.format === 'guion') {
    combined = payload.dreams
      .map((d, i) => `ESCENA ${i + 1} — ${d.title.toUpperCase()} (${d.date})\n${d.narrative.trim()}`)
      .join('\n\nCORTE A:\n\n');
  } else if (payload.format === 'base_2d') {
    combined = payload.dreams
      .map((d, i) =>
        [`Secuencia ${i + 1}: ${d.title}`, ...splitSentences(d.narrative).map((s, j) => `  ${i + 1}.${j + 1} ${s}`)].join('\n')
      )
      .join('\n\n');
  } else {
    const bridges = [
      'Y entonces, como si una puerta se abriera dentro del mismo sueño,',
      'Sin despertar del todo, la escena cambió:',
      'Más tarde, en otra noche que parecía continuar la anterior,',
    ];
    combined = payload.dreams
      .map((d, i) => (i === 0 ? d.narrative.trim() : `${bridges[(i - 1) % bridges.length]} ${d.narrative.trim()}`))
      .join('\n\n');
  }
  return {
    provenance: 'fictional' as const,
    result: {
      title,
      combinedNarrative: combined,
      creativeNotes:
        'Fusión ficticia ensamblada localmente: los relatos originales se unen en orden con transiciones mínimas marcadas como ficción. No se añadieron hechos nuevos.' +
        (payload.creativeDirection ? ` Dirección indicada por ti: ${payload.creativeDirection}` : ''),
    },
  };
}

export function narratorStoryLocally(payload: { dreams: DreamRecord[]; settings: NarratorSettings }) {
  const { dreams, settings } = payload;
  const maxChars = settings.duration === 'corto' ? 1400 : settings.duration === 'medio' ? 3200 : 9000;
  const parts: string[] = [];
  const intro =
    dreams.length > 1
      ? `Esta noche vamos a recorrer ${dreams.length} sueños de tu archivo.`
      : `Esta noche vamos a recorrer un sueño de tu archivo: «${dreams[0]?.title ?? 'sin título'}».`;
  parts.push(intro);
  let used = intro.length;
  dreams.forEach((d, i) => {
    if (used >= maxChars) return;
    const header = dreams.length > 1 ? `Capítulo ${i + 1}. ${d.title}.` : '';
    const body = narrativeOf(d);
    const remaining = maxChars - used;
    const clipped = body.length > remaining ? body.slice(0, body.lastIndexOf('.', remaining) + 1 || remaining) : body;
    parts.push([header, clipped].filter(Boolean).join('\n'));
    used += clipped.length + header.length;
  });
  parts.push('Y aquí termina el recorrido. Respira despacio y deja que el sueño continúe por su cuenta.');
  return {
    provenance: 'confirmed_memory' as const,
    result: {
      title: dreams.length === 1 ? `Narración: ${dreams[0].title}` : `Narración de ${dreams.length} sueños`,
      story: parts.join('\n\n'),
      pacingNotes:
        'Compilado localmente con tus propios relatos (versión corregida cuando existe), en orden y por capítulos. Solo se añadieron una frase de bienvenida y otra de cierre.',
    },
  };
}

export function reconstructAlternativeLocally(payload: {
  originalNarrative: string;
  instructions: string;
  lightingMood: string;
  removedElements: string[];
  restoredCharacters: string[];
}) {
  const sentences = splitSentences(payload.originalNarrative);
  const removedF = payload.removedElements.map((e) => fold(e)).filter(Boolean);
  const kept = sentences.filter((s) => !removedF.some((r) => fold(s).includes(r)));
  const removedCount = sentences.length - kept.length;
  const additions: string[] = [];
  if (payload.restoredCharacters.length) {
    additions.push(`En esta versión alternativa también están presentes: ${payload.restoredCharacters.join(', ')}.`);
  }
  if (payload.lightingMood) additions.push(`La luz del lugar es ${payload.lightingMood}.`);
  const dialogues = extractDialogues(payload.originalNarrative);
  return {
    provenance: 'fictional' as const,
    result: {
      title: 'Versión alternativa',
      modifiedNarrative: [...kept, ...additions].join(' '),
      changesSummary: [
        removedCount ? `Se quitaron ${removedCount} oración(es) que mencionaban: ${payload.removedElements.join(', ')}.` : 'No se quitó ninguna oración.',
        payload.restoredCharacters.length ? `Se añadieron personajes: ${payload.restoredCharacters.join(', ')} (ficción).` : '',
        payload.instructions ? `Tus indicaciones: «${payload.instructions}». Edita el texto libremente para aplicarlas: ONIRIA no reescribe por su cuenta.` : '',
      ]
        .filter(Boolean)
        .join(' '),
      suggestedDialogue: dialogues.map((d) => `${d.speaker}: ${d.text}`).join('\n'),
    },
  };
}

// ------------------------------------------------------------------ cinema director

export function directorScriptLocally(payload: {
  dream: DreamRecord;
  memories: MemoryItem[];
  defaultDuration: SceneDuration;
  visualStyle: string;
}) {
  const text = narrativeOf(payload.dream);
  const f = fold(text);
  const light = lightingFromText(f);
  const scenes = scenesOf(text);
  const people = [...extractProperNames(text), ...PERSON_LEXICON.filter(([re]) => re.test(f)).map(([, r]) => r)];
  const places = PLACE_LEXICON.filter((p) => p.re.test(f)).map((p) => p.name);
  const emotions = emotionsOf(f);
  const continuityBible: ContinuityBible = {
    characterTraits:
      [
        ...payload.memories
          .filter((m) => m.category === 'personas')
          .map((m) => `${m.name}: ${m.physicalDescription || m.description || 'sin descripción registrada'}`),
        ...people.filter((p) => !payload.memories.some((m) => fold(m.name) === fold(p))).map((p) => `${p}: sin descripción registrada`),
      ].join(' · ') || 'Sin personajes descritos en el relato.',
    architectureAndSpaces:
      [...payload.memories.filter((m) => m.category === 'casas' || m.category === 'ciudades').map((m) => `${m.name}: ${m.architectureNotes || m.description}`), ...places].join(' · ') ||
      'Lugar no especificado en el relato.',
    lightingAndPalette: `Iluminación ${light.words}. Estilo visual elegido: ${payload.visualStyle || 'libre'}.`,
    spatialContinuity: 'Mantener el orden de los lugares tal como aparecen en el relato.',
  };
  const shotFor = (i: number, hasDialogue: boolean, phenom: boolean) =>
    i === 0 ? 'Plano general de establecimiento, cámara fija.' : phenom ? 'Travelling lento acompañando el fenómeno.' : hasDialogue ? 'Plano medio / contraplano entre quienes hablan.' : 'Plano medio con paneo suave.';
  const result = {
    screenplaySummary: `Guion técnico local de ${scenes.length} escena(s) construido a partir de las oraciones del relato «${payload.dream.title}».`,
    continuityBible,
    scenes: scenes.map((sc, i) => {
      const scText = sc.join(' ');
      const sf = fold(scText);
      const dlg = extractDialogues(scText);
      const phen = PHENOMENA_LEXICON.filter((p) => p.re.test(sf)).map((p) => p.label);
      const anim = ANIMAL_LEXICON.filter((a) => a.re.test(sf)).map((a) => a.name);
      const objs = OBJECT_LEXICON.filter((o) => o.re.test(sf)).map((o) => o.name);
      const emo = emotionsOf(sf);
      return {
        sceneNumber: i + 1,
        title: sc[0].slice(0, 60),
        durationSeconds: payload.defaultDuration,
        storyboardFrame: scText,
        visualReferences: [...PLACE_LEXICON.filter((p) => p.re.test(sf)).map((p) => p.name), ...objs].join(', ') || 'Según el relato.',
        characterDirection: emo.length ? `Emoción escrita en el relato: ${emo.join(', ')}.` : 'Sin emoción explícita en el relato.',
        dialogue: dlg.map((d) => `${d.speaker}: «${d.text}»`).join('\n'),
        gestures: sc.filter((s) => /\b(corr|camin|abraz|mir|grit|llor|vol|sent|abri|cerr)/.test(fold(s))).join(' ') || '—',
        cameraMovement: shotFor(i, dlg.length > 0, phen.length > 0),
        lighting: lightingFromText(sf).words,
        musicCue: (emo[0] ?? emotions[0]) ? `Música acorde a: ${emo[0] ?? emotions[0]}.` : 'Música ambiental suave.',
        sfxCue: [...anim.map((a) => `sonido de ${a}`), weatherFromText(sf) !== 'despejado' ? weatherFromText(sf) : ''].filter(Boolean).join(', ') || 'Ambiente.',
        continuityNote: phen.length ? `Fenómeno onírico: ${phen.join(', ')}.` : 'Continuidad con la escena anterior.',
        externalPrompt: `${payload.visualStyle || 'cinematic dream'} — ${scText} — lighting: ${lightingFromText(sf).words}`.slice(0, 600),
      };
    }),
  };
  return { provenance: 'ai_inference' as const, result };
}

// ------------------------------------------------------------------ 3D worlds

interface WorldObjectDraft {
  id: string;
  kind: EditableObjectKind;
  label: string;
  origin: 'recalled' | 'completed';
  species?: AnimalSpecies;
}

const RING_SLOTS: Array<[number, number]> = [
  [0, -6], [-7, -3], [7, -3], [-4, -11], [4, -11], [-12, -8], [12, -8], [0, -16], [-10, 2], [10, 2], [-16, -14],
  [16, -14], [-6, -20], [6, -20], [-20, -4], [20, -4], [-14, 8], [14, 8], [0, -24], [-22, -18], [22, -18], [-3, 3],
];

function buildWorldDraft(dream: DreamRecord, memories: MemoryItem[]) {
  const text = narrativeOf(dream);
  const f = fold(text);
  const drafts: WorldObjectDraft[] = [];
  const add = (kind: EditableObjectKind, label: string, origin: 'recalled' | 'completed', species?: AnimalSpecies) => {
    if (drafts.length >= 22) return;
    const base = fold(label).replace(/\s+/g, '_').slice(0, 20) || kind;
    let id = `${kind}_${base}`;
    let n = 2;
    while (drafts.some((d) => d.id === id)) id = `${kind}_${base}_${n++}`;
    drafts.push({ id, kind, label, origin, species });
  };
  const places = PLACE_LEXICON.filter((p) => p.re.test(f));
  places.forEach((p, i) => p.world.forEach((k, j) => add(k, j === 0 ? p.name : `${p.name}: ${k.replace(/_/g, ' ')}`, j === 0 || i === 0 ? 'recalled' : 'completed')));
  OBJECT_LEXICON.filter((o) => o.world && o.re.test(f)).forEach((o) => add(o.world!, o.name, 'recalled'));
  const people = [...extractProperNames(text).slice(0, 3), ...PERSON_LEXICON.filter(([re]) => re.test(f)).map(([, r]) => r)].slice(0, 4);
  people.forEach((p) => add('personaje', p, 'recalled'));
  memories.filter((m) => m.category === 'personas' && f.includes(fold(m.name))).forEach((m) => add('personaje', m.name, 'recalled'));
  ANIMAL_LEXICON.filter((a) => a.re.test(f)).forEach((a) => add('animal', a.name, 'recalled', a.species ?? 'ave_pequena'));
  const fillers: EditableObjectKind[] = places.some((p) => p.interior)
    ? ['lampara', 'mueble', 'ventana', 'puerta', 'linterna']
    : ['arbol_frondoso', 'arbusto', 'linterna', 'pasto', 'monolito', 'arbol', 'arco'];
  let k = 0;
  while (drafts.length < 10) add(fillers[k++ % fillers.length], 'Detalle de ambientación', 'completed');
  const phen = PHENOMENA_LEXICON.filter((p) => p.re.test(f));
  if (phen.some((p) => p.physics === 'portalsEnabled')) add('portal', 'Cambio de escena', 'completed');
  return { text, f, drafts, phen, places };
}

function worldPayload(dream: DreamRecord, memories: MemoryItem[]) {
  const { f, drafts, phen, places } = buildWorldDraft(dream, memories);
  const biome = /\b(mar|lago|rio|playa|agua|laguna)/.test(f)
    ? 'lago_esmeralda'
    : places.some((p) => p.category === 'ciudades' || p.interior)
      ? 'ciudad_arcos'
      : 'santuario_niebla';
  const physics: Record<string, boolean> = {};
  phen.forEach((p) => p.physics && (physics[p.physics] = true));
  const objects = drafts.map((d, i) => {
    const [x, z] = RING_SLOTS[i % RING_SLOTS.length];
    return {
      id: d.id,
      kind: d.kind,
      label: d.label,
      x,
      y: 0,
      z,
      rotationY: ((i * 47) % 360) * (Math.PI / 180),
      scale: d.kind === 'montana' ? 2.5 : 1,
      origin: d.origin,
      floating: Boolean(physics.floating && d.kind === 'personaje'),
      characterMeta:
        d.kind === 'animal'
          ? { animalProfile: { species: d.species }, animalBehavior: 'observar' }
          : d.kind === 'personaje'
            ? { animation: 'respirar' }
            : undefined,
    };
  });
  const firstThree = objects.filter((o) => o.origin === 'recalled').slice(0, 3);
  return {
    sceneName: `Mundo 3D: ${dream.title || 'Sueño'}`,
    worldSummary: `Reconstrucción local a partir de palabras del relato (${places.map((p) => p.name).join(', ') || 'lugar no especificado'}). Objetos «recordados» aparecen en tu texto; los «completados» solo ambientan.`,
    biome,
    lightingPreset: lightingFromText(f).world,
    weather: weatherFromText(f),
    fogDensity: /\b(niebla|neblina|bruma)/.test(f) ? 0.045 : 0.02,
    terrain: {
      roughness: 0.4,
      hillScale: /\b(cerro|montana|sierra)/.test(f) ? 1.6 : 0.6,
      waterLevel: biome === 'lago_esmeralda' ? 0.2 : -1,
      surfaceType: places.some((p) => p.interior) ? 'wood' : biome === 'ciudad_arcos' ? 'stone' : 'grass',
    },
    physics,
    objects,
    pointsOfInterest: firstThree.map((o) => ({ name: o.label, x: o.x, y: 1.5, z: o.z, note: 'Elemento mencionado en tu relato.' })),
  };
}

export function dreamToWorldLocally(payload: { dream: DreamRecord; memories: MemoryItem[] }): { provenance: 'ai_inference'; scene: ExplorerSceneState } {
  const validation = validateAndSanitizeDreamWorld(worldPayload(payload.dream, payload.memories), {
    dreamId: payload.dream.id,
    fallbackName: `Mundo 3D: ${payload.dream.title || 'Sueño reconstruido'}`,
    provenance: 'ai_inference',
  });
  if (!validation.valid || !validation.scene) throw new Error(validation.error || 'No se pudo construir el mundo 3D local.');
  return { provenance: 'ai_inference', scene: validation.scene };
}

const VERB_ANIMATION: Array<[RegExp, string]> = [
  [/\b(corr(ia|i|imos|ian|o|er))/, 'correr'],
  [/\b(camin(aba|e|amos|o|ar))/, 'caminar'],
  [/\b(sent(e|aba|ado|ada|amos)|me sente)/, 'sentarse'],
  [/\b(abraz)/, 'abrazar'],
  [/\b(llor)/, 'llorar'],
  [/\b(re(i|ia|imos)|carcaj)/, 'reir'],
  [/\b(salud)/, 'saludar'],
  [/\b(senal|apunt)/, 'senalar'],
  [/\b(acost|dormi)/, 'acostarse'],
  [/\b(dij|hablab|platic|pregunt|grit)/, 'conversar'],
  [/\b(mir(aba|e|o)|observ)/, 'mirar'],
];

export function dreamToExperienceLocally(payload: { dream: DreamRecord; memories: MemoryItem[] }): { provenance: 'ai_inference'; scene: ExplorerSceneState } {
  const world = worldPayload(payload.dream, payload.memories);
  const text = narrativeOf(payload.dream);
  const actors = world.objects.filter((o) => o.kind === 'personaje' || o.kind === 'animal');
  const scenes = scenesOf(text);
  let t = 0;
  const events = scenes.slice(0, 8).map((sc, i) => {
    const scText = sc.join(' ');
    const sf = fold(scText);
    const mentioned = actors.filter((a) => sf.includes(fold(a.label).split(' ')[0]));
    const cast = (mentioned.length ? mentioned : actors.slice(0, 2)).map((a) => a.id);
    const anim = VERB_ANIMATION.find(([re]) => re.test(sf))?.[1] ?? 'respirar';
    const animations: Record<string, string> = {};
    cast.forEach((id) => {
      const isAnimal = actors.find((a) => a.id === id)?.kind === 'animal';
      animations[id] = isAnimal ? (anim === 'correr' ? 'correr' : 'observar') : anim;
    });
    const dlg = extractDialogues(scText)[0];
    const speaker = dlg ? actors.find((a) => a.kind === 'personaje' && fold(dlg.speaker).includes(fold(a.label).split(' ')[0])) ?? actors.find((a) => a.kind === 'personaje') : undefined;
    const phen = PHENOMENA_LEXICON.find((p) => p.special && p.re.test(sf));
    const duration = Math.min(14, Math.max(4, Math.round(scText.length / 18)));
    const target = actors.find((a) => cast.includes(a.id)) ?? world.objects[0];
    const ev = {
      id: `ev_${i + 1}`,
      sceneName: `Escena ${i + 1}`,
      title: sc[0].slice(0, 80),
      startTime: t,
      duration,
      actorIds: cast,
      animations,
      provenance: 'confirmed_memory',
      dialogue: dlg && speaker ? { speakerActorId: speaker.id, speakerName: speaker.label, text: dlg.text, emotion: 'neutral' } : undefined,
      ambientEffects: { lightingPreset: lightingFromText(sf).world, weather: weatherFromText(sf), ambientNote: scText.slice(0, 120) },
      cameraCue: target ? { x: target.x + 4, y: 2.2, z: target.z + 6, lookAtX: target.x, lookAtY: 1.2, lookAtZ: target.z, fov: 50, label: i === 0 ? 'Establecimiento' : 'Seguimiento' } : undefined,
      specialEffect: phen ? { type: phen.special, targetActorIds: cast, intensity: 0.7, note: phen.label } : undefined,
    };
    t += duration;
    return ev;
  });
  const validation = validateAndSanitizeDreamExperience(
    { world, events, defaultExperienceMode: events.length ? 'recreacion_interactiva' : 'exploracion_libre' },
    { dreamId: payload.dream.id, fallbackName: `Experiencia viva: ${payload.dream.title || 'Sueño'}` }
  );
  if (!validation.valid || !validation.scene) throw new Error(validation.error || 'No se pudo construir la experiencia local.');
  return { provenance: 'ai_inference', scene: validation.scene };
}

// ------------------------------------------------------------------ 2D cartoon

const CARTOON_ANIM: Array<[RegExp, string]> = [
  [/\b(camin|corr|lleg|entr)/, 'caminar'],
  [/\b(sent)/, 'sentarse'],
  [/\b(levant|par(e|o))/, 'levantarse'],
  [/\b(dij|hablab|platic|pregunt|grit|respond)/, 'conversar'],
  [/\b(senal|apunt)/, 'senalar'],
  [/\b(dio|entreg|regal)/, 'entregar_objeto'],
  [/\b(agarr|tom(e|o)|sostu)/, 'sujetar_objeto'],
  [/\b(voltee|gir)/, 'girar'],
];
const CARTOON_EXPR: Array<[RegExp, string]> = [
  [/\b(miedo|asust|terror|panico)/, 'asustado'],
  [/\b(triste|llor)/, 'triste'],
  [/\b(enoj|furi|coraje)/, 'enojado'],
  [/\b(feliz|alegr|content)/, 'feliz'],
  [/\b(sorpre|asombr)/, 'sorprendido'],
  [/\b(confund|extran|rar)/, 'confundido'],
  [/\b(risa|re(i|ia)|carcaj)/, 'risa'],
  [/\b(cansad)/, 'cansado'],
  [/\b(preocup|angust)/, 'preocupado'],
];

export function dreamToCartoonLocally(payload: {
  dream: DreamRecord;
  characters: CartoonCharacterProfile[];
  aspectRatio?: CartoonAspectRatio;
}): { provenance: 'ai_inference'; production: CartoonProduction } {
  const text = narrativeOf(payload.dream);
  const f = fold(text);
  const place = PLACE_LEXICON.find((p) => p.re.test(f));
  const sceneId = place?.cartoonScene ?? 'naturaleza';
  const names = extractProperNames(text).map(fold);
  const castMatches = payload.characters.filter((c) => names.some((n) => fold(c.name).includes(n)) || f.includes(fold(c.name)));
  const cast = (castMatches.length ? castMatches : payload.characters.slice(0, 2)).slice(0, 4);
  const missingAssets = extractProperNames(text)
    .filter((n) => !payload.characters.some((c) => fold(c.name).includes(fold(n))))
    .slice(0, 4)
    .map((n) => ({ kind: 'character', name: n, reason: 'Personaje del relato sin ficha 2D.', suggestedFallback: cast[0]?.name ?? 'Personaje genérico' }));
  if (!place) missingAssets.push({ kind: 'scene', name: 'Lugar no especificado', reason: 'El relato no menciona un lugar reconocible.', suggestedFallback: 'naturaleza' });
  const scenes = scenesOf(text).slice(0, 7);
  let t = 0;
  const events = scenes.map((sc, i) => {
    const scText = sc.join(' ');
    const sf = fold(scText);
    const anim = CARTOON_ANIM.find(([re]) => re.test(sf))?.[1] ?? 'reposo';
    const expr = CARTOON_EXPR.find(([re]) => re.test(sf))?.[1] ?? 'neutral';
    const dlg = extractDialogues(scText)[0];
    const speaker = dlg ? cast.find((c) => fold(dlg.speaker).includes(fold(c.name).split(' ')[0])) ?? cast[0] : undefined;
    const duration = Math.min(5, Math.max(2.2, scText.length / 40));
    const animations: Record<string, string> = {};
    const expressions: Record<string, string> = {};
    const destinations: Record<string, { x: number }> = {};
    cast.forEach((c, j) => {
      animations[c.id] = speaker && speaker.id !== c.id ? 'reposo' : anim;
      expressions[c.id] = expr;
      if (anim === 'caminar') destinations[c.id] = { x: 300 + ((i + j) % 4) * 220 };
    });
    const ev = {
      title: sc[0].slice(0, 70),
      startTime: t,
      duration,
      provenance: 'confirmed_memory',
      animations,
      expressions,
      destinations,
      dialogue: dlg && speaker ? { speakerActorId: speaker.id, speakerName: speaker.name, text: dlg.text } : undefined,
    };
    t += duration;
    return ev;
  });
  const shots = ['plano_general', 'plano_medio', 'primer_plano', 'plano_medio', 'plano_general', 'primer_plano'];
  const cameraTrack = events.slice(0, 6).map((ev, i) => ({
    startTime: ev.startTime,
    duration: ev.duration,
    shot: shots[i % shots.length],
    focusX: 640,
    focusY: 400,
    label: ev.title.slice(0, 40),
    followActorId: ev.dialogue?.speakerActorId,
  }));
  const production = validateAndSanitizeCartoonProduction(
    {
      title: `Caricatura 2D: ${payload.dream.title || 'Sueño'}`,
      summary: 'Producción armada localmente a partir de las oraciones del relato (sin IA externa).',
      sceneId,
      lightingMood: /\b(noche|oscur)/.test(f) ? 'noche_onirica' : /\b(atardecer|tarde)/.test(f) ? 'atardecer_dorado' : sceneId === 'restaurante' ? 'calido_restaurante' : 'luz_dia',
      duration: t,
      characterIds: cast.map((c) => c.id),
      events,
      cameraTrack,
      missingAssets,
      props: [],
    },
    {
      dreamId: payload.dream.id,
      fallbackTitle: `Caricatura 2D: ${payload.dream.title || 'Sueño dirigido'}`,
      availableCharacters: payload.characters,
      defaultAspectRatio: payload.aspectRatio === '9:16' ? '9:16' : '16:9',
    }
  );
  return { provenance: 'ai_inference', production };
}
