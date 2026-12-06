# Lend Me a Moment

A baker, a mouse and their neighbors have six beats to get breakfast across the village. Lift a yawn, a tea break or a sneeze from one resident and lend it to another. When their routines line up, turn the key and watch the morning play out.

## How to play

1. Pick up a gold pause by tapping or dragging it.
2. Tap or drop on the step that should wait. The pause goes before it. Steps after the pickup happen earlier, and steps after the drop happen later. To append, choose the first empty beat. If you are rearranging a full row, choose **Place last**. A nightcap is a fixed nap.
3. Read the checklist and turn the key. Green dotted tiles show which promises already work. Undo retraces one move at a time. Hint offers an idea first, then the next move from your current board.

## Mornings

| Level | Puzzle |
| --- | --- |
| Morning Bun | Follow the arrow to put the mouse’s tray under the baker’s falling bun. |
| Two Yawns | Catch breakfast without leaving either bell ringing alone. |
| The Ferry | Find enough spare beats to catch the bun and reach the boat on beat five. |
| The Narrow Bridge | Cross separately, then coordinate a letter, a basket and a bell. |
| The Whole Morning | Find the one loan that fixes the catch, the crossing by ferry and the bell. |

Open index.html directly, or add `?level=1` through `?level=5` to the hosted URL. Progress stays in this browser.

## Verification

From the repository root, run `node LendMeAMoment/tools/smoke.mjs` with system Chrome and the adjacent GemSculpt checkout’s puppeteer-core. Set `GAME_URL` to test the hosted copy. The smoke test plays the tutorial by drag and by tap, checks a failed rehearsal and every win, reopens the level picker, and checks the controls at three portrait phone sizes. Screenshots go to `LendMeAMoment/tools/out/`.

Run `node LendMeAMoment/tools/verify.mjs` for the independent breadth-first search. It enumerates legal transfers, compares all reachable boards against independently encoded story goals, checks minimum solution lengths against the game solver, and plays the resulting paths through touch input. The minimum move counts are **1, 2, 3, 4, and 1**.
