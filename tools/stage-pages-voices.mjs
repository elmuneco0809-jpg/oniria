/**
 * Copies built `.ferVoice` packs into a static build (e.g. dist/voices/) and writes
 * the same `index.json` the dev server exposes, with URLs relative to the index so
 * the site works under any base path (GitHub Pages serves /<repo>/).
 *   node tools/stage-pages-voices.mjs <dist-dir> <pack.ferVoice>...
 * Runs after `vite build`, so packs are never added to the Service Worker precache.
 */
import fs from 'node:fs';
import path from 'node:path';

const [distDir, ...packs] = process.argv.slice(2);
if (!distDir || packs.length === 0) {
  console.error('Uso: node tools/stage-pages-voices.mjs <dist> <paquete.ferVoice>...');
  process.exit(1);
}
const outDir = path.join(distDir, 'voices');
fs.mkdirSync(outDir, { recursive: true });

const entries = packs.map((src) => {
  const file = path.basename(src);
  if (!/^[\w.-]+\.ferVoice$/.test(file)) throw new Error(`Nombre de paquete no válido: ${file}`);
  const head = Buffer.alloc(8);
  const fd = fs.openSync(src, 'r');
  fs.readSync(fd, head, 0, 8, 0);
  fs.closeSync(fd);
  if (head.toString('latin1') !== 'FERVOICE') throw new Error(`${file} no es un paquete .ferVoice`);
  fs.copyFileSync(src, path.join(outDir, file));
  const bytes = fs.statSync(src).size;
  console.log(`voices/${file}  ${(bytes / 1e6).toFixed(1)} MB`);
  return { file, url: file, bytes };
});

fs.writeFileSync(path.join(outDir, 'index.json'), JSON.stringify({ packs: entries }, null, 2) + '\n');
console.log(`voices/index.json  ${entries.length} paquete(s)`);
