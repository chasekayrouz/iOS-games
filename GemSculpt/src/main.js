import { analyzeModel } from './voxels.js';
import { Puzzle, SLOT, TRAY, sameLoc, locKey } from './game.js';
import { SculptureView } from './scene.js';
import { Controls } from './controls.js';
import { UI } from './ui.js';
import { Sfx } from './audio.js';
import { levels } from './levels.js';

const params = new URLSearchParams(location.search);
const intParam = (k, d) => { const v = parseInt(params.get(k) ?? '', 10); return Number.isFinite(v) ? v : d; };

const PUBLIC_URL = 'https://chasekayrouz.github.io/iOS-games/GemSculpt/';

const levelNumber = Math.min(levels.length, Math.max(1, intParam('level', 1)));
const level = levels[levelNumber - 1];
const stacked = !!level.patchColors;
const requestedGems = Math.max(4, intParam('gems', level.defaultGems));
const GEM_COUNT = stacked ? requestedGems : Math.min(800, requestedGems);
const TRAY_CAP = level.patchColors?.length ?? 20;

function levelURL(number, base = location.href) {
  const url = new URL(base);
  url.searchParams.set('level', number);
  return url.href;
}

document.getElementById('level-num').textContent = `Level ${levelNumber}`;
document.getElementById('app').classList.toggle('reading-room', stacked);
for (let n = 1; n <= levels.length; n++) {
  const link = document.createElement('a');
  link.href = levelURL(n);
  link.textContent = `Level ${n}`;
  if (n === levelNumber) link.setAttribute('aria-current', 'page');
  document.getElementById('level-picker').appendChild(link);
}
if (levelNumber < levels.length) {
  const next = document.getElementById('btn-next');
  next.href = levelURL(levelNumber + 1);
  next.hidden = false;
}
if (stacked) {
  document.getElementById('intro-sub').textContent = 'Sort the loose patches to reveal the sculpture.';
  document.getElementById('step-pick').textContent = 'Tap a loose gem to lift its whole color patch.';
  document.getElementById('step-place').textContent = 'Tap a glowing region to fill it. Extras stack in the tray.';
}
const analysis = analyzeModel(level.build());
let seed = intParam('seed', Math.floor(Math.random() * 1e9));
// The secret word (the name on the cushion) is part of the puzzle, but starts
// camouflaged and gets written in stroke by stroke as the player finds it.
const secret = level.secret ? analysis.surface.flatMap((s, i) => (level.secret(s) ? [i] : [])) : [];
const puzzle = new Puzzle(analysis, { count: GEM_COUNT, trayCapacity: TRAY_CAP, seed, secret, patchColors: level.patchColors, disguise: level.disguise ?? -1 });

const ui = new UI({ stacked, trayCapacity: TRAY_CAP, palette: level.palette, title: level.hiddenTitle ?? level.title });
const canvas = document.getElementById('stage');
const view = new SculptureView(canvas, analysis, level.palette, puzzle, {
  defaultView: level.defaultView,
  secret,
  disguise: level.disguise ?? -1,
});
const sfx = new Sfx();
const colorName = (c) => level.colorNames?.[c] ?? level.palette[c]?.name?.toLowerCase() ?? 'gem';
const wait = (ms) => new Promise((r) => setTimeout(r, ms));

let state = 'intro'; // intro | play | won
let selected = null;
const busy = new Set();
let startTime = 0;
let lastAction = performance.now();
let firstMoveDone = false;

// ------------------------------------------------------------------ layout

function relayout() { view.layout(ui.computeLayout()); }
relayout();
window.addEventListener('resize', relayout);
window.visualViewport?.addEventListener('resize', relayout);

let displayedDone = 0;
function refreshProgress() {
  displayedDone = puzzle.total - puzzle.remaining;
  ui.setProgress(displayedDone, puzzle.total);
}
refreshProgress();

// --------------------------------------------------------------- selection

function select(l) {
  if (puzzle.colorAt(l) < 0) { deselect(); return; }
  selected = l;
  ui.hideToast();
  const members = stacked && l.kind === SLOT ? puzzle.patches.members(l) : [];
  view.setSelected(l, members);
  const color = puzzle.colorAt(l);
  const targets = puzzle.targetsFor(color);
  view.setTargets(targets, color);
  sfx.pick();
  const visible = targets.filter((i) => view.projectSlot(i).facing > 0.15).length;
  const name = colorName(color);
  if (stacked) {
    const count = l.kind === TRAY ? puzzle.trayCounts[l.i] : members.length;
    ui.showChip(color, `${name} ×${count} · ${visible ? 'Tap a glowing spot' : 'Spin to find a spot'}`);
  } else if (!targets.length) ui.showChip(color, `No ${name} spots left`);
  else if (!visible) ui.showChip(color, `${targets.length} ${name} spot${targets.length > 1 ? 's' : ''}, spin to find`);
  else ui.showChip(color, `${targets.length} ${name} spot${targets.length > 1 ? 's' : ''} glowing`);
}

function deselect() {
  selected = null;
  view.setSelected(null);
  ui.hideChip();
}

// ------------------------------------------------------------------ tapping

// A camouflaged secret slot acts like a set gem, except that the right gem
// can still be dropped in if the player finds it.
const camo = (i) => view.calm.has(i);
const fitsCamo = (i) => !!selected && puzzle.colorAt(selected) === puzzle.target[i];

// Tolerant picking: a direct hit on something useful wins; otherwise snap to
// the nearest useful slot within a finger's width that isn't hidden behind
// other gems.
function smartPick(px, py) {
  const hit = view.pickSlot(px, py);
  const useful = (i) => {
    if (camo(i)) return fitsCamo(i);
    return selected ? !puzzle.locked[i] : puzzle.slot[i] >= 0 && !puzzle.locked[i];
  };
  if (hit && hit.slot != null && useful(hit.slot)) return hit.slot;

  const cands = new Set(puzzle.looseSlots());
  if (selected) for (const i of puzzle.targetsFor(puzzle.colorAt(selected))) cands.add(i);
  const r = Math.max(22, view.gemPixelSize() * 1.25);
  let best = null, bestD = r * r;
  for (const i of cands) {
    if (busy.has(SLOT + i)) continue;
    const p = view.projectSlot(i);
    if (p.facing < 0.05) continue;
    const d = (p.x - px) ** 2 + (p.y - py) ** 2;
    if (d < bestD && view.isUnobstructed(i, p)) { bestD = d; best = i; }
  }
  if (best != null) return best;
  return hit ? hit.slot : null;
}

function onTap(px, py) {
  sfx.unlock();
  lastAction = performance.now();
  if (state !== 'play' || (stacked && view.busy)) return;
  cancelHint();
  let t = null;
  const j = ui.trayHit(px, py);
  if (j >= 0) t = { kind: TRAY, i: j };
  else {
    const i = smartPick(px, py);
    if (i != null) t = { kind: SLOT, i };
  }
  if (!t) { if (selected) deselect(); return; }
  if (busy.has(locKey(t))) return;
  handle(t);
}

function handle(t) {
  const color = puzzle.colorAt(t);
  if (t.kind === SLOT && camo(t.i)) {
    if (fitsCamo(t.i)) doMove(selected, t);
    else { view.nudge(t.i); sfx.deny(); }
    return;
  }
  if (!selected) {
    if (color < 0) {
      if (t.kind === SLOT) ui.toast('Pick up a loose gem first, then tap this hole');
      return;
    }
    if (puzzle.isLocked(t)) { view.nudge(t.i); sfx.deny(); return; }
    select(t);
    return;
  }
  if (stacked && t.kind === SLOT && view.selectedSlots.has(t.i)) { deselect(); return; }
  if (sameLoc(t, selected)) { deselect(); return; }
  if (puzzle.isLocked(t)) { view.nudge(t.i); sfx.deny(); return; }
  // Tapping a different tray gem while holding one just switches selection.
  if (t.kind === TRAY && selected.kind === TRAY && color >= 0) { select(t); return; }
  if (stacked && t.kind === SLOT && puzzle.target[t.i] !== puzzle.colorAt(selected)) {
    if (color >= 0) select(t);
    else ui.toast('Tap a glowing spot for this color');
    return;
  }
  if (!doMove(selected, t) && stacked && t.kind === TRAY && color >= 0) select(t);
}

function doMove(from, to) {
  if (state !== 'play' || busy.has(locKey(from)) || busy.has(locKey(to)) || (stacked && view.busy)) return false;
  const res = puzzle.move(from, to);
  if (!res) return false;
  deselect();
  for (const f of res.flights) { busy.add(locKey(f.from)); busy.add(locKey(f.to)); }
  sfx.whoosh();
  let lastChime = -Infinity, chimeIndex = 0;
  view.animateMove(res, {
    onLand: (f, lockedNow) => {
      if (lockedNow && view.time - lastChime > 0.075) {
        sfx.lock(stacked ? chimeIndex++ : undefined);
        if (!stacked || chimeIndex === 1) navigator.vibrate?.(8);
        lastChime = view.time;
      } else if (!lockedNow && f.to.kind === SLOT) sfx.drop();
      if (lockedNow) ui.setProgress(++displayedDone, puzzle.total);
    },
    onDone: () => {
      for (const f of res.flights) { busy.delete(locKey(f.from)); busy.delete(locKey(f.to)); }
      view.refreshCalm();
      if (!firstMoveDone && res.locked.length) {
        firstMoveDone = true;
        if (!stacked) ui.toast('Sparkly! Keep going ✨', 1600);
      }
      if (puzzle.solved && state === 'play') win();
    },
  });
  return true;
}

// -------------------------------------------------------------------- hint

// A hint turns the sculpture to the target, highlights the gem, then moves
// it. Any tap (or restart) cancels it; both ends are re-checked after each
// pause because the player can keep playing meanwhile.
let hinting = false;
let hintToken = 0;
function cancelHint() { if (hinting) { hintToken++; hinting = false; } }
const hintStillValid = (h) =>
  state === 'play' &&
  puzzle.canPick(h.from) &&
  !puzzle.isLocked(h.to) &&
  puzzle.colorAt(h.from) === puzzle.target[h.to.i] &&
  !busy.has(locKey(h.from)) && !busy.has(locKey(h.to));

async function hint() {
  sfx.unlock();
  lastAction = performance.now();
  if (state !== 'play' || hinting || view.busy) return;
  const h = puzzle.findHint((i) => view.facingScore(i));
  if (!h) return;
  const token = ++hintToken;
  hinting = true;
  try {
    ui.setHintNudge(false);
    puzzle.hintsUsed++;
    deselect();
    await view.focusSlot(h.to.i, 560);
    if (token !== hintToken || !hintStillValid(h)) return;
    select(h.from);
    await wait(380);
    if (token !== hintToken || !hintStillValid(h)) return;
    doMove(h.from, h.to);
  } finally {
    if (token === hintToken) hinting = false;
  }
}

// --------------------------------------------------------------------- win

async function win() {
  state = 'won';
  deselect();
  const seconds = (performance.now() - startTime) / 1000;
  await wait(450);
  ui.setTrayHidden(true);
  relayout();
  view.setTrayVisible(false);
  view.resetView();
  view.playWave();
  sfx.win();
  // The big reveal: the name sparkles onto the cushion, letter by letter.
  await wait(1300);
  if (state !== 'won') return;
  await view.revealSecret();
  if (state !== 'won') return;
  ui.setTitle(level.title);
  sfx.lock();
  await wait(700);
  if (state !== 'won') return;
  view.startShowcase();
  document.getElementById('win-icon').textContent = level.icon;
  ui.showWin({ title: level.winTitle, moves: puzzle.moves, seconds, hints: puzzle.hintsUsed });
  relayout();
}

function restart() {
  cancelHint();
  ui.hideWin();
  ui.setPlayAgainVisible(false);
  seed = Math.floor(Math.random() * 1e9);
  puzzle.reset(GEM_COUNT, seed);
  busy.clear();
  selected = null;
  firstMoveDone = false;
  ui.hideChip();
  view.hideSecret();
  ui.setTitle(level.hiddenTitle ?? level.title);
  ui.setTrayHidden(false);
  relayout();
  view.setTrayVisible(true);
  view.syncFromPuzzle();
  view.resetView();
  view.autoSpin = 0;
  view.playIntro();
  refreshProgress();
  state = 'play';
  startTime = performance.now();
}

// ---------------------------------------------------------------- controls

new Controls(canvas, {
  onPointerDown: () => sfx.unlock(),
  onGrab: () => view.grab(),
  onTap,
  onDragStart: () => { canvas.classList.add('dragging'); lastAction = performance.now(); },
  onRotate: (dx, dy) => view.rotateBy(dx, dy),
  onRelease: (vx) => { canvas.classList.remove('dragging'); view.release(vx); },
  onZoom: (f) => view.zoomBy(f),
});

const on = (id, fn) => document.getElementById(id).addEventListener('click', fn);
on('btn-left', () => { sfx.unlock(); view.rotateStep(-1); });
on('btn-right', () => { sfx.unlock(); view.rotateStep(1); });
on('btn-reset', () => { sfx.unlock(); view.resetView(); });
on('btn-hint', hint);
on('btn-sound', () => {
  sfx.enabled = !sfx.enabled;
  ui.setMuted(!sfx.enabled);
  if (sfx.enabled) { sfx.unlock(); sfx.pick(); }
});
on('btn-start', () => {
  sfx.unlock();
  ui.hideIntro();
  state = 'play';
  startTime = performance.now();
  lastAction = performance.now();
  view.playIntro();
  setTimeout(() => { if (!firstMoveDone && !selected && state === 'play') ui.toast(stacked ? 'Try a tray stack, then tap a glowing region' : 'Tap a wiggly gem or a tray gem, then its glowing spot', 3200); }, 1700);
});
on('btn-replay', restart);
on('btn-again', restart);
on('btn-admire', () => { ui.hideWin(); ui.setPlayAgainVisible(true); relayout(); });
on('btn-share', async () => {
  // Opened from a local file: share the published copy instead of a disk path.
  const base = /^https?:$/.test(location.protocol) ? location.origin + location.pathname : PUBLIC_URL;
  const url = levelNumber === 1 ? base : levelURL(levelNumber, base);
  if (navigator.share) {
    try {
      await navigator.share({ title: 'GemSculpt', text: 'Can you finish this sparkly gem sculpture? 💎', url });
      return;
    } catch (e) {
      if (e && e.name === 'AbortError') return; // the player cancelled
    }
  }
  try {
    await navigator.clipboard.writeText(url);
    ui.toast('Link copied!');
  } catch {
    ui.toast(url, 5000);
  }
});

window.addEventListener('keydown', (e) => {
  if (e.key === 'ArrowLeft') view.rotateStep(-1);
  else if (e.key === 'ArrowRight') view.rotateStep(1);
  else if (e.key === 'ArrowUp') view.rotateBy(0, -40);
  else if (e.key === 'ArrowDown') view.rotateBy(0, 40);
  else if (e.key === 'h' || e.key === 'H') hint();
  else if (e.key === 'Escape') deselect();
  else if (e.key === '+' || e.key === '=') view.zoomBy(1.15);
  else if (e.key === '-') view.zoomBy(1 / 1.15);
});

// -------------------------------------------------------------------- loop

let last = performance.now();
function frame(now) {
  const dt = Math.min(0.05, (now - last) / 1000);
  last = now;
  // Gentle idle nudge toward the hint button after a while without progress.
  if (state === 'play') ui.setHintNudge(now - lastAction > 25000);
  view.update(dt);
  if (view.trayCountsDirty) {
    ui.setTrayCounts(view.shownCounts);
    view.trayCountsDirty = false;
  }
  requestAnimationFrame(frame);
}
requestAnimationFrame(frame);

// Expose a tiny API for automated testing and curious players.
window.gemsculpt = {
  puzzle, view, ui,
  get state() { return state; },
  hint,
  move: (from, to) => doMove(from, to),
  async solve(stepMs = 0) {
    while (!puzzle.solved && state === 'play') {
      const h = puzzle.findHint(() => 0);
      if (!h) break;
      doMove(h.from, h.to);
      await new Promise((r) => setTimeout(r, stepMs || 700));
    }
  },
};
