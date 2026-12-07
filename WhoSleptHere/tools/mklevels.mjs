// Level source: builds tools/levels.json from designer solutions (depth maps are computed, never hand-typed).
// Usage: node WhoSleptHere/tools/mklevels.mjs [-v]   then   node WhoSleptHere/tools/build.mjs
import { writeFileSync } from 'node:fs';
import { animals, build, report } from './design.mjs';
const meta = [
  { name: "Olly's Nap", goal: 'Tuck Olly into the dent he left.', idea: 'Turn Olly until his shape matches the dent, then slide him in.', done: 'Olly napped here all afternoon.', callout: null },
  { name: 'Side by Side', goal: 'The kitten and Bunny napped side by side. Who lay where?', idea: 'The dent fits them two ways. The fur tufts show which way is right: gray is the kitten, white is Bunny.', done: 'The kitten and Bunny shared the cushion.', callout: 'fur' },
  { name: 'The Extra-Deep Dent', goal: 'Olly napped here, but some spots are extra deep. Why?', idea: 'Dents add up. Someone small slept on top of Olly.', done: 'The kitten curled up on Olly’s shoulder.', callout: 'stack' },
  { name: "One of You Wasn't Here", goal: 'Only two of these three napped here. Who?', idea: 'Olly has two heavy 2-dot spots, but this dent has only one deep spot. Did he really nap here?', done: 'Olly was out in the garden the whole time!', callout: 'decoy' },
  { name: 'Cuddle Pile', goal: 'All three piled up for a nap. Rebuild the pile!', idea: 'Somebody was stretched out long. Try the Curl/Stretch button.', done: 'What a cozy cuddle pile.', callout: 'poses' },
];
const L = [
  build('', 4, 5, [{id:'olly',pose:'curled',rot:1,x:1,y:1}], [], ['olly'], false),
  build('', 5, 5, [{id:'bunny',pose:'curled',rot:0,x:2,y:1},{id:'kitten',pose:'curled',rot:0,x:1,y:2}], [{x:1,y:3,fur:'gray'},{x:3,y:1,fur:'white'}], ['kitten','bunny'], false),
  build('', 5, 5, [{id:'olly',pose:'curled',rot:3,x:1,y:1},{id:'kitten',pose:'curled',rot:3,x:1,y:2}], [{x:2,y:2,fur:'gray'}], ['olly','kitten'], false),
  build('', 6, 5, [{id:'bunny',pose:'curled',rot:0,x:1,y:1},{id:'kitten',pose:'curled',rot:3,x:2,y:1}], [{x:3,y:1,fur:'gray'}], ['olly','kitten','bunny'], false),
  build('', 7, 4, [{id:'olly',pose:'stretched',rot:2,x:1,y:1},{id:'kitten',pose:'stretched',rot:0,x:3,y:2},{id:'bunny',pose:'curled',rot:0,x:2,y:1}], [{x:4,y:2,fur:'gray'},{x:2,y:2,fur:'white'}], ['olly','kitten','bunny'], true),
].map((l, i) => ({ ...meta[i], ...l, name: meta[i].name }));
if (process.argv[2] === '-v') for (const l of L) report(l);
writeFileSync(new URL('./levels.json', import.meta.url), JSON.stringify({ animals, levels: L }, null, 1));
