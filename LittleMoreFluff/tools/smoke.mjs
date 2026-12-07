// Smoke test for A Little More Fluff, using the system Chrome.
//   node LittleMoreFluff/tools/smoke.mjs            (loads index.html via file://)
//   GAME_URL=https://.../LittleMoreFluff/ node LittleMoreFluff/tools/smoke.mjs
// Fails on any console error or page error. Plays the level 1 tutorial with
// real touch drags and taps, triggers real rule failures by touch, solves every
// level through game.solve() (the same move path the UI uses), checks the win
// cards, checks layout at 390x844, 375x667 and 320x568, and saves screenshots
// to LittleMoreFluff/tools/out/.
import { createRequire } from 'node:module';
import { mkdir } from 'node:fs/promises';
import { fileURLToPath, pathToFileURL } from 'node:url';
import path from 'node:path';
import assert from 'node:assert/strict';

const require = createRequire(new URL('../../GemSculpt/package.json', import.meta.url));
const puppeteer = require('puppeteer-core');

const here = path.dirname(fileURLToPath(import.meta.url));
const OUT = path.join(here, 'out');
await mkdir(OUT, { recursive: true });
const URL0 = process.env.GAME_URL || pathToFileURL(path.join(here, '..', 'index.html')).href;
const withQ = (u, q) => u + (u.includes('?') ? '&' : '?') + q;
const sleep = ms => new Promise(r => setTimeout(r, ms));

const browser = await puppeteer.launch({
  executablePath: process.env.CHROME || '/Applications/Google Chrome.app/Contents/MacOS/Google Chrome',
  headless: true,
});
const errors = [];
let page, cdp;
async function newPage(w, h) {
  if (page) await page.close();
  page = await browser.newPage();
  page.on('console', m => { if (m.type() === 'error') errors.push(`console: ${m.text()}${m.location()?.url ? ' (' + m.location().url + ')' : ''}`); });
  page.on('pageerror', e => errors.push(`pageerror: ${e.message}`));
  await page.setViewport({ width: w, height: h, deviceScaleFactor: 2, isMobile: true, hasTouch: true });
  cdp = await page.createCDPSession();
}
const shot = name => page.screenshot({ path: path.join(OUT, `${name}.png`) });
const ok = (cond, msg) => { assert.ok(cond, msg); console.log('  ok -', msg); };

async function tapSel(sel) {
  const r = await page.$eval(sel, el => { const b = el.getBoundingClientRect(); return { x: b.x + b.width / 2, y: b.y + b.height / 2, w: b.width, h: b.height }; });
  await page.touchscreen.tap(r.x, r.y);
  await sleep(250);
  return r;
}
async function partXY(p) { return page.evaluate(p => game.screenPos(p), p); }
async function touchDrag(a, b, steps = 12) {
  const A = await partXY(a), B = await partXY(b);
  const pt = (x, y) => [{ x: Math.round(x), y: Math.round(y), id: 1, radiusX: 6, radiusY: 6, force: 1 }];
  await cdp.send('Input.dispatchTouchEvent', { type: 'touchStart', touchPoints: pt(A.x, A.y) });
  for (let i = 1; i <= steps; i++) {
    await cdp.send('Input.dispatchTouchEvent', { type: 'touchMove', touchPoints: pt(A.x + (B.x - A.x) * i / steps, A.y + (B.y - A.y) * i / steps) });
    await sleep(16);
  }
  await cdp.send('Input.dispatchTouchEvent', { type: 'touchEnd', touchPoints: [] });
}
async function tapPart(p) { const q = await partXY(p); await page.touchscreen.tap(q.x, q.y); await sleep(120); }
const state = () => page.evaluate(() => game.state);
const coachText = () => page.evaluate(() => game.coachText);
async function idle() { for (let i = 0; i < 100; i++) { if (!(await page.evaluate(() => game.busy))) return; await sleep(50); } }
async function waitCard(text) {
  for (let i = 0; i < 120; i++) {
    const t = await page.evaluate(() => document.querySelector('#overlay.on .card')?.textContent || '');
    if (t && (!text || t.includes(text))) return t;
    await sleep(100);
  }
  throw new Error('card did not appear: ' + text);
}
async function inViewport(sel) {
  return page.$$eval(sel, els => els.map(el => { const r = el.getBoundingClientRect(); return { r: [r.left, r.top, r.right, r.bottom].map(Math.round), ok: r.width > 0 && r.left >= -1 && r.top >= -1 && r.right <= innerWidth + 1 && r.bottom <= innerHeight + 1 }; }));
}

// ------------------------------------------------------------------ 390x844
console.log('# start screen and level 1 tutorial (390x844)');
await newPage(390, 844);
await page.goto(URL0);
await page.evaluate(() => localStorage.clear());
await page.reload();
await sleep(300);
await shot('00-start');
const steps = await page.$$eval('#howtoStart li', els => els.map(e => e.textContent.trim()));
ok(steps.length === 3, 'start screen shows exactly 3 how-to-play steps');
for (const s of steps) ok(s.split(/\s+/).length <= 13, `step is short: "${s}"`);
ok(await page.$eval('a.allgames', a => a.getAttribute('href') === '../'), '"All games" link points to ../');
await tapSel('#playBtn');
let card = await waitCard('Tufts of stuffing');
ok(card.includes('Got it'), 'level 1 opens with the "Tufts of stuffing" callout');
await shot('01-L1-callout');
await tapSel('#overlay .btn.primary');
await sleep(400);
await shot('02-L1-start');
ok((await page.$eval('#goalText', e => e.textContent)).includes('Make both ears stand up'), 'goal banner shows the level goal');
ok((await coachText()).includes('floppy ear'), 'coach tells the player what to drag');
ok(await page.evaluate(() => !!document.querySelector('#handLayer .hand')), 'tutorial hand is visible');
// a wrong move is redirected, not applied
await touchDrag('head', 'earR');
await sleep(500);
ok((await state()).earR === 3, 'a full ear refuses another tuft');
// step 1: real drag head -> floppy ear
await touchDrag('head', 'earL');
await sleep(600);
let st = await state();
ok(st.head === 4 && st.earL === 2, 'touch drag moved one tuft head -> ear');
ok((await coachText()).includes('One more') || (await coachText()).includes('one more'), 'coach updates after step 1');
// undo + redo by drag
await tapSel('#undoBtn'); await sleep(500);
ok((await state()).earL === 1, 'Undo puts the tuft back');
await touchDrag('head', 'earL'); await sleep(600);
// step 2: tap head, then tap ear
await tapPart('head');
ok((await coachText()).toLowerCase().includes('tap'), 'tapping a part asks for a neighbor tap');
await tapPart('earL');
card = await waitCard('Level 1 complete');
ok(card.includes('Next'), 'level 1 win card appears with Next');
st = await state();
ok(st.earL === 3 && st.head === 3, 'tap-tap moved the second tuft');
await shot('03-L1-win');
await tapSel('#overlay .btn.primary');

// ------------------------------------------------------------------ level 2: real failure + no-seam by touch
console.log('# level 2');
card = await waitCard('Seams and firm parts'); await shot('04-L2-callout');
await tapSel('#overlay .btn.primary'); await sleep(400);
await shot('05-L2-start');
await touchDrag('legL', 'armW'); await sleep(400);
ok((await coachText()).includes("isn't sewn"), 'dropping on a part with no seam explains why');
ok((await state()).armW === 1, 'no-seam drop changes nothing');
await touchDrag('body', 'armW'); await sleep(900);
ok((await coachText()).includes('slumped'), 'breaking a keep-firm rule explains what happened');
await shot('06-L2-fail');
await idle(); await sleep(300);
st = await state();
ok(st.body === 4 && st.armW === 1, 'the failing move auto-undoes');
await tapSel('#hintBtn');
ok((await coachText()).includes('Idea'), 'first Hint explains the key idea');
await tapSel('#hintBtn');
ok((await coachText()).includes('Try this'), 'second Hint points at a move');
await page.evaluate(() => game.solve());
card = await waitCard('Level 2 complete'); await shot('07-L2-win');
await tapSel('#overlay .btn.primary');

// ------------------------------------------------------------------ level 3: the pup rolls if the belly is not ready
console.log('# level 3');
card = await waitCard('Sleepy passengers'); await shot('08-L3-callout');
await tapSel('#overlay .btn.primary'); await sleep(400);
await shot('09-L3-start');
await touchDrag('armA', 'belly'); await sleep(900);
ok((await coachText()).includes('rolled'), 'softening an arm before the belly is firm drops the pup');
await shot('10-L3-fail');
await idle(); await sleep(300);
ok((await state()).armA === 3, 'pup failure auto-undoes');
await page.evaluate(() => game.solve());
card = await waitCard('Level 3 complete'); await shot('11-L3-win');
await tapSel('#overlay .btn.primary');

// ------------------------------------------------------------------ level 4: mouse + legs
console.log('# level 4');
card = await waitCard('Count the legs'); await tapSel('#overlay .btn.primary'); await sleep(400);
await shot('12-L4-start');
await touchDrag('head', 'trunk'); await sleep(900);
ok((await coachText()).includes('mouse woke'), 'draining the head wakes the mouse');
await idle(); await sleep(300);
await page.evaluate(() => game.solve());
card = await waitCard('Level 4 complete'); await shot('13-L4-win');
await tapSel('#overlay .btn.primary');

// ------------------------------------------------------------------ level 5: the aha level
console.log('# level 5');
card = await waitCard('Cats are long'); await tapSel('#overlay .btn.primary'); await sleep(400);
await shot('14-L5-start');
await touchDrag('back', 'hips'); await sleep(900);
ok((await coachText()).includes('kitten slid'), 'softening the back without a bridge drops the kitten');
await idle(); await sleep(300);
await page.evaluate(() => game.solve());
card = await waitCard('All done, thank you for playing!');
ok((await page.$$('#overlay .lvbtn')).length === 5, 'final card has a level picker for all 5 levels');
await shot('15-L5-win');

// ------------------------------------------------------------------ solvability (BFS) and persistence
console.log('# solvability and saved progress');
const mins = await page.evaluate(() => game.levels.map((l, i) => { const p = game.bfs(i + 1); return p ? p.length : -1; }));
mins.forEach((m, i) => ok(m > 0, `level ${i + 1} is solvable by BFS (${m} moves minimum)`));
await page.reload(); await sleep(300);
ok(await page.$eval('#pickerStart', e => e.classList.contains('on') && e.querySelectorAll('.lvbtn').length === 5), 'start screen shows the level picker after progress');
await shot('16-start-progress');
await page.goto(withQ(URL0, 'level=3')); await sleep(500);
ok(await page.evaluate(() => game.level === 3), '?level=3 jumps to level 3');

// ------------------------------------------------------------------ regressions from playtest review #1
console.log('# regressions');
await newPage(390, 844);
await page.goto(URL0); await page.evaluate(() => { localStorage.clear(); } ); await page.evaluate(() => localStorage.setItem('LittleMoreFluff.progress', JSON.stringify({ beaten: [0] })));
await page.reload(); await sleep(300);
await tapSel('#pickerStart [data-lv="0"]');
await waitCard('Tufts of stuffing'); await tapSel('#overlay .btn.primary'); await sleep(300);
await touchDrag('head', 'earL'); await sleep(600);
ok((await state()).earL === 2, 'touch works after entering a level from the saved level picker');
await tapSel('#restartBtn'); await sleep(300);
ok((await coachText()).includes("Teddy's head"), 'Restart resets the tutorial coach to step 1');
await touchDrag('head', 'earL'); await sleep(80);
await tapSel('#restartBtn'); await sleep(700);
let sh = await page.evaluate(() => [game.state, game.shown]);
ok(JSON.stringify(sh[0]) === JSON.stringify(sh[1]) && sh[0].earL === 1, 'Restart during a flying tuft leaves the shown plush matching the real state');
await page.evaluate(() => game.loadLevel(2)); await sleep(400);
await tapPart('legL'); await sleep(150);
await touchDrag('body', 'armW'); await sleep(900);
ok((await coachText()).includes('slumped'), 'a drag after a tap selection moves from where the drag started');
await idle(); await sleep(300);
await page.evaluate(() => game.loadLevel(4)); await sleep(400);
for (const leg of ['legFB', 'legNB', 'legFF', 'legNF']) {
  await tapPart(leg); const chosen = await page.evaluate(() => game.selected);
  ok(chosen === leg, `tapping the ${leg} selects it`);
  await tapPart(leg);
}
await page.evaluate(async () => { await game.move('legNB', 'body'); });
await sleep(600);
const headBefore = (await state()).head;
await touchDrag('body', 'ear'); await sleep(500);
ok((await state()).head === headBefore && (await coachText()).includes("isn't sewn"), 'dropping on an unconnected part is refused with a reason, not redirected');
await page.evaluate(() => game.loadLevel(3)); await sleep(400);
await page.evaluate(async () => { await game.move('hips', 'belly'); await new Promise(r => setTimeout(r, 450)); await game.move('hips', 'belly'); await new Promise(r => setTimeout(r, 450)); await game.move('armA', 'belly'); });
await sleep(700);
ok((await coachText()).includes('belly has him'), 'the coach acknowledges the pup landing on the belly');
await shot('17-L3-handoff');
// review #2: fail auto-undo leaves the failure explanation, not a stale handoff line
await page.evaluate(() => game.loadLevel(3)); await sleep(400);
await touchDrag('armA', 'belly'); await sleep(2400); await idle();
ok((await coachText()).includes('rolled'), 'after an auto-undo the coach still explains the failure');
// review #2: a tap transfer clears the donor selection
await page.evaluate(() => game.loadLevel(2)); await sleep(400);
await tapPart('legL'); await tapPart('body'); await sleep(500);
ok((await page.evaluate(() => game.selected)) === null && (await state()).body === 5, 'a tap-to-tap transfer moves one tuft and clears the selection');
// review #2: Restart resets the move count
await page.evaluate(() => game.loadLevel(1)); await sleep(400);
await page.evaluate(async () => { await game.move('head', 'earL'); }); await sleep(500);
await tapSel('#restartBtn'); await sleep(300);
ok((await page.evaluate(() => game.moves)) === 0, 'Restart resets the move count');
// review #2: leaving during the win animation never shows a win card on the next level
await page.evaluate(async () => { await game.move('head', 'earL'); }); await sleep(450);
page.evaluate(() => game.move('head', 'earL'));
await sleep(450); await tapSel('#homeBtn'); await tapSel('#playBtn'); await sleep(2600);
const lvlNow = await page.evaluate(() => game.level);
const falseWin = await page.evaluate(() => (document.querySelector('#overlay.on .card')?.textContent || '').includes('complete'));
ok(!falseWin, `leaving during a win animation does not pop a win card on level ${lvlNow}`);

// ------------------------------------------------------------------ layout at three phone sizes
for (const [w, h] of [[390, 844], [375, 667], [320, 568]]) {
  console.log(`# layout ${w}x${h}`);
  await newPage(w, h);
  await page.goto(URL0); await sleep(300);
  const startEls = await inViewport('#start h1, #howtoStart, #playBtn, .allgames');
  ok(startEls.every(e => e.ok), `start screen fits at ${w}x${h}`);
  await shot(`20-start-${w}x${h}`);
  for (let n = 1; n <= 5; n++) {
    await page.evaluate(n => game.loadLevel(n), n); await sleep(450);
    const els = await inViewport('.hud, .goal, .coach, .tools, .tool, #badgeLayer .badge');
    const bad = els.filter(e => !e.ok);
    ok(bad.length === 0, `level ${n} UI and all part badges are on screen at ${w}x${h}${bad.length ? ' ' + JSON.stringify(bad) : ''}`);
    const btn = await page.$$eval('.tool, .iconbtn', els => els.map(e => { const r = e.getBoundingClientRect(); return Math.min(r.width, r.height); }));
    ok(Math.min(...btn) >= 44, `buttons are at least 44px at ${w}x${h}`);
    const art = await page.evaluate(() => { const r = document.querySelector('#artLayer [data-rig=whole]').getBoundingClientRect(), s = document.getElementById('stage').getBoundingClientRect(); return { ok: r.left >= s.left - 2 && r.right <= s.right + 2 && r.top >= s.top - 2 && r.bottom <= s.bottom + 2 }; });
    ok(art.ok, `level ${n} art fits inside the stage at ${w}x${h}`);
    if (w !== 390) await shot(`21-L${n}-${w}x${h}`);
  }
}

ok(errors.length === 0, 'no console or page errors' + (errors.length ? ':\n' + errors.join('\n') : ''));
console.log('\nSMOKE TEST PASSED. Screenshots in', OUT);
await browser.close();
process.exit(0);
