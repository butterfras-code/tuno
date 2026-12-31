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
| Longa | 4 | `#2c0a44` violet, coral rim | coral |
| Maxima | 8 | `#05040f` black, two ice rims | ice |

The longa and maxima appear only in [Beats](#beats).

## Tiles

- **Longer is deeper.** Every step is darker than the one before, so the order also reads in grayscale. The closest two colors are 12 apart (OKLab distance × 100), and at least 9.6 apart with protan or deutan vision simulated. With tritan vision simulated, the double whole and longa are only 5.5 apart, because three colors this dark cannot be spread much further. Their rims differ too. Color is never the only cue.
- **Muted, not dull.** The maintainer asked for quieter colors than the first, vivid set. The original tiles looked washed out because paper covered them, not because the colors were soft.
- **One color per note in all four themes.** Only the tile edge follows the theme.
- **No paper on tiles.** Do not mark tile symbols `data-music`: [music.css](../../src/shared/theme/music.css) puts paper behind marked notation. The ledger's notation does sit on paper.
- **Values are fractions of a whole note.** They match the American note names and hold in every meter. Tiles do not show beats, because a quarter is one beat only when the quarter gets the beat. The [beats goal](#beats) counts beats and says so on screen. `noteValue` in the [engine](../../src/apps/tunotes/engine/double-whole.ts) uses the same exact fractions as the [rhythm model](../rhythm/music-model.md).

## The tie on the board

When two notes are about to merge, a tie pops up across both blocks for about a tenth of a second. Then the blocks slide together and become the longer note, all within a fifth of a second. When presses come less than 350 ms apart there is no pause at all: the tie rides along with the sliding blocks. The tie works like a small toast: it points at the notes that are merging, where students are already looking. The move is finished before any of this is drawn, so the next move cuts it short and never waits. A move without a merge slides at once. With reduced motion, the tie shows over the still blocks and then the board changes without sliding. Ties sit under notes with stems, over whole notes and longer ones, and beside notes in the same column.

## Quick play and mashing

Students play fast, and some press everything at once. Every way to move goes through one gate, `steer` in the [view](../../src/apps/tunotes/ui/double-whole-view.ts).

- **Moves are at least 70 ms apart**, about 14 a second. A press that comes sooner waits its turn, and only the newest one waits. Quick play loses nothing, and mashing cannot pile up. A held arrow key moves about 7 times a second.
- **Arrows act on the press, not the release**, so two thumbs can alternate.
- **The board holds still while a note is in the hand.** Otherwise the note dropped might not be the one picked up.
- **Play again ignores taps for 0.7 seconds.** It appears where the arrows were, and a tap meant for an arrow would wipe out the result. It fades in meanwhile.
- **Holding Enter presses once.**

## The ledger

After each move, the ledger shows what merged: two tied notes and the note they equal, the sum, and a sentence. Equal merges share one true sentence, such as “Four 16ths made two eighths.” Different merges are listed longest first. The next move replaces it. It never pauses the game, so a fast player can ignore it.

## Burying notes in a rest

Both boards have four holes: whole, half, quarter and eighth. Each takes any two or more notes on the board that add up to that rest, once per game. Notes need not touch. Their squares become free, nothing spawns and the move count stays the same. Buried notes go silent, which is what a rest is.

- **The holes are drawn to scale.** The half is half as long as the whole, and so on. A note takes its true share of the hole, so “too short” and “too long” can be seen before they are read.
- **Drag or tap.** Carry a note off the board into a hole, or tap a hole and then tap notes. A quick flick off the edge is still a swipe. The hole fills itself when the notes add up exactly.
- **One note is not enough.** A single eighth in the eighth rest is matching, not adding. The game says “1/8 is a match! Now take it back and make it from shorter notes.”
- **A wrong total costs nothing.** The bar and one line of text say whether it is short or long. Students take notes back one at a time or all at once.
- **It reuses the Uno234 dig.** Soil, holes and mounds already mean “something is buried here” in that activity. Uno digs on the grass in the official edition and digs harder when a rest is filled. The next move never waits for the dog. The community edition has the same holes without a character.
- **A jam points to the holes.** The heading says “Stuck? Fill a rest” and the open holes glint. This appears only when two or more notes can fill a remaining rest. Otherwise the game is over.
- **Both board sizes have rests.** The maintainer chose this for 4×4 knowing the simulation below. The beats goal is the other half of that decision: there, rests cost something.

| Double whole goal: games won by one swiping pattern, no reading | 3×3 | 4×4 |
| --- | --- | --- |
| Without rests | 2% | 87% |
| Tapping notes at random until a rest fills | 29%, about 41 taps a rest | 99.8% |
| Adding carefully | 34%, about 6 taps a rest | 100% |

These are 5,000 simulated games per 3×3 row and 2,000 per 4×4 row, with the two-note rule.

## Beats

The second goal, on both boards. There is only so much room for treats, and each beat on the board is one treat. The game goes on past a double whole and ends when the board is stuck and no rest can help. On screen it is only “Beats”.

- **The score is what is on the board now.** Merging never changes it, new notes raise it and burying notes in a rest lowers it. Buried notes are not banked or paid back. That makes a rest a choice between room and total.
- **Best total.** The total can fall, so the game also shows the best total reached and gives that as the result.
- **Beats, in 4/4.** The total is counted in 4/4: a quarter note is 1 beat and a whole note is 4. Tiles keep their fractions of a whole note. The heading over the board reads `1/4 = 1 beat`, with 1/4 in the quarter's color, to connect the two. How to play names 4/4 and lists the beats under each note.
- **The total as music.** A small line turns the beats into measures of 4/4 and playing time at 80 beats per minute, as in “5 measures of 4/4 and 3⅝ beats” and “About 18 seconds of music at 80 BPM”. Times are to the nearest second, or the nearest 5 seconds from a minute on. Wide screens show it under the holes during play. Phones show only the pile and its beats during play, and the line takes the place of the holes when the game ends. At the end it describes the best total.
- **Notes go on growing.** They reach the [longa and the maxima](#longa-and-maxima).
- **Each rest still works once per game.**
- **The stash is not a hole to fill.** It is an open pit that breaks the grass, with a round bottom, treats and the score. It holds no rest, never lights up and takes no notes. One treat is one beat, and part of a beat is part of a treat. On phones it is one small pile that shows how full the stash is. Its size is fixed, so the board never moves.
- **Choosing it.** A pill beside the board sizes shows both goals: the double whole's own symbol, and “Beats”. The maintainer asked for as few words as possible. The line in the ledger explains the goal when a game starts. Links and classes store `goal: 'beats'` only for this goal, so everything made before it still opens the double whole game. Classes use the format name [`merge-beats-1`](../architecture/class-formats.md).

How much rests and good play matter, as the median best in beats and the median number of moves. These games stopped at the double whole. [Longa and maxima](#longa-and-maxima) has the totals now.

| Player | 3×3, no rests | 3×3, rests | 4×4, no rests | 4×4, rests |
| --- | --- | --- | --- | --- |
| One swiping pattern, blind burying | 5¾, 40 moves | 9½, 116 moves | 27½, 198 moves | 41¾, 353 moves |
| One swiping pattern, careful burying | | 10¼, 127 moves | | 46, 387 moves |
| Careful play and burying | 16½, 118 moves | 24, 223 moves | 48⅜, 350 moves | 60¼, 491 moves |

Rows are 3,000 games, except careful play with rests on 3×3 (2,678) and careful play on 4×4 (485 and 407). Blind burying taps notes at random. Careful play looks one move ahead.

**The score counts surviving moves.** Every move adds about ⅛ beat whatever the player does, so within one way of playing the best total follows the number of moves almost exactly (correlation 0.86 to 0.998). Good decisions pay by making the game last. That matters most on 3×3, where careful play scores about two and a half times the swiping pattern. On 4×4 it scores about 1.4 times. Every simulated player did better with rests than without, so using all four is right, and the real choices are when and which notes. A 4×4 game is long: careful play took about 490 moves here, and takes about 1,060 now.

### Longa and maxima

The maintainer chose to let this goal, and only this goal, go on past the double whole. Two double wholes make a longa (4 wholes, 16 beats) and two longas make a maxima (8 wholes, 32 beats). The maxima is the longest note there has been, and two of them stay put. The double whole goal still ends at the double whole.

- **Shapes.** Both use the hollow style of the 1400s and later: a square notehead with a stem down from its right side for the longa, and the same notehead stretched wide for the maxima. The double whole keeps its oval with bars. The maintainer did not want the square form.
- **A short message, once per game for each.** “Wow, you made it to longa! This archaic notation is worth 16 beats.” It lies over the board sizes, Goal and New Game for seven seconds. It covers no notes, holes or arrows, moves nothing and never pauses play. Screen readers announce it. A tap puts it away, and so does reaching one of those buttons by keyboard. The ledger still shows the merge.
- **The pile makes room.** One treat stays one beat. When a game's best total outgrows the pile, the treats get smaller.

How often each appears in simulated games with rests:

| Player | Longa | Maxima | Median best, in beats | Highest | Median moves |
| --- | --- | --- | --- | --- | --- |
| 3×3, one pattern, blind burying | 0.2% | never | 9½ | 23½ | 116 |
| 3×3, careful | 91%, near move 155 | 10%, near move 292 | 30⅝ | 61½ | 274 |
| 4×4, one pattern, blind burying | 95%, near move 180 | 58%, near move 336 | 55⅛ | 121¼ | 450 |
| 4×4, careful | 100%, near move 136 | 100%, near move 263 | 138¾ | 188¾ | 1,060 |

Rows are 3,000, 3,000, 6,000 and 2,879 games. So these notes are rare on 3×3 unless the play is careful, but common on 4×4 even for someone swiping in a pattern. Stopping at the double whole gave careful 4×4 games a median of 61 beats in 497 moves, so the longer notes about double both. No game reached 200 beats.

## Layout

On wide screens the arrows and How to play sit under the board they control. The holes and the ledger stack to the right. On phones the ledger is one line above the board and the holes are one row below it. Opening a hole widens it across the row. The board never moves or changes size during play.

## Open questions

- Do the numbers help students read notes, or let them match numbers instead? Watch for this in class. The maintainer decided against a teacher setting to hide them for now.
- Do students find the holes without being told?
- Are 4×4 Beats games too long for class? Careful play takes about 1,000 moves.

## Checks

The [browser check](../../scripts/double-whole-browser-check.mjs) covers contrast, order, matching colors across themes, layout, dragging, tapping and keyboard use of the holes on both boards, the ledger, the tie, moving again before it ends, both goals, the stash, the total as music, the longa and maxima with their messages in a planned game, and a still board. It also plays at eleven presses a second and mashes keys, buttons and drags at the same time. The [unit tests](../../tests/double-whole.test.ts) cover the values, ledger sentences, the two-note rule, jammed boards (compared with trying every group of notes), beats, measures and playing time, and older links.
