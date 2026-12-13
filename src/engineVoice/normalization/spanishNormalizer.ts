/**
 * FER NEURAL VOICE ENGINE — Spanish text normalization (pure, offline).
 *
 * Turns free text (numbers, dates, times, money, abbreviations, symbols, emojis, laughter)
 * into speakable Latin American Spanish before phonemization.
 *
 * Policy (ONIRIA protocol): profanity and regional expressions are NEVER censored or replaced.
 * The normalizer only changes how symbols and digits are read aloud.
 */
import { MONTH_NAMES, decimalToSpanish, integerToSpanish, ordinalToSpanish, yearToSpanish } from './spanishNumbers';

export type SpanishDialect = 'es_MX' | 'es_MX_michoacan' | 'es_AR' | 'es_CO' | 'es_419';

export interface PronunciationEntry {
  /** Word as written (case-insensitive, whole word). */
  word: string;
  /** Respelling in regular Spanish orthography, e.g. "Jalogüin". Takes priority over IPA. */
  respelling?: string;
  /** Raw IPA in eSpeak style ("ˈola"). Used verbatim by the phonemizer. */
  ipa?: string;
}

export interface NormalizeOptions {
  dialect?: SpanishDialect;
  /** User-defined pronunciations (FER Voice Studio → Pronunciaciones). */
  lexicon?: PronunciationEntry[];
}

export type SentenceKind = 'statement' | 'question' | 'exclamation';

export interface NormalizedSentence {
  text: string;
  kind: SentenceKind;
}

/** Placeholder wrapping raw IPA so the phonemizer can pass it through untouched. */
export const IPA_OPEN = '⟦';
export const IPA_CLOSE = '⟧';

const CURRENCY_WORD: Record<SpanishDialect, [string, string]> = {
  es_MX: ['peso', 'pesos'],
  es_MX_michoacan: ['peso', 'pesos'],
  es_AR: ['peso', 'pesos'],
  es_CO: ['peso', 'pesos'],
  es_419: ['peso', 'pesos'],
};

/** Abbreviations read in full. Keys are matched as whole tokens (case-sensitive unless lowercased). */
const ABBREVIATIONS: Array<[RegExp, string]> = [
  [/\bSr\.(?=\s|$)/g, 'señor'],
  [/\bSra\.(?=\s|$)/g, 'señora'],
  [/\bSrta\.(?=\s|$)/g, 'señorita'],
  [/\bDr\.(?=\s|$)/g, 'doctor'],
  [/\bDra\.(?=\s|$)/g, 'doctora'],
  [/\bLic\.(?=\s|$)/g, 'licenciado'],
  [/\bIng\.(?=\s|$)/g, 'ingeniero'],
  [/\bProf\.(?=\s|$)/g, 'profesor'],
  [/\bProfa\.(?=\s|$)/g, 'profesora'],
  [/\bUd\.(?=\s|$)/g, 'usted'],
  [/\bUds\.(?=\s|$)/g, 'ustedes'],
  [/\bDña\.(?=\s|$)/g, 'doña'],
  [/\bGral\.(?=\s|$)/g, 'general'],
  [/\bCd\.(?=\s|$)/g, 'ciudad'],
  [/\bAv\.(?=\s|$)/g, 'avenida'],
  [/\bCol\.(?=\s|$)/g, 'colonia'],
  [/\bNo\.(?=\s*\d)/g, 'número'],
  [/\bnúm\.(?=\s|$)/gi, 'número'],
  [/\bEE\.\s?UU\.?/g, 'Estados Unidos'],
  [/\bEUA\b/g, 'Estados Unidos'],
  [/\bCDMX\b/g, 'Ciudad de México'],
  [/\bp\.\s?ej\./gi, 'por ejemplo'],
  [/\betc\./gi, 'etcétera'],
  [/\baprox\./gi, 'aproximadamente'],
  [/\bpág\./gi, 'página'],
  [/\bvs\.?(?=\s)/gi, 'contra'],
  [/\bq\b/gi, 'que'],
  [/\bxq\b/gi, 'porque'],
  [/\bpq\b/gi, 'porque'],
  [/\btmb\b/gi, 'también'],
  [/\btb\b/gi, 'también'],
  [/\bpa'(?=\s|$)/gi, 'pa'],
  [/\bd\b(?=\s)/g, 'de'],
];

/** Unit abbreviations after a number. */
const UNITS: Array<[RegExp, [string, string]]> = [
  [/^km\/h$/i, ['kilómetro por hora', 'kilómetros por hora']],
  [/^km$/i, ['kilómetro', 'kilómetros']],
  [/^m$/, ['metro', 'metros']],
  [/^cm$/i, ['centímetro', 'centímetros']],
  [/^mm$/i, ['milímetro', 'milímetros']],
  [/^kg$/i, ['kilo', 'kilos']],
  [/^g$/, ['gramo', 'gramos']],
  [/^l$/i, ['litro', 'litros']],
  [/^ml$/i, ['mililitro', 'mililitros']],
  [/^(h|hr|hrs|hora|horas)$/i, ['hora', 'horas']],
  [/^(min|mins)$/i, ['minuto', 'minutos']],
  [/^(s|seg|segs)$/i, ['segundo', 'segundos']],
  [/^(mb)$/i, ['megabyte', 'megabytes']],
  [/^(gb)$/i, ['gigabyte', 'gigabytes']],
  [/^°c$/i, ['grado centígrado', 'grados centígrados']],
];

/**
 * Words whose spelling does not follow regular Spanish rules (Nahuatl/Purépecha "x", "tz",
 * English loanwords common in Mexican speech). Respellings use regular Spanish orthography.
 */
const REGIONAL_LEXICON: Record<string, string> = {
  méxico: 'méjico',
  mexicano: 'mejicano',
  mexicana: 'mejicana',
  mexicanos: 'mejicanos',
  mexicanas: 'mejicanas',
  oaxaca: 'oajaca',
  oaxaqueño: 'oajaqueño',
  texas: 'tejas',
  xalapa: 'jalapa',
  xochimilco: 'sochimilco',
  xochitl: 'sóchitl',
  xóchitl: 'sóchitl',
  mixcoac: 'miscoac',
  xola: 'shola',
  tlaxcala: 'tlascala',
  pátzcuaro: 'pátscuaro',
  tzintzuntzan: 'tsintsúntsan',
  janitzio: 'janítsio',
  tzitzio: 'tsítsio',
  uruapan: 'urúapan',
  quiroga: 'quiroga',
  zacapu: 'sacapú',
  cuitzeo: 'cuitséo',
  huetamo: 'huetamo',
  // Loanwords frequent in everyday Mexican speech.
  whatsapp: 'guatsap',
  wifi: 'guaifai',
  'wi-fi': 'guaifai',
  facebook: 'feisbuk',
  instagram: 'ínstagram',
  youtube: 'yutub',
  tiktok: 'tíktok',
  ok: 'okey',
  okay: 'okey',
  show: 'chou',
  sushi: 'súshi',
  pizza: 'pítsa',
  hot: 'jot',
  dog: 'dog',
  hotdog: 'jotdog',
  halloween: 'jálouin',
  online: 'onlain',
  email: 'imeil',
  mail: 'meil',
  ia: 'i a',
  pwa: 'pe doble u a',
  wav: 'guav',
  json: 'yéison',
  oniria: 'oniria',
  fer: 'fer',
};

const SPELL_LETTERS: Record<string, string> = {
  a: 'a',
  b: 'be',
  c: 'ce',
  d: 'de',
  e: 'e',
  f: 'efe',
  g: 'ge',
  h: 'ache',
  i: 'i',
  j: 'jota',
  k: 'ka',
  l: 'ele',
  m: 'eme',
  n: 'ene',
  ñ: 'eñe',
  o: 'o',
  p: 'pe',
  q: 'cu',
  r: 'erre',
  s: 'ese',
  t: 'te',
  u: 'u',
  v: 'uve',
  w: 'doble u',
  x: 'equis',
  y: 'ye',
  z: 'seta',
};

function escapeRegExp(s: string): string {
  return s.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
}

function spellOut(token: string): string {
  return token
    .toLowerCase()
    .split('')
    .map((ch) => (/\d/.test(ch) ? integerToSpanish(Number(ch)) : SPELL_LETTERS[ch] ?? ''))
    .filter(Boolean)
    .join(' ');
}

function readTime(hourRaw: string, minuteRaw: string, suffix?: string): string {
  let hour = Number(hourRaw);
  const minute = Number(minuteRaw);
  const suf = (suffix || '').toLowerCase().replace(/\./g, '').trim();
  let period = '';
  if (suf === 'am') period = hour < 12 && hour >= 6 ? ' de la mañana' : ' de la madrugada';
  if (suf === 'pm') period = hour === 12 || hour < 7 ? ' de la tarde' : ' de la noche';
  if (!suf && hour > 12) hour -= 12;
  if (suf === 'pm' && hour > 12) hour -= 12;
  const hourWord = hour === 1 ? 'una' : integerToSpanish(hour, 'feminine');
  if (minute === 0) return `${hourWord}${period}`;
  if (minute === 15) return `${hourWord} y cuarto${period}`;
  if (minute === 30) return `${hourWord} y media${period}`;
  const minuteWord = minute < 10 ? `cero ${integerToSpanish(minute)}` : integerToSpanish(minute);
  return `${hourWord} ${minuteWord}${period}`;
}

function readDate(day: number, month: number, year?: number): string | null {
  if (day < 1 || day > 31 || month < 1 || month > 12) return null;
  const dayWord = day === 1 ? 'primero' : integerToSpanish(day);
  const monthWord = MONTH_NAMES[month - 1];
  return year !== undefined ? `${dayWord} de ${monthWord} de ${yearToSpanish(year)}` : `${dayWord} de ${monthWord}`;
}

function normalizeYearShort(y: string): number {
  const n = Number(y);
  if (y.length === 2) return n < 50 ? 2000 + n : 1900 + n;
  return n;
}

/** Expands digits, dates, times, money and units inside a single text block. */
export function expandNumericExpressions(text: string, dialect: SpanishDialect = 'es_MX'): string {
  let out = text;
  const [currencySingular, currencyPlural] = CURRENCY_WORD[dialect];
  const thousandsSep = dialect === 'es_AR' || dialect === 'es_CO' ? '.' : ',';
  const decimalSep = thousandsSep === '.' ? ',' : '.';

  // ISO dates 2026-12-12
  out = out.replace(/\b(\d{4})-(\d{1,2})-(\d{1,2})\b/g, (m, y, mo, d) => readDate(Number(d), Number(mo), Number(y)) ?? m);
  // dd/mm/yyyy, dd-mm-yy, dd.mm.yyyy
  out = out.replace(/\b(\d{1,2})[/.-](\d{1,2})[/.-](\d{2,4})\b/g, (m, d, mo, y) =>
    readDate(Number(d), Number(mo), normalizeYearShort(y)) ?? m
  );
  // dd/mm
  out = out.replace(/\b(\d{1,2})\/(\d{1,2})\b/g, (m, d, mo) => readDate(Number(d), Number(mo)) ?? m);

  // Times: 3:45, 03:45 pm, 15:00 hrs
  out = out.replace(/\b(\d{1,2}):(\d{2})\s*(a\.?\s?m\.?|p\.?\s?m\.?|hrs?\.?|h\b)?/gi, (m, h, mi, suf) => {
    if (Number(h) > 24 || Number(mi) > 59) return m;
    const s = suf && /^h/i.test(suf) ? '' : suf;
    return readTime(h, mi, s?.replace(/\s/g, ''));
  });
  // 3pm, 10 am
  out = out.replace(/\b(\d{1,2})\s?(a\.?\s?m\.?|p\.?\s?m\.?)(?=\s|$|[,.;!?])/gi, (_m, h, suf) =>
    readTime(h, '0', suf.replace(/[\s.]/g, ''))
  );

  // Money: $1,250.50  /  $ 300  /  300 pesos
  const moneyRe = new RegExp(
    `\\$\\s?(\\d{1,3}(?:${escapeRegExp(thousandsSep)}\\d{3})+|\\d+)(?:${escapeRegExp(decimalSep)}(\\d{1,2}))?`,
    'g'
  );
  out = out.replace(moneyRe, (_m, intRaw: string, cents?: string) => {
    const n = Number(intRaw.split(thousandsSep).join(''));
    const word = n === 1 ? `un ${currencySingular}` : `${integerToSpanish(n, 'apocopated')} ${currencyPlural}`;
    if (cents && Number(cents) > 0) {
      const c = Number(cents.padEnd(2, '0'));
      return `${word} con ${integerToSpanish(c, 'apocopated')} centavo${c === 1 ? '' : 's'}`;
    }
    return word;
  });

  // Percentages
  out = out.replace(/(\d+(?:[.,]\d+)?)\s?%/g, (_m, num: string) =>
    `${/[.,]/.test(num) ? decimalToSpanish(num) : integerToSpanish(Number(num))} por ciento`
  );

  // Ordinals: 1°, 1º, 1ª, 1er, 1ra, 2do, 3ro, 4to
  out = out.replace(/\b(\d{1,3})(?:°|º|o\b|er\b|ero\b|do\b|ro\b|to\b|vo\b|no\b|mo\b)/g, (m, n, offset, str) => {
    // Avoid temperatures: "30°C"
    const next = str.slice(offset + m.length, offset + m.length + 1);
    if (/[cCfF]/.test(next)) return m;
    const apoc = /er\b/.test(m);
    return ordinalToSpanish(Number(n), false, apoc);
  });
  out = out.replace(/\b(\d{1,3})(?:ª|a\b|ra\b|da\b|ta\b)/g, (_m, n) => ordinalToSpanish(Number(n), true));

  // Temperatures
  out = out.replace(/(-?\d+)\s?°\s?([CF])\b/g, (_m, n, unit) => {
    const v = Number(n);
    const neg = v < 0 ? 'menos ' : '';
    return `${neg}${integerToSpanish(Math.abs(v))} grados ${unit === 'C' ? 'centígrados' : 'Fahrenheit'}`;
  });

  // Numbers followed by units
  out = out.replace(/\b(\d+(?:[.,]\d+)?)\s?([a-zA-Z°/]{1,5})\b/g, (m, num: string, unit: string) => {
    const match = UNITS.find(([re]) => re.test(unit));
    if (!match) return m;
    const isOne = num === '1';
    const words = /[.,]/.test(num) ? decimalToSpanish(num) : integerToSpanish(Number(num), 'apocopated');
    return `${isOne ? 'un' : words} ${isOne ? match[1][0] : match[1][1]}`;
  });

  // Grouped thousands: 1,000,000 (MX) or 1.000.000 (AR/CO)
  const groupedRe = new RegExp(`\\b\\d{1,3}(?:${escapeRegExp(thousandsSep)}\\d{3})+\\b`, 'g');
  out = out.replace(groupedRe, (m) => integerToSpanish(Number(m.split(thousandsSep).join(''))));

  // Decimals
  out = out.replace(/\b\d+[.,]\d+\b/g, (m) => decimalToSpanish(m));

  // Years after "en", "de", "del" read naturally (same as integers in Spanish).
  // Plain integers
  out = out.replace(/\b\d+\b/g, (m) => {
    if (m.length > 12) return spellOut(m);
    return integerToSpanish(Number(m));
  });

  return out;
}

const EMOJI_RE = /[\p{Extended_Pictographic}\u{1F1E6}-\u{1F1FF}\u{FE0F}\u{200D}]/gu;

/** Collapses long laughter and letter stretching without changing the word ("jajajajaja" -> "jajaja"). */
function tameRepetitions(text: string): string {
  return text
    .replace(/\b((?:ja|je|ji|jo|ha|he|ka|lo|xd){3})(?:ja|je|ji|jo|ha|he|ka|lo|xd)+j?\b/gi, '$1')
    .replace(/([a-záéíóúñ])\1{2,}/gi, '$1$1');
}

function applySymbols(text: string): string {
  return text
    .replace(/https?:\/\/\S+/gi, ' enlace ')
    .replace(/www\.\S+/gi, ' enlace ')
    .replace(/[\w.+-]+@[\w-]+\.[\w.]+/g, ' correo electrónico ')
    .replace(/\s&\s/g, ' y ')
    .replace(/\s\+\s/g, ' más ')
    .replace(/\s=\s/g, ' igual a ')
    .replace(/#(\d+)/g, 'número $1')
    .replace(/#(\w+)/g, '$1')
    .replace(/@(\w+)/g, 'arroba $1')
    .replace(/\s\/\s/g, ' o ')
    .replace(/[*_~`|<>{}[\]^\\]/g, ' ')
    .replace(/[«»“”„"]/g, '"')
    .replace(/[‘’]/g, "'")
    .replace(/…/g, '...')
    .replace(/[–—]/g, ', ')
    .replace(/\s-\s/g, ', ');
}

function applyLexicon(text: string, lexicon: PronunciationEntry[]): string {
  let out = text;
  for (const entry of lexicon) {
    if (!entry.word?.trim()) continue;
    const re = new RegExp(`(^|[^\\p{L}])(${escapeRegExp(entry.word.trim())})(?=$|[^\\p{L}])`, 'giu');
    if (entry.respelling?.trim()) {
      out = out.replace(re, (_m, pre) => `${pre}${entry.respelling!.trim()}`);
    } else if (entry.ipa?.trim()) {
      const ipa = entry.ipa.trim().replace(/[/[\]]/g, '');
      out = out.replace(re, (_m, pre) => `${pre}${IPA_OPEN}${ipa}${IPA_CLOSE}`);
    }
  }
  return out;
}

function applyRegionalLexicon(text: string): string {
  return text.replace(/[\p{L}-]+/gu, (word) => {
    const lower = word.toLowerCase();
    const hit = REGIONAL_LEXICON[lower];
    if (!hit) return word;
    return hit;
  });
}

/** Lowercases ALL-CAPS words and spells out short unpronounceable acronyms ("TV", "DJ"). */
function handleCapitals(text: string): string {
  return text.replace(/\b[A-ZÁÉÍÓÚÑÜ0-9]{2,}\b/g, (word) => {
    if (/^\d+$/.test(word)) return word;
    const lower = word.toLowerCase();
    if (REGIONAL_LEXICON[lower]) return lower;
    const hasVowel = /[aeiouáéíóú]/.test(lower);
    if (word.length <= 4 && (!hasVowel || /^[^aeiouáéíóú]{2,}/.test(lower) || /\d/.test(word))) {
      return spellOut(word);
    }
    return lower;
  });
}

/** Full normalization of one text block (no sentence splitting). */
export function normalizeSpanishText(text: string, options: NormalizeOptions = {}): string {
  const dialect = options.dialect ?? 'es_MX';
  let out = (text || '').normalize('NFC');
  out = out.replace(EMOJI_RE, ' ');
  if (options.lexicon?.length) out = applyLexicon(out, options.lexicon);
  out = applySymbols(out);
  for (const [re, rep] of ABBREVIATIONS) out = out.replace(re, rep);
  out = expandNumericExpressions(out, dialect);
  out = handleCapitals(out);
  out = applyRegionalLexicon(out);
  out = tameRepetitions(out);
  out = out.replace(/\s+/g, ' ').replace(/\s+([,.;:!?])/g, '$1').trim();
  return out;
}

/**
 * Splits normalized text into sentences for chunked neural inference.
 * Long sentences without punctuation are cut at ~maxChars on commas or spaces.
 */
export function splitIntoSentences(text: string, maxChars = 220): NormalizedSentence[] {
  const sentences: NormalizedSentence[] = [];
  const re = /[^.!?¡¿]*(?:[¿¡][^?!]*[?!]|[^.!?]*[.!?]+|[^.!?]+$)/g;
  const chunks = text
    .replace(/\n{2,}/g, '. ')
    .replace(/\n/g, ' ')
    .match(re) ?? [];
  for (const rawChunk of chunks) {
    const chunk = rawChunk.trim();
    if (!chunk || !/[\p{L}\d]/u.test(chunk)) continue;
    const kind: SentenceKind = /\?\s*$/.test(chunk) || chunk.startsWith('¿')
      ? 'question'
      : /!\s*$/.test(chunk) || chunk.startsWith('¡')
        ? 'exclamation'
        : 'statement';
    if (chunk.length <= maxChars) {
      sentences.push({ text: chunk, kind });
      continue;
    }
    // Split long chunks at commas/semicolons first, then at spaces.
    let current = '';
    for (const piece of chunk.split(/(?<=[,;:])\s+/)) {
      if ((current + ' ' + piece).trim().length > maxChars && current) {
        sentences.push({ text: current.trim(), kind: 'statement' });
        current = '';
      }
      if (piece.length > maxChars) {
        const words = piece.split(/\s+/);
        for (const w of words) {
          if ((current + ' ' + w).trim().length > maxChars && current) {
            sentences.push({ text: current.trim(), kind: 'statement' });
            current = '';
          }
          current += ' ' + w;
        }
      } else {
        current += ' ' + piece;
      }
    }
    if (current.trim()) sentences.push({ text: current.trim(), kind });
  }
  return sentences;
}

/** Convenience: normalize then split. */
export function prepareSpanishSentences(text: string, options: NormalizeOptions = {}): NormalizedSentence[] {
  return splitIntoSentences(normalizeSpanishText(text, options));
}
