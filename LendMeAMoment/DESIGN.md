# Lend Me a Moment: design brief

**Pitch:** A tiny animal village rehearses the same few seconds every time you
turn the key. Pluck a little pause out of one resident's routine and hand it to
another. Make everyone's moments line up. Take as long as you like to think.

## Core model

- A short morning of **N beats** (6 to 8). Each resident has a **lane** of
  beat cells showing their routine: an ordered list of 1-beat **steps**.
  Steps are actions (walk to the oven, tip out a bun, ring the bell, board the
  ferry...) or **pauses** (a yawn, a stretch, a sip of tea, a sneeze), each
  drawn as a cute icon in its beat cell.
- **Move:** drag a pause out of one lane and drop it into a gap in another
  lane (or elsewhere in the same lane). The donor's later steps shift one beat
  **earlier**; the recipient's steps after the drop point shift one beat
  **later**. Animate the shift so cause and effect are obvious. Also support
  tap pause, then tap a gap.
- A lane can't run past beat N: a resident with no room refuses ("Too busy!").
  Some pauses can be **locked** (drawn with a little nightcap) in later levels.
- **Turn the key** (big button): the diorama above the lanes plays the
  rehearsal beat by beat (a playhead sweeps the lanes). Residents walk between
  a few places on a small stage (oven, path, dock, bridge). Then the goals
  check off with a little celebration, or a gentle explanation of the first
  goal that missed ("The bun landed on beat 4, but the mouse passed the oven on
  beat 2.").
- **Goals** are a checklist under the goal banner, e.g. "The mouse catches the
  bun" (same place, same beat), "The mouse makes the ferry" (at the dock by
  beat 6), "Nobody bumps on the bridge" (never two residents there on the same
  beat).
- Help the player read the timeline: when a goal's two steps line up on the
  same beat, draw a soft dotted link between them in the lanes (a preview);
  the rehearsal is the satisfying confirmation.

## Levels (verify each with a BFS solver; keep minimum solutions to 1 to 4 moves)

1. **Morning Bun** (guided tutorial). The mouse rolls a tray past the oven on
   beat 2. The baker tips out a cinnamon bun on beat 4, after a yawn. Coach:
   drag the baker's yawn into the mouse's lane before "pass the oven," then
   turn the key. Bun and tray meet on beat 3; the mouse catches it and keeps
   walking.
2. **Two Yawns.** A second pause and a second goal, so the player must pick
   which pause goes where (one choice works, the obvious one doesn't quite).
3. **The Ferry.** The mouse now carries the bun to the ferry, which leaves on
   a set beat. Changing the pickup also changes when the mouse reaches the
   dock; the player has to find time somewhere else (the ferry captain has a
   sneeze to spare).
4. **The Narrow Bridge.** A duck and a goat both cross a one-at-a-time
   bridge while meeting their own goals. Lending a pause fixes one collision
   and can cause another.
5. **The Whole Morning.** Four residents, three goals, one well-placed yawn
   makes everything click.

## Notes

- Tone: storybook village, dawn colors, chunky animals with tiny walk cycles
  (bobbing is enough). The "pause" is the hero object: make plucking it out
  feel tactile (it lifts, wobbles, the lane closes the gap).
- Unlimited undo; restarting is instant. The rehearsal can be replayed.
