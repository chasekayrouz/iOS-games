// Pure puzzle state. No rendering here.
//
// Every gem lives in a location: a sculpture slot ({kind:'s', i}) or a tray
// cell ({kind:'t', i}). Gems are interchangeable within a color, so state is
// just "which color sits where". A slot locks once it holds its target color.

import { PatchRules } from './patches.js';

export const SLOT = 's';
export const TRAY = 't';

export const sameLoc = (a, b) => !!a && !!b && a.kind === b.kind && a.i === b.i;
export const locKey = (l) => l.kind + l.i;

export function mulberry32(seed) {
  let a = seed >>> 0;
  return function () {
    a = (a + 0x6d2b79f5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

function shuffle(arr, rng) {
  for (let i = arr.length - 1; i > 0; i--) {
    const j = Math.floor(rng() * (i + 1));
    [arr[i], arr[j]] = [arr[j], arr[i]];
  }
  return arr;
}

export class Puzzle {
  // secret: slots spelling a hidden word (the level's name). They start
  // filled with `disguise`-colored gems so the word is invisible, and their
  // real gems are scattered onto disguise-colored slots elsewhere. Players
  // then fill the word in a few scattered spots at a time (see
  // secretFrontier()), so it stays unreadable until most of it is placed.
  constructor(analysis, { count = 36, trayCapacity = 20, seed = 1, exclude = new Set(), secret = [], disguise = -1, patchColors, openingColors } = {}) {
    this.analysis = analysis;
    this.exclude = exclude; // slots that never get scrambled
    this.n = analysis.surface.length;
    this.target = Int8Array.from(analysis.surface, (s) => s.c);
    this.trayCapacity = trayCapacity;
    this.disguise = disguise;
    this.secret = disguise >= 0 ? secret.filter((i) => this.target[i] !== disguise) : [];
    this.secretSet = new Set(this.secret);
    this.patches = patchColors ? new PatchRules(this, patchColors, openingColors) : null;
    this.#buildSecretGraph();
    this.reset(count, seed);
  }

  reset(count, seed) {
    const rng = mulberry32(seed);
    this.seed = seed;
    this.slot = Int8Array.from(this.target);
    this.locked = new Uint8Array(this.n).fill(1);
    this.tray = new Int8Array(this.trayCapacity).fill(-1);
    this.moves = 0;
    this.hintsUsed = 0;

    if (this.patches) { this.patches.scramble(count, rng); return; }

    // Order in which the word's spots open up: round-robin across letters,
    // random within each, so no letter takes shape early.
    const queues = this.secretComponents.map((c) => shuffle(c.slice(), rng));
    this.secretOrder = [];
    for (let left = this.secret.length; left > 0;) {
      for (const q of shuffle(queues.slice(), rng)) if (q.length) { this.secretOrder.push(q.pop()); left--; }
    }

    // Partners for the secret word: disguise-colored slots that will hold the
    // word's real gems at the start.
    const S = this.analysis.surface;
    const bottom = this.analysis.min[1] + 0.5;
    const partners = this.secret.length
      ? shuffle(S.flatMap((s, i) => (
        this.target[i] === this.disguise && !this.secretSet.has(i) && !this.exclude.has(i) &&
        s.exposure >= 0.3 && s.pos[1] >= bottom && s.normal[1] >= -0.6 ? [i] : [])), rng).slice(0, this.secret.length)
      : [];
    const reserved = new Set([...this.secret, ...partners]);
    const regular = Math.max(2, count - this.secret.length - partners.length);

    const picked = this.#pickSlots(regular, rng, reserved);
    const N = picked.length;
    if (N >= 2) {
      // Color derangement: sort by target color and shift by the largest color
      // frequency, so no slot receives its own color (valid while every color
      // is at most half of the set, which #pickSlots enforces). Then shuffle
      // with swaps that keep every gem wrong.
      const order = picked.slice().sort((a, b) => this.target[a] - this.target[b]);
      const want = order.map((i) => this.target[i]);
      const freq = new Map();
      for (const c of want) freq.set(c, (freq.get(c) || 0) + 1);
      const maxF = Math.max(...freq.values());
      const give = want.map((_, k) => want[(k + maxF) % N]);
      for (let it = 0; it < N * 12; it++) {
        const a = Math.floor(rng() * N), b = Math.floor(rng() * N);
        if (a === b) continue;
        if (give[b] !== want[a] && give[a] !== want[b]) [give[a], give[b]] = [give[b], give[a]];
      }
      order.forEach((slotIdx, k) => {
        this.slot[slotIdx] = give[k];
        this.locked[slotIdx] = give[k] === want[k] ? 1 : 0;
      });
    }

    // The secret word: disguise gems in, real gems out to the partners.
    this.secret.forEach((i, k) => {
      this.slot[i] = this.disguise;
      this.locked[i] = 0;
      const p = partners[k];
      if (p != null) { this.slot[p] = this.target[i]; this.locked[p] = 0; }
    });
    // Any word gems without a partner start in the tray.
    const spare = this.secret.slice(partners.length).map((i) => this.target[i]);
    this.puzzleSlots = [...picked, ...this.secret, ...partners];

    // Pop some scrambled gems off into the tray, leaving holes. Keep spare
    // tray cells free as working room, and never open holes in the secret
    // word (an empty hole would hint at its shape).
    const room = this.trayCapacity - 6 - spare.length;
    const trayCount = Math.max(0, Math.min(Math.round(this.puzzleSlots.length * 0.4), room));
    const toTray = shuffle(this.puzzleSlots.filter((i) => !this.locked[i] && !this.secretSet.has(i)), rng).slice(0, trayCount);
    let k = 0;
    for (const c of spare) this.tray[k++] = c;
    for (const slotIdx of toTray) {
      this.tray[k++] = this.slot[slotIdx];
      this.slot[slotIdx] = -1;
    }
  }

  // Connected components of the secret slots (26-neighborhood): one per
  // letter.
  #buildSecretGraph() {
    const S = this.analysis.surface;
    const at = new Map(this.secret.map((i) => [`${S[i].x},${S[i].y},${S[i].z}`, i]));
    this.secretNeighbors = new Map(this.secret.map((i) => {
      const s = S[i], nb = [];
      for (let dz = -1; dz <= 1; dz++)
        for (let dy = -1; dy <= 1; dy++)
          for (let dx = -1; dx <= 1; dx++) {
            const j = at.get(`${s.x + dx},${s.y + dy},${s.z + dz}`);
            if (j != null && j !== i) nb.push(j);
          }
      return [i, nb];
    }));
    this.secretComponents = [];
    const seen = new Set();
    // Reading order: left to right, then top to bottom, so each letter's
    // first spot is its top-left.
    const order = this.secret.slice().sort((a, b) => S[a].x - S[b].x || S[b].y - S[a].y);
    for (const start of order) {
      if (seen.has(start)) continue;
      const comp = [];
      const queue = [start];
      seen.add(start);
      while (queue.length) {
        const i = queue.shift();
        comp.push(i);
        for (const j of this.secretNeighbors.get(i)) if (!seen.has(j)) { seen.add(j); queue.push(j); }
      }
      comp.sort((a, b) => S[b].y - S[a].y || S[a].x - S[b].x);
      this.secretComponents.push(comp);
    }
  }

  // Secret slots the player may discover right now: the next few unfilled
  // spots in the scattered reveal order.
  secretFrontier(size = 4) {
    const out = new Set();
    for (const i of this.secretOrder || []) {
      if (out.size >= size) break;
      if (!this.locked[i]) out.add(i);
    }
    return out;
  }

  // Unlocked secret slots that should stay camouflaged (not in the frontier).
  hiddenSecret() {
    const f = this.secretFrontier();
    return new Set(this.secret.filter((i) => !this.locked[i] && !f.has(i)));
  }

  // Choose which slots get scrambled: visible ones, a healthy mix of colors
  // (small features like eyes and tongue get over-represented, since they are
  // the fun ones), and spread out so holes don't clump.
  #pickSlots(count, rng, reserved = new Set()) {
    const S = this.analysis.surface;
    const bottom = this.analysis.min[1] + 0.5;
    const byColor = new Map();
    S.forEach((s, i) => {
      if (this.exclude.has(i) || reserved.has(i)) return;
      if (s.exposure < 0.3 || s.pos[1] < bottom || s.normal[1] < -0.6) return;
      if (!byColor.has(s.c)) byColor.set(s.c, []);
      byColor.get(s.c).push(i);
    });
    const colors = [...byColor.keys()];
    if (!colors.length) return [];
    const sizes = colors.map((c) => byColor.get(c).length);
    const totalCands = sizes.reduce((a, b) => a + b, 0);
    count = Math.max(2, Math.min(count, Math.floor(totalCands * 0.5)));

    const w = sizes.map((n) => Math.sqrt(n));
    const wsum = w.reduce((a, b) => a + b, 0);
    const cap = Math.max(1, Math.floor(count * 0.4));
    const quota = colors.map((_, k) => Math.min(sizes[k], cap, Math.max(1, Math.round((count * w[k]) / wsum))));
    let sum = quota.reduce((a, b) => a + b, 0);
    while (sum < count) {
      let best = -1, bestScore = -1;
      quota.forEach((q, k) => {
        if (q >= sizes[k] || q >= cap) return;
        const score = w[k] / (q + 1);
        if (score > bestScore) { bestScore = score; best = k; }
      });
      if (best < 0) break;
      quota[best]++; sum++;
    }
    while (sum > count) {
      const k = quota.indexOf(Math.max(...quota));
      quota[k]--; sum--;
    }

    const chosen = [];
    const taken = new Set();
    const keyOf = (s) => `${s.x},${s.y},${s.z}`;
    const nearTaken = (s) => {
      for (let dz = -1; dz <= 1; dz++)
        for (let dy = -1; dy <= 1; dy++)
          for (let dx = -1; dx <= 1; dx++)
            if (taken.has(`${s.x + dx},${s.y + dy},${s.z + dz}`)) return true;
      return false;
    };
    colors.forEach((c, k) => {
      const list = shuffle(byColor.get(c).slice(), rng);
      let got = 0;
      // First pass keeps holes apart; second pass fills any shortfall.
      for (const pass of [0, 1]) {
        for (const i of list) {
          if (got >= quota[k]) break;
          const s = S[i];
          if (taken.has(keyOf(s))) continue;
          if (pass === 0 && nearTaken(s)) continue;
          taken.add(keyOf(s));
          chosen.push(i);
          got++;
        }
      }
    });
    return chosen;
  }

  colorAt(l) { return l.kind === SLOT ? this.slot[l.i] : this.tray[l.i]; }
  #setAt(l, c) { if (l.kind === SLOT) this.slot[l.i] = c; else this.tray[l.i] = c; }
  isLocked(l) { return l.kind === SLOT && this.locked[l.i] === 1; }
  canPick(l) { return this.colorAt(l) >= 0 && !this.isLocked(l); }

  // Move the gem at `from` to `to`, swapping if `to` holds a loose gem.
  // Returns the flights to animate and any slots that just locked, or null.
  move(from, to) {
    if (this.patches) return this.patches.move(from, to);
    if (sameLoc(from, to) || !this.canPick(from) || this.isLocked(to)) return null;
    const a = this.colorAt(from);
    const b = this.colorAt(to);
    this.#setAt(to, a);
    this.#setAt(from, b);
    const flights = [{ from, to, color: a }];
    if (b >= 0) flights.push({ from: to, to: from, color: b });
    const locked = [];
    for (const l of [to, from]) {
      if (l.kind === SLOT && this.slot[l.i] >= 0 && this.slot[l.i] === this.target[l.i]) {
        this.locked[l.i] = 1;
        locked.push(l.i);
      }
    }
    this.moves++;
    return { flights, locked };
  }

  // Unlocked slots that want `color` (hidden secret slots excluded unless
  // includeHidden).
  targetsFor(color, includeHidden = false) {
    const hidden = includeHidden ? null : this.hiddenSecret();
    return this.puzzleSlots.filter((i) => !this.locked[i] && this.target[i] === color && !(hidden && hidden.has(i)));
  }

  // Loose gems the player can see as loose (camouflaged secret slots excluded).
  looseSlots() {
    const hidden = this.hiddenSecret();
    return this.puzzleSlots.filter((i) => !this.locked[i] && this.slot[i] >= 0 && !hidden.has(i));
  }

  get total() { return this.puzzleSlots.length; }
  get remaining() {
    let r = 0;
    for (const i of this.puzzleSlots) if (!this.locked[i]) r++;
    return r;
  }
  get solved() { return this.remaining === 0; }

  // A helpful next move. `score(slotIndex)` (0..1) lets the view prefer
  // destinations that are already facing the player.
  findHint(score = () => 0) {
    if (this.patches) return this.patches.findHint(score);
    const hidden = this.hiddenSecret();
    const open = this.puzzleSlots.filter((i) => !this.locked[i] && !hidden.has(i));
    let best = null, bestScore = -Infinity;
    const consider = (from, to, pri) => {
      const s = pri + score(to.i) * 0.9;
      if (s > bestScore) { bestScore = s; best = { from, to }; }
    };
    for (const i of open) {
      const want = this.target[i];
      const have = this.slot[i];
      const to = { kind: SLOT, i };
      this.tray.forEach((c, j) => {
        if (c === want) consider({ kind: TRAY, i: j }, to, have < 0 ? 3 : 1);
      });
      for (const k of open) {
        if (k === i || this.slot[k] !== want) continue;
        // Swapping two wrong gems that fix each other is the most satisfying.
        const pri = have < 0 ? 2 : have === this.target[k] ? 2.5 : 1;
        consider({ kind: SLOT, i: k }, to, pri);
      }
    }
    return best;
  }
}
