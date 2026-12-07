// node tools/test/patches.mjs
import assert from 'node:assert/strict';
import { levels } from '../../src/levels.js';
import { analyzeModel } from '../../src/voxels.js';
import { Puzzle, SLOT, TRAY, mulberry32 } from '../../src/game.js';

const board = (i) => ({ kind: SLOT, i });
const tray = (i) => ({ kind: TRAY, i });

// A small controlled layout exercises a 7-gem pickup, a 3-gem deposit
// onto occupied sockets, and a 4-gem remainder all sharing one transition.
const slots = [0,1,2,3,4,5,6,7,8,9,12,13,14,15].map((x) => ({
  x, y: 1, z: 0, c: x < 7 ? 1 : 0, normal: [0,1,0], pos: [x,1,0], exposure: 1, clearView: [0,0,1],
}));
const fixture = new Puzzle({ surface: slots, min:[0,0,0] }, {
  count: 4, seed: 1, patchColors:[0,1], trayCapacity:2,
});
fixture.slot.set([0,0,0,0,0,0,0,1,1,1,1,1,1,1]);
fixture.locked.fill(0);
fixture.tray.fill(-1);
fixture.trayCounts.fill(0);
fixture.puzzleSlots = slots.map((_,i) => i);
assert.equal(fixture.patches.members(board(3)).length, 7);
assert.equal(fixture.move(board(1),board(2)), null);
const fill = fixture.move(board(3),board(9));
assert.deepEqual(fill.locked, [9,8,7]);
assert.equal(fill.flights.length, 10);
assert.equal(fixture.trayCounts[fixture.tray.indexOf(1)], 3);
assert.equal(fixture.trayCounts[fixture.tray.indexOf(0)], 4);
assert.equal(fixture.moves, 1);
const stored = fixture.tray.indexOf(1);
assert.equal(fixture.move(tray(stored),board(1)).locked.length, 3);
assert.equal(fixture.tray[stored], -1);

// Two matching steps wrap around a solid support. A diagonal across empty
// space must stay separate, even with the same loose color on both sides.
const staircase = analyzeModel({ size: [3,4,1], voxels: [[0,1,0,1],[1,1,0,0],[1,2,0,1],[2,3,0,1]] });
const steps = new Puzzle(staircase, { count: 4, seed: 1, patchColors: [0,1], trayCapacity: 2 });
steps.slot.fill(0);
steps.locked.set([0,1,0,0]);
assert.deepEqual(steps.patches.members(board(0)), [0,2]);
assert.deepEqual(steps.patches.members(board(3)), [3]);

// With only one playable color the entire requested patch starts in the tray.
const banked = new Puzzle({ surface: slots, min: [0,0,0] }, { count: 9999, seed: 1, patchColors: [1], trayCapacity: 1 });
assert.equal(banked.remaining, 7);
assert.equal(banked.trayCounts[0], 7);
assert.equal(banked.move(tray(0), board(0)).locked.length, 7);
assert.ok(banked.solved);

// Pace comparison across identical seeds. Pick a tray stack about two-thirds
// of the time, otherwise a loose gem, then any matching target. This measures
// placements; searching, turning and tapping take real player time.
function mixedPlacements(make, count, seed) {
  const p = make(count, seed);
  const rng = mulberry32(seed + 1201);
  const pick = (items) => items[Math.floor(rng() * items.length)];
  while (!p.solved) {
    const stacks = [...p.tray.keys()].filter((j) => p.trayCounts[j]);
    const loose = p.looseSlots();
    const from = stacks.length && (!loose.length || rng() < 0.65) ? tray(pick(stacks)) : board(pick(loose));
    const to = board(pick(p.targetsFor(p.colorAt(from))));
    assert.ok(p.move(from, to).locked.length > 0);
  }
  return p.moves;
}
const range = (a) => [Math.min(...a), Math.max(...a)];
for (const level of levels) {
  const analysis = analyzeModel(level.build());
  const exclude = new Set(analysis.surface.flatMap((s, i) => level.secret?.(s) ? [i] : []));
  const make = (count, seed) => new Puzzle(analysis, {
    count, seed, exclude, patchColors: level.patchColors, openingColors: level.openingColors,
    trayCapacity: level.patchColors.length,
  });
  const coverageColors = level === levels[1] ? ['Onyx', 'Peach', 'Rose'] : [];
  const moves = [], grouped = [], largest = [];
  const counts = new Set([4,5,80,250,399,740,800,level.defaultGems]);
  for (const count of counts) for (let seed = 1; seed <= 40; seed++) {
    const p = make(count, seed);
    const rng = mulberry32(seed);
    const want = Array(level.palette.length).fill(0);
    for (const i of p.puzzleSlots) want[p.target[i]]++;
    assert.equal(p.remaining, count);
    assert.ok(p.puzzleSlots.every((i) => !exclude.has(i)));
    if (count === level.defaultGems) {
      for (const c of level.openingColors ?? []) assert.ok(want[c] >= 2, level.palette[c].name);
      // The old opening could leave the entire face or rug in place.
      for (const name of coverageColors) {
        const c = level.palette.findIndex((color) => color.name === name);
        const ids = p.patches.candidates.get(c);
        assert.ok(ids.filter((i) => !p.locked[i]).length >= ids.length * 0.8, name);
      }
      const loose = p.looseSlots();
      const inPatches = loose.filter((i) => p.patches.neighbors[i].some((j) => !p.locked[j] && p.slot[j] === p.slot[i]));
      assert.ok(inPatches.length > loose.length * 0.95, 'loose gems start in connected patches');
    }
    let multi = 0, peak = 0;
    while (!p.solved) {
      const h = p.findHint();
      assert.ok(h, 'every unsolved position has a matching move');
      // Occasionally bank an entire group before continuing with the hints.
      if (seed % 2 === 0 && h.from.kind === SLOT && rng() < 0.2) {
        const j = p.tray.indexOf(p.colorAt(h.from));
        assert.ok(p.move(h.from, tray(j >= 0 ? j : p.tray.indexOf(-1))));
      } else {
        const before = p.remaining;
        const n = p.move(h.from, h.to).locked.length;
        assert.equal(p.remaining, before-n);
        assert.ok(n > 0);
        if (n > 1) multi += n;
        peak = Math.max(peak, n);
      }
      const have = want.map(() => 0);
      for (const i of p.puzzleSlots) {
        if (p.slot[i] >= 0) have[p.slot[i]]++;
        assert.equal(!!p.locked[i], p.slot[i] === p.target[i]);
      }
      p.tray.forEach((color, j) => {
        assert.equal(p.trayCounts[j] === 0, color < 0);
        if (color >= 0) {
          have[color] += p.trayCounts[j];
          assert.equal(p.tray.indexOf(color), j);
        }
      });
      assert.deepEqual(have, want);
    }
    if (count === level.defaultGems) {
      assert.ok(multi > count * 0.9, 'most gems land in multi-gem moves');
      moves.push(p.moves); grouped.push(multi); largest.push(peak);
    }
  }
  console.log(`${level.title}: ${counts.size * 40} rounds solved. Default rounds:`, {
    moves: range(moves), gemsInMultiFills: range(grouped), biggestFill: range(largest),
  });

  for (const count of [250, level.defaultGems]) {
    const samples = Array.from({ length: 40 }, (_, i) => mixedPlacements(make, count, i + 1)).sort((a, b) => a - b);
    console.log(`${count} gems, mixed placements:`, { range: range(samples), median: (samples[19] + samples[20]) / 2 });
  }
}
