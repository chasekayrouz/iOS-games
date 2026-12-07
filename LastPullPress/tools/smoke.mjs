import { createRequire } from "node:module";
import { mkdir } from "node:fs/promises";
import assert from "node:assert/strict";
import { fileURLToPath } from "node:url";
const require = createRequire(
  new URL("../../GemSculpt/package.json", import.meta.url),
);
const browser = await require("puppeteer-core").launch({
  executablePath:
    "/Applications/Google Chrome.app/Contents/MacOS/Google Chrome",
  headless: true,
  args: ["--no-sandbox"],
});
try {
  const page = await browser.newPage(),
    errors = [];
  page.on("console", (m) => {
    if (m.type() === "error") errors.push(m.text());
  });
  page.on("pageerror", (e) => errors.push(String(e)));
  await page.setViewport({
    width: 390,
    height: 844,
    isMobile: true,
    hasTouch: true,
  });
  const out = fileURLToPath(new URL("./out/", import.meta.url));
  await mkdir(out, { recursive: true });
  const snap = (name) => page.screenshot({ path: out + name + ".png" });
  const url = new URL(
    process.env.GAME_URL || new URL("../index.html", import.meta.url),
  );
  const external = [];
  page.on("request", (req) => {
    const asset = new URL(req.url());
    if (/^https?:$/.test(asset.protocol) && asset.origin !== url.origin) {
      external.push(req.url());
    }
  });
  await page.goto(url.href);
  await snap("start");
  await page.tap(".start .primary");
  for (let n = 1; n <= 5; n++) {
    if (n > 1) {
      await page.tap(".panel .primary");
      await page.tap(".panel button");
    }
    await snap("level-" + n);
    if (n === 1) {
      const cd = await page.createCDPSession();
      const box = await page.$eval("#block", (b) =>
        b.getBoundingClientRect().toJSON(),
      );
      for (const row of [
        [0, 0, 0],
        [0, 2, 2],
        [0, 4, 4],
        [3, 0, 0],
        [3, 4, 4],
        [4, 0, 1],
        [4, 3, 4],
      ]) {
        const [y, a, b] = row,
          point = (x) => ({
            x: box.x + ((x + 0.5) * box.width) / 5,
            y: box.y + ((y + 0.5) * box.height) / 5,
          });
        await cd.send("Input.dispatchTouchEvent", {
          type: "touchStart",
          touchPoints: [point(a)],
        });
        if (a !== b)
          await cd.send("Input.dispatchTouchEvent", {
            type: "touchMove",
            touchPoints: [point(b)],
          });
        await cd.send("Input.dispatchTouchEvent", {
          type: "touchEnd",
          touchPoints: [],
        });
      }
      await page.tap("#ink2");
      await page.tap("#pull");
      await page.tap("#peel");
    } else await page.evaluate(() => game.solve());
    await page.waitForSelector(".panel");
    assert.match(
      await page.$eval(".panel h2", (x) => x.textContent),
      /Level complete|All done/,
    );
    await page.$$eval(".postcard", async (cards) => {
      await Promise.all(
        cards.flatMap((card) =>
          card.getAnimations().map((anim) => anim.finished),
        ),
      );
    });
    await snap("win-" + n);
  }
  for (const [width, height] of [
    [375, 667],
    [320, 568],
  ]) {
    await page.setViewport({ width, height, isMobile: true, hasTouch: true });
    await page.evaluate(() => game.loadLevel(5));
    const visible = await page.$$eval("main button, #block", (nodes) =>
      nodes.every((el) => {
        const r = el.getBoundingClientRect();
        return (
          r.left >= 0 &&
          r.right <= innerWidth + 1 &&
          r.top >= 0 &&
          r.bottom <= innerHeight + 1
        );
      }),
    );
    assert.ok(visible, "Controls must fit " + width + "x" + height);
  }
  await page.evaluate(() => game.loadLevel(2));
  const initial = await page.evaluate(() => JSON.stringify(game.state));
  await page.tap("#ink4");
  await page.tap("#pull");
  await page.tap("#peel");
  await page.waitForSelector("#undo.point");
  await page.tap("#undo");
  await page.tap("#undo");
  assert.equal(await page.evaluate(() => JSON.stringify(game.state)), initial);
  const block = await page.$eval("#block", (el) =>
    el.getBoundingClientRect().toJSON(),
  );
  // This top-row leaf still needs ink. Later orders let the player cut it.
  await page.touchscreen.tap(
    block.x + (block.width * 2.5) / 8,
    block.y + (block.height * 0.5) / 8,
  );
  assert.equal(await page.evaluate(() => game.state.cut[2]), true);
  await page.tap("#undo");
  assert.equal(await page.evaluate(() => JSON.stringify(game.state)), initial);

  await page.goto(url.href);
  assert.equal(
    await page.$$eval(
      ".start button",
      (buttons) =>
        buttons.filter((b) => /^[1-5]$/.test(b.textContent.trim())).length,
    ),
    5,
  );
  url.searchParams.set("level", "4");
  await page.goto(url.href);
  assert.equal(await page.evaluate(() => game.level), 4);
  await page.tap(".panel button");
  await page.tap("#compare");
  await page.tap("#view1");
  await page.tap("#zoom");
  await page.tap(".zoom-areas button");
  const zoomed = await page.$eval("#block", (el) => ({
    side: el.viewBox.baseVal.width / 10,
    box: el.getBoundingClientRect().toJSON(),
  }));
  assert.ok([3, 4].includes(zoomed.side));
  assert.ok(
    zoomed.box.width / zoomed.side >= 44,
    "Enlarged squares should fit a fingertip",
  );
  // B is already white here, but its corresponding square on A still needs red.
  await page.touchscreen.tap(
    zoomed.box.x + (zoomed.box.width * 2.5) / zoomed.side,
    zoomed.box.y + (zoomed.box.height * 0.5) / zoomed.side,
  );
  assert.equal(
    await page.$eval("#view0", (b) => b.getAttribute("aria-pressed")),
    "true",
  );
  assert.equal(await page.evaluate(() => game.state.cut[2]), true);
  await page.tap("#undo");

  // When A has yellow and B is blank, every raised wing square still needs ink.
  await page.evaluate(() => game.loadLevel(5));
  await page.tap(".panel button");
  const background = await page.evaluate(() => {
    const r = document.querySelector("#block").getBoundingClientRect();
    return L.targets[0].flatMap((v, i) =>
      v === 0 && L.targets[1][i] === 0
        ? [
            [
              r.x + (r.width * ((i % L.n) + 0.5)) / L.n,
              r.y + (r.height * (Math.floor(i / L.n) + 0.5)) / L.n,
            ],
          ]
        : [],
    );
  });
  for (const [x, y] of background) await page.touchscreen.tap(x, y);
  await page.tap("#ink1");
  await page.tap("#pull");
  await page.tap("#peel");
  await page.waitForFunction(() => game.state.phase === "carve");
  assert.match(
    await page.$eval(".coach", (el) => el.textContent),
    /keep the block raised.*only B.*blue/i,
  );

  assert.deepEqual(errors, []);
  assert.deepEqual(
    external,
    [],
    "The workshop must work without external requests.",
  );
  console.log(
    "All five prints matched. Tutorial touch drag and win cards passed.",
  );
} finally {
  await browser.close();
}
process.exit(0);
