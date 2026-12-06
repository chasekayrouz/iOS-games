// Run from the repo root: node LendMeAMoment/tools/verify.mjs
// Try replacement lane strings in memory: append --lanes '3:wywb,wowsd,wswwf'.
import assert from "node:assert/strict";
import { createRequire } from "node:module";
import { parseArgs } from "node:util";

const require = createRequire(
  new URL("../../../GemSculpt/package.json", import.meta.url),
);
const puppeteer = require("puppeteer-core");
const beats = 6;
const movable = new Set(["y", "t", "s"]);
const bun = ["Baker", "b", "Mouse", "o"];

// These are the village promises. Derive their truth from the actions visible
// on each beat, independently of the game's encoded pairs and index lookups.
const promises = [
  [bun],
  [bun, ["Baker", "r", "Mouse", "r"]],
  [bun, ["Mouse", "d", "Captain", "f", 5]],
  [
    ["Duck", "x", "Goat", "x", "apart"],
    ["Duck", "m", "Goat", "p"],
    ["Goat", "p", "Postmouse", "r"],
  ],
  [bun, ["Mouse", "d", "Captain", "f"], ["Captain", "f", "Goat", "r"]],
];

function goalChecks(number, cast, start) {
  return promises[number - 1].map(([left, action, right, other, rule]) => {
    const a = cast.indexOf(left);
    const b = cast.indexOf(right);
    assert(start[a]?.includes(action), `Missing ${left}'s ${action} action`);
    assert(start[b]?.includes(other), `Missing ${right}'s ${other} action`);
    return (rows) => {
      const meeting = (i) => rows[a][i] === action && rows[b][i] === other;
      if (typeof rule === "number") return meeting(rule - 1);
      for (let i = 0; i < beats; i++) {
        if (meeting(i)) return rule !== "apart";
      }
      return rule === "apart";
    };
  });
}

function* transfers(rows) {
  for (const [a, donor] of rows.entries()) {
    for (let i = 0; i < donor.length; i++) {
      const token = donor[i];
      if (!movable.has(token)) continue;
      const remaining = donor.slice(0, i) + donor.slice(i + 1);
      for (const [b, lane] of rows.entries()) {
        const recipient = a === b ? remaining : lane;
        if (recipient.length >= beats) continue;
        // Enumerate gaps AFTER lifting the token. Translate a gap back to
        // the visible cell to tap on the original, still-displayed board.
        for (let gap = 0; gap <= recipient.length; gap++) {
          if (a === b && gap === i) continue;
          const target = a === b && gap > i ? gap + 1 : gap;
          const next = rows.slice();
          next[a] = remaining;
          next[b] = recipient.slice(0, gap) + token + recipient.slice(gap);
          if (next[a] === donor && next[b] === lane) continue;
          yield { move: [a, i, b, target], next };
        }
      }
    }
  }
}

const sameMove = (a, b) =>
  a.length === b.length && a.every((v, i) => v === b[i]);

function* legalTransfers(rows, start, tutorialMove) {
  // The first morning only accepts the coached transfer and then the key.
  if (tutorialMove && rows.join("/") !== start.join("/")) return;
  for (const transfer of transfers(rows)) {
    if (!tutorialMove || sameMove(transfer.move, tutorialMove)) yield transfer;
  }
}

function explore(start, checks, tutorialMove, allowed = () => true) {
  const states = [start];
  const depths = new Map([[start.join("/"), 0]]);
  let minimum = Infinity;
  for (let head = 0; head < states.length; head++) {
    const rows = states[head];
    const depth = depths.get(rows.join("/"));
    if (minimum === Infinity && checks.every((check) => check(rows)))
      minimum = depth;
    for (const { next, move } of legalTransfers(rows, start, tutorialMove)) {
      if (!allowed(move, rows)) continue;
      const key = next.join("/");
      if (depths.has(key)) continue;
      depths.set(key, depth + 1);
      states.push(next);
    }
  }
  return { states, minimum };
}

async function verify(page, number, replacement) {
  const { title, cast, start } = await page.evaluate(
    ({ number, replacement }) => {
      if (replacement) levels[number - 1][3] = replacement;
      game.loadLevel(number);
      if (document.querySelector(".card"))
        document.querySelector(".card button").click();
      return {
        title: levels[number - 1][0],
        cast: levels[number - 1][2],
        start: game.state.lanes.map((row) => row.join("")),
      };
    },
    { number, replacement },
  );
  assert.equal(
    start.length,
    cast.length,
    "Expected one lane for each resident",
  );
  assert(
    start.every(
      (row) => row.length <= beats && /^[wytszbordfxphm]*$/.test(row),
    ),
    "Invalid lane token or more than six beats",
  );
  const checks = goalChecks(number, cast, start);
  const baker = cast.indexOf("Baker");
  const mouse = cast.indexOf("Mouse");
  const tutorialMove =
    number === 1
      ? [baker, start[baker].indexOf("y"), mouse, start[mouse].indexOf("o")]
      : null;
  const { states, minimum } = explore(start, checks, tutorialMove);
  if (number > 1) {
    const sameLane = ([from, , to]) => from === to;
    assert.equal(
      explore(start, checks, null, sameLane).minimum,
      Infinity,
      "This morning must require lending a pause to another resident",
    );
  }
  if (number === 3) {
    const captain = cast.indexOf("Captain");
    const keepSneeze = ([from, slot, to], rows) =>
      from !== captain || from === to || rows[from][slot] !== "s";
    assert.equal(
      explore(start, checks, null, keepSneeze).minimum,
      Infinity,
      "The ferry must require a loan of the captain’s sneeze",
    );
  }
  if (number === 5) {
    const winningLoans = [...transfers(start)].filter(({ next }) =>
      checks.every((check) => check(next)),
    );
    assert.equal(
      winningLoans.length,
      1,
      "More or fewer than one perfect final loan",
    );
  }
  for (let i = 0; i < states.length; i += 256) {
    const batch = states.slice(i, i + 256);
    const actual = await page.evaluate(
      (boards) =>
        boards.map((rows) =>
          goals(rows.map((row) => [...row])).map((goal) => goal.ok),
        ),
      batch,
    );
    for (const [j, rows] of batch.entries()) {
      assert.deepEqual(
        actual[j],
        checks.map((check) => check(rows)),
        `Checklist disagrees on ${rows.join(" / ")}`,
      );
    }
  }
  console.log(
    `Level ${number} (${title}): ${minimum} minimum moves, ${states.length} reachable boards checked`,
  );
  assert(
    minimum >= 1 && minimum <= 4,
    `Expected a 1–4 move puzzle, found ${minimum}`,
  );
  const path = await page.evaluate(() => game.solution());
  assert.equal(
    path.length,
    minimum,
    "UI BFS disagrees with independent minimum",
  );

  let rows = start;
  for (const move of path) {
    const transfer = [...legalTransfers(rows, start, tutorialMove)].find((t) =>
      sameMove(t.move, move),
    );
    assert(
      transfer,
      `UI BFS suggests illegal move [${move}] on ${rows.join(" / ")}` +
        (tutorialMove ? `; tutorial requires [${tutorialMove}]` : ""),
    );
    const [a, i, b, j] = move;
    const cell = (lane, beat) => `[data-a="${lane}"][data-i="${beat}"]`;
    await page.tap(cell(a, i));
    await page.tap(j === beats ? ".coach button" : cell(b, j));
    rows = transfer.next;
    assert.deepEqual(
      await page.evaluate(() => game.state.lanes.map((row) => row.join(""))),
      rows,
      `Playing UI BFS move [${move}] produced a different board`,
    );
  }
  assert(
    checks.every((check) => check(rows)),
    "UI BFS path misses a village promise",
  );
}

const { values } = parseArgs({
  options: { lanes: { type: "string", multiple: true } },
});
const replacements = new Map();
for (const value of values.lanes ?? []) {
  const match = /^([1-5]):([a-z]+(?:,[a-z]+)+)$/.exec(value);
  assert(match, "Expected --lanes 'LEVEL:row,row,...'");
  replacements.set(Number(match[1]), match[2].split(","));
}

const browser = await puppeteer.launch({
  executablePath:
    "/Applications/Google Chrome.app/Contents/MacOS/Google Chrome",
  headless: true,
});
try {
  const page = await browser.newPage();
  await page.setViewport({
    width: 390,
    height: 844,
    isMobile: true,
    hasTouch: true,
  });
  await page.goto(new URL("../index.html", import.meta.url).href);
  assert.equal(
    await page.evaluate(() => levels.length),
    promises.length,
    "Missing level expectations",
  );
  for (let number = 1; number <= promises.length; number++) {
    try {
      await verify(page, number, replacements.get(number));
    } catch (error) {
      console.error(`Level ${number} failed: ${error.message}`);
      process.exitCode = 1;
    }
  }
} finally {
  await browser.close();
}
