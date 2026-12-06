// Inlines tools/levels.json and tools/art.js into index.html (between marker
// comments), keeping index.html a single self-contained file.
// Usage: node WhoSleptHere/tools/build.mjs
import { readFileSync, writeFileSync, existsSync } from 'node:fs';

const dir = new URL('..', import.meta.url);
const htmlPath = new URL('index.html', dir);
let html = readFileSync(htmlPath, 'utf8');

function inline(name, content) {
  const re = new RegExp(`/\\*${name}-BEGIN\\*/[\\s\\S]*?/\\*${name}-END\\*/`);
  if (!re.test(html)) throw new Error(`marker ${name} not found`);
  html = html.replace(re, () => `/*${name}-BEGIN*/${content}/*${name}-END*/`);
}

const levels = JSON.parse(readFileSync(new URL('tools/levels.json', dir), 'utf8'));
inline('LEVELS', JSON.stringify(levels));
const artPath = new URL('tools/art.js', dir);
if (existsSync(artPath)) {
  const art = readFileSync(artPath, 'utf8').replace(/<\/script/gi, '<\\/script');
  inline('ART', '\n' + art.trim() + '\n');
} else {
  console.log('tools/art.js not found; keeping current art block');
}
writeFileSync(htmlPath, html);
console.log(`index.html ${(html.length / 1024).toFixed(0)} KB`);
