# GemSculpt

A relaxing 3D gem puzzle. Spin the sculpture, sort the loose gems, and reveal who’s hiding in each level.

Open [index.html](index.html) to play offline. On the collection site, use
[GemSculpt](https://chasekayrouz.github.io/iOS-games/GemSculpt/) or
[start level 2](https://chasekayrouz.github.io/iOS-games/GemSculpt/?level=2).

Choose a level on the start screen or continue to level 2 after finishing level 1. Drag to rotate, pinch or scroll to zoom, and tap the light bulb for a hint.

Tap a loose gem to lift its whole connected color patch, even around steps on the sculpture. Tap a glowing spot to fill matching neighbors, starting where you tapped. Displaced gems and extras stack by color in the tray. Tap an empty or matching well to park a patch, or pick up a stack and tap a glowing spot to place it.

- **Level 1** starts with 800 scrambled gems and eight tray wells. Finish the sculpture to reveal the name on the blue cushion.
- **Level 2** starts with 2,380 scrambled gems across most of the reachable surface. All black gems share the Onyx stack. The round is tuned for about 15 minutes of relaxed play.

Add `gems=250` to either level's URL for a shorter round, or `seed=123` to repeat a scramble. For example, `?level=1&gems=250&seed=123`.

## Development

Make future GemSculpt changes in this folder of `iOS-games`. GitHub Pages
serves its `index.html` from the collection’s `main` branch.

```sh
cd GemSculpt
npm ci
npm run dev     # open the printed /GemSculpt/game.html URL for live rebuilds
npm run build   # regenerate the collection's GemSculpt/index.html
node tools/test/patches.mjs                  # group, stack and solvability checks
node tools/test/smoke.mjs /tmp/shots phone 2 # Chrome play-through, level 1 or 2
```

Edit the start screen in `game.html` and the styles in `src/style.css`.
Rebuild and include the generated `index.html` with source changes so the
collection can serve the game directly. Set `GAME_URL` to smoke-test a served build.

The level definitions live in `src/levels.js` and the procedural sculptures in `src/model/`. The puzzle rules are in `src/game.js` and `src/patches.js`. The renderer is in `src/scene.js`.
