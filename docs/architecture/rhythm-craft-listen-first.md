# Rhythm Craft Listen First

An optional setting, off by default. The blueprint starts rolled up, the student builds from the sound, and each layer opens when they ask. What they worked out before a layer opened earns extra. This is a first pass for hands-on review. The [Pedagogical Design Canon](../pedagogy.md) has not been changed for it.

Relevant principles: P01, P03, P04, P05, P06, P10, P11, P12 and P13. Relevant behaviors: B02, B07 and B08. Related: [#148](https://github.com/butterfras-code/tuno/issues/148), which asks for a blueprint that fades.

## Layers

| Stage | Melodic puzzle | Rhythm-only puzzle | Button |
| --- | --- | --- | --- |
| `sound` | Audio, meter, beats, clef, key and the dashed first pitch | Audio, meter and beats | Reveal rhythm, or Reveal blueprint |
| `rhythm` | Adds onsets, lengths, rests, volume and accents. The full melody still plays. | Not used | Reveal melody |
| `full` | The ordinary blueprint. Pitch labels stay off. | The ordinary blueprint | None |

- A layer opens at once, on the first press, with nothing tried. There is no confirmation and no mention of a missed bonus.
- Opening a layer keeps the construction, undo history and puzzle. A double click opens one layer.
- Every puzzle starts at `sound`. Changing the setting makes a new puzzle and leaves one in progress alone. There is no way to roll the blueprint back up in this version.
- The target plays once when a puzzle starts, unless Note sounds are off or the tutorial is open. **Target, then Yours** plays both in turn. Listening is unlimited and never counted.
- Solo play only, like melodic mode. The setting lives in `tuno:rhythm-craft:listen` and is not part of `CraftConfig`, so links and classes cannot carry it.

### What stays hidden

Concealed answers are not in the page. `sound` draws an empty sheet that depends only on the meter and range. `rhythm` uses the rhythm-only blueprint with no pitch attributes. While the target plays, light crosses the roll at an even speed, so it says nothing about the notes. Pitch labels, the Blueprint Key, the tutorial's worked example and mismatch marks also wait for their layer. Screen readers get the same information as the eye: `rhythm` names each block's position and length.

## Rewards

**The ordinary reward stays the same. Each part found by ear adds one of the same material.** A melodic note has two parts, rhythm and pitch. Everything else has one.

| Found | Melodic note | Rhythm-only note | Rest, dot, tie or expression mark |
| --- | --- | --- | --- |
| Everything by ear | 3 | 2 | 2 |
| Rhythm by ear, then pitch from the `rhythm` layer | 3 | – | 2 |
| Pitch only, after the rhythm opened | 2 | – | 1 |
| From the full blueprint | 1 | 1 | 1 |

Eight-note examples, all quarter notes:

- Three notes by ear, three more pitches with the rhythm open, two from the blueprint: 9 + 6 + 2 = **17**.
- All by ear: **23**. The staff marks the first pitch, so that one is given and earns no pitch bonus.
- All eight rhythms on one line, then all pitches with the rhythm open: **23**. Taking dictation in two passes is a sound method and pays the same.
- Straight to the full blueprint: **8**, as in ordinary play.

Rhythm-only pays 2×, not 3×. There is one hidden layer, so “each hidden layer adds one” holds in both modes. A 3× rhythm would make rhythm-only the faster way to earn, although it asks for less listening.

### What counts as found

The ear is judged by what sounds, and completion still uses the existing exact check of what is written.

| Case | Result |
| --- | --- |
| Right start, wrong length | Pitch counts, rhythm does not |
| Right length, wrong start | Neither counts, unless the opening run below applies |
| Right pitches in order, displaced rhythm | An opening run of three or more counts when it moves. Two are too few to be sure. |
| Repeated pitches | Each needs its own note in place. A rhythm sketched on one line earns no pitch, unless that is how the melody goes. |
| Rest | The silence must be written as a rest and fill the same span of its measure. It has no pitch. An empty space earns nothing. |
| Tie | One rhythm and one pitch for the whole sound. Every written member and the tie itself pay, as they do in ordinary play. |
| Dot | Pays with its note. A missing dot is a wrong length. |
| Another way to write the same sound | Counts. The student hears a length, not its notation. |
| Enharmonic pitch | Counts, as in [melodic mode](rhythm-craft-melody.md#decided-with-justin-december-27-2026) |
| Dynamic or accent | Counts only at `sound`, on the right note. The rhythm blueprint shows it. |
| Unfinished measure | Whatever is right in it counts |

### When it is paid

Work is compared with the target only at a stopping place: opening a layer, finishing the puzzle, or moving to another puzzle. Materials are deposited at that moment, so leaving afterward loses nothing. The student never has to press Submit before revealing.

- Each part has a key and is secured once. Undo, reset, edits, labels, replay and a second Submit cannot pay it again or take it back.
- An unsuccessful Submit before the full blueprint pays nothing and secures nothing. Otherwise a student could collect a puzzle from many partial guesses.
- That Submit names a measure and a kind of difference, never a note, a count or a pitch. An unfinished build is not judged at all, so submitting one piece at a time finds nothing out.
- A finished match opens the whole blueprint as the proof.

### Effect on the workshop

Simulated number of puzzles to finish the house, and all four builds, when every puzzle is completed:

| Level | Ordinary | Rhythm-only, all by ear | Melodic, all by ear |
| --- | --- | --- | --- |
| Uno1 | 11.8 / 44.1 | 6.3 / 22.6 | 5.7 / 19.8 |
| Uno3 | 9.6 / 37.3 | 5.5 / 18.6 | 5.0 / 18.6 |
| Uno5 | 7.1 / 25.6 | 4.0 / 13.1 | 3.4 / 10.4 |
| UIL IV | 8.9 / 33.7 | 5.0 / 17.0 | 4.9 / 17.0 |

Perfect work by ear about halves the number of puzzles, and each takes more listening. A mix of layers lands between. Upgrade costs did not change. If playtests show builds finishing too soon, change this bonus before the costs, because ordinary students pay those too.

## Celebration

A gold line runs under a rhythm that was found, rays open around a pitch and a gem rises by an expression mark. A note with only its rhythm right gets only the line. Uno names the totals: “You found 3 rhythms and 2 pitches by ear!” When nothing was found, the sheet unrolls and Uno says what is now visible. It lasts under three seconds, blocks nothing, and holds still under reduced motion.

## The palette is a clue

The palette holds exactly the pieces of the answer. Before a layer opens, it tells a student how many notes there are, which values, and whether there are ties or accents. In 300 generated puzzles per level, no puzzle had only one possible order. The median ran from 36 orders at Uno1 to 2,112 at Uno5 and 11,880 at UIL IV, and at most 3% had four or fewer.

**Recommendation: keep it.** It narrows the search without placing anything, it makes Uno1 approachable, and it lets a student notice “I still have a tie left.” The cost is that some students will solve by elimination near the end of a puzzle. A later option for strong ears could add a few extra pieces. Test that against real play first.

## Files

| File in `src/apps/rhythm-craft/` | Job |
| --- | --- |
| `listen.ts` | Layers, what counts as found, bonuses and feedback. No DOM. |
| `listen-view.ts`, `listen.css` | The empty sheet, the roll and the gold marks |
| `listen-settings.ts` | The saved setting |

## Open questions

1. Do students play the target once more before they reveal? That is the test of the whole idea.
2. Is ×3 on the roll an invitation, or does it read as a price?
3. Should the first pitch earn a bonus for students who would find it unaided?
4. Issue #148 asks for the same scoring at every level of fading. Here, listening earns more. Which should win if both are built?
5. Would a student who opened a layer by accident want to roll it back up? It would not restore the bonus.
6. If this stays, B07 may need a companion entry in the canon: “Opening help keeps everything found before it.”

## Checks

```sh
node --test tests/rhythm-craft-listen.test.ts
npm run test:browser -- --check rhythm-craft-listen-browser-check.mjs
```

Physical touchscreens, screen readers and students remain untested.
