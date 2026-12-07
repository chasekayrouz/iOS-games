// Bundle the editable template and sources into the collection's playable page.
import { build } from 'esbuild';
import { readFile, writeFile } from 'node:fs/promises';
import { fileURLToPath } from 'node:url';

const root = new URL('..', import.meta.url);
const out = await build({
  entryPoints: [fileURLToPath(new URL('src/main.js', root))],
  bundle: true,
  minify: true,
  format: 'esm',
  target: ['es2020', 'safari15'],
  write: false,
  legalComments: 'inline',
  banner: { js: '/*!\n' + await readFile(new URL('node_modules/three/LICENSE', root), 'utf8') + '*/' },
});
const js = out.outputFiles[0].text;
const css = await readFile(new URL('src/style.css', root), 'utf8');
let html = await readFile(new URL('game.html', root), 'utf8');
html = html
  .replace('<link rel="stylesheet" href="src/style.css" />', () => `<style>\n${css}</style>`)
  .replace('<script type="module" src="build/app.js"></script>', () => `<script type="module">\n${js.replace(/<\/script/gi, '<\\/script')}</script>`);
await writeFile(new URL('index.html', root), html);
console.log(`index.html  ${(Buffer.byteLength(html) / 1024).toFixed(0)} KB`);
