// Dev server with live rebuilds: http://localhost:5173
import { context } from 'esbuild';

const ctx = await context({
  entryPoints: { app: 'src/main.js' },
  bundle: true,
  format: 'esm',
  sourcemap: true,
  outdir: 'build',
  target: ['es2020'],
});
await ctx.watch();
const { port } = await ctx.serve({ servedir: '..', host: '127.0.0.1', port: Number(process.env.PORT) || 5173 });
console.log(`GemSculpt dev server: http://127.0.0.1:${port}/GemSculpt/game.html`);
