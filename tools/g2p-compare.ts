/** Dev tool: word-level accuracy of the FER Spanish G2P against an eSpeak-NG reference corpus. */
import fs from 'node:fs';
import { phonemizeSpanishSentence } from '../src/engineVoice/phonetics/spanishG2P';
import { normalizeSpanishText } from '../src/engineVoice/normalization/spanishNormalizer';

const rows: Array<{ text: string; ipa: string }> = JSON.parse(fs.readFileSync(process.argv[2], 'utf8'));
const strip = (s: string) => s.replace(/[,.;:!?]/g, ' ').split(/\s+/).filter(Boolean);
let total = 0, ok = 0, okNoStress = 0;
const diffs = new Map<string, number>();
for (const r of rows) {
  const norm = normalizeSpanishText(r.text);
  if (norm.toLowerCase() !== r.text.toLowerCase().replace(/\s+/g,' ').trim()) continue; // compare only texts unchanged by normalization
  const mine = strip(phonemizeSpanishSentence(norm));
  const ref = strip(r.ipa);
  if (mine.length !== ref.length) continue;
  for (let i = 0; i < ref.length; i++) {
    total++;
    if (mine[i] === ref[i]) ok++;
    else diffs.set(`${ref[i]}  ≠  ${mine[i]}`, (diffs.get(`${ref[i]}  ≠  ${mine[i]}`) ?? 0) + 1);
    if (mine[i].replace(/[ˈˌ]/g,'') === ref[i].replace(/[ˈˌ]/g,'')) okNoStress++;
  }
}
console.log(`words compared: ${total}  exact: ${(100*ok/total).toFixed(2)}%  ignoring stress marks: ${(100*okNoStress/total).toFixed(2)}%`);
const top = [...diffs.entries()].sort((a,b)=>b[1]-a[1]).slice(0, Number(process.argv[3] ?? 60));
for (const [k,v] of top) console.log(v, k);
