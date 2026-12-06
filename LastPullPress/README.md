# Last Pull Press

Make five postcard orders on a tiny reduction press. The first is a red heart on white paper. By the last, you are using one block to print two moths with different wing markings.

## How to play

1. **Carve what should keep its current color.** Tap a square or drag across several. A cut stops that part of the block from touching either sheet again.
2. **Choose an ink and pull.** Every raised square prints onto the selected sheet or sheets. For example, blue over yellow makes green.
3. **Peel and compare.** To make a lemon tree, keep the sky white by cutting it first. Pull yellow, then cut the yellow lemons. When you pull blue, only the leaves turn green.

In paired orders, check both targets before cutting. Check **Print on A** or **Print on B** to choose which sheets receive ink. **Compare** enlarges one sheet on the block. Each square shows the paper color on the left and the target color on the right. You can carve in that view or use **Zoom** to work on one area at a time. **Hint** explains the level, then points to the next move. **Undo** takes back a whole carving stroke, a pull, or a restart.

## Orders

| Order | What you print |
| --- | --- |
| A Heart | Cut the white background around a red heart in the guided tutorial. |
| Lemon Tree | Keep the lemons yellow while the leaves turn green. |
| Sunset Boat | Build a yellow sun, an orange sunset, and a dark boat in three pulls. |
| Two Postcards | Print a red tulip on A and a blue stem on B from the same block. |
| Thank-You Pair | Change inks and sheets between cuts to give two moths different markings. |

## Play and test

Open `index.html` directly or [play on GitHub Pages](https://chasekayrouz.github.io/iOS-games/LastPullPress/). Append `?level=3` to jump to an order. Finished orders unlock the level picker in the same browser.

From the repository root, run `node LastPullPress/tools/smoke.mjs`. The test uses system Chrome and GemSculpt’s puppeteer-core to play the tutorial with touch gestures, solve every order, check small screens and Undo, and verify saved progress. Screenshots go in `LastPullPress/tools/out/`. To test a hosted build, set `GAME_URL` to its URL before running the same command.

Run `node LastPullPress/tools/verify.mjs` for the independent, dependency-free level check. It enumerates ink and sheet sequences by length, confirms that every target color can be preserved by a cut at the right time, and replays the shortest solution for each order.
