/**
 * FER NEURAL VOICE ENGINE — Spanish number verbalization (pure, offline).
 *
 * Converts integers, decimals, ordinals and years into Latin American Spanish words.
 * Gender agreement is supported for cardinals ("un/una", "doscientos/doscientas").
 */

const UNITS = ['cero', 'uno', 'dos', 'tres', 'cuatro', 'cinco', 'seis', 'siete', 'ocho', 'nueve'];
const TEENS = [
  'diez',
  'once',
  'doce',
  'trece',
  'catorce',
  'quince',
  'dieciséis',
  'diecisiete',
  'dieciocho',
  'diecinueve',
];
const TWENTIES = [
  'veinte',
  'veintiuno',
  'veintidós',
  'veintitrés',
  'veinticuatro',
  'veinticinco',
  'veintiséis',
  'veintisiete',
  'veintiocho',
  'veintinueve',
];
const TENS = ['', '', 'veinte', 'treinta', 'cuarenta', 'cincuenta', 'sesenta', 'setenta', 'ochenta', 'noventa'];
const HUNDREDS = [
  '',
  'ciento',
  'doscientos',
  'trescientos',
  'cuatrocientos',
  'quinientos',
  'seiscientos',
  'setecientos',
  'ochocientos',
  'novecientos',
];

export type NumberGender = 'masculine' | 'feminine' | 'apocopated';

function applyGenderToUnitWord(word: string, gender: NumberGender): string {
  if (gender === 'masculine') return word;
  if (word === 'uno') return gender === 'feminine' ? 'una' : 'un';
  if (word === 'veintiuno') return gender === 'feminine' ? 'veintiuna' : 'veintiún';
  if (word.endsWith(' y uno')) return word.slice(0, -3) + (gender === 'feminine' ? 'una' : 'un');
  return word;
}

function below100(n: number): string {
  if (n < 10) return UNITS[n];
  if (n < 20) return TEENS[n - 10];
  if (n < 30) return TWENTIES[n - 20];
  const t = Math.floor(n / 10);
  const u = n % 10;
  return u === 0 ? TENS[t] : `${TENS[t]} y ${UNITS[u]}`;
}

function below1000(n: number, gender: NumberGender): string {
  if (n === 100) return 'cien';
  const h = Math.floor(n / 100);
  const rest = n % 100;
  let hundredWord = HUNDREDS[h];
  if (gender === 'feminine' && h > 1) hundredWord = hundredWord.replace(/os$/, 'as');
  const restWord = rest === 0 ? '' : applyGenderToUnitWord(below100(rest), gender);
  return [hundredWord, restWord].filter(Boolean).join(' ');
}

/** Converts a non-negative integer (up to 999 999 999 999) to Spanish words. */
export function integerToSpanish(value: number, gender: NumberGender = 'masculine'): string {
  if (!Number.isFinite(value)) return '';
  const n = Math.floor(Math.abs(value));
  if (n === 0) return 'cero';
  if (n >= 1e12) return String(n).split('').map((d) => UNITS[Number(d)]).join(' ');

  const parts: string[] = [];
  const billions = Math.floor(n / 1e9); // "mil millones"
  const millions = Math.floor((n % 1e9) / 1e6);
  const thousands = Math.floor((n % 1e6) / 1000);
  const rest = n % 1000;

  if (billions > 0) {
    parts.push(billions === 1 ? 'mil' : `${below1000(billions, 'apocopated')} mil`);
    if (millions === 0) parts.push('millones');
  }
  if (millions > 0) {
    if (billions > 0) {
      parts.push(`${below1000(millions, 'apocopated')} millones`);
    } else {
      parts.push(millions === 1 ? 'un millón' : `${below1000(millions, 'apocopated')} millones`);
    }
  }
  if (thousands > 0) {
    parts.push(thousands === 1 ? 'mil' : `${below1000(thousands, gender === 'feminine' ? 'feminine' : 'apocopated')} mil`);
  }
  if (rest > 0) parts.push(below1000(rest, gender));

  return parts.join(' ').replace(/\s+/g, ' ').trim();
}

/** Converts "3.14" or "3,5" to "tres punto catorce" / "tres coma cinco". */
export function decimalToSpanish(raw: string): string {
  const sep = raw.includes(',') ? ',' : '.';
  const [intPart, fracPart = ''] = raw.split(sep);
  const intWords = integerToSpanish(Number(intPart.replace(/\D/g, '')) || 0);
  if (!fracPart) return intWords;
  const sepWord = sep === ',' ? 'coma' : 'punto';
  // Leading zeros are read digit by digit ("0,05" -> "cero coma cero cinco").
  const leadingZeros = fracPart.match(/^0+/)?.[0].length ?? 0;
  const zeros = Array.from({ length: leadingZeros }, () => 'cero');
  const remainder = fracPart.slice(leadingZeros);
  const fracWords = remainder ? integerToSpanish(Number(remainder)) : '';
  return [intWords, sepWord, ...zeros, fracWords].filter(Boolean).join(' ');
}

const ORDINALS_MASC: Record<number, string> = {
  1: 'primero',
  2: 'segundo',
  3: 'tercero',
  4: 'cuarto',
  5: 'quinto',
  6: 'sexto',
  7: 'séptimo',
  8: 'octavo',
  9: 'noveno',
  10: 'décimo',
  11: 'undécimo',
  12: 'duodécimo',
  20: 'vigésimo',
  30: 'trigésimo',
  40: 'cuadragésimo',
  50: 'quincuagésimo',
  100: 'centésimo',
};

/** Ordinal numbers 1–100; larger values fall back to cardinal reading. */
export function ordinalToSpanish(n: number, feminine = false, apocopate = false): string {
  let word: string;
  if (ORDINALS_MASC[n]) {
    word = ORDINALS_MASC[n];
  } else if (n > 12 && n < 20) {
    word = `décimo ${ORDINALS_MASC[n - 10]}`;
  } else if (n > 20 && n < 100 && ORDINALS_MASC[Math.floor(n / 10) * 10]) {
    word = `${ORDINALS_MASC[Math.floor(n / 10) * 10]} ${ORDINALS_MASC[n % 10]}`;
  } else {
    return integerToSpanish(n);
  }
  if (feminine) return word.replace(/o\b/g, 'a');
  if (apocopate) return word.replace(/\b(primer|tercer)o$/, '$1');
  return word;
}

/** Years: 1998 -> "mil novecientos noventa y ocho", 2026 -> "dos mil veintiséis". */
export function yearToSpanish(year: number): string {
  return integerToSpanish(year);
}

export const MONTH_NAMES = [
  'enero',
  'febrero',
  'marzo',
  'abril',
  'mayo',
  'junio',
  'julio',
  'agosto',
  'septiembre',
  'octubre',
  'noviembre',
  'diciembre',
];
