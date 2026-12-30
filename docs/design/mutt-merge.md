# Mutt Merge tiles

Two matching notes merge into the note twice as long. The tiles show that relationship three ways: color, number and the sum after each merge. The note stays the largest thing on the tile, because reading it is the skill students take to the music stand ([P10](../pedagogy.md#p10--design-for-musical-transfer)).

| Note | Value | Tile | Ink |
| --- | --- | --- | --- |
| 32nd | 1/32 | `#ffdf3f` yellow | dark |
| 16th | 1/16 | `#ffa132` orange | dark |
| Eighth | 1/8 | `#fb6a50` coral | dark |
| Quarter | 1/4 | `#cb2d83` magenta | white |
| Half | 1/2 | `#7d45d6` violet | white |
| Whole | 1 | `#0f3f94` blue | white |
| Double whole | 2 | `#17122f` night, gold rim | gold |

## Decisions

- **Longer is deeper.** Each doubling moves one step from yellow toward night, so the order also reads in grayscale. The closest two colors are 13 apart (OKLab distance × 100), and at least 9.5 apart with protan, deutan or tritan vision simulated. The earlier half and whole tiles were under 4 apart in Sunny Yard. Color is never the only cue.
- **One color per note in all four themes.** A quarter is magenta everywhere, so students can learn it. Only the tile edge follows the theme.
- **The whole tile is colored.** These notes take their tile's ink. Do not mark them `data-music`: [music.css](../../src/shared/theme/music.css) puts paper behind marked notation, which used to hide most of the color. Staff notation still belongs on paper.
- **Values are fractions of a whole note.** They match the American note names and hold in every meter. Beat counts were rejected because a quarter is one beat only when the quarter gets the beat. `noteValue` in the [engine](../../src/apps/tunotes/engine/double-whole.ts) uses the same exact fractions as the [rhythm model](../rhythm/music-model.md).
- **A merge shows its sum.** After the first merge, `1/8 + 1/8 = 1/4` and “Two eighths make a quarter.” replace the goal in the same space, so the board does not move. When several pairs merge at once, the longest is shown. A new game brings the goal back. Screen readers announce the sum.
- **Rests wear the color of the note they clear.**

## Also considered

- **Three families** (warm for flags, teal for stems, violet for open notes) teaches how notes are drawn, but hides that every step is the same doubling.
- **Theme colors without the paper** is the smallest fix, but half and whole stay nearly identical and every theme teaches different colors.

## Checks

The [browser check](../../scripts/double-whole-browser-check.mjs) covers contrast, order, matching colors across themes, missing paper, the sums and a still board. The [unit tests](../../tests/double-whole.test.ts) prove each value is the sum of the pair that makes it. Whether the numbers help students read notes, or let them match numbers instead, needs a classroom test.
