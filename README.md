# iOS games: cozy puzzle prototypes

Quick, playable web prototypes of four cozy puzzle ideas, made to find out
which ones are fun before building App Store versions.

Play them all: https://chasekayrouz.github.io/iOS-games/

| Game | Folder | The idea |
|---|---|---|
| A Little More Fluff | [`LittleMoreFluff/`](LittleMoreFluff/) | Push stuffing through a plush's seams. Firm parts hold their pose; soft parts flop. |
| Who Slept Here? | [`WhoSleptHere/`](WhoSleptHere/) | Rebuild a cuddle pile from the dents and fur left in a cushion. |
| Last Pull Press | [`LastPullPress/`](LastPullPress/) | Reduction printing: carve one block between transparent inks. |
| GemSculpt | [`GemSculpt/`](GemSculpt/) | Rotate a 3D sculpture and match loose gems to reveal a hidden figure. |

Open a game's `index.html` to play offline. Run `npm ci --prefix GemSculpt`
once from the repository root to install the browser-test dependencies for
all four games. Each game's README has its test commands.

The original puzzle briefs follow the [shared spec](SPEC.md).
GemSculpt's [development notes](GemSculpt/README.md) cover its editable
source and how to rebuild its standalone page.
