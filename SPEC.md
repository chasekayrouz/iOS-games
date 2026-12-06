# Cozy puzzle prototypes: shared spec

Four quick playable prototypes of new cozy puzzle ideas for iPhone. A
playtester will try all four on her phone and pick favorites, so the goal is to
find out whether each core idea is fun. Polish the core loop and the
instructions, not menus or meta features. App Store builds come later; for
now each game is a web prototype hosted on GitHub Pages.

| Game | Folder | Live URL |
|---|---|---|
| A Little More Fluff | `LittleMoreFluff/` | https://chasekayrouz.github.io/iOS-games/LittleMoreFluff/ |
| Lend Me a Moment | `LendMeAMoment/` | https://chasekayrouz.github.io/iOS-games/LendMeAMoment/ |
| Who Slept Here? | `WhoSleptHere/` | https://chasekayrouz.github.io/iOS-games/WhoSleptHere/ |
| Last Pull Press | `LastPullPress/` | https://chasekayrouz.github.io/iOS-games/LastPullPress/ |

Each folder has a `DESIGN.md` for that game. The root `index.html` is a
landing page linking all four.

## Working in this shared repo (important)

Four agents work in this same checkout at the same time, one per game folder.

- Only create or edit files inside **your own game folder**. Don't edit the
  root files (`index.html`, `README.md`, `SPEC.md`, `.gitignore`) or other
  games' folders. If you need a root change, say so in your final message.
- Commit only your folder: `git add <Folder> && git commit -m "..." -- <Folder>`.
- Never run `git add -A`, `git add .`, `git commit -a`, `git stash`,
  `git reset`, `git checkout -- <path>`, `git restore`, `git clean`,
  `git rebase`, or `--amend`. They would touch other agents' work.
- If git reports `index.lock` exists, wait a few seconds and retry.
- To publish, `git push origin main`. Everyone shares this checkout, so a
  fetch or pull is never needed; if a push is rejected, stop and report it.

## Format

- One self-contained `<Folder>/index.html` (inline CSS and JS). No build
  step, no external requests at runtime (no CDNs, no web fonts, no image
  files; draw art with SVG or Canvas). It must work from `file://` and from
  GitHub Pages.
- Mobile-first portrait. Primary viewport 390x844 (iPhone). Must also fit
  375x667 and 320x568 without anything cut off, and look fine on desktop
  (center a phone-width column).
- Pointer events (touch and mouse). `touch-action: none` on the play area; no
  page scroll, rubber-banding, double-tap zoom, or text selection while
  playing. Respect `env(safe-area-inset-*)`. Tap targets at least 44px.
- System rounded font stack: `ui-rounded, "SF Pro Rounded", system-ui,
  -apple-system, "Segoe UI", sans-serif`.
- Look: cute, soft, warm pastel, cozy. Chunky readable shapes at phone size.
  Gentle easing on every animation. Optional soft synthesized WebAudio sounds
  (started on first user gesture) with a mute toggle.
- Include a small "All games" link (on the start screen) back to `../`.

## Instructions must be very clear

1. **Start screen**: the game name, a one-sentence premise, a "How to play"
   list of exactly 3 numbered steps (each at most ~12 plain words, each with a
   small drawn icon or mini diagram), and a big Play button.
2. **Goal banner** at the top of every level, in plain words, e.g.
   "Goal: help the otter hug her pup." Show the level number and dots for
   progress.
3. **Level 1 is a guided tutorial.** A pulsing hand or arrow points at exactly
   what to touch next, and a one-line coach message (bottom sheet or bubble)
   updates after each step. The player can't get lost.
4. **Each new mechanic gets a one-time callout** the first time it appears
   (a short card with a mini diagram and "Got it").
5. A **"?" button** reopens How to play at any time.
6. **Gentle failure**: when something goes wrong, show what happened and why in
   one plain sentence, and offer Undo (or auto-undo). Never a game-over screen.
7. **Hint button**: points at the next useful action (or explains the key idea
   for the level in one sentence the first time, then points on the second).

## Every level

- Buttons: Undo, Restart, Hint, "?". Undo has unlimited history.
- Win: a satisfying payoff animation, then a "Level complete" card with
  Next and Replay. After the last level: an "All done, thank you for playing!"
  card with a level picker to replay any level.
- 4 to 5 levels, from guided tutorial to one real "aha" level. The whole game
  should take about 10 to 15 minutes.
- `?level=N` URL param jumps to level N (for testing). Save unlocked levels in
  localStorage (key prefixed with the folder name); the start screen shows a
  small level picker once any level is beaten.
- Every level must be **verified solvable**, by a brute-force solver or a
  scripted solution in the smoke test.

## Engineering

- Test hook: `window.game` exposing at least `{ level, state, loadLevel(n),
  solve() }` where `solve()` applies a known solution through the same code
  path the UI uses.
- Smoke test at `<Folder>/tools/smoke.mjs` using the system Chrome, with
  puppeteer-core borrowed from the GemSculpt checkout:
  ```js
  import { createRequire } from 'node:module';
  const require = createRequire('/Users/Chase/codex-playground/GemSculpt/package.json');
  const puppeteer = require('puppeteer-core');
  // executablePath: '/Applications/Google Chrome.app/Contents/MacOS/Google Chrome'
  ```
  It loads `index.html` via file:// (or `GAME_URL` if set), fails on any
  console error or page error, plays level 1's tutorial through real
  taps/drags at screen coordinates, solves every level (`game.solve()` is fine
  past level 1), checks the win card appears, and saves screenshots (start
  screen, each level start, each win) at 390x844 into `<Folder>/tools/out/`
  (gitignored). End with `process.exit(0)` after `browser.close()`
  (puppeteer can hang otherwise).
- `<Folder>/README.md`: one-paragraph pitch, how to play, level list, how to
  run the smoke test.

## Use Astra liberally, at xhigh

The user wants every thread to use Astra **liberally**, always at **xhigh**
reasoning, throughout the build, not just once at the end. Call
`orchestrator_capabilities` once, then use `delegate_task` with:

```json
{"providerInstanceId": "codex", "model": "gpt-6.2-astra", "options": {"reasoningEffort": "xhigh"}}
```

This applies to Claude threads and to Astra threads, which should spawn Astra
sub-agents for parallel work and independent checks. Good uses (run
independent ones in parallel):

- **Level design:** have Astra propose or critique level layouts and confirm
  each level's "aha" is real, with no shortcut that skips it.
- **Independent verification:** have Astra write its own solver or verifier
  for your levels under `<Folder>/tools/` to cross-check yours.
- **Implementation chunks:** hand Astra well-scoped pieces (character art,
  an animation, a level, the tutorial script). Only one agent edits a given
  file at a time: give a delegate its own file to produce, or pause your own
  edits to that file until it finishes.
- **Playtest reviews, at least two rounds:** one after the first playable
  build and one after fixes. Each review is a **new** `delegate_task`. Ask it
  to play every level at 390x844 and report (not fix) problems in:
  - instruction clarity for a first-time player
  - solvability and unintended shortcuts
  - touch and layout bugs at 390x844, 375x667 and 320x568
  - anything that makes the core idea feel less fun

Give each delegate:
- your folder path
- `DESIGN.md` and this spec's path
- how to run the smoke test
- the shared-checkout git rules

Delegates never commit or push; your thread owns commits. Fix the findings you
agree with, then rerun the smoke test.

Astra threads also get one independent review from Claude at the end:
`{"providerInstanceId": "claudeAgent", "model": "claude-opus-5-5"}`.

## Publishing (after the review fixes)

The repo `chasekayrouz/iOS-games` already exists and GitHub Pages serves the
`main` branch root, so pushing publishes. Commit your folder (see the git
rules above), then `git push origin main`. Wait for your live URL to show the
new build (Pages takes a minute or two; check with `curl -s` every ~20 s
rather than sleeping in long blocks) and run the smoke test against it with
`GAME_URL`. Pages caches for 10 minutes, so add `?v=<n>` when checking a
redeploy.

End your thread with: the live link, a one-paragraph summary of how the game
plays, the level list, and what the review changed.

## Privacy

Never include personal photos or personal details. Characters are cute
generic cartoon animals unless a design names one (e.g. "Olly", a fluffy
golden doodle-like dog, drawn as a generic cartoon).
