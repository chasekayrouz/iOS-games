# Who Slept Here?: design brief

**Pitch:** The animals just got up. From the dents in the cushion and the fur
they left behind, figure out who slept here, and how they were lying.

## Core model

- A **cushion grid** (e.g. 8x6 big cells, seen from above). Each cell has an
  observed **dent depth** 0 to 3 (or 4), drawn as soft shading plus contour
  rings so depth is easy to read at a glance. Some cells hold **fur clues**:
  a tuft of a specific fur color (golden = Olly, gray = kitten, white =
  bunny...).
- A **tray** of animals. Each animal has a **footprint** (a polyomino of
  cells) with a **weight per cell** (e.g. Olly's torso cells weigh 2, legs,
  head and tail weigh 1; the kitten weighs 1 per cell) and a fur color. Some
  animals have two **poses** (curled / stretched) with different footprints.
- **Place:** drag an animal from the tray onto the cushion; it snaps to the
  grid. **Tap** a placed animal to rotate it 90 degrees; a small pose button
  (or double-tap) switches curled/stretched. Drag it back to the tray to
  remove it.
- **Stacking:** an animal may lie on top of another (e.g. the kitten on Olly's
  shoulder). A cell's predicted depth is the sum of the weights of every animal
  covering it. Draw stacked animals above with a soft shadow.
- **Fur rule:** every fur clue must be touched by an animal with that fur.
- **Solved** when predicted depth equals observed depth in every cell, every
  fur clue is satisfied, and nothing is hanging off the cushion. Accept ANY
  arrangement that explains every clue; never require one designer answer.
  Not every animal in the tray necessarily slept here (later levels include
  a decoy).

## Feedback (make the reasoning visible)

- While dragging, show the dent the animal would make (a "test pillow"
  preview) so players learn each animal's shape and weight.
- Each cell shows match state once anything is placed: matching cells glow
  softly; a "Compare" toggle (or always-on subtle marks) shows cells that are
  too shallow ("needs more weight here") vs too deep ("too heavy here").
- A side card lists the clues: "Deep dent: 3", "Gray fur", etc., with the same
  icons used on the cushion.

## Payoff

On solve, play a short **rewind**: the animals settle into place, breathe, a
"zzz", Olly sighs, the kitten kneads. Then the level complete card.

## Levels (each verified solvable by a brute-force solver)

1. **Olly's Nap** (guided tutorial). One Olly-shaped crescent dent. Coach:
   drag Olly onto the cushion, tap to turn him until he fits the dent. Win.
2. **Side by Side.** Two dents, Olly and a bunny. Fur clues tell you which
   dent is whose.
3. **Shoulder Kitten** (signature level). One dog-sized crescent, but much
   deeper near the shoulder, and kitten fur caught by his collar. Olly alone
   fits the outline but not the depth; putting the kitten beside him makes a
   second dent that isn't there. Curl the kitten on his shoulder: both clues
   fit.
4. **One of You Wasn't Here.** Three animals in the tray, only two slept here.
   The decoy fits the outline but its fur or weight gives it away.
5. **Cuddle Pile.** Three animals, poses matter (curled vs stretched), one
   stacked on another.

## Notes

- Olly is a fluffy golden doodle-like dog (golden/cream fur, floppy ears).
  Kitten: small gray tabby. Bunny: white with pink ears. Draw cute top-down
  sleeping poses in SVG; the cushion is a soft fabric (linen or velvet) with
  piping around the edge.
- Keep clues readable at phone size: depth via shading AND number dots or
  rings, never color alone.
