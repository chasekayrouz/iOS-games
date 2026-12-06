import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";
import { runInNewContext } from "node:vm";

// Read the model declarations from the single-file game, ending with its win
// predicate. The verifier needs neither a DOM nor the game's search algorithm.
const html = await readFile(new URL("../index.html", import.meta.url), "utf8");
const model = html.match(/\bconst levels\s*=[\s\S]*?\bwin\s*=[\s\S]*?;/);
assert.ok(model, "Expected the game's level definitions and win predicate");
const game = runInNewContext(
  model[0] +
    `
    ;({ levels, accepts(index, papers) {
      L = levels[index];
      return win({ papers });
    } })
  `,
  { localStorage: {} },
);

// Each sheet needs three bits for its transparent inks. Packing the sheets
// together represents the colors at one position on the shared block.
const inkNames = { 1: "yellow", 2: "red", 4: "blue" };
const pack = (inks) =>
  inks.reduce((mask, ink, sheet) => mask | (ink << (3 * sheet)), 0);
const unpack = (mask, sheet) => (mask >> (3 * sheet)) & 7;

function legalPulls({ inks, targets }) {
  const pulls = [];
  for (const ink of inks) {
    for (let sheets = 1; sheets < 1 << targets.length; sheets++) {
      const selected = targets.map((_, sheet) =>
        Boolean(sheets & (1 << sheet)),
      );
      const mask = pack(selected.map((on) => (on ? ink : 0)));
      const names = ["A", "B"].filter((_, sheet) => selected[sheet]).join("+");
      pulls.push({ ink, selected, mask, label: names + " " + inkNames[ink] });
    }
  }
  return pulls;
}

// A square can be cut at any prefix of a pull sequence, including the empty
// prefix. A sequence therefore works iff every target tuple occurs at a
// prefix. Breadth-first enumeration proves minimality. A pull that adds no
// ink to a raised square adds none to any square, so it can be omitted.
function shortestSequence(goals, pulls) {
  const required = [...new Set(goals)];
  const queue = [{ prefixes: [0], actions: [] }];
  for (let head = 0; head < queue.length; head++) {
    const { prefixes, actions } = queue[head];
    if (required.every((goal) => prefixes.includes(goal))) {
      return { prefixes, actions };
    }
    const raised = prefixes.at(-1);
    for (const pull of pulls) {
      const next = raised | pull.mask;
      if (next !== raised) {
        queue.push({
          prefixes: [...prefixes, next],
          actions: [...actions, pull],
        });
      }
    }
  }
  return null;
}

function replay({ targets }, goals, { prefixes, actions }) {
  const papers = targets.map((sheet) => sheet.map(() => 0));
  const cutBefore = goals.map((goal) => prefixes.indexOf(goal));
  actions.forEach(({ ink, selected }, step) => {
    papers.forEach((paper, sheet) => {
      if (!selected[sheet]) return;
      for (let cell = 0; cell < paper.length; cell++) {
        if (step < cutBefore[cell]) paper[cell] |= ink;
      }
    });
  });
  assert.deepEqual(papers, targets, "Independent replay must match every cell");
  return papers;
}

function checkMistakes(index, targets, goals, pulls) {
  // Closure under every ink/sheet choice gives every possible future addition
  // to one raised square. A carved square receives zero on both sheets.
  const additions = new Set([0]);
  for (const current of additions) {
    for (const pull of pulls) additions.add(current | pull.mask);
  }
  const future = [...additions];
  const papers = targets.map((sheet) => [...sheet]);
  let overinked = 0;
  let cutEarly = 0;
  goals.forEach((goal, cell) => {
    for (const current of additions) {
      if (current === goal) continue;
      const extraInk = (current & ~goal) !== 0;
      // Leave an overinked square raised for any attempt at repair. For a
      // square still missing ink, make the premature cut now.
      const possibleAdditions = extraInk ? future : [0];
      const repairable = possibleAdditions.some(
        (added) => (current | added) === goal,
      );
      assert.ok(!repairable, "A damaged square must stay damaged without Undo");

      // Give the player a perfect result everywhere else, including on the
      // other card when only one sheet is wrong. Test the actual win predicate.
      papers.forEach((paper, sheet) => {
        paper[cell] = unpack(current, sheet);
      });
      assert.equal(
        game.accepts(index, papers),
        false,
        `Level ${index + 1} accepted cell ${cell} with mask ${current}, expected ${goal}`,
      );
      if (extraInk) overinked++;
      else cutEarly++;
    }
    papers.forEach((paper, sheet) => {
      paper[cell] = targets[sheet][cell];
    });
  });
  return { overinked, cutEarly };
}

const levels = structuredClone(game.levels);
assert.ok(levels.length > 0, "Expected playable orders");
for (const [index, level] of levels.entries()) {
  const { title, n, inks, targets } = level;
  assert.ok(
    targets.length === 1 || targets.length === 2,
    title + " sheet count",
  );
  assert.ok(
    inks.length && inks.every((ink) => Object.hasOwn(inkNames, ink)),
    title + " palette",
  );
  const palette = inks.reduce((mask, ink) => mask | ink, 0);
  for (const sheet of targets) {
    assert.equal(sheet.length, n * n, title + " grid dimensions");
    assert.ok(
      sheet.every(
        (v) => Number.isInteger(v) && v >= 0 && v <= 7 && !(v & ~palette),
      ),
      title + " target ink outside palette",
    );
  }

  const goals = targets[0].map((_, cell) =>
    pack(targets.map((sheet) => sheet[cell])),
  );
  const pulls = legalPulls(level);
  const solution = shortestSequence(goals, pulls);
  assert.ok(solution, title + " has no legal solution");
  const papers = replay(level, goals, solution);
  assert.equal(
    game.accepts(index, papers),
    true,
    title + " rejected a matching print",
  );
  const { overinked, cutEarly } = checkMistakes(index, targets, goals, pulls);
  console.log(
    `${index + 1}. ${title} | minimum pulls ${solution.actions.length} | ` +
      solution.actions.map((pull) => pull.label).join(" → ") +
      ` | rejected ${overinked} overinked and ${cutEarly} prematurely cut cell states`,
  );
}
