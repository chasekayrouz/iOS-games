// Smoke test for Who Slept Here?
// Usage: node WhoSleptHere/tools/smoke.mjs            (file://, local build)
//        GAME_URL=https://chasekayrouz.github.io/iOS-games/WhoSleptHere/ node WhoSleptHere/tools/smoke.mjs
// Plays level 1's tutorial with real touch drags/taps at screen coordinates, solves every
// level, checks win cards, checks layout at 390x844 / 375x667 / 320x568, and saves
// screenshots into WhoSleptHere/tools/out/.
import { createRequire } from 'node:module';
import { mkdirSync } from 'node:fs';
import { fileURLToPath, pathToFileURL } from 'node:url';

const require = createRequire(new URL('../../GemSculpt/package.json', import.meta.url));
const puppeteer = require('puppeteer-core');

const here = fileURLToPath(new URL('.', import.meta.url));
const OUT = here + 'out/';
mkdirSync(OUT, { recursive: true });
const BASE = process.env.GAME_URL || pathToFileURL(fileURLToPath(new URL('../index.html', import.meta.url))).href;
const url = (q = '') => BASE + (q ? (BASE.includes('?') ? '&' : '?') + q : '');
const sleep = ms => new Promise(r => setTimeout(r, ms));

const errors = [];
let failures = 0;
const ok = (cond, msg) => { if (cond) console.log('  ok  ' + msg); else { failures++; console.log('  FAIL ' + msg); } };

const browser = await puppeteer.launch({
  executablePath: '/Applications/Google Chrome.app/Contents/MacOS/Google Chrome',
  headless: true,
  args: ['--autoplay-policy=no-user-gesture-required'],
});

async function newPage(width, height) {
  const page = await browser.newPage();
  page.on('console', m => { if (m.type() === 'error') errors.push(`console: ${m.text()}`); });
  page.on('pageerror', e => errors.push(`pageerror: ${e.message}`));
  page.on('requestfailed', r => { if (!r.url().startsWith('data:')) errors.push(`requestfailed: ${r.url()}`); });
  await page.setViewport({ width, height, deviceScaleFactor: 2, isMobile: true, hasTouch: true });
  return page;
}
async function tap(page, x, y) {
  await page.touchscreen.touchStart(x, y);
  await sleep(40);
  await page.touchscreen.touchEnd();
  await sleep(250);
}
async function touchDrag(page, x1, y1, x2, y2, steps = 14) {
  await page.touchscreen.touchStart(x1, y1);
  await sleep(30);
  for (let i = 1; i <= steps; i++) {
    await page.touchscreen.touchMove(x1 + (x2 - x1) * i / steps, y1 + (y2 - y1) * i / steps);
    await sleep(16);
  }
  await sleep(60);
  await page.touchscreen.touchEnd();
  await sleep(350);
}
async function tapSel(page, sel) {
  const r = await page.$eval(sel, el => { const b = el.getBoundingClientRect(); return { x: b.left + b.width / 2, y: b.top + b.height / 2 }; });
  await tap(page, r.x, r.y);
}
const modalText = page => page.evaluate(() => { const m = document.querySelector('#modal'); return m.classList.contains('hidden') ? '' : m.innerText; });
async function waitForModal(page, re, ms = 6000) {
  const t0 = Date.now();
  while (Date.now() - t0 < ms) { const t = await modalText(page); if (re.test(t)) { await sleep(450); return t; } await sleep(150); }
  return await modalText(page);
}
async function dismissCallout(page) {
  const t = await modalText(page);
  if (/Got it/.test(t)) { await tapSel(page, '#modal [data-act="close"]'); await sleep(250); return t.split('\n')[0]; }
  return null;
}

// ---------- main run at 390x844 ----------
console.log(`Testing ${BASE}`);
const page = await newPage(390, 844);
await page.goto(url(), { waitUntil: 'load' });
await page.evaluate(() => localStorage.clear());
await page.reload({ waitUntil: 'load' });
await sleep(300);
await page.screenshot({ path: OUT + '00-start.png' });
const startInfo = await page.evaluate(() => ({
  steps: document.querySelectorAll('#howtoStart li').length,
  play: !!document.querySelector('#playBtn'),
  allGames: document.querySelector('.allgames')?.getAttribute('href'),
  premise: document.querySelector('.premise')?.innerText,
}));
ok(startInfo.steps === 3 && startInfo.play && startInfo.allGames === '../', 'start screen: 3 how-to steps, Play button, All games link');

// solvability via the in-page brute-force solver
const counts = await page.evaluate(() => game.levels.map((_, i) => game.solutions(i + 1).length));
ok(counts.every(c => c >= 1), `every level solvable by in-page solver (solutions: ${counts.join(', ')})`);

await tapSel(page, '#playBtn');
await sleep(400);
ok(await page.evaluate(() => game.level === 1), 'Play starts level 1');
await page.screenshot({ path: OUT + '01-level1-start.png' });

// ---------- level 1 tutorial with real touches ----------
console.log('Level 1 tutorial');
let st = await page.evaluate(() => game.state);
ok(st.coachStep === 'look', 'coach first explains what the dots mean');
console.log('    coach[look]: ' + await page.$eval('#status', el => el.innerText.replace(/\n/g, ' ')));
await tapSel(page, '#coachOk');
st = await page.evaluate(() => game.state);
ok(st.coachStep === 'drag', 'after OK, coach asks to drag Olly');
const handVisible = await page.evaluate(() => getComputedStyle(document.querySelector('#hand')).animationName !== 'none');
ok(handVisible, 'pulsing hand is animating');
{
  const s = await page.evaluate(() => game.slotCenter('olly'));
  const t = await page.evaluate(() => game.targetBox('olly'));
  const lift = await page.evaluate(() => game.dragLift());
  await touchDrag(page, s.x, s.y, t.x, t.y + lift);
}
const coachSeen = [];
for (let i = 0; i < 8; i++) {
  st = await page.evaluate(() => game.state);
  if (st.solved) break;
  coachSeen.push(st.coachStep);
  const msg = await page.$eval('#status', el => el.innerText);
  console.log(`    coach[${st.coachStep}]: ${msg}`);
  if (st.coachStep === 'turn') {
    const c = await page.evaluate(() => game.animalCenter('olly'));
    await tap(page, c.x, c.y);
  } else if (st.coachStep === 'slide') {
    const [x1, y1, x2, y2] = await page.evaluate(() => game.slidePath('olly'));
    await touchDrag(page, x1, y1, x2, y2);
  } else if (st.coachStep === 'drag') {
    const s = await page.evaluate(() => game.slotCenter('olly'));
    const t = await page.evaluate(() => game.targetBox('olly'));
    const lift = await page.evaluate(() => game.dragLift());
    await touchDrag(page, s.x, s.y, t.x, t.y + lift);
  }
}
ok(coachSeen.includes('turn'), `tutorial needed a turn (steps: ${coachSeen.join(' > ')})`);
st = await page.evaluate(() => game.state);
ok(st.solved, 'level 1 solved through real taps and drags');
let txt = await waitForModal(page, /Level complete/);
ok(/Level complete/.test(txt) && /Next/.test(txt), 'level 1 win card with Next');
await page.screenshot({ path: OUT + '01-level1-win.png' });

// ---------- levels 2..5 ----------
const N = await page.evaluate(() => game.levels.length);
for (let n = 2; n <= N; n++) {
  console.log(`Level ${n}`);
  if (n === 2) { await tapSel(page, '#modal [data-act="next"]'); await sleep(400); }
  else await page.evaluate(k => game.loadLevel(k), n);
  await sleep(300);
  ok(await page.evaluate(() => game.level) === n, `level ${n} loaded`);
  const callout = await dismissCallout(page);
  console.log(`    callout: ${callout}`);
  const goal = await page.$eval('#goal', el => el.innerText.replace(/\n/g, ' '));
  console.log(`    goal: ${goal}`);
  await page.screenshot({ path: OUT + `0${n}-level${n}-start.png` });
  if (n === 4) {
    // hint with stacked animals: Olly (the decoy) placed, Bunny dropped on top of him
    await page.evaluate(() => { game.loadLevel(4); });
    await sleep(200);
    const lift = await page.evaluate(() => game.dragLift());
    let s = await page.evaluate(() => game.slotCenter('olly'));
    let t = await page.evaluate(() => game.cellCenter(2, 1));
    await touchDrag(page, s.x, s.y, t.x, t.y + 0.5 * (await page.evaluate(() => game.state.cell)) + lift);
    s = await page.evaluate(() => game.slotCenter('bunny'));
    t = await page.evaluate(() => game.cellCenter(1, 1));
    const cell = await page.evaluate(() => game.state.cell);
    await touchDrag(page, s.x, s.y, t.x + cell / 2, t.y + cell / 2 + lift);
    const on = await page.evaluate(() => [game.state.animals.olly.on, game.state.animals.bunny.on]);
    await tapSel(page, '#hintBtn'); await tapSel(page, '#hintBtn');
    const msg = await page.evaluate(() => document.querySelector('#toast .msg').innerText);
    console.log(`    stacked hint: ${msg}`);
    const handFrom = await page.evaluate(() => { const h = document.querySelector('#hand'); return { x: parseFloat(h.style.getPropertyValue('--x')) + 4, y: parseFloat(h.style.getPropertyValue('--y')) + 2, x2: parseFloat(h.style.getPropertyValue('--x2')) + 4, y2: parseFloat(h.style.getPropertyValue('--y2')) + 2 }; });
    await touchDrag(page, handFrom.x, handFrom.y, handFrom.x2, handFrom.y2);
    const after = await page.evaluate(() => game.state.animals);
    const named = /Olly didn't nap here/.test(msg) ? 'olly' : /Bunny is lying on top/.test(msg) ? 'bunny' : null;
    ok(on[0] && named && !after[named].on, `following the stacked-board hint moves the animal it names (${named})`);
    await page.screenshot({ path: OUT + '04-level4-hint-stacked.png' });
  }
  if (n === 2) {
    // real-touch checks: drag Bunny on, tap to rotate, drag back to basket, undo, restart
    const s = await page.evaluate(() => game.slotCenter('bunny'));
    const lift = await page.evaluate(() => game.dragLift());
    const t = await page.evaluate(() => game.cellCenter(1, 0));
    await touchDrag(page, s.x, s.y, t.x + 20, t.y + 20 + lift);
    let a = await page.evaluate(() => game.state.animals.bunny);
    ok(a.on, 'bunny dragged onto the cushion');
    const toast = await page.evaluate(() => !document.querySelector('#toast').classList.contains('off') && document.querySelector('#toast .msg').innerText);
    console.log(`    toast after wrong drop: ${toast}`);
    ok(!!toast, 'wrong drop explains itself in a toast');
    const c = await page.evaluate(() => game.animalCenter('bunny'));
    await tap(page, c.x, c.y);
    a = await page.evaluate(() => game.state.animals.bunny);
    ok(a.rot === 1, 'tap rotates a placed animal');
    const back = await page.evaluate(() => game.slotCenter('bunny'));
    await touchDrag(page, c.x, c.y, back.x, back.y);
    a = await page.evaluate(() => game.state.animals.bunny);
    ok(!a.on, 'dragging to the basket removes it');
    await tapSel(page, '#undoBtn');
    a = await page.evaluate(() => game.state.animals.bunny);
    ok(a.on, 'undo brings it back');
    await tapSel(page, '#hintBtn');
    const h1 = await page.evaluate(() => document.querySelector('#toast .msg').innerText);
    await tapSel(page, '#hintBtn');
    const h2 = await page.evaluate(() => document.querySelector('#toast .msg').innerText);
    const ghost = await page.evaluate(() => document.querySelector('#lGhost').childElementCount > 0 || document.querySelector('#hand').className !== '');
    console.log(`    hint 1: ${h1}\n    hint 2: ${h2}`);
    ok(h1 && h2 && h1 !== h2 && ghost, 'hint explains first, then points');
    await page.screenshot({ path: OUT + '02-level2-hint.png' });
    await tapSel(page, '#restartBtn');
    a = await page.evaluate(() => game.state.animals.bunny);
    ok(!a.on, 'restart clears the cushion');
  }
  if (n === 5) {
    // pose switch through the real button, then place and turn a 5-long Olly on a 4-row cushion
    await tapSel(page, '[data-pose="olly"] span');
    const p = await page.evaluate(() => game.state.animals.olly.pose);
    ok(p === 'stretched', 'pose button switches Olly to stretched');
    const s = await page.evaluate(() => game.slotCenter('olly'));
    const lift = await page.evaluate(() => game.dragLift());
    const t = await page.evaluate(() => game.cellCenter(3, 1));
    await touchDrag(page, s.x, s.y, t.x, t.y + lift);
    const c = await page.evaluate(() => game.animalCenter('olly'));
    await tap(page, c.x, c.y);
    const a = await page.evaluate(() => game.state.animals.olly);
    const f = await page.evaluate(a => game.footprint(a.id, a.pose, a.rot), a);
    ok(a.on && a.rot === 2 && a.y >= 0 && a.y + f.H <= 4, `turning stretched Olly skips the upright turn that would not fit (rot ${a.rot})`);
    await tapSel(page, '#restartBtn');
    ok(await page.evaluate(() => !game.state.animals.olly.on), 'restart still works after turning');
  }
  const solvedNow = await page.evaluate(() => game.solve());
  ok(solvedNow, `game.solve() solves level ${n}`);
  txt = await waitForModal(page, n === N ? /All done/ : /Level complete/);
  ok(n === N ? /All done, thank you for playing/.test(txt) && /Replay any level/.test(txt) : /Level complete/.test(txt), `level ${n} ${n === N ? 'final' : 'win'} card`);
  await page.screenshot({ path: OUT + `0${n}-level${n}-win.png` });
}

// a celebration must not leak into the next level
await page.evaluate(() => game.loadLevel(1));
await sleep(200);
await page.evaluate(() => game.solve());
await sleep(150);
await tapSel(page, '#homeBtn');
await page.evaluate(() => game.loadLevel(2));
await sleep(3500);
await dismissCallout(page);
const leak = await page.evaluate(() => ({ modal: document.querySelector('#modal').classList.contains('hidden') ? '' : document.querySelector('#modal').innerText, solved: game.state.solved, level: game.level }));
ok(leak.level === 2 && !leak.solved && !/Level complete/.test(leak.modal), 'leaving mid-celebration does not complete the next level');

// progress + start-screen picker
await page.goto(url(), { waitUntil: 'load' });
await sleep(300);
const picker = await page.evaluate(() => !document.querySelector('#startPicker').classList.contains('hidden') && document.querySelectorAll('#startPicker button').length);
ok(picker === N, 'start screen shows the level picker after progress');
await page.screenshot({ path: OUT + '00-start-picker.png' });
await page.close();

// ---------- layout at small sizes ----------
for (const [w, h] of [[390, 844], [375, 667], [320, 568]]) {
  console.log(`Layout ${w}x${h}`);
  const p = await newPage(w, h);
  await p.goto(url(), { waitUntil: 'load' });
  await p.evaluate(() => localStorage.clear());
  await p.reload({ waitUntil: 'load' });
  await sleep(250);
  const inView = sel => p.evaluate(s => [...document.querySelectorAll(s)].every(el => { const r = el.getBoundingClientRect(); return r.width === 0 || (r.top >= -0.5 && r.left >= -0.5 && r.bottom <= innerHeight + 0.5 && r.right <= innerWidth + 0.5); }), sel);
  ok(await inView('#start h1, .howto, #playBtn, .allgames, .premise'), `${w}x${h} start screen fits`);
  await p.screenshot({ path: OUT + `layout-${w}x${h}-start.png` });
  for (let n = 1; n <= N; n++) {
    await p.evaluate(k => game.loadLevel(k), n);
    await sleep(200);
    await dismissCallout(p);
    const fits = await inView('#topbar, #goal, #board, #status, #tray, #controls, .slot, .pose-btn span');
    const noOverlap = await p.evaluate(() => {
      const b = document.querySelector('#board').getBoundingClientRect(), s = document.querySelector('#status').getBoundingClientRect(), g = document.querySelector('#goal').getBoundingClientRect();
      return b.bottom <= s.top + 1 && b.top >= g.bottom - 1;
    });
    const cell = await p.evaluate(() => game.state.cell);
    ok(fits && noOverlap && cell >= 34, `${w}x${h} level ${n} fits (cell ${cell}px)`);
    if (n === 1 || n === N) await p.screenshot({ path: OUT + `layout-${w}x${h}-level${n}.png` });
  }
  await p.evaluate(() => game.loadLevel(5));
  await p.evaluate(() => game.solve());
  const t = await waitForModal(p, /All done/);
  ok(await inView('#modal .card') && /All done/.test(t), `${w}x${h} final card fits`);
  await p.screenshot({ path: OUT + `layout-${w}x${h}-final.png` });
  // how-to modal
  await p.evaluate(() => game.loadLevel(3));
  await dismissCallout(p);
  await tapSel(p, '#helpBtn');
  await sleep(300);
  ok(/How to play/.test(await modalText(p)) && await inView('#modal .card'), `${w}x${h} "?" reopens How to play`);
  await p.screenshot({ path: OUT + `layout-${w}x${h}-howto.png` });
  await p.close();
}

await browser.close();
if (errors.length) { failures++; console.log('Console/page errors:\n  ' + errors.join('\n  ')); }
console.log(failures ? `\n${failures} FAILURE(S)` : '\nAll smoke checks passed.');
process.exit(failures ? 1 : 0);
