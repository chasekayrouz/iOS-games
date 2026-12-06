// Brute-force solver for Who Slept Here? levels.
// Usage: node WhoSleptHere/tools/solver.mjs            (all levels)
//        node WhoSleptHere/tools/solver.mjs 4          (one level, verbose)
// Reads tools/levels.json (the same data embedded in index.html).
import { readFileSync } from 'node:fs';
import { pathToFileURL } from 'node:url';


// footprint cells for a pose at rotation r (CW quarter turns), normalized to min 0
export function footprint(cells, r) {
  let pts = cells.map(c => ({ x: c[0], y: c[1], w: c[2], p: c[3] }));
  for (let i = 0; i < r; i++) {
    const H = Math.max(...pts.map(q => q.y)) + 1;
    pts = pts.map(q => ({ ...q, x: H - 1 - q.y, y: q.x }));
  }
  return pts;
}

export function solveLevel(level, animals) {
  const { cols, rows } = level;
  const depth = level.depth.map(row => row.split('').map(Number));
  const fur = level.fur || [];
  const cands = level.tray.map(id => {
    const a = animals[id];
    const list = [null];
    const seen = new Set();
    for (const [poseName, pose] of Object.entries(a.poses)) {
      if (level.poses === false && poseName !== a.defaultPose) continue;
      for (let r = 0; r < 4; r++) {
        const fp = footprint(pose.cells, r);
        const W = Math.max(...fp.map(q => q.x)) + 1, H = Math.max(...fp.map(q => q.y)) + 1;
        for (let y = 0; y + H <= rows; y++) for (let x = 0; x + W <= cols; x++) {
          const cells = fp.map(q => ({ x: q.x + x, y: q.y + y, w: q.w }));
          if (cells.some(c => depth[c.y][c.x] < c.w)) continue;
          const key = poseName + '|' + cells.map(c => `${c.x},${c.y},${c.w}`).sort().join(';');
          if (seen.has(key)) continue; // rotationally identical depth footprint
          seen.add(key);
          list.push({ id, pose: poseName, rot: r, x, y, cells });
        }
      }
    }
    return list;
  });
  const sols = [];
  const acc = depth.map(row => row.map(() => 0));
  const owners = depth.map(row => row.map(() => []));
  function rec(i, chosen) {
    if (i === cands.length) {
      for (let y = 0; y < rows; y++) for (let x = 0; x < cols; x++) if (acc[y][x] !== depth[y][x]) return;
      for (const f of fur) if (!owners[f.y][f.x].some(id => animals[id].fur === f.fur)) return;
      sols.push(chosen.filter(Boolean).map(c => ({ id: c.id, pose: c.pose, rot: c.rot, x: c.x, y: c.y })));
      return;
    }
    for (const c of cands[i]) {
      if (c) {
        let ok = true;
        for (const q of c.cells) { if (acc[q.y][q.x] + q.w > depth[q.y][q.x]) { ok = false; break; } }
        if (!ok) continue;
        for (const q of c.cells) { acc[q.y][q.x] += q.w; owners[q.y][q.x].push(c.id); }
        rec(i + 1, [...chosen, c]);
        for (const q of c.cells) { acc[q.y][q.x] -= q.w; owners[q.y][q.x].pop(); }
      } else rec(i + 1, [...chosen, null]);
    }
  }
  rec(0, []);
  return sols;
}

// Depth-only solutions (ignoring fur) to see what fur clues rule out.
export function solveDepthOnly(level, animals) {
  return solveLevel({ ...level, fur: [] }, animals);
}

if (import.meta.url === pathToFileURL(process.argv[1]).href) main();

function main() {
const data = JSON.parse(readFileSync(new URL('./levels.json', import.meta.url), 'utf8'));
const only = process.argv[2] ? Number(process.argv[2]) : null;
let fail = false;
data.levels.forEach((lv, i) => {
  if (only && only !== i + 1) return;
  const sols = solveLevel(lv, data.animals);
  const depthOnly = solveDepthOnly(lv, data.animals);
  const norm = s => JSON.stringify([...s].map(p => ({ id: p.id, pose: p.pose, rot: p.rot, x: p.x, y: p.y })).sort((a, b) => a.id < b.id ? -1 : 1));
  const intendedOk = sols.some(s => norm(s) === norm(lv.solution));
  console.log(`L${i + 1} ${lv.name}: ${sols.length} solution(s), ${depthOnly.length} ignoring fur; designer solution ${intendedOk ? 'valid' : 'NOT FOUND'}`);
  if (only) { for (const s of sols) console.log('  sol', JSON.stringify(s)); for (const s of depthOnly) if (!sols.some(t => JSON.stringify(t) === JSON.stringify(s))) console.log('  fur rules out', JSON.stringify(s)); }
  if (!sols.length || !intendedOk) fail = true;
});
if (fail) { console.error('FAIL'); process.exit(1); }
}
