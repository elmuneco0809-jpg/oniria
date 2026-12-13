/**
 * FER NEURAL VOICE ENGINE — Rule-based Spanish grapheme-to-phoneme converter.
 *
 * Original FER STUDIOS implementation (no eSpeak code, no GPL dependency).
 * It produces IPA in the same symbol inventory and stress-mark convention that
 * Piper/VITS voices trained with eSpeak-NG `es-419` phonemes expect, so those
 * neural models receive the input distribution they were trained on.
 *
 * Spanish orthography is highly regular, which makes a deterministic converter viable:
 *   - seseo (c/z → s), yeísmo (ll/y → ʝ), soft-stop allophones (β ð ɣ),
 *   - nasal place assimilation (m ŋ), tap vs trill (ɾ / r),
 *   - stress from orthographic accents or the penultimate/final rule,
 *   - glides and diphthongs (j w ɪ ʊ), secondary stress on long words,
 *   - unstressed function words.
 * Accuracy is measured against an eSpeak-NG reference corpus in `spanishG2P.test.ts`.
 */
import { IPA_CLOSE, IPA_OPEN } from '../normalization/spanishNormalizer';

type VowelQuality = 'a' | 'e' | 'i' | 'o' | 'u';

interface VowelSeg {
  type: 'V';
  q: VowelQuality;
  accented: boolean;
  /** i/u/ü without written accent. */
  weak: boolean;
  /** Produced by word-final "y" (hoy, muy) — never a syllable nucleus on its own. */
  fromY?: boolean;
  /** An "h" separated this vowel from the previous one (prohibido → hiatus). */
  afterH?: boolean;
}

/** Abstract consonants resolved later by context. */
type AbstractConsonant =
  | 'B' // b / v → b | β
  | 'D' // d → d | ð
  | 'G' // hard g → ɡ | ɣ
  | 'N' // n → n | m | ŋ
  | 'R' // trill
  | 'L' // ll → ʝ | jj
  | 'Y'; // consonantal y → ʝ | dʒ

interface ConsSeg {
  type: 'C';
  ph: string; // concrete IPA or AbstractConsonant
}

type Seg = VowelSeg | ConsSeg;

interface WordAnalysis {
  /** Rendered IPA pieces in order (glides and vowels already resolved). */
  units: Array<{ ph: string; isNucleus?: boolean; nucleusIndex?: number; isConsonant?: boolean; abstract?: string }>;
  nucleusCount: number;
  primary: number; // nucleus index or -1 for unstressed words
  secondary: number[];
}

/** Clitics and function words that eSpeak-style Spanish leaves unstressed inside a phrase. */
const UNSTRESSED_WORDS = new Set([
  'el',
  'la',
  'los',
  'las',
  'lo',
  'le',
  'les',
  'me',
  'te',
  'se',
  'nos',
  'os',
  'mi',
  'mis',
  'tu',
  'tus',
  'su',
  'sus',
  'de',
  'del',
  'al',
  'a',
  'en',
  'con',
  'sin',
  'por',
  'que',
  'y',
  'e',
  'o',
  'u',
  'si',
  'pa',
]);

/** Words carrying secondary (not primary) stress when followed by another word. */
const SECONDARY_WORDS = new Set([
  'para',
  'nuestra',
  'nuestro',
  'nuestras',
  'nuestros',
  'sobre',
  'hacia',
  'entre',
  'desde',
  'pero',
  'mientras',
  'como',
  'cuando',
  'porque',
  'donde',
  'bajo',
  'hasta',
]);

const STRONG = new Set(['a', 'e', 'o']);
const VOWEL_LETTERS = 'aeiouáéíóúü';

const ACCENT_MAP: Record<string, VowelQuality> = { á: 'a', é: 'e', í: 'i', ó: 'o', ú: 'u' };

function isVowelLetter(ch: string | undefined): boolean {
  return !!ch && VOWEL_LETTERS.includes(ch);
}

function isFrontVowelLetter(ch: string | undefined): boolean {
  return ch === 'e' || ch === 'i' || ch === 'é' || ch === 'í';
}

/** Strips diacritics other than á é í ó ú ü ñ (à → a, ç → s handled separately). */
function simplifyLetters(word: string): string {
  return word
    .toLowerCase()
    .replace(/ç/g, 's')
    .replace(/[àâä]/g, 'a')
    .replace(/[èêë]/g, 'e')
    .replace(/[ìîï]/g, 'i')
    .replace(/[òôö]/g, 'o')
    .replace(/[ùû]/g, 'u')
    .replace(/[^a-záéíóúüñ]/g, '');
}

function graphemesToSegments(word: string): Seg[] {
  const w = simplifyLetters(word);
  const segs: Seg[] = [];
  const V = (letter: string, extra: Partial<VowelSeg> = {}): VowelSeg => {
    const accented = letter in ACCENT_MAP;
    const q = (ACCENT_MAP[letter] ?? (letter === 'ü' ? 'u' : letter)) as VowelQuality;
    const weak = (q === 'i' || q === 'u') && !accented;
    return { type: 'V', q, accented, weak, ...extra };
  };
  const C = (ph: string): ConsSeg => ({ type: 'C', ph });

  let pendingH = false;
  for (let i = 0; i < w.length; i++) {
    const ch = w[i];
    const next = w[i + 1];
    const prevSeg = segs[segs.length - 1];

    if (isVowelLetter(ch)) {
      segs.push(V(ch, pendingH && prevSeg?.type === 'V' ? { afterH: true } : {}));
      pendingH = false;
      continue;
    }
    pendingH = false;

    switch (ch) {
      case 'h':
        pendingH = true; // silent; only affects hiatus
        break;
      case 'c':
        if (next === 'h') {
          segs.push(C('tʃ'));
          i++;
        } else if (isFrontVowelLetter(next)) {
          // "escena", "excelente": the c merges with the preceding s/x sound.
          const prevLetter = w[i - 1];
          if (prevLetter !== 's' && prevLetter !== 'x') segs.push(C('s'));
        } else {
          segs.push(C('k'));
        }
        break;
      case 'q':
        segs.push(C('k'));
        if (next === 'u') i++;
        break;
      case 'g':
        if (isFrontVowelLetter(next)) {
          segs.push(C('x'));
        } else if (next === 'u' && isFrontVowelLetter(w[i + 2])) {
          segs.push(C('G'));
          i++; // silent u
        } else {
          segs.push(C('G'));
        }
        break;
      case 'j':
        segs.push(C('x'));
        break;
      case 'l':
        if (next === 'l') {
          segs.push(C('L'));
          i++;
        } else {
          segs.push(C('l'));
        }
        break;
      case 'ñ':
        segs.push(C('ɲ'));
        break;
      case 'r': {
        if (next === 'r') {
          segs.push(C('R'));
          i++;
        } else if (i === 0) {
          segs.push(C('R'));
        } else {
          const prevLetter = w[i - 1];
          segs.push(C(prevLetter === 'n' || prevLetter === 'l' || prevLetter === 's' ? 'R' : 'ɾ'));
        }
        break;
      }
      case 'b':
      case 'v':
        segs.push(C('B'));
        break;
      case 'd':
        segs.push(C('D'));
        break;
      case 'z':
        segs.push(C('s'));
        break;
      case 'x':
        if (i === 0) {
          segs.push(C('s'));
        } else {
          segs.push(C('k'), C('s'));
        }
        break;
      case 'y':
        if (w.length === 1) {
          segs.push(V('i'));
        } else if (i === w.length - 1 && prevSeg?.type === 'V') {
          segs.push(V('i', { fromY: true }));
        } else if (!isVowelLetter(next) && prevSeg?.type !== 'V' && i > 0) {
          segs.push(V('i'));
        } else {
          segs.push(C('Y'));
        }
        break;
      case 'w':
        segs.push(C('w'));
        break;
      case 'k':
        segs.push(C('k'));
        break;
      case 'n':
        segs.push(C('N'));
        break;
      default:
        // p t f s m and any remaining latin letters map to themselves
        segs.push(C(ch));
    }
  }
  return segs;
}

interface Nucleus {
  /** Index into segs of the nucleus vowel. */
  index: number;
  onsetGlides: number[];
  offGlides: number[];
  /** Onset glides rendered as a full vowel (eSpeak "vidrio" → βˈiðɾio). */
  vocalicOnset?: boolean;
}

/**
 * eSpeak-style hiatus after liquids: "pruebas" (pɾu.e), "luego" (lu.e), "corrió" (ko.ri.o),
 * "biblioteca" (bi.blio) — but "Morelia", "familia" keep the final glide (lja).
 */
function forcesHiatusAfterLiquid(segs: Seg[], weakIdx: number, nextStrongIdx: number): boolean {
  const prev = segs[weakIdx - 1];
  const prev2 = segs[weakIdx - 2];
  if (!prev || prev.type !== 'C') return false;
  if (prev.ph === 'R') return true;
  const isCluster = prev2?.type === 'C';
  if ((prev.ph === 'ɾ' || prev.ph === 'l') && isCluster) return true;
  if (prev.ph === 'l' && !isCluster && (segs[weakIdx] as VowelSeg).q === 'u' && nextStrongIdx < segs.length - 1) {
    return true;
  }
  return false;
}

/** Word-final "-io/-ios" after a cluster ("vidrio", "amplio"): vocalic i, but stress counts it as a glide. */
function isFinalVocalicGlide(segs: Seg[], weakIdx: number, nextStrongIdx: number): boolean {
  const last = segs.length - 1;
  const atEnd = nextStrongIdx === last || (nextStrongIdx === last - 1 && segs[last].type === 'C' && segs[last].ph === 's');
  return atEnd && !(segs[nextStrongIdx] as VowelSeg).accented && forcesHiatusAfterLiquid(segs, weakIdx, nextStrongIdx);
}

/** Groups vowel runs into syllable nuclei with on/off glides. */
function findNuclei(segs: Seg[]): Nucleus[] {
  const nuclei: Nucleus[] = [];
  let i = 0;
  while (i < segs.length) {
    if (segs[i].type !== 'V') {
      i++;
      continue;
    }
    // Collect a run of adjacent vowels, broken by an "h" hiatus marker.
    const run: number[] = [i];
    let j = i + 1;
    while (j < segs.length && segs[j].type === 'V' && !(segs[j] as VowelSeg).afterH) {
      run.push(j);
      j++;
    }
    let k = 0;
    while (k < run.length) {
      const cur = segs[run[k]] as VowelSeg;
      const nextSeg = k + 1 < run.length ? (segs[run[k + 1]] as VowelSeg) : undefined;
      const vocalicOnset =
        k === 0 && cur.weak && !!nextSeg && !nextSeg.weak && isFinalVocalicGlide(segs, run[k], run[k + 1]);
      const hiatus =
        !vocalicOnset &&
        k === 0 &&
        cur.weak &&
        !!nextSeg &&
        !nextSeg.weak &&
        forcesHiatusAfterLiquid(segs, run[k], run[k + 1]);
      if (cur.weak && !cur.fromY && nextSeg && !nextSeg.fromY && !hiatus) {
        // Rising diphthong: weak + (strong | weak) → glide onset of the next nucleus.
        const onset = [run[k]];
        k++;
        const nucleusIdx = run[k];
        const nuc: Nucleus = { index: nucleusIdx, onsetGlides: onset, offGlides: [], vocalicOnset };
        const after = k + 1 < run.length ? (segs[run[k + 1]] as VowelSeg) : undefined;
        if (after && after.weak && !(k + 2 < run.length && !(segs[run[k + 2]] as VowelSeg).weak)) {
          nuc.offGlides.push(run[k + 1]);
          k++;
        }
        nuclei.push(nuc);
        k++;
        continue;
      }
      const nuc: Nucleus = { index: run[k], onsetGlides: [], offGlides: [] };
      // Falling diphthong: (strong | weak-final-y) + weak not followed by a strong vowel.
      const after = k + 1 < run.length ? (segs[run[k + 1]] as VowelSeg) : undefined;
      const afterAfter = k + 2 < run.length ? (segs[run[k + 2]] as VowelSeg) : undefined;
      if (after && after.weak && (!afterAfter || afterAfter.weak) && (!cur.weak || after.fromY)) {
        nuc.offGlides.push(run[k + 1]);
        k++;
      }
      nuclei.push(nuc);
      k++;
    }
    i = j;
  }
  return nuclei;
}

function lastLetterTriggersPenultimate(word: string): boolean {
  const last = simplifyLetters(word).slice(-1);
  return 'aeiouns'.includes(last);
}

function analyzeWord(rawWord: string, stressMode: 'normal' | 'none' | 'secondary'): WordAnalysis {
  const segs = graphemesToSegments(rawWord);
  const nuclei = findNuclei(segs);

  let primary = -1;
  if (nuclei.length > 0 && stressMode !== 'none') {
    const accentedIdx = nuclei.findIndex((n) => (segs[n.index] as VowelSeg).accented);
    if (accentedIdx >= 0) {
      primary = accentedIdx;
    } else if (nuclei.length === 1) {
      primary = 0;
    } else {
      primary = lastLetterTriggersPenultimate(rawWord) ? nuclei.length - 2 : nuclei.length - 1;
    }
  }

  const secondary: number[] = [];
  if (primary >= 2 && stressMode === 'normal') {
    for (let s = 0; s <= primary - 2; s += 2) secondary.push(s);
  }

  const nucleusOf = new Map<number, number>();
  const glideOf = new Map<number, 'on' | 'off' | 'vocalic'>();
  nuclei.forEach((n, idx) => {
    nucleusOf.set(n.index, idx);
    n.onsetGlides.forEach((g) => glideOf.set(g, n.vocalicOnset ? 'vocalic' : 'on'));
    n.offGlides.forEach((g) => glideOf.set(g, 'off'));
  });

  const units: WordAnalysis['units'] = [];
  segs.forEach((seg, idx) => {
    if (seg.type === 'C') {
      const abstract = /^[BDGNRLY]$/.test(seg.ph) ? seg.ph : undefined;
      units.push({ ph: seg.ph, isConsonant: true, abstract });
      return;
    }
    const role = glideOf.get(idx);
    if (role === 'vocalic') {
      units.push({ ph: seg.q });
      return;
    }
    if (role === 'on') {
      units.push({ ph: seg.q === 'i' ? 'j' : 'w' });
      return;
    }
    if (role === 'off') {
      // "muy" → uj ; "hoy" → oɪ ; "auto" → aʊ
      const prevVowel = segs[idx - 1] as VowelSeg | undefined;
      if (seg.q === 'i') units.push({ ph: prevVowel?.q === 'u' ? 'j' : 'ɪ' });
      else units.push({ ph: prevVowel?.q === 'i' ? 'w' : 'ʊ' });
      return;
    }
    const nIdx = nucleusOf.get(idx);
    units.push({ ph: seg.q, isNucleus: true, nucleusIndex: nIdx });
  });

  return { units, nucleusCount: nuclei.length, primary: stressMode === 'secondary' ? -1 : primary, secondary: stressMode === 'secondary' && primary >= 0 ? [primary] : secondary };
}

/** Splits "-mente" adverbs into two stress groups (rápidamente → rápida + mente). */
function splitMenteAdverb(word: string): [string, string] | null {
  const lower = word.toLowerCase();
  if (!lower.endsWith('mente') || lower.length < 9) return null;
  const stem = lower.slice(0, -5);
  const stemNuclei = findNuclei(graphemesToSegments(stem)).length;
  if (stemNuclei < 2) return null;
  if (!/[aelzrsn]$/.test(stem)) return null;
  return [stem, 'mente'];
}

interface Token {
  kind: 'word' | 'punct' | 'ipa';
  value: string;
}

const PUNCT_KEEP = new Set([',', '.', ';', ':', '!', '?']);

function tokenize(sentence: string): Token[] {
  const tokens: Token[] = [];
  const re = new RegExp(`${IPA_OPEN}([^${IPA_CLOSE}]*)${IPA_CLOSE}|([\\p{L}]+(?:'[\\p{L}]+)?)|(\\.\\.\\.|[,.;:!?()])`, 'gu');
  let m: RegExpExecArray | null;
  while ((m = re.exec(sentence))) {
    if (m[1] !== undefined) tokens.push({ kind: 'ipa', value: m[1] });
    else if (m[2]) tokens.push({ kind: 'word', value: m[2].replace(/'/g, '') });
    else if (m[3]) {
      const p = m[3] === '...' ? '.' : m[3] === '(' || m[3] === ')' ? ',' : m[3];
      tokens.push({ kind: 'punct', value: p });
    }
  }
  return tokens;
}

const NASALS = new Set(['m', 'n', 'ŋ', 'ɲ']);

export interface PhonemizeOptions {
  /** Treat `ʝ` after nasals/laterals as an affricate (dʒ), eSpeak `es-419` style. Default true. */
  affricateAfterNasal?: boolean;
}

/**
 * Converts one normalized Spanish sentence into eSpeak-style IPA.
 * Example: "Hola, ¿cómo estás?" → "ˈola, kˈomo estˈas?"
 */
export function phonemizeSpanishSentence(sentence: string, options: PhonemizeOptions = {}): string {
  const affricate = options.affricateAfterNasal ?? true;
  const tokens = tokenize(sentence);
  const wordCount = tokens.filter((t) => t.kind !== 'punct').length;

  // 1. Word analysis into stress groups.
  interface Piece {
    kind: 'group' | 'punct' | 'ipa';
    analysis?: WordAnalysis;
    text?: string;
    wordStart?: boolean;
    menteSuffix?: boolean;
  }
  const pieces: Piece[] = [];
  tokens.forEach((tok, tIdx) => {
    if (tok.kind === 'punct') {
      pieces.push({ kind: 'punct', text: tok.value });
      return;
    }
    if (tok.kind === 'ipa') {
      pieces.push({ kind: 'ipa', text: tok.value });
      return;
    }
    const lower = tok.value.toLowerCase();
    const nextTok = tokens[tIdx + 1];
    let mode: 'normal' | 'none' | 'secondary' = 'normal';
    if (UNSTRESSED_WORDS.has(lower) && wordCount > 1) mode = 'none';
    if (SECONDARY_WORDS.has(lower) && nextTok?.kind === 'word') mode = 'secondary';
    const mente = splitMenteAdverb(lower);
    if (mente) {
      pieces.push({ kind: 'group', analysis: analyzeWord(mente[0], 'normal'), wordStart: true });
      pieces.push({ kind: 'group', analysis: analyzeWord(mente[1], 'normal'), wordStart: false, menteSuffix: true });
    } else {
      pieces.push({ kind: 'group', analysis: analyzeWord(lower, mode), wordStart: true });
    }
  });

  // 2. Flatten into a phone stream, keeping word boundaries for allophony.
  interface Phone {
    ph: string;
    abstract?: string;
    consonant?: boolean;
    stress?: 'ˈ' | 'ˌ';
    wordStart?: boolean;
    wordEnd?: boolean;
    boundaryBefore?: 'space' | 'pause';
    stressedE?: boolean;
    noOpenE?: boolean;
  }
  const phones: Phone[] = [];
  const out: string[] = [];
  let pendingBoundary: 'space' | 'pause' | undefined;

  for (const piece of pieces) {
    if (piece.kind === 'punct') {
      phones.push({ ph: piece.text!, consonant: false, boundaryBefore: undefined, abstract: 'PUNCT' });
      pendingBoundary = 'pause';
      continue;
    }
    if (piece.kind === 'ipa') {
      phones.push({ ph: piece.text!, abstract: 'IPA', boundaryBefore: phones.length ? pendingBoundary ?? 'space' : undefined, wordStart: true, wordEnd: true });
      pendingBoundary = 'space';
      continue;
    }
    const a = piece.analysis!;
    const startIndex = phones.length;
    a.units.forEach((u, uIdx) => {
      const phone: Phone = { ph: u.ph, abstract: u.abstract, consonant: !!u.isConsonant };
      if (u.isNucleus && u.nucleusIndex !== undefined) {
        if (u.nucleusIndex === a.primary) {
          phone.stress = 'ˈ';
          if (u.ph === 'e') phone.stressedE = true;
        } else if (a.secondary.includes(u.nucleusIndex)) {
          phone.stress = 'ˌ';
        }
      }
      if (piece.menteSuffix) phone.noOpenE = true;
      if (uIdx === 0) {
        phone.wordStart = piece.wordStart !== false;
        phone.boundaryBefore = piece.wordStart === false ? undefined : phones.length ? pendingBoundary ?? 'space' : undefined;
      }
      phones.push(phone);
    });
    if (phones.length > startIndex) phones[phones.length - 1].wordEnd = true;
    pendingBoundary = 'space';
  }

  // 3. Resolve context-dependent consonants and the open-e allophone.
  const resolved: string[] = new Array(phones.length).fill('');
  const isPause = (idx: number) => idx < 0 || phones[idx].abstract === 'PUNCT';
  const nextPhone = (idx: number): Phone | undefined => {
    const p = phones[idx + 1];
    return p && p.abstract !== 'PUNCT' ? p : undefined;
  };
  const nextAbstractOrPh = (idx: number): string | undefined => {
    const p = nextPhone(idx);
    if (!p) return undefined;
    return p.abstract && p.abstract !== 'IPA' ? p.abstract : p.ph;
  };

  for (let i = 0; i < phones.length; i++) {
    const p = phones[i];
    if (p.abstract === 'PUNCT' || p.abstract === 'IPA') {
      resolved[i] = p.ph;
      continue;
    }
    const prevResolved = i > 0 && !isPause(i - 1) ? resolved[i - 1] : null;
    const prevLast = prevResolved ? prevResolved.slice(-1) : null;
    const afterPause = isPause(i - 1);
    const afterNasal = prevLast !== null && NASALS.has(prevLast);

    switch (p.abstract) {
      case 'B':
        resolved[i] = afterPause || afterNasal ? 'b' : 'β';
        break;
      case 'D': {
        const nxtD = nextPhone(i);
        const codaD = !!nxtD && !nxtD.wordStart && !!nxtD.consonant && !['ɾ', 'R', 'l', 'w'].includes(nxtD.ph);
        if (afterPause || afterNasal || codaD) resolved[i] = 'd';
        else if (p.wordEnd) resolved[i] = 'd';
        else resolved[i] = 'ð';
        break;
      }
      case 'G': {
        const nxtG = nextPhone(i);
        const beforeNasal = !!nxtG && !nxtG.wordStart && (nxtG.abstract === 'N' || nxtG.ph === 'm');
        resolved[i] = afterPause || afterNasal || beforeNasal ? 'ɡ' : 'ɣ';
        break;
      }
      case 'N': {
        const nxt = nextAbstractOrPh(i);
        if (nxt === 'B' || nxt === 'p' || nxt === 'f' || nxt === 'b') resolved[i] = 'm';
        else if (nxt === 'G' || nxt === 'x') resolved[i] = 'ŋ';
        else resolved[i] = 'n';
        break;
      }
      case 'R':
        resolved[i] = 'r';
        break;
      case 'L':
        resolved[i] = p.wordStart || afterPause ? 'ʝ' : prevLast && 'aeiouɪʊ'.includes(prevLast) ? 'jj' : 'ʝ';
        break;
      case 'Y':
        resolved[i] = affricate && afterNasal ? 'dʒ' : 'ʝ';
        break;
      default:
        resolved[i] = p.ph;
    }

    // Stressed "e" before n + consonant → open ɛ (eSpeak es-419 convention).
    if (p.stressedE && !p.noOpenE) {
      const n1 = nextPhone(i);
      const n2 = n1 ? nextPhone(i + 1) : undefined;
      const sameWord1 = n1 && !n1.wordStart;
      const sameWord2 = n2 && !n2.wordStart;
      if (sameWord1 && n1!.abstract === 'N' && sameWord2 && n2!.consonant) resolved[i] = 'ɛ';
    }
  }

  // 4. Render with stress marks before the nucleus vowel, spaces between words.
  for (let i = 0; i < phones.length; i++) {
    const p = phones[i];
    if (p.abstract === 'PUNCT') {
      out.push(p.ph);
      continue;
    }
    if (p.boundaryBefore) out.push(' ');
    if (p.stress) out.push(p.stress);
    out.push(resolved[i]);
  }

  return out
    .join('')
    .replace(/\s+/g, ' ')
    .replace(/\s+([,.;:!?])/g, '$1')
    .replace(/([,.;:!?])(?=[^\s,.;:!?])/g, '$1 ')
    .trim();
}
