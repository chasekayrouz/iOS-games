import { readFile } from 'node:fs/promises';
import { extname } from 'node:path';
import { pathToFileURL } from 'node:url';

const startMarker = '/*LEVELS-START*/';
const endMarker = '/*LEVELS-END*/';

function embeddedJson(html) {
  const start = html.indexOf(startMarker);
  if (start === -1) return null;
  const after = start + startMarker.length;
  const end = html.indexOf(endMarker, after);
  return end === -1 ? null : html.slice(after, end);
}

async function readLevels(path) {
  if (path) {
    const source = await readFile(path, 'utf8');
    if (extname(path).toLowerCase() === '.json') return JSON.parse(source);
    if (extname(path).toLowerCase() !== '.html') throw Error('Expected a .json or .html file');
    const json = embeddedJson(source);
    if (json === null) throw Error('Missing level markers in ' + path);
    return JSON.parse(json);
  }
  let html;
  try {
    html = await readFile(new URL('../index.html', import.meta.url), 'utf8');
  } catch (error) {
    if (error.code !== 'ENOENT') throw error;
  }
  const json = embeddedJson(html ?? '') ??
    await readFile(new URL('./levels-draft.json', import.meta.url), 'utf8');
  return JSON.parse(json);
}

export function prepare(level) {
  const names = Object.keys(level.parts);
  function index(name) {
    const i = names.indexOf(name);
    if (i === -1) throw Error(level.id + ' references unknown part ' + name);
    return i;
  }
  const parts = Object.values(level.parts);
  for (const [i, { t, cap, firm }] of parts.entries()) {
    if (![t, cap, firm].every(Number.isSafeInteger) || t < 0 || t > cap) {
      throw Error(level.id + ' has invalid counts for ' + names[i]);
    }
  }
  const moves = level.seams.flatMap(([a, b]) => [
    { from: index(a), to: index(b), label: a + '>' + b },
    { from: index(b), to: index(a), label: b + '>' + a },
  ]);
  const rules = level.rules.map(({ id, groups, need }) => ({ id, groups: groups.map(g => g.map(index)), need }));
  const isFirm = (state, i) => state[i] >= parts[i].firm;
  const goalFirm = level.goal.firm.map(index);
  const goalSoft = level.goal.soft.map(index);
  const won = state => goalFirm.every(i => isFirm(state, i)) && goalSoft.every(i => !isFirm(state, i));
  function broken(state) {
    return rules.filter(rule => rule.groups.filter(g => g.every(i => isFirm(state, i))).length < rule.need)
      .map(rule => rule.id);
  }
  function push(state, { from, to }) {
    if (!state[from]) return { refused: 'empty source' };
    if (state[to] === parts[to].cap) return { refused: 'too full' };
    const next = state.slice();
    next[from]--;
    next[to]++;
    const failures = broken(next);
    return failures.length ? { failures } : { next };
  }
  const start = parts.map(p => p.t);
  const invalid = broken(start);
  if (invalid.length) throw Error(level.id + ' starts in violation of ' + invalid.join(', '));
  return { parts, moves, index, start, isFirm, won, push };
}

// Count the whole connected component, including legal continuations from a winning pose.
// Record the first winning edge separately because the game checks victory after a move.
export function search(game, allowed = () => true, won = game.won) {
  if (!allowed(game.start)) return { reachable: 0, path: null };
  const nodes = [{ state: game.start, parent: -1 }];
  const seen = new Set([game.start.join(',')]);
  let path = null;
  for (let i = 0; i < nodes.length; i++) {
    for (const move of game.moves) {
      const { next } = game.push(nodes[i].state, move);
      if (!next || !allowed(next)) continue;
      if (path === null && won(next)) {
        path = [move.label];
        for (let n = nodes[i]; n.parent !== -1; n = nodes[n.parent]) path.push(n.move);
        path.reverse();
      }
      const key = next.join(',');
      if (seen.has(key)) continue;
      seen.add(key);
      nodes.push({ state: next, parent: i, move: move.label });
    }
  }
  return { reachable: nodes.length, path };
}

function verify(level) {
  const game = prepare(level);
  const { reachable, path } = search(game);
  const lines = [
    level.id + ' — solvable ' + (path ? 'yes' : 'no') + ', minimum ' + (path?.length ?? '—') +
      ', reachable valid states ' + reachable,
    '  shortest: ' + (path?.join(' ') ?? 'none'),
  ];
  const failed = [];
  const refused = [];
  for (const move of game.moves) {
    const result = game.push(game.start, move);
    if (result.failures) failed.push(move.label + ' (' + result.failures.join(', ') + ')');
    if (result.refused) refused.push(move.label + ' (' + result.refused + ')');
  }
  lines.push('  first moves failing rules: ' + (failed.join(', ') || 'none'));
  lines.push('  first moves refused: ' + (refused.join(', ') || 'none'));

  let passed = path !== null;
  function check(label, ok, evidence) {
    lines.push('  ' + (ok ? 'PASS ' : 'FAIL ') + label + ' — ' + evidence);
    passed &&= ok;
  }
  function unreachable(label, allowed, target = game.won) {
    const result = search(game, allowed, target);
    const details = result.path ? 'counterexample: ' + result.path.join(' ') : 'target unreachable';
    check(label, result.path === null, result.reachable + ' restricted states, ' + details);
  }
  function firstFails(label, rule) {
    const move = game.moves.find(m => m.label === label);
    const result = move && game.push(game.start, move);
    check(label + ' fails ' + rule + ' on move one', result?.failures?.includes(rule) ?? false,
      result?.failures?.join(', ') ?? result?.refused ?? (move ? 'legal' : 'no seam'));
  }
  const firm = (state, name) => game.isFirm(state, game.index(name));
  function belowCap(name) {
    const i = game.index(name);
    return state => state[i] < game.parts[i].cap;
  }
  switch (level.id) {
    case 'bunny':
      unreachable('keep body below capacity', belowCap('body'));
      break;
    case 'otter': {
      firstFails('armA>belly', 'pup');
      firstFails('armB>belly', 'pup');
      const bothArms = s => firm(s, 'armA') && firm(s, 'armB');
      // Claude's revision: the arm's own tuft may be the one that firms the belly, so the
      // check is that the belly must be pre-filled to one short of firm before any arm softens.
      const bi = game.index('belly'), nearlyFirm = s => s[bi] >= game.parts[bi].firm - 1;
      unreachable('keep belly soft', s => !firm(s, 'belly'));
      unreachable('soften an arm before the belly is pre-filled', s => !nearlyFirm(s), s => !bothArms(s));
      break;
    }
    case 'elephant':
      firstFails('head>trunk', 'mouse');
      unreachable('keep head below capacity', belowCap('head'));
      { // Claude: every win must take at least two tufts out of the legs (so the 3-of-4 rule matters)
        const legs = ['legFB', 'legNB', 'legFF', 'legNF'].map(n => game.index(n)).filter(i => i >= 0);
        const legSum0 = legs.reduce((a, i) => a + game.start[i], 0);
        if (legs.length === 4) unreachable('use fewer than two leg tufts', s => legs.reduce((a, i) => a + s[i], 0) > legSum0 - 2);
      }
      break;
    case 'dachshund':
      unreachable('keep back firm', s => firm(s, 'back'));
      { const ti = game.index('tail'); unreachable('never borrow from the tail', s => s[ti] >= game.start[ti]); }
      break;
  }
  console.log(lines.join('\n'));
  return passed;
}

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  try {
    const levels = await readLevels(process.argv[2]);
    if (!Array.isArray(levels)) throw Error('Expected a level array');
    if (!levels.length) console.log('No levels supplied.');
    for (const level of levels) if (!verify(level)) process.exitCode = 1;
  } catch (error) {
    console.error(error.message);
    process.exitCode = 1;
  }
}
