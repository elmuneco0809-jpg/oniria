/**
 * ONIRIA LOCAL INTELLIGENCE — Spanish text tools (pure, offline, deterministic).
 *
 * Linguistic correction here is deliberately conservative: it fixes spacing, capitalization,
 * punctuation, chat abbreviations and a curated list of unambiguous missing accents.
 * It never rewrites meaning. The original narrative is always preserved separately.
 */
import { ABBREVIATION_FIXES, ACCENT_FIXES, KNOWN_PLACE_NAMES } from './lexicon';

export function fold(text: string): string {
  return text
    .toLowerCase()
    .normalize('NFD')
    .replace(/[̀-ͯ]/g, '')
    .replace(/[^a-z0-9ñ\s]/g, ' ')
    .replace(/\s+/g, ' ')
    .trim();
}

/** Splits Spanish text into sentences, keeping punctuation. */
export function splitSentences(text: string): string[] {
  return (text.replace(/\s+/g, ' ').match(/[^.!?…]+(?:[.!?…]+|$)/g) ?? [])
    .map((s) => s.trim())
    .filter((s) => /[\p{L}\d]/u.test(s));
}

/** Matches whole words, including words that start or end with accented letters (\b is ASCII-only in JS). */
const WORD_RE = /(?<![\p{L}\p{M}])[\p{L}\p{M}]+(?![\p{L}\p{M}])/gu;

/** Lowercase-insensitive key without diacritics (ñ → n), as used by KNOWN_PLACE_NAMES. */
function placeKey(word: string): string {
  return word.toLowerCase().normalize('NFD').replace(/[\u0300-\u036f]/g, '');
}

/** True when the name is a well-known place (city, state, country) rather than a person. */
export function isKnownPlaceName(name: string): boolean {
  return Boolean(KNOWN_PLACE_NAMES[placeKey(name.trim())]);
}

function preserveCase(original: string, replacement: string): string {
  if (original[0] && original[0] === original[0].toUpperCase() && original[0] !== original[0].toLowerCase()) {
    return replacement[0].toUpperCase() + replacement.slice(1);
  }
  return replacement;
}

export interface CorrectionReport {
  text: string;
  changes: Array<{ from: string; to: string; reason: string }>;
}

/** Conservative orthographic and punctuation correction. */
export function correctSpanishText(input: string): CorrectionReport {
  const changes: CorrectionReport['changes'] = [];
  let text = (input || '').replace(/\r\n/g, '\n');

  // Spacing
  const beforeSpacing = text;
  text = text
    .replace(/[ \t]+/g, ' ')
    .replace(/ ([,.;:!?])/g, '$1')
    .replace(/([,;:])(?=[^\s\d])/g, '$1 ')
    .replace(/([.!?])(?=[A-ZÁÉÍÓÚÑa-záéíóúñ¿¡])/g, '$1 ')
    .replace(/\.{4,}/g, '...')
    .replace(/([!?])\1{2,}/g, '$1$1')
    .replace(/,{2,}/g, ',');
  if (beforeSpacing !== text) changes.push({ from: '·', to: '·', reason: 'Espacios y signos de puntuación' });

  // Chat abbreviations and safe accents (word by word, case-preserving)
  text = text.replace(WORD_RE, (word) => {
    const lower = word.toLowerCase();
    const abbr = ABBREVIATION_FIXES[lower];
    if (abbr && word.length <= 3) {
      changes.push({ from: word, to: abbr, reason: 'Abreviatura' });
      return preserveCase(word, abbr);
    }
    const acc = ACCENT_FIXES[lower];
    if (acc && acc !== lower) {
      changes.push({ from: word, to: preserveCase(word, acc), reason: 'Acento faltante' });
      return preserveCase(word, acc);
    }
    const place = KNOWN_PLACE_NAMES[placeKey(word)];
    if (place && place !== word) {
      changes.push({ from: word, to: place, reason: 'Nombre de lugar' });
      return place;
    }
    return word;
  });

  // Phrase-level accents that are only safe in context.
  const phraseFixes: Array<[RegExp, string]> = [
    [/\b(mi|tu|su) mama\b/gi, '$1 mamá'],
    [/\b(mi|tu|su) papa\b/gi, '$1 papá'],
    [/\bmas (grande|pequeñ[oa]|rápido|lento|alto|bajo|tarde|temprano)\b/gi, 'más $1'],
  ];
  // Interrogative words right after an opening question mark always carry an accent.
  const INTERROGATIVES: Record<string, string> = {
    donde: 'dónde', adonde: 'adónde', que: 'qué', como: 'cómo', cuando: 'cuándo', quien: 'quién', quienes: 'quiénes',
    cual: 'cuál', cuales: 'cuáles', cuanto: 'cuánto', cuanta: 'cuánta', cuantos: 'cuántos', cuantas: 'cuántas',
  };
  text = text.replace(/¿(\s*)(?:(por|a|de|en|con|para|hacia|desde)\s+)?([\p{L}]+)(?![\p{L}])/giu, (m, sp, prep, word) => {
    const fixed = INTERROGATIVES[word.toLowerCase()];
    if (!fixed) return m;
    const out = `¿${sp}${prep ? `${prep} ` : ''}${preserveCase(word, fixed)}`;
    if (out !== m) changes.push({ from: m, to: out, reason: 'Acento en pregunta' });
    return out;
  });
  // Speech verb right after a dialogue dash is a third-person past: «—Ven —pregunto mi mamá» → «preguntó».
  const INCISO_VERBS: Record<string, string> = {
    pregunto: 'preguntó', grito: 'gritó', contesto: 'contestó', respondio: 'respondió', susurro: 'susurró',
    murmuro: 'murmuró', exclamo: 'exclamó', insistio: 'insistió', anadio: 'añadió', añadio: 'añadió', repitio: 'repitió',
  };
  text = text.replace(/([—–]\s*|(?:^|\s)-\s*)(?:(me|le|nos|les|te)\s+)?([\p{L}]+)(?![\p{L}])/gimu, (m, dash, pron, verb, offset: number) => {
    const fixed = INCISO_VERBS[verb.toLowerCase()];
    if (!fixed || /^\s+yo(?![\p{L}])/iu.test(text.slice(offset + m.length))) return m;
    changes.push({ from: verb, to: fixed, reason: 'Acento en verbo de diálogo' });
    return `${dash}${pron ? `${pron} ` : ''}${fixed}`;
  });
  // "tu" closing a clause is the pronoun: «¿Quién eres tu?» → «tú».
  text = text.replace(/(?<![\p{L}])(tu|Tu)(?=\s*[?!.,;])/gu, (m) => {
    const out = m === 'Tu' ? 'Tú' : 'tú';
    changes.push({ from: m, to: out, reason: 'Acento según contexto' });
    return out;
  });
  // "¿Dónde estas?" → "estás": the verb right after an interrogative.
  text = text.replace(/(¿\s*(?:Dónde|dónde|Cómo|cómo|Qué|qué|Quién|quién|Cuándo|cuándo)\s+)(esta|estas|estan)(?![\p{L}])/gu, (m, pre, verb) => {
    const fixed = ({ esta: 'está', estas: 'estás', estan: 'están' } as Record<string, string>)[verb];
    changes.push({ from: verb, to: fixed, reason: 'Acento según contexto' });
    return pre + fixed;
  });
  for (const [re, rep] of phraseFixes) {
    text = text.replace(re, (m, ...args) => {
      const out = m.replace(re, rep);
      if (out !== m) changes.push({ from: m, to: out, reason: 'Acento según contexto' });
      void args;
      return out;
    });
  }

  // Capitalize the first letter of the text and of each sentence.
  text = text.replace(/(^\s*[¿¡"«]?\s*)([a-záéíóúñ])/u, (_m, pre, ch) => pre + ch.toUpperCase());
  text = text.replace(/([.!?]\s+[¿¡"«]?)([a-záéíóúñ])/gu, (_m, pre, ch) => pre + ch.toUpperCase());
  // "yo" pronoun alone stays lowercase; capitalize standalone "i" typos is not Spanish — skip.

  // Opening question/exclamation marks for sentences that end with ? or ! but lack them.
  text = text.replace(/(^|[.!?]\s+)([^¿¡.!?\n][^.!?\n]*?)([?!])/g, (m, pre, body, end) => {
    if (body.includes(end === '?' ? '¿' : '¡')) return m;
    const open = end === '?' ? '¿' : '¡';
    changes.push({ from: body + end, to: open + body + end, reason: 'Signo de apertura' });
    return `${pre}${open}${body}${end}`;
  });

  // Final period
  const trimmed = text.trim();
  if (trimmed && !/[.!?…"»)]$/.test(trimmed)) {
    text = trimmed + '.';
    changes.push({ from: '', to: '.', reason: 'Punto final' });
  } else {
    text = trimmed;
  }
  return { text, changes };
}

/** Groups sentences into paragraphs at scene-change markers, ~4 sentences max per paragraph. */
export function organizeParagraphs(text: string, sceneJump: RegExp): string {
  const paragraphs = text.split(/\n{2,}/);
  const out: string[] = [];
  for (const para of paragraphs) {
    const sentences = splitSentences(para);
    let current: string[] = [];
    for (const s of sentences) {
      const startsNewScene = sceneJump.test(fold(s).slice(0, 40));
      if (current.length && (startsNewScene || current.length >= 4)) {
        out.push(current.join(' '));
        current = [];
      }
      current.push(s);
    }
    if (current.length) out.push(current.join(' '));
  }
  return out.join('\n\n');
}

export interface ExtractedDialogue {
  speaker: string;
  text: string;
}

const SPEECH_VERBS =
  'dijo|dec[ií]a|grit[oó]|gritaba|pregunt[oó]|preguntaba|susurr[oó]|susurraba|contest[oó]|respondi[oó]|murmur[oó]|exclam[oó]|insisti[oó]|a[ñn]adi[oó]|repiti[oó]|llam[oó]|llor[oó]|ri[oó]|dije|grit[eé]|pregunt[eé]|respond[ií]|contest[eé]|susurr[eé]|murmur[eé]';
const FIRST_PERSON_VERB = /^(dije|grit[eé]|pregunt[eé]|respond[ií]|contest[eé]|susurr[eé]|murmur[eé])$/i;
const VERB_FIRST_INCISO = new RegExp(`^(?:me|le|nos|les|te)?\\s*(${SPEECH_VERBS})(?![\\p{L}])\\s*([^,.;:!?—–]*)`, 'iu');
const SPEAKER_FIRST_INCISO = new RegExp(`^([^,.;:!?—–]{2,40}?)\\s+(?:me|le|nos|les|te)?\\s*(${SPEECH_VERBS})(?![\\p{L}])`, 'iu');

function speakerFromInciso(inciso: string): string | null {
  const t = inciso.trim();
  const vf = t.match(VERB_FIRST_INCISO);
  if (vf) {
    if (FIRST_PERSON_VERB.test(vf[1])) return 'Yo';
    const who = vf[2]
      .split(/\s+(?:y|mientras|con|sin|desde|antes|después|al|muy|en voz)\s+/i)[0]
      .trim()
      .split(/\s+/)
      .slice(0, 4)
      .join(' ');
    return who || null;
  }
  const sf = t.match(SPEAKER_FIRST_INCISO);
  if (sf && /^[\p{Ll}]/u.test(t)) return sf[1].trim();
  return null;
}

/**
 * Spanish dash dialogue: «—¿Dónde estás? —preguntó mi mamá—. Ven.» Handles dialogue that opens at
 * the start of a line or after a finished sentence, incisos with the speaker, and closing dashes.
 */
function extractDashDialogues(text: string): ExtractedDialogue[] {
  const out: ExtractedDialogue[] = [];
  for (const rawLine of text.split('\n')) {
    const line = rawLine
      .replace(/^\s*[-–]\s*/, '—')
      .replace(/([.!?…:"»]\s*)[-–](?=\s*[¿¡\p{L}])/gu, '$1—')
      .replace(/(\s)[-–](?=[¿¡\p{L}])/gu, '$1—')
      .replace(/([\p{L}.!?,])[-–](?=\s)/gu, '$1—')
      .replace(/–/g, '—');
    if (!line.includes('—')) continue;
    const parts = line.split('—');
    const lead = parts[0].trim();
    // The first dash must open a dialogue: line start, or right after a finished sentence or colon.
    if (lead && !/[.!?…:"»]$/.test(lead)) continue;
    let expectSpeech = true;
    let turn: ExtractedDialogue[] = [];
    let turnSpeaker = '';
    const closeTurn = () => {
      out.push(...turn);
      turn = [];
      turnSpeaker = '';
    };
    for (let i = 1; i < parts.length; i++) {
      const leadPunct = parts[i].trim().match(/^[.,;]/)?.[0] ?? '';
      const trimmed = parts[i].trim().replace(/^[.,;]\s*/, '');
      if (!trimmed) continue;
      if (expectSpeech) {
        const last = turn[turn.length - 1];
        if (last) {
          // A chunk right after a closing dash continues the same speaker's line: «—Hola —dijo Ana—. ¿Vienes?»
          const glue = leadPunct && !/[.!?…,;]$/.test(last.text) ? leadPunct : '';
          last.text = `${last.text}${glue} ${trimmed}`;
        } else {
          turn.push({ speaker: turnSpeaker, text: trimmed });
        }
        expectSpeech = false;
        continue;
      }
      // After a speech chunk: lowercase start = inciso (narration naming the speaker); otherwise a new turn.
      if (/^[\p{Ll}]/u.test(trimmed)) {
        const who = speakerFromInciso(trimmed);
        if (who) {
          turnSpeaker = who;
          for (const d of turn) if (!d.speaker) d.speaker = who;
        }
        // If the inciso finishes a sentence and narration follows, the next dash opens a new turn.
        if (/[.!?…]\s*\S/.test(trimmed)) closeTurn();
        expectSpeech = true;
        continue;
      }
      closeTurn();
      turn.push({ speaker: '', text: trimmed });
      expectSpeech = false;
    }
    closeTurn();
  }
  return out;
}

/** Finds dialogues written with quotes, dashes or reported speech ("me dijo: ..."). */
export function extractDialogues(text: string): ExtractedDialogue[] {
  const out: ExtractedDialogue[] = [];
  const seen = new Set<string>();
  const push = (speaker: string, line: string) => {
    const t = line.trim().replace(/^[—–-]\s*/, '');
    if (t.length < 2 || seen.has(t)) return;
    seen.add(t);
    out.push({ speaker: speaker.trim() || 'Voz en el sueño', text: t });
  };
  // Pattern: X me dijo: "..."  /  X dijo "..."
  const reported =
    /(?:^|[.!?]\s+|,\s*)([A-ZÁÉÍÓÚÑ][\p{L}]+(?:\s[A-ZÁÉÍÓÚÑ][\p{L}]+)?|mi \p{L}+|el \p{L}+|la \p{L}+|alguien|yo)\s+(?:me\s+|le\s+|nos\s+|les\s+)?(?:dijo|decía|gritó|gritaba|preguntó|susurró|contestó|respondió|dije|grité|pregunté)[:,]?\s*[«"“]([^»"”]+)[»"”]/giu;
  let m: RegExpExecArray | null;
  while ((m = reported.exec(text))) push(m[1].toLowerCase() === 'yo' ? 'Yo' : m[1], m[2]);
  // Any remaining quoted speech
  const quoted = /[«"“]([^»"”]{2,300})[»"”]/g;
  while ((m = quoted.exec(text))) push('Voz en el sueño', m[1]);
  // Dash dialogue (line-initial or inline after a finished sentence)
  for (const d of extractDashDialogues(text)) push(d.speaker, d.text);
  return out.slice(0, 24);
}

const NAME_STOPWORDS = new Set(
  [
    'El', 'La', 'Los', 'Las', 'Un', 'Una', 'Yo', 'Me', 'Mi', 'Mis', 'Tu', 'Su', 'De', 'Del', 'En', 'Y', 'O', 'Pero',
    'Luego', 'Después', 'Entonces', 'Cuando', 'Que', 'Qué', 'Había', 'Estaba', 'Era', 'Soñé', 'Sueño', 'Hoy', 'Ayer',
    'Anoche', 'De', 'Al', 'Por', 'Para', 'Con', 'Sin', 'No', 'Sí', 'Si', 'Todo', 'Todos', 'Nada', 'Algo', 'Alguien',
    'Ahí', 'Allí', 'Aquí', 'Recuerdo', 'Fue', 'Fui', 'Fuimos', 'Iba', 'Íbamos', 'Estábamos', 'Tenía', 'Así', 'Ya',
    'Lunes', 'Martes', 'Miércoles', 'Jueves', 'Viernes', 'Sábado', 'Domingo', 'Bueno', 'Pues', 'Como', 'Cómo',
    'Fragmento', 'Hola', 'Dios', 'Ok', 'Al', 'Ella', 'Él', 'Ellos', 'Nosotros', 'Quién', 'Dónde',
  ]
);

/** Proper names (capitalized words not at sentence start, or repeated names). */
export function extractProperNames(text: string): string[] {
  const names = new Map<string, number>();
  const sentences = splitSentences(text);
  for (const s of sentences) {
    const words = s.split(/\s+/);
    words.forEach((raw, idx) => {
      const w = raw.replace(/^[¿¡"«(]+|[.,;:!?"»)]+$/g, '');
      if (!/^[A-ZÁÉÍÓÚÑ][a-záéíóúñü]{1,}$/.test(w)) return;
      if (NAME_STOPWORDS.has(w)) return;
      if (idx === 0) return; // sentence start is ambiguous
      names.set(w, (names.get(w) ?? 0) + 1);
    });
  }
  // Join consecutive capitalized words ("Juan Pablo", "Buenos Aires")
  const joined = new Map<string, number>();
  const re = /(?<![.!?]\s)\b([A-ZÁÉÍÓÚÑ][a-záéíóúñü]+(?:\s(?:de\s)?[A-ZÁÉÍÓÚÑ][a-záéíóúñü]+)+)\b/g;
  let m: RegExpExecArray | null;
  while ((m = re.exec(text))) {
    const first = m[1].split(' ')[0];
    if (NAME_STOPWORDS.has(first)) continue;
    joined.set(m[1], (joined.get(m[1]) ?? 0) + 1);
  }
  const all = [...joined.keys()];
  for (const n of names.keys()) {
    if (!all.some((j) => j.split(' ').includes(n))) all.push(n);
  }
  return all.slice(0, 20);
}

/** Simple cosine similarity over folded word frequency vectors (stopwords removed). */
const STOPWORDS = new Set(
  'de la que el en y a los se del las un por con no una su para es al lo como mas pero sus le ya o este si porque esta entre cuando muy sin sobre tambien me hasta hay donde quien desde todo nos durante todos uno les ni contra otros ese eso ante ellos e esto mi antes algunos que unos yo otro otras otra el tanto esa estos mucho quienes nada muchos cual poco ella estar estas algunas algo nosotros mis tu te ti tus ellas nosotras vosotros os era eran estaba estaban habia fue fui iba sone sueno'.split(
    ' '
  )
);

export function contentTokens(text: string): string[] {
  return fold(text)
    .split(' ')
    .filter((w) => w.length > 2 && !STOPWORDS.has(w))
    .map((w) => w.replace(/(es|s)$/, ''));
}

export function cosineSimilarity(a: string, b: string): number {
  const va = new Map<string, number>();
  const vb = new Map<string, number>();
  for (const t of contentTokens(a)) va.set(t, (va.get(t) ?? 0) + 1);
  for (const t of contentTokens(b)) vb.set(t, (vb.get(t) ?? 0) + 1);
  let dot = 0;
  for (const [k, v] of va) dot += v * (vb.get(k) ?? 0);
  const na = Math.sqrt([...va.values()].reduce((s, v) => s + v * v, 0));
  const nb = Math.sqrt([...vb.values()].reduce((s, v) => s + v * v, 0));
  return na && nb ? dot / (na * nb) : 0;
}

export function sharedTokens(a: string, b: string, limit = 8): string[] {
  const sb = new Set(contentTokens(b));
  const out: string[] = [];
  for (const t of contentTokens(a)) if (sb.has(t) && !out.includes(t)) out.push(t);
  return out.slice(0, limit);
}
