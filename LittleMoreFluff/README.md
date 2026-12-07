# A Little More Fluff

A cozy puzzle prototype for iPhone. Sleepy stuffed animals are stuck in funny
poses, and you fix them by pushing little tufts of stuffing through their
seams. A part filled up to its stitched line is **firm** and holds its pose; a
part with less is **soft** and flops. Stuffing is never created or lost: every
tuft you add somewhere has to come from somewhere else, and sleeping passengers
(a pup, a mouse, a kitten) need firm support after every single move. The fun is
in finding the order that works.

Play it: https://chasekayrouz.github.io/iOS-games/LittleMoreFluff/

## How to play

1. Drag from a part to a sewn-on neighbor to move one tuft (or tap a part, then tap its neighbor).
2. Fill the dots to the stitched line: the part turns firm.
3. Firm stands, soft flops. Reach the goal without dropping any sleeper.

If a move breaks a rule, the game shows what happened and undoes it for you.
Undo, Restart, Hint (an idea first, then a concrete move) and How to are always
available.

## Levels

1. **Teddy's Ear** (guided tutorial, 2 moves). Fill the floppy ear from the head.
2. **Bunny Wave** (4 moves). The arm needs stuffing, but it can only come through the body, which must stay firm: push in before you pull out.
3. **Otter Hug** (4 moves, signature level). The pup rests on her stiff arms. Soften both elbows so she can hug him, but ready her belly first or he rolls off.
4. **Elephant's Blanket** (8 moves). Curl up the trunk to lift a blanket. The mouse on her head, her body, and at least 3 of 4 legs must stay firm, and the ear alone doesn't have enough.
5. **Long Cat Nap** (7 moves, the "aha" level). The puppy's back is full and a kitten naps on it. The back can only pass stuffing by going soft, which is safe only if the kitten can stretch across a firm chest and firm hips, and the hips can only be firmed by first borrowing from the tail.

Every level is verified solvable by a breadth-first search over tuft
distributions, and each level's order-matters moment is proven necessary.

## Testing

From the repo root:

```sh
node LittleMoreFluff/tools/smoke.mjs                 # file:// build
GAME_URL=https://chasekayrouz.github.io/iOS-games/LittleMoreFluff/ node LittleMoreFluff/tools/smoke.mjs
node LittleMoreFluff/tools/astra-verify.mjs LittleMoreFluff/index.html   # independent BFS verifier
```

The smoke test uses system Chrome and puppeteer-core from the collection’s
GemSculpt folder (`npm ci --prefix GemSculpt`). It plays the tutorial with real touch drags and taps,
triggers real rule failures, solves every level through `game.solve()`, checks
layout at 390x844, 375x667 and 320x568, and writes screenshots to
`LittleMoreFluff/tools/out/` (gitignored). `?level=N` jumps to a level, and
`window.game` exposes `level`, `state`, `loadLevel(n)` and `solve()`.
