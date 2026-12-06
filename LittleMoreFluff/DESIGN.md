# A Little More Fluff: design brief

**Pitch:** Fix the poses of sleepy stuffed animals by pushing little tufts of
stuffing through their seams. A plump part holds its shape. A soft part flops.
Every tuft you add somewhere has to come from somewhere else.

## Core model

- A plush is a set of **parts** (head, body, belly, arms, elbows, legs, ears,
  tail, trunk...). Each part holds an integer number of **tufts**, up to a
  **capacity**, and has a **firm-at** threshold. At or above the threshold
  the part is **firm** and holds its pose; below it the part is **soft** and
  sags, bends, or folds under its own weight (or whatever it carries).
- Parts are joined by **seams** (a graph). Stuffing only moves across a seam,
  one tuft per move. Total stuffing is conserved.
- **Move gesture:** drag from a part across a seam onto a neighboring part to
  push one tuft. Also support tap part A, then tap neighbor B. While dragging,
  highlight valid neighbors; a full part (at capacity) refuses with a gentle
  "too full" shake.
- **Make the numbers readable.** Each part shows its tufts as small fluffy
  dots, plus a visible mark for its firm-at threshold, e.g. dots in a row with a
  little stitched line after the 3rd: "3 to stand firm." Firm parts look plump
  and get a tiny sparkle; soft parts look slack.
- Visual fullness tracks tufts (scale, roundness), so the toy visibly breathes
  as you work. Each tuft should travel as a little fluff ball through the
  seam (satisfying).
- **Pose** is derived from which parts are firm: e.g. a soft elbow lets the
  forearm rotate down or inward, a firm ear stands up, a soft ear flops.
  Animate pose changes with springy easing.

## Support rule (what makes it a puzzle)

Some levels have a **passenger** resting on the plush (a sleeping pup, a
mouse, a blanket). A passenger is supported by specific parts (listed per
level, e.g. "both arms firm" OR "belly firm"). After every move, check support:

- If support fails, the passenger visibly wobbles and slides off, a one-line
  message explains why ("The pup rolled: nothing firm was under him. Firm up
  the belly first."), and the move auto-undoes after the animation.
- Optional: when support would fail if any one more tuft leaves a supporting
  part, show a small wobble so careful players get a warning.

Some levels also have **keep-firm** constraints (e.g. "the bunny must keep
sitting up", meaning the body must stay firm). Breaking one fails the same
gentle way.

## Levels (tune numbers so each level has a short, verified solution)

1. **Teddy's Ear** (guided tutorial). One ear flops, the other stands. The
   head has spare tufts. Goal: "Make both ears stand up." Coach: drag a tuft
   from the head into the floppy ear, then once more; it pops upright.
2. **Bunny Wave.** Goal: "Help the bunny wave." The arm is soft; spare
   stuffing is in a leg, but the leg and arm don't share a seam, so tufts must
   route through the body, and the body must stay firm or the bunny slumps.
   The trick is to push into the body before pulling out of it.
3. **Otter Hug** (signature level). A mother otter floats on her back with a
   sleeping pup balanced across her stiff outstretched arms. Goal: "Help the
   otter hug her pup." Both elbows must go soft (so her paws fold around him)
   and the pup must end up resting on her belly. The pup is supported if
   (both arms firm) OR (belly firm). The belly starts soft; the tail has spare
   tufts (tail -> hips -> belly or similar). If you soften an elbow before the
   belly is firm, the pup rolls. Payoff: arms fold, belly rises, his nose
   disappears into her fur, little hearts.
4. **Elephant's Blanket.** Goal: "Lift the blanket with the trunk, and don't
   wake the mouse." The trunk must become firm (curls up holding a blanket).
   The trunk only connects to the head; a mouse sleeps on the head, which must
   stay firm. Spare stuffing is in the big ears (they may flop) and legs (at
   least 3 of 4 legs must stay firm to stand). Order matters: fill the head
   before draining it into the trunk.
5. Optional, only if time allows: one more level that combines routing and
   support in a new way.

## Notes

- Draw with SVG: soft blob shapes, stitched seams (dashed lines), button eyes,
  pastel fabrics with a subtle felt texture or gradient.
- The win check is goal conditions, not one fixed tuft layout: any
  distribution that meets the goal and constraints wins.
- Verify solvability with a BFS over tuft distributions (states are small).
