import { footprint, solveLevel } from './solver.mjs';
export const animals = {
  olly: { name: 'Olly', fur: 'golden', defaultPose: 'curled', poses: {
    curled: { cells: [[0,0,1,'head'],[0,1,2,'shoulder'],[1,1,2,'belly'],[2,1,1,'hips'],[2,0,1,'tail']] },
    stretched: { cells: [[0,0,1,'head'],[1,0,2,'shoulder'],[2,0,2,'belly'],[3,0,1,'hips'],[4,0,1,'tail']] } } },
  kitten: { name: 'Kitten', fur: 'gray', defaultPose: 'curled', poses: {
    curled: { cells: [[0,0,1,'head'],[0,1,1,'body'],[1,1,1,'tail']] },
    stretched: { cells: [[0,0,1,'head'],[1,0,1,'body'],[2,0,1,'tail']] } } },
  bunny: { name: 'Bunny', fur: 'white', defaultPose: 'curled', poses: {
    curled: { cells: [[0,0,1,'head'],[1,0,1,'head'],[0,1,1,'body'],[1,1,1,'body']] } } },
};
export function build(name, cols, rows, solution, fur, tray, poses) {
  const d = Array.from({length: rows}, () => Array(cols).fill(0));
  for (const p of solution) {
    for (const q of footprint(animals[p.id].poses[p.pose].cells, p.rot)) {
      const x = q.x + p.x, y = q.y + p.y;
      if (x >= cols || y >= rows) throw new Error(name + ' off grid');
      d[y][x] += q.w;
    }
  }
  return { name, cols, rows, depth: d.map(r => r.join('')), fur, tray, poses, solution };
}
export function report(lv) {
  console.log(`== ${lv.name}`); lv.depth.forEach(r => console.log('   ' + r.replace(/0/g, '.').split('').join(' ')));
  const s = solveLevel(lv, animals), d = solveLevel({ ...lv, fur: [] }, animals);
  console.log(`   ${s.length} sols, ${d.length} depth-only`); s.forEach(x => console.log('   S', JSON.stringify(x)));
  d.filter(x => !s.some(y => JSON.stringify(y) === JSON.stringify(x))).forEach(x => console.log('   furOut', JSON.stringify(x)));
}
