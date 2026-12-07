# Who Slept Here?

**Play:** https://chasekayrouz.github.io/iOS-games/WhoSleptHere/

The animals just got up from their nap. All that's left is a dented cushion and a
few tufts of fur. Drag Olly the golden doodle, a gray kitten and a white bunny
back onto the cushion and work out who slept where, and how they were lying. The
dots in each dent show how deep it is, heavy parts (like Olly's middle) press
deeper, and animals curled up on top of each other add up. Any arrangement that
explains every dent and every tuft wins.

## How to play

1. **Dots show how deep** each dent is. Heavy parts dent deeper.
2. **Drag** animals onto the cushion. **Tap** one there to turn it.
3. **Fill every dot exactly.** Each fur tuft needs its owner on it.

- Empty dots ○ show how deep a dent is. They turn full ● when an animal explains
  them exactly. A red × means "too heavy here".
- A fur tuft means the animal with that fur lay on that spot
  (golden = Olly, gray = kitten, white = Bunny).
- Drag an animal off the cushion to put it back in the basket. Undo, Restart,
  Hint (an idea first, then a pointer) and "?" are always available.

## Levels

1. **Olly's Nap**: guided tutorial. Drag Olly in, turn him, slide him into his dent.
2. **Side by Side**: the kitten and Bunny's dent fits them two ways; the fur tufts say which.
3. **The Extra-Deep Dent** (signature level): Olly fits the outline but not the
   depth. A kitten curled on his shoulder explains the extra-deep spots.
4. **One of You Wasn't Here**: three animals in the basket, only two napped.
   Olly fits the outline, but his heavy middle gives him away.
5. **Cuddle Pile**: curl or stretch. Olly (facing the other way) and the kitten
   stretched out, with Bunny curled on top of both.

Every level is checked by two independent brute-force solvers, and each has
exactly one solution.

## Development

Everything ships in the single `index.html` (inline CSS, JS and SVG art; no
external requests). Sources under `tools/`:

- `mklevels.mjs`: level source. Depth maps are computed from the designer
  solutions and written to `levels.json`.
- `art.js`: the SVG character art (`art-preview.html` shows every pose and
  rotation).
- `build.mjs`: inlines `levels.json` and `art.js` into `index.html`.
- `solver.mjs` and `verify_astra.mjs`: independent brute-force solvers.
- `smoke.mjs`: headless Chrome smoke test.

```sh
node WhoSleptHere/tools/mklevels.mjs     # after editing levels
node WhoSleptHere/tools/build.mjs        # inline levels + art into index.html
node WhoSleptHere/tools/solver.mjs       # verify every level is solvable
node WhoSleptHere/tools/verify_astra.mjs # second, independent verifier
node WhoSleptHere/tools/smoke.mjs        # plays the tutorial with real touches, solves all levels,
                                         # checks layout at 390x844 / 375x667 / 320x568
GAME_URL=https://chasekayrouz.github.io/iOS-games/WhoSleptHere/ node WhoSleptHere/tools/smoke.mjs
```

Screenshots land in `tools/out/` (gitignored). `?level=N` jumps to a level;
progress is saved in localStorage under `WhoSleptHere.*`.
