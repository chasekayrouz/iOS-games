import { createRequire } from "node:module";
import { mkdir } from "node:fs/promises";
import { fileURLToPath } from "node:url";
import assert from "node:assert/strict";

const require = createRequire(
  "/Users/Chase/codex-playground/GemSculpt/package.json",
);
const puppeteer = require("puppeteer-core");
const browser = await puppeteer.launch({
  executablePath:
    "/Applications/Google Chrome.app/Contents/MacOS/Google Chrome",
  headless: true,
});
const base =
  process.env.GAME_URL || new URL("../index.html", import.meta.url).href;
const directory = fileURLToPath(new URL("./out/", import.meta.url));
await mkdir(directory, { recursive: true });

try {
  const page = await browser.newPage(),
    errors = [],
    external = [];
  page.on("pageerror", (e) => errors.push(e.message));
  page.on("console", (m) => {
    if (m.type() === "error") errors.push(m.text());
  });
  page.on("request", (req) => {
    if (!req.isNavigationRequest() && /^https?:/.test(req.url()))
      external.push(req.url());
  });
  const handset = (width, height) =>
    page.setViewport({ width, height, isMobile: true, hasTouch: true });
  const shot = (name) => page.screenshot({ path: directory + name + ".png" });
  const center = async (selector) => {
    const el = await page.waitForSelector(selector),
      rect = await el.boundingBox();
    assert(rect, "Missing control " + selector);
    return { x: rect.x + rect.width / 2, y: rect.y + rect.height / 2 };
  };
  const tap = async (selector) => {
    const { x, y } = await center(selector);
    await page.touchscreen.tap(x, y);
  };
  const client = await page.createCDPSession();
  const drag = async (from, to, targetAppearsOnPickup = false) => {
    const a = await center(from);
    const original = targetAppearsOnPickup ? null : await center(to);
    await client.send("Input.dispatchTouchEvent", {
      type: "touchStart",
      touchPoints: [a],
    });
    const b = await center(to);
    if (original) assert.deepEqual(b, original, "Pickup moved the drop target");
    await client.send("Input.dispatchTouchEvent", {
      type: "touchMove",
      touchPoints: [b],
    });
    await client.send("Input.dispatchTouchEvent", {
      type: "touchEnd",
      touchPoints: [],
    });
  };
  const checkFit = async () => {
    const clipped = await page.$$eval(
      "main button:not([disabled]),main a,.card button",
      (els) =>
        els.flatMap((el) => {
          const r = el.getBoundingClientRect();
          return r.height < 43.9 ||
            r.width < 43.9 ||
            r.y < -0.1 ||
            r.x < -0.1 ||
            r.bottom > innerHeight + 0.1 ||
            r.right > innerWidth + 0.1
            ? [el.textContent.trim()]
            : [];
        }),
    );
    assert.deepEqual(
      clipped,
      [],
      "Clipped or undersized controls: " + clipped.join(", "),
    );
  };
  await handset(390, 844);
  await page.goto(base);
  await shot("start");
  await tap(".primary");
  for (let n = 1; n <= 5; n++) {
    if (n > 1) await tap(".card button");
    if (await page.$(".card")) await tap(".card button");
    assert.equal(await page.evaluate(() => game.level), n);
    await shot("level-" + n);
    const path = await page.evaluate(() => game.solution());
    assert.equal(path.length, [1, 2, 3, 4, 1][n - 1]);
    console.log("Level", n, "minimum moves", path.length);
    if (n === 1) {
      const from = '[data-a="0"][data-i="1"]',
        to = '[data-a="1"][data-i="1"]';
      await drag(from, to);
      assert.equal(await page.evaluate(() => game.state.moves), 1);
      await tap(".bar button");
      assert.equal(await page.evaluate(() => game.state.moves), 0);
      await tap(from);
      await tap(to);
      await tap("#key");
      await page.waitForFunction(
        () =>
          game.state.beat === 3 &&
          document.querySelector(
            '[data-lm-events] .lm-flight use[href="#lm-bun"]',
          ),
        { polling: "raf", timeout: 6000 },
      );
      await shot("tutorial-catch");
    } else {
      if (n === 2) {
        await tap("#key");
        await page.waitForFunction(() => !game.state.running);
        assert.equal(await page.evaluate(() => game.state.won), false);
        await tap(".bar button:last-child");
        assert.equal(
          await page.$eval(".card h2", (el) => el.textContent),
          "How to play",
        );
        await tap(".card button");
      }
      await page.evaluate(() => game.solve());
    }
    await page.waitForFunction(
      () =>
        document.querySelector(".card h2")?.textContent === "Level complete",
    );
    await shot("win-" + n);
  }
  await tap(".card button");
  assert.equal(await page.$$eval(".picker button", (els) => els.length), 5);
  for (const [width, height] of [
    [320, 568],
    [375, 667],
    [390, 844],
  ]) {
    await handset(width, height);
    await page.goto(base);
    await checkFit();
    assert.equal(
      await page.$$eval(".picker button:enabled", (els) => els.length),
      5,
    );
    for (let n = 1; n <= 5; n++) {
      await page.evaluate((n) => game.loadLevel(n), n);
      await checkFit();
    }
  }
  const jump = new URL(base);
  jump.searchParams.set("level", "3");
  await page.goto(jump.href);
  assert.equal(await page.evaluate(() => game.level), 3);
  // Try to lend to the already-full captain, then put the lifted tea back.
  await tap('[data-a="1"][data-i="2"]');
  await tap('[data-a="2"][data-i="0"]');
  assert.match(await page.$eval(".coach", (el) => el.textContent), /Too busy/);
  assert.equal(await page.evaluate(() => game.state.moves), 0);
  await tap('[data-a="1"][data-i="2"]');
  await tap(".bar button:nth-child(3)");
  assert.match(
    await page.$eval(".coach", (el) => el.textContent),
    /Hint again/,
  );
  await tap(".bar button:nth-child(3)");
  await tap(".cell.guide");
  await tap(".cell.guide");
  assert.equal(await page.evaluate(() => game.state.moves), 1);
  await tap(".bar button:nth-child(2)");
  assert.equal(await page.evaluate(() => game.state.moves), 0);
  await handset(320, 568);
  await page.evaluate(() => game.loadLevel(5));
  await drag('[data-a="2"][data-i="1"]', '[data-a="1"][data-i="0"]');
  assert.deepEqual(await page.evaluate(() => game.solution()), []);
  await page.evaluate(() => game.loadLevel(2));
  await tap('[data-a="0"][data-i="1"]');
  assert.equal(await page.$('[data-a="0"][data-i="2"].drop'), null);
  await tap('[data-a="0"][data-i="1"]');
  await drag('[data-a="0"][data-i="1"]', ".coach .drop", true);
  assert.equal(await page.evaluate(() => game.state.lanes[0].at(-1)), "y");
  // When the ferry departs without Mouse, a gap opens between boat and dock.
  assert(
    await page.evaluate(() => {
      game.loadLevel(3);
      const board = ["wwbh", "tyodhw", "wwwwf"].map((row) => [...row]);
      const frame = (n) => momentFrame(L()[2], board, n, "harbor");
      return (
        !frame(5).boarded &&
        frame(5).byName.Captain.x - frame(4).byName.Captain.x >= 30 &&
        frame(6).byName.Captain.x > frame(5).byName.Captain.x
      );
    }),
  );
  assert.deepEqual(errors, []);
  assert.deepEqual(external, []);
} finally {
  await browser.close();
}
process.exit(0);
