// Headless smoke test using the system Chrome:
//   node tools/test/smoke.mjs [outDir] [phone|landscape|desktop] [level]
// Loads index.html, checks for console errors, plays a few moves by
// tapping real screen coordinates, then auto-solves and screenshots the win.
import assert from 'node:assert/strict';
import puppeteer from 'puppeteer-core';
import { levels } from '../../src/levels.js';
import { mkdir } from 'node:fs/promises';
import { fileURLToPath, pathToFileURL } from 'node:url';
import path from 'node:path';

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '../..');
const outDir = path.resolve(process.argv[2] || path.join(root, 'tools/test/out'));
const device = process.argv[3] || 'phone';
const level = Number(process.argv[4] || 1);
await mkdir(outDir, { recursive: true });

const browser = await puppeteer.launch({
  executablePath: process.env.CHROME || '/Applications/Google Chrome.app/Contents/MacOS/Google Chrome',
  headless: true,
  args: ['--autoplay-policy=no-user-gesture-required'],
});
const page = await browser.newPage();
const VIEWPORTS = {
  phone: { width: 390, height: 844, deviceScaleFactor: 2, isMobile: true, hasTouch: true },
  small: { width: 320, height: 568, deviceScaleFactor: 2, isMobile: true, hasTouch: true },
  landscape: { width: 667, height: 375, deviceScaleFactor: 2, isMobile: true, hasTouch: true },
  tiny: { width: 568, height: 320, deviceScaleFactor: 2, isMobile: true, hasTouch: true },
  desktop: { width: 1280, height: 800, deviceScaleFactor: 1 },
};
const vp = VIEWPORTS[device] || VIEWPORTS.phone;
await page.setViewport(vp);
const touch = !!vp.hasTouch;
const inView = async (sel) => page.evaluate((sel) => {
  const r = document.querySelector(sel).getBoundingClientRect();
  return r.width > 0 && r.height > 0 && r.top >= 0 && r.left >= 0 && r.bottom <= innerHeight && r.right <= innerWidth;
}, sel);

const errors = [];
page.on('console', (m) => { if (m.type() === 'error' || m.type() === 'warning') errors.push(`[${m.type()}] ${m.text()}`); });
page.on('pageerror', (e) => errors.push(`[pageerror] ${e.message}`));

// Set GAME_URL (or GEMSCULPT_URL) to exercise a hosted build.
const url = new URL(process.env.GAME_URL || process.env.GEMSCULPT_URL || pathToFileURL(path.join(root, 'index.html')));
url.searchParams.set('seed', '7');
url.searchParams.set('level', level);
await page.goto(url.href, { waitUntil: 'load' });
assert.equal(await page.$eval('#level-num', (el) => el.textContent), `Level ${level}`);
await new Promise((r) => setTimeout(r, 800));
await page.screenshot({ path: path.join(outDir, `${device}-0-intro.png`) });

const tap = async (x, y) => {
  if (touch) await page.touchscreen.tap(x, y);
  else await page.mouse.click(x, y);
};

assert.ok(await inView('#btn-start'));
assert.equal(await page.$eval('#level-picker a[aria-current]', (el) => el.textContent), `Level ${level}`);
assert.equal(await page.evaluate(() => window.gemsculpt.view.group.visible), false);
// Observe actual draw calls. The target-colored interior used to be drawn
// by itself before the first row of scrambled gems appeared.
async function checkOpening(button) {
  await page.evaluate(() => {
    const { view, puzzle } = window.gemsculpt;
    window.opening = { gemFrames: 0, coreFrames: 0, wrongColors: false };
    view.gems.onBeforeRender = () => {
      if (!view.intro) return;
      window.opening.gemFrames++;
      if (puzzle.slot.some((color, i) => view.shownSlot[i] !== color)) window.opening.wrongColors = true;
    };
    view.core.onBeforeRender = () => { if (view.intro) window.opening.coreFrames++; };
  });
  await page.click(button);
  await page.waitForFunction(() => window.opening.gemFrames > 0 && !window.gemsculpt.view.intro);
  const opening = await page.evaluate(() => {
    const { view } = window.gemsculpt;
    delete view.gems.onBeforeRender;
    delete view.core.onBeforeRender;
    return { ...window.opening, coreRestored: view.core.visible };
  });
  assert.equal(opening.coreFrames, 0);
  assert.equal(opening.wrongColors, false);
  assert.equal(opening.coreRestored, true);
}
// Check the colors actually sent to the renderer, including the dark sockets
// behind the gems. A solved name must disappear again on replay.
async function assertLettering(covered) {
  if (level !== 1) return;
  const matches = await page.evaluate((covered) => {
    const { view: v, puzzle: p } = window.gemsculpt;
    return v.secretSlots.length > 0 && v.secretSlots.every((i) => {
      const expected = v.colors[covered ? v.disguise : p.target[i]];
      const gem = v.gems.instanceColor.array, socket = v.sockets.instanceColor.array;
      return !!p.locked[i] && expected.toArray().every((value, k) =>
        gem[i * 3 + k] === Math.fround(value) && socket[i * 3 + k] === Math.fround(value * 0.38));
    });
  }, covered);
  assert.ok(matches, covered ? 'cushion conceals the name' : 'cushion shows the name');
}
await checkOpening('#btn-start');
await assertLettering(true);
await page.screenshot({ path: path.join(outDir, `${device}-1-start.png`) });

// Play: pick a tray gem, then tap a matching target slot, via screen coords.
const plan = await page.evaluate(() => {
  const { puzzle, view, ui } = window.gemsculpt;
  let j = [...puzzle.tray].findIndex((c) => c >= 0);
  // Tap a stack with a multi-gem opening in view.
  if (puzzle.patches) {
    const visibleStack = [...puzzle.tray].findIndex((c, k) => c >= 0 && puzzle.trayCounts[k] > 1 &&
      puzzle.targetsFor(c).some((i) => view.projectSlot(i).facing > 0.3 && view.isUnobstructed(i) &&
        puzzle.patches.neighbors[i].some((n) => !puzzle.locked[n] && puzzle.target[n] === c)));
    if (visibleStack >= 0) j = visibleStack;
  }
  const color = puzzle.tray[j];
  const r = ui.trayRect;
  const col = j % ui.cols, row = Math.floor(j / ui.cols);
  const trayXY = { x: r.x + r.padX + (col + 0.5) * r.cell, y: r.y + r.padY + (row + 0.5) * r.cell };
  return { j, color, trayXY, total: puzzle.total, remaining: puzzle.remaining };
});
console.log('plan', JSON.stringify(plan));
if (!url.searchParams.has('gems')) assert.equal(plan.total, levels[level - 1].defaultGems);
if (level === 2 && !url.searchParams.has('gems')) {
  // A dense color exceeded the old marker pool. Check the real renderer
  // before the first move changes the available destinations.
  const coverage = await page.evaluate(() => {
    const { puzzle, view } = window.gemsculpt;
    const byColor = [...puzzle.patches.candidates.keys()].map((color) => puzzle.targetsFor(color));
    const targets = byColor.reduce((a, b) => a.length > b.length ? a : b);
    view.setTargets(targets, puzzle.target[targets[0]]);
    view.update(1/60);
    const marked = view.markers.count;
    view.setTargets([], null);
    return { total: targets.length, marked };
  });
  assert.ok(coverage.total > 256);
  assert.equal(coverage.marked, coverage.total);
}
await tap(plan.trayXY.x, plan.trayXY.y);
await new Promise((r) => setTimeout(r, 400));
const sel = await page.evaluate(() => {
  const g = window.gemsculpt;
  const sel = g.view.selected;
  const color = sel ? g.puzzle.colorAt(sel) : -1;
  const targets = g.puzzle.targetsFor(color);
  // Find a visible target and turn to it if needed.
  let best = null;
  for (const i of targets) {
    const p = g.view.projectSlot(i);
    if (!g.view.isUnobstructed(i, p)) continue;
    const score = p.facing + (g.puzzle.patches?.neighbors[i].some((n) => !g.puzzle.locked[n] && g.puzzle.target[n] === color) ? 1 : 0);
    if (!best || score > best.score) best = { i, score, ...p };
  }
  if (!best) best = { i: targets[0], facing: -1 };
  return { sel, targets: targets.length, best };
});
console.log('selected', JSON.stringify(sel));
await page.screenshot({ path: path.join(outDir, `${device}-2-selected.png`) });
if (sel.best && sel.best.facing < 0.3) {
  await page.evaluate((i) => window.gemsculpt.view.focusSlot(i), sel.best.i);
  await new Promise((r) => setTimeout(r, 900));
}
const target = await page.evaluate((i) => { const p = window.gemsculpt.view.projectSlot(i); return { x: p.x, y: p.y, facing: p.facing }; }, sel.best.i);
await tap(target.x, target.y);
await new Promise((r) => setTimeout(r, 900));
const after = await page.evaluate(() => ({ remaining: window.gemsculpt.puzzle.remaining, moves: window.gemsculpt.puzzle.moves }));
assert.equal(after.moves, 1);
assert.ok(plan.remaining - after.remaining >= 2);
console.log('after tap-move', JSON.stringify(after));
await page.screenshot({ path: path.join(outDir, `${device}-3-moved.png`) });

// Drag to rotate.
const W = vp.width, H = vp.height;
const yaw0 = await page.evaluate(() => window.gemsculpt.view.tYaw);
if (touch) {
  const cdp = await page.createCDPSession();
  const pts = (x, y) => [{ x, y, id: 1 }];
  await cdp.send('Input.dispatchTouchEvent', { type: 'touchStart', touchPoints: pts(W * 0.3, H * 0.35) });
  for (let k = 1; k <= 10; k++) await cdp.send('Input.dispatchTouchEvent', { type: 'touchMove', touchPoints: pts(W * 0.3 + k * 18, H * 0.35 + k * 3) });
  await cdp.send('Input.dispatchTouchEvent', { type: 'touchEnd', touchPoints: [] });
} else {
  await page.mouse.move(W * 0.3, H * 0.35);
  await page.mouse.down();
  for (let k = 1; k <= 10; k++) await page.mouse.move(W * 0.3 + k * 25, H * 0.35 + k * 3);
  await page.mouse.up();
}
await new Promise((r) => setTimeout(r, 700));
const yaw1 = await page.evaluate(() => window.gemsculpt.view.tYaw);
console.log('drag rotated yaw by', (yaw1 - yaw0).toFixed(2));
await page.screenshot({ path: path.join(outDir, `${device}-4-rotated.png`) });

// Compare the landed world and every visible stack against puzzle state.
async function assertLanded() {
  await page.waitForFunction(() => !window.gemsculpt.view.busy);
  const same = await page.evaluate(() => {
    const { puzzle: p, view: v } = window.gemsculpt;
    return p.slot.every((c, i) => c === v.shownSlot[i] && p.locked[i] === v.shownLocked[i])
      && p.tray.every((c, i) => c === v.shownTray[i] &&
        (!p.trayCounts || (p.trayCounts[i] === v.shownCounts[i] &&
         document.querySelectorAll('#tray-counts span')[i].textContent === (p.trayCounts[i] > 1 ? '×'+p.trayCounts[i] : ''))));
  });
  assert.ok(same, 'landed sculpture and tray match the puzzle');
}
await assertLanded();

// Cancel a pending hint by tapping the tray during its camera turn.
await page.click('#btn-hint');
await tap(plan.trayXY.x, plan.trayXY.y);
await new Promise((r) => setTimeout(r, 1100));
assert.equal(await page.evaluate(() => window.gemsculpt.puzzle.moves), after.moves);

// Hint button.
const before = await page.evaluate(() => window.gemsculpt.puzzle.remaining);
await page.click('#btn-hint');
await new Promise((r) => setTimeout(r, 1900));
const afterHint = await page.evaluate(() => window.gemsculpt.puzzle.remaining);
assert.ok(afterHint < before);
await assertLanded();
console.log('hint: remaining', before, '->', afterHint);

// Pick the sculpture itself, confirm every neighbor lifts, then park the
// patch by tapping a well. This also catches badge / canvas hit conflicts.
await page.click('#btn-reset');
await new Promise((r) => setTimeout(r, 750));
const pick = await page.evaluate(() => {
  const { puzzle: p, view: v } = window.gemsculpt;
  for (const i of p.looseSlots()) {
    const pos = v.projectSlot(i);
    if (pos.facing < 0.3 || pos.x < 4 || pos.x > innerWidth-4 || pos.y > v.layoutInfo.sculpt.bottom ||
        pos.y < v.layoutInfo.sculpt.top || v.pickSlot(pos.x, pos.y)?.slot !== i) continue;
    const n = p.patches.members({kind:'s',i}).length;
    if (n < 3) continue;
    const c = p.slot[i];
    const j = p.tray.includes(c) ? p.tray.indexOf(c) : p.tray.indexOf(-1);
    return {x:pos.x, y:pos.y, n, j, previous:p.trayCounts[j], cell:v.layoutInfo.tray.cells[j]};
  }
});
assert.ok(pick);
await tap(pick.x, pick.y);
assert.equal(await page.evaluate(() => window.gemsculpt.view.selectedSlots.size), pick.n);
await tap(pick.cell.x, pick.cell.y);
await assertLanded();
assert.equal(await page.evaluate((j) => window.gemsculpt.puzzle.trayCounts[j], pick.j), pick.previous+pick.n);
console.log('parked patch of', pick.n);

// Run the game loop through real animated moves. Advance just the animation
// clock between moves so a full round stays short on software WebGL.
const solveRound = () => page.evaluate(() => {
  const g = window.gemsculpt;
  while (!g.puzzle.solved) {
    const h = g.puzzle.findHint();
    if (!h || !g.move(h.from, h.to)) throw new Error('No move on the path to the reveal');
    g.view.update(1.2);
  }
});
await solveRound();
await assertLanded();
await new Promise((r) => setTimeout(r, 2600));
await page.screenshot({ path: path.join(outDir, `${device}-5-revealing.png`) });
await new Promise((r) => setTimeout(r, 3500));
for (const id of ['#btn-replay','#btn-share','#btn-admire',...(level === 1 ? ['#btn-next'] : [])]) assert.ok(await inView(id), id);
const fin = await page.evaluate(() => ({ state: window.gemsculpt.state, remaining: window.gemsculpt.puzzle.remaining, title: document.getElementById('level-title').textContent, revealed: window.gemsculpt.view.revealed }));
assert.deepEqual(fin, { state: 'won', remaining: 0, title: level === 2 ? 'Mia' : 'Olly', revealed: true });
console.log('final', JSON.stringify(fin));
await page.screenshot({ path: path.join(outDir, `${device}-6-win.png`) });
await page.evaluate(() => {
  Object.defineProperty(navigator, 'share', {configurable:true, value: async (data) => { window.sharedURL = data.url; }});
});
await page.click('#btn-share');
const shared = new URL(await page.evaluate(() => window.sharedURL));
const shareBase = url.protocol === 'file:' ? 'https://chasekayrouz.github.io/iOS-games/GemSculpt/' : url.origin + url.pathname;
assert.equal(shared.origin + shared.pathname, shareBase);
assert.equal(shared.searchParams.get('level'), level === 2 ? '2' : null);
if (level === 1) {
  await assertLettering(false);
  await checkOpening('#btn-replay');
  await assertLettering(true);
  assert.equal(await page.evaluate(() => window.gemsculpt.puzzle.remaining), plan.total);
  await solveRound();
  await page.waitForFunction(() => !document.querySelector('#win').hidden);
  await Promise.all([page.waitForNavigation(), page.click('#btn-next')]);
  assert.equal(await page.$eval('#level-num', (el) => el.textContent), 'Level 2');
  await Promise.all([page.waitForNavigation(), page.click('#level-picker a:first-child')]);
  assert.equal(await page.$eval('#level-num', (el) => el.textContent), 'Level 1');
} else {
  await page.click('#btn-admire');
  await new Promise((r) => setTimeout(r, 1200));
  await page.screenshot({ path: path.join(outDir, `${device}-7-admire.png`) });
}

console.log(errors.length ? 'CONSOLE:\n' + errors.join('\n') : 'no console errors');
if (level === 2) {
  await checkOpening('#btn-again');
  assert.equal(await page.$eval('#level-title', (el) => el.textContent), 'Mystery');
  assert.equal(await page.evaluate(() => window.gemsculpt.puzzle.remaining), plan.total);
}
await browser.close();
assert.deepEqual(errors.filter((s) => s.startsWith('[pageerror]') || s.startsWith('[error]')), []);
