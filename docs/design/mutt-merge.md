# Mutt Merge

Two matching notes merge into the note twice as long. Color, number and notation all show that doubling. The note stays the largest thing on the tile, because reading it is the skill students take to the music stand ([P10](../pedagogy.md#p10--design-for-musical-transfer)).

| Note | Value | Tile | Ink |
| --- | --- | --- | --- |
| 32nd | 1/32 | `#f7ecb5` cream | dark |
| 16th | 1/16 | `#dfc087` sand | dark |
| Eighth | 1/8 | `#d68c5c` clay | dark |
| Quarter | 1/4 | `#52a3a3` teal | dark |
| Half | 1/2 | `#536f9e` slate blue | white |
| Whole | 1 | `#634661` plum | white |
| Double whole | 2 | `#1a2718` night, gold rim | gold |

## Tiles

- **Longer is deeper.** Every step is darker than the one before, so the order also reads in grayscale. The closest two colors are 12 apart (OKLab distance × 100), and at least 9.6 apart with protan, deutan or tritan vision simulated. Color is never the only cue.
- **Muted, not dull.** The maintainer asked for quieter colors than the first, vivid set. The original tiles looked washed out because paper covered them, not because the colors were soft.
- **One color per note in all four themes.** Only the tile edge follows the theme.
- **No paper on tiles.** Do not mark tile symbols `data-music`: [music.css](../../src/shared/theme/music.css) puts paper behind marked notation. The ledger's notation does sit on paper.
- **Values are fractions of a whole note.** They match the American note names and hold in every meter. Beat counts were rejected because a quarter is one beat only when the quarter gets the beat. `noteValue` in the [engine](../../src/apps/tunotes/engine/double-whole.ts) uses the same exact fractions as the [rhythm model](../rhythm/music-model.md).

## The ledger

After each move, the ledger shows what merged: two tied notes and the note they equal, the sum, and a sentence. Equal merges share one true sentence, such as “Four 16ths made two eighths.” Different merges are listed longest first. The next move replaces it. It never pauses the game, so a fast player can ignore it.

## Burying notes in a rest

The 3×3 board has four holes: whole, half, quarter and eighth. Each takes any notes on the board that add up to that rest, once per game. Notes need not touch. Their squares become free, nothing spawns and the move count stays the same. Buried notes go silent, which is what a rest is.

- **The holes are drawn to scale.** The half is half as long as the whole, and so on. A note takes its true share of the hole, so “too short” and “too long” can be seen before they are read.
- **Drag or tap.** Carry a note off the board into a hole, or tap a hole and then tap notes. A quick flick off the edge is still a swipe. The hole fills itself when the notes add up exactly.
- **A wrong total costs nothing.** The bar and one line of text say whether it is short or long. Students take notes back one at a time or all at once.
- **It reuses the Uno234 dig.** Soil, holes and mounds already mean “something is buried here” in that activity. Uno digs on the grass in the official edition and digs harder when a rest is filled. The next move never waits for the dog. The community edition has the same holes without a character.
- **A jam points to the holes.** The heading says “Stuck? Fill a rest” and the open holes glint. The game is lost only when no remaining rest can be filled.
- **The 4×4 board has no rests.** In a simulation of 5,000 games per setup, a fixed swiping pattern won 87% of 4×4 games without reading a note. Adding rests raised that to 100%. On the 3×3 board the same pattern won about 3% with no rests, 19% when it tapped notes blindly into the holes and 34% when it added carefully.

## Layout

On wide screens the arrows and How to play sit under the board they control. The holes and the ledger stack to the right. On phones the ledger is one line above the board and the holes are one row below it. Opening a hole widens it across the row. The board never moves or changes size during play.

## Open questions

- Do the numbers help students read notes, or let them match numbers instead? This needs a classroom test. A teacher setting to hide them is undecided.
- Do students find the holes without being told?

## Checks

The [browser check](../../scripts/double-whole-browser-check.mjs) covers contrast, order, matching colors across themes, layout, dragging, tapping and keyboard use of the holes, the ledger and a still board. The [unit tests](../../tests/double-whole.test.ts) cover the values, ledger sentences, adding rules and jammed boards.
