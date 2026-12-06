# Last Pull Press: design brief

**Pitch:** A cozy print shop where you make cards by carving **one block**, a
little more between each color. Whatever you carve away keeps the color
already on the paper. Plan the order, then peel the sheet and watch every
decision appear at once. Later: two different cards from the same block.

## Core model (reduction printing)

- A **block** grid (about 8x8 to 10x10 chunky cells) and a **paper** grid of
  the same size. Paper starts white.
- **Carve:** tap or drag across block cells to cut them away (a little curl of
  wood chips). Carving is permanent except through Undo.
- **Ink:** pick one ink from the level's palette. Inks are transparent:
  yellow + blue = green, yellow + red = orange, red + blue = purple, all three
  = deep brown. Represent each paper cell as the set of inks it has received
  and map sets to colors. The same ink twice changes nothing.
- **Pull:** press the inked block onto the paper. Every **uncarved** cell adds
  the current ink to the matching paper cell. Animate: roller inks the block,
  paper lays down, then the satisfying **peel**.
- The **target card** is always visible next to the paper. A "Compare" toggle
  marks cells that don't match. The level is won when the paper matches the
  target.
- Key insight to teach: a cell's colors come from all the pulls made **before**
  it was carved. So: carve what should stay white first, print the lightest
  ink, carve what should stay that color, print the next ink, and so on.
- **Two postcards** (later levels): two sheets, A and B, each with its own
  target. Before each pull, toggle which sheet(s) to press. Same block for
  both, so the player must spot which card needs an impression **before** they
  carve away something the other card needs gone.
- Mistakes: if a pull ruins the paper beyond repair (a cell got an ink its
  target lacks), say so plainly ("The sky turned blue, but the target sky is
  white. Undo the pull and carve the sky first.") and highlight Undo.

## Levels (verify each with a brute-force solver)

1. **A Heart** (guided tutorial). Red heart on white. Coach: carve the
   background cells (drag works), choose red, pull, peel. One color.
2. **Lemon Tree.** Grandma wants yellow lemons and green leaves on a white
   card. Carve the sky, roll yellow, pull; carve the lemons; roll blue, pull.
   Every leaf turns green at once and the lemons stay yellow.
3. **Sunset Boat.** Three inks: yellow sun, orange sky, a purple or brown boat.
4. **Two Postcards.** Two customers want different pictures from the same
   block (e.g. a yellow cat on one card, a green tree on the other).
5. **Thank-You Pair.** A harder two-card job with three inks.

## Notes

- Look: warm wooden workbench, cream paper with a deckled edge, slightly
  imperfect ink texture (subtle noise) so prints feel handmade.
- Make carving fast and forgiving: drag-to-carve, a brief "brush" highlight
  under the finger, and a visible count of carves and pulls.
- A cell's target ink set must be a prefix of the ink order for single-card
  levels; use a solver to confirm two-card levels are solvable.
- Name note: "Overinked" is an existing carve-and-print game; keep this one
  focused on planning the order of cuts across colors and across two cards.
