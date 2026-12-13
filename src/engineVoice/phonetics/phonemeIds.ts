/**
 * Maps eSpeak-style IPA strings to Piper/VITS phoneme id sequences.
 *
 * Piper (piper-phonemize) convention used at training time:
 *   [BOS, PAD] then every phoneme followed by PAD, then [EOS].
 * Unknown symbols are dropped (and reported) instead of crashing inference.
 */
export const PIPER_PAD = '_';
export const PIPER_BOS = '^';
export const PIPER_EOS = '$';

export interface PhonemeIdResult {
  ids: number[];
  unknown: string[];
}

export function phonemesToIds(phonemes: string, idMap: Record<string, number[]>): PhonemeIdResult {
  const pad = idMap[PIPER_PAD] ?? [0];
  const ids: number[] = [...(idMap[PIPER_BOS] ?? [1]), ...pad];
  const unknown: string[] = [];
  // Piper splits on Unicode code points after NFD normalization.
  for (const ch of Array.from(phonemes.normalize('NFD'))) {
    const mapped = idMap[ch];
    if (!mapped) {
      if (!unknown.includes(ch)) unknown.push(ch);
      continue;
    }
    ids.push(...mapped, ...pad);
  }
  ids.push(...(idMap[PIPER_EOS] ?? [2]));
  return { ids, unknown };
}
