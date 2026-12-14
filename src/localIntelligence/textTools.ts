/**
 * ONIRIA LOCAL INTELLIGENCE — Spanish text tools (pure, offline, deterministic).
 *
 * Linguistic correction here is deliberately conservative: it fixes spacing, capitalization,
 * punctuation, chat abbreviations and a curated list of unambiguous missing accents.
 * It never rewrites meaning. The original narrative is always preserved separately.
 */
import { ABBREVIATION_FIXES, ACCENT_FIXES } from './lexicon';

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
  text = text.replace(/\b[\p{L}]+\b/gu, (word) => {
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
    return word;
  });

  // Phrase-level accents that are only safe in context.
  const phraseFixes: Array<[RegExp, string]> = [
    [/\b(mi|tu|su) mama\b/gi, '$1 mamá'],
    [/\b(mi|tu|su) papa\b/gi, '$1 papá'],
    [/\bmas (grande|pequeñ[oa]|rápido|lento|alto|bajo|tarde|temprano)\b/gi, 'más $1'],
    [/\bse rio\b/gi, 'se rio'],
  ];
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
  // Dash dialogue lines
  for (const line of text.split('\n')) {
    const d = line.match(/^\s*[—–-]\s*(.+)$/);
    if (d) push('Voz en el sueño', d[1]);
  }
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
