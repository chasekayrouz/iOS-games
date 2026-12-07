// Move connected patches of loose gems across the sculpture's shell.
// Tray wells are assigned on demand. One well per playable color means a
// displaced gem always has somewhere to land, even very late in a round.
const slot = (i) => ({ kind: 's', i });
const well = (i) => ({ kind: 't', i });
const faces = [[1,0,0], [-1,0,0], [0,1,0], [0,-1,0], [0,0,1], [0,0,-1]];

export class PatchRules {
  constructor(puzzle, colors, openingColors = []) {
    this.p = puzzle;
    this.openingColors = openingColors;
    const surface = puzzle.analysis.surface;
    const at = new Map(surface.map(({ x,y,z }, i) => [`${x},${y},${z}`, i]));
    this.neighbors = surface.map(({ x,y,z }, i) => {
      const sides = faces.map(([dx,dy,dz]) => {
        const id = at.get(`${x+dx},${y+dy},${z+dz}`);
        return { dx, dy, dz, id, solid: puzzle.analysis.occupied?.(x+dx,y+dy,z+dz) ?? (id !== undefined) };
      });
      const adjacent = sides.map((side) => side.id).filter((j) => j !== undefined);
      const openSides = sides.filter((side) => !side.solid);
      // On a curved shell, consecutive exposed faces often meet along the
      // edge of a stair step. Follow that edge around its solid support.
      for (const solid of sides.filter((side) => side.solid)) {
        for (const air of openSides) {
          const j = at.get(`${x+solid.dx+air.dx},${y+solid.dy+air.dy},${z+solid.dz+air.dz}`);
          if (j !== undefined && j !== i) adjacent.push(j);
        }
      }
      return adjacent;
    });
    this.candidates = new Map(colors.map((color) => [color, []]));
    if (this.candidates.size > puzzle.trayCapacity) throw new Error('Each playable color needs a tray well');
    surface.forEach((s, i) => {
      if (!puzzle.exclude.has(i) && s.clearView && s.normal[1] >= -0.5 && s.pos[1] > puzzle.analysis.min[1])
        this.candidates.get(s.c)?.push(i);
    });
  }

  // Breadth-first order makes a partial fill grow outward from the tap.
  region(start, accepts, limit = Infinity) {
    const found = [start], seen = new Set(found);
    for (let k = 0; k < found.length && found.length < limit; k++) {
      for (const i of this.neighbors[found[k]]) {
        if (seen.has(i) || !accepts(i)) continue;
        seen.add(i);
        found.push(i);
        if (found.length === limit) break;
      }
    }
    return found;
  }

  scramble(count, rng) {
    const p = this.p;
    p.puzzleSlots = [];
    p.trayCounts = new Uint16Array(p.trayCapacity);
    const available = new Set([...this.candidates.values()].flat());
    count = Math.min(count, available.size);
    const pick = (limit, { otherColor, preferredColor } = {}) => {
      // Give small features a turn before the largest surface regions take
      // the whole deal. Their partners can still come from any other color.
      const preferred = this.candidates.get(preferredColor)?.filter((i) => available.has(i));
      const seeds = preferred?.length ? preferred : [...available].filter((i) => p.target[i] !== otherColor);
      let best = [];
      for (let attempt = 0; attempt < 48 && seeds.length; attempt++) {
        const i = seeds[Math.floor(rng() * seeds.length)];
        const color = p.target[i];
        const patch = this.region(i, (j) => available.has(j) && p.target[j] === color, limit);
        if (patch.length > best.length) best = patch;
        if (best.length === limit) break;
      }
      return best;
    };
    const scrambleSlot = (i, c) => {
      available.delete(i);
      p.puzzleSlots.push(i);
      p.locked[i] = 0;
      p.slot[i] = c;
    };
    for (let pair = 0; p.puzzleSlots.length + 1 < count; pair++) {
      const left = count - p.puzzleSlots.length;
      const size = Math.min(Math.floor(left/2), 14 + Math.floor(rng()*19));
      const a = pick(size, { preferredColor: this.openingColors[pair] });
      if (!a.length) break;
      const b = pick(a.length, { otherColor: p.target[a[0]] });
      if (!b.length) break;
      const n = Math.min(a.length, b.length);
      const ca = p.target[a[0]], cb = p.target[b[0]];
      // Leave whole patches in the tray so a first tap can fill a region.
      const open = pair % 4 === 0;
      for (let j = 0; j < n; j++) {
        scrambleSlot(a[j], open ? -1 : cb);
        scrambleSlot(b[j], ca);
      }
      if (open) this.store(cb, n);
    }
    // An odd last gem, or a surplus of one color, cannot be swapped.
    // Bank the remaining patches so every requested slot starts out of place.
    while (p.puzzleSlots.length < count) {
      const patch = pick(Math.min(32, count - p.puzzleSlots.length));
      this.store(p.target[patch[0]], patch.length);
      for (const i of patch) scrambleSlot(i, -1);
    }
  }

  members(from) {
    const p = this.p, c = p.colorAt(from);
    return this.region(from.i, (i) => !p.locked[i] && p.slot[i] === c);
  }

  store(color, count, preferred = -1) {
    const p = this.p;
    let j = p.tray.indexOf(color);
    if (j < 0) j = preferred >= 0 && p.tray[preferred] < 0 ? preferred : p.tray.indexOf(-1);
    if (j < 0) throw new Error('No well for a playable color');
    p.tray[j] = color;
    p.trayCounts[j] += count;
    return well(j);
  }

  move(from, to) {
    const p = this.p, color = p.colorAt(from);
    if (!p.canPick(from) || p.isLocked(to)) return null;
    const onBoard = from.kind === 's';
    if (to.kind === 't' && (!onBoard || (p.tray[to.i] >= 0 && p.tray[to.i] !== color))) return null;
    if (to.kind === 's' && p.target[to.i] !== color) return null;
    const members = onBoard ? this.members(from) : [];
    const count = onBoard ? members.length : p.trayCounts[from.i];
    const targets = to.kind === 't' ? [] :
      this.region(to.i, (i) => !p.locked[i] && p.target[i] === color, count);
    const flights = [];
    if (onBoard) {
      for (const i of members) p.slot[i] = -1;
    } else {
      p.trayCounts[from.i] -= targets.length;
      if (!p.trayCounts[from.i]) p.tray[from.i] = -1;
    }
    targets.forEach((i, k) => {
      const old = p.slot[i];
      const dest = slot(i);
      flights.push({ from: onBoard ? slot(members[k]) : from, to: dest, color });
      if (old >= 0) flights.push({ from: dest, to: this.store(old, 1), color: old });
      p.slot[i] = color;
      p.locked[i] = 1;
    });
    for (const i of members.slice(targets.length)) {
      flights.push({ from: slot(i), to: this.store(color, 1, to.kind === 't' ? to.i : -1), color });
    }
    p.moves++;
    return { flights, locked: targets };
  }

  findHint(score) {
    const p = this.p;
    const sources = new Map();
    const add = (color, from, count) => {
      if (!sources.has(color)) sources.set(color, []);
      sources.get(color).push({ from, count });
    };
    p.tray.forEach((c, i) => { if (c >= 0) add(c, well(i), p.trayCounts[i]); });
    const seenSources = new Set(), seenTargets = new Set();
    for (const i of p.puzzleSlots) {
      if (p.locked[i] || p.slot[i] < 0 || seenSources.has(i)) continue;
      const patch = this.members(slot(i));
      for (const j of patch) seenSources.add(j);
      add(p.slot[i], slot(i), patch.length);
    }
    let best = null, bestScore = -Infinity;
    for (const i of p.puzzleSlots) {
      if (p.locked[i] || seenTargets.has(i)) continue;
      const color = p.target[i];
      const patch = this.region(i, (j) => !p.locked[j] && p.target[j] === color);
      let target = i, facing = -Infinity;
      for (const j of patch) {
        seenTargets.add(j);
        const visibility = score(j);
        if (visibility > facing) { target = j; facing = visibility; }
      }
      for (const { from, count } of sources.get(color) || []) {
        const value = Math.min(count, patch.length) + 0.7*facing + (from.kind === 't' ? 0.2 : 0);
        if (value > bestScore) { bestScore = value; best = { from, to: slot(target) }; }
      }
    }
    return best;
  }
}
