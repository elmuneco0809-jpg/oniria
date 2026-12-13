"""Builds a Spanish reference corpus (text + eSpeak-NG es-419 IPA) for G2P accuracy tests.
Dev-only tool: eSpeak-NG is used ONLY to measure accuracy; it is never shipped with ONIRIA."""
import re, subprocess, sys, json, pathlib, random
root = pathlib.Path(sys.argv[1]); out = pathlib.Path(sys.argv[2])
texts = []
for p in list(root.glob('*.md')) + list(root.glob('src/**/*.tsx')) + list(root.glob('src/**/*.ts')):
    s = p.read_text(encoding='utf-8', errors='ignore')
    if p.suffix == '.md':
        cands = re.split(r'[\n|]', s)
    else:
        cands = re.findall(r"'([^'\n]{12,})'|\"([^\"\n]{12,})\"|`([^`\n]{12,})`|>([^<>{}\n]{12,})<", s)
        cands = [next(x for x in c if x) for c in cands]
    for c in cands:
        c = re.sub(r'[`*#>_\[\]\(\)]', ' ', c)
        c = re.sub(r'\$\{[^}]*\}', ' ', c)
        if re.search(r'[A-Za-z]+[A-Z][a-z]+|[/=<>{}]|\w\.\w|\d', c): continue
        words = re.findall(r'[A-Za-zÁÉÍÓÚáéíóúñÑü]+', c)
        if len(words) < 4: continue
        if not re.search(r'[áéíóúñ]| (el|la|de|que|los|las|una|por|con) ', c): continue
        texts.append(' '.join(c.split()))
texts = sorted(set(texts))
random.seed(7)
extra = pathlib.Path(sys.argv[3]).read_text(encoding='utf-8').splitlines() if len(sys.argv) > 3 else []
texts = [t for t in extra if t.strip()] + texts
rows = []
for t in texts:
    ipa = subprocess.run(['espeak-ng','-v','es-419','-q','--ipa',t], capture_output=True, text=True).stdout
    rows.append({'text': t, 'ipa': ' '.join(ipa.split())})
out.write_text(json.dumps(rows, ensure_ascii=False, indent=0), encoding='utf-8')
print(len(rows), 'sentences')
