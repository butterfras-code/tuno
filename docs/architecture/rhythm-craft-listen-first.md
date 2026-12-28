# Rhythm Craft Listen First

An optional setting, off by default. The blueprint starts rolled up, the student builds from the sound, and each layer opens when they ask. What they worked out before a layer opened earns extra. Every Submit pays for what is newly right, shows it in gold and says what to try next, finished or not.

Relevant principles in the [Pedagogical Design Canon](../pedagogy.md): P01, P03, P04, P05, P06, P10, P11, P12, P13 and P15. Relevant behaviors: B02, B07 and B08. Related: [Perform](rhythm-craft-perform.md), where a rhythm known by ear also pays, and [#148](https://github.com/butterfras-code/tuno/issues/148), which asks for a blueprint that fades.

## Layers

| Stage | Melodic puzzle | Rhythm-only puzzle | Button |
| --- | --- | --- | --- |
| `sound` | Audio, meter, beats, clef, key and the dashed first pitch | Audio, meter and beats | Reveal rhythm, or Reveal blueprint |
| `rhythm` | Adds onsets, lengths, rests, volume and accents. The full melody still plays. | Not used | Reveal melody |
| `full` | The ordinary blueprint. Pitch labels stay off. | The ordinary blueprint | None |

- A layer opens at once, on the first press, with nothing tried. There is no confirmation and no mention of a missed bonus.
- Opening a layer keeps the construction, undo history and puzzle. A double click opens one layer.
- Every puzzle starts at `sound`. Changing the setting makes a new puzzle and leaves one in progress alone.
- **Roll up** hides everything again for practice. The roll then says “Practice by ear”: a layer that has been open earns no bonus on that puzzle, rolled up or not.
- The target plays once when a puzzle starts, unless Note sounds are off or the tutorial is open. **Target, then Yours** plays both in turn. Listening is unlimited and never counted.
- Solo play only, like melodic mode. The setting lives in `tuno:rhythm-craft:listen` and is not part of `CraftConfig`, so links and classes cannot carry it.

### What stays hidden

Concealed answers are not in the page. `sound` draws an empty sheet that depends only on the meter and range. `rhythm` uses the rhythm-only blueprint with no pitch attributes. While the target plays, light crosses the roll at an even speed, so it says nothing about the notes. Pitch labels, the parts of the Blueprint Key about the drawing, the tutorial's worked example and mismatch marks also wait for their layer. Screen readers get the same information as the eye: `rhythm` names each block's position and length.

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
| Right length, wrong start | The rhythm does not count. The pitch does if it is next in line, as below. |
| Right pitches in order, displaced rhythm | Each pitch counts while every pitch before it is right too, from the first note on |
| Repeated pitches | Each needs its own written note. A note on the right pitch in the right place counts, also when the whole rhythm is sketched on one line. |
| Rest | The silence must be written as a rest and fill the same span of its measure. It has no pitch. An empty space earns nothing. |
| Tie | One rhythm and one pitch for the whole sound. Every written member and the tie itself pay, as they do in ordinary play. |
| Dot | Pays with its note. A missing dot is a wrong length. |
| Another way to write the same sound | Counts. The student hears a length, not its notation. |
| Enharmonic pitch | Counts, as in [melodic mode](rhythm-craft-melody.md#decided-with-justin-december-27-2026) |
| Dynamic or accent | Counts on the right note, and earns the bonus only at `sound`. The rhythm blueprint shows it. |
| Unfinished measure | Whatever is right in it counts |

The game recognizes the musical relationship a student has shown. It does not ask whether they meant it or guessed it (P15). An earlier version wanted an opening run of three notes and paid nothing for a sketch on one line. Both rules are gone: they mostly missed beginners with few pitches.

### Dynamics by ear

At one volume, a low note sounds softer than a high one. Estimated from A-weighting, the bottom of an octave is about 5 dB softer than the top for a trumpet and 9 dB for a tuba. On small speakers it can reach 10 dB. A step between neighboring dynamics was only about 4 dB, so a student could listen well and still be marked wrong.

- **Every step now doubles the level (6 dB).** *mf* is unchanged. This applies to all Rhythm Craft playback.
- **A Listen First puzzle never has neighboring dynamics.** The pairs are *p* and *mf*, *mp* and *f*, or *p* and *f*, at least 12 dB apart. Four levels leave no room for three, so a third mark returns to the first.
- The palette shows both marks, so the question is which part is louder, not how loud *mp* is. Ordinary puzzles still use every pair, because the blueprint shows them.

Playback does not try to correct loudness by pitch. The speaker, headphones and volume setting are unknown. Bringing out low notes is a playing skill to teach on an instrument.

### Every Submit is checked and paid

Submit compares the whole construction with the target, pays whatever is new and explains it. The build can be incomplete or wrong. Opening a layer for the first time and moving to another puzzle do the same check, so nothing is lost by asking for help.

Three things are kept apart:

| | Meaning | Changes when |
| --- | --- | --- |
| Secured | Everything this puzzle has paid for | Something new is found. Nothing removes it. |
| Checked | Exactly what a check found right: this pitch here, this length here | A check adds to it |
| New | Checked now and not secured before | Every check |

- Each part has a key and pays once. Resubmitting, undo, redo, reset, replacement and rolling up cannot pay it again or take it back.
- Several Submits add up to the same total as one.
- Nothing is compared while a student drags, listens or edits. There is no limit, delay or cost for a Submit. Trying a pitch and submitting again is a way to learn it.
- A finished match opens the whole blueprint as the proof.

One puzzle, four notes and a rest, across several Submits:

| Student does | New | Paid | Total |
| --- | --- | ---: | ---: |
| Places three notes, the third on a wrong pitch. Submit. | 3 rhythms and 1 pitch by ear, 2 finished notes | +4 extra, +2 ordinary | 6 |
| Submit again, unchanged | Nothing | 0 | 6 |
| Corrects the third pitch. Submit. | 1 pitch by ear, 1 finished note | +1 extra, +1 ordinary | 8 |
| Changes it, submits, undoes, submits | Nothing | 0 | 8 |
| Reveals the rhythm | Nothing | 0 | 8 |
| Places the fourth note. Submit. | 1 pitch by ear, 1 finished note. Its rhythm was shown. | +1 extra, +1 ordinary | 10 |
| Rolls the blueprint up, places the rest. Submit. | 1 finished rest. Its place was shown. | +1 ordinary | 11 |

Finding all of it by ear pays 13, in one Submit or in ten.

### Effect on the workshop

Simulated number of puzzles to finish the house, and all four builds, when every puzzle is completed:

| Level | Ordinary | Rhythm-only, all by ear | Melodic, all by ear |
| --- | --- | --- | --- |
| Uno1 | 11.8 / 44.1 | 6.3 / 22.6 | 5.7 / 19.8 |
| Uno3 | 9.6 / 37.3 | 5.5 / 18.6 | 5.0 / 18.6 |
| Uno5 | 7.1 / 25.6 | 4.0 / 13.1 | 3.4 / 10.4 |
| UIL IV | 8.9 / 33.7 | 5.0 / 17.0 | 4.9 / 17.0 |

Perfect work by ear about halves the number of puzzles, and each takes more listening. A mix of layers lands between. Upgrade costs did not change. If playtests show builds finishing too soon, change this bonus before the costs, because ordinary students pay those too.

## What the student sees

**First, a short celebration.** A gold line runs under each new rhythm, rays open around a new pitch and a gem rises by an expression mark. Uno names what is new: “You found 3 rhythms and 1 pitch by ear!”, then “1 more pitch by ear!” When nothing is new he names what is right. It lasts under three seconds, blocks nothing, and holds still under reduced motion.

**Then gold that stays.** It has its own strip under the melodic staff, clear of ledger lines, ties and marks.

| Mark | Meaning |
| --- | --- |
| Bar | The note or rest starts and ends in the right place. One bar crosses a tie or a joined silence. |
| Gold notehead and diamond | The pitch is right |
| Open diamond | The first pitch, which was given |
| Frame | The dynamic or articulation is right |
| Nothing | Not right yet, or not checked yet |

- Each mark has its own shape, so color is never needed. Each piece's spoken name says the same: “rhythm is right, pitch is right”.
- Change a pitch and its diamond clears while the bar stays. Undo brings the diamond back, because that fact was checked. A new right answer waits for Submit.
- While a note is held, gold can only go away. A drag cannot be used to feel for the answer.
- There are no marks for wrong notes until the full blueprint is open. Then the ordinary mismatch marks return.

**And one row of words under the staff.** It answers three questions: **You got right**, **You earned** and **Try next**. It stays through edits, selection and playback until the next check. New earnings show as “+6” with their materials. With nothing new it reads “Earned so far”, never “+0”. **Try next** names one measure and one thing to listen for, never a note. **Target, then Yours** sits beside it. Before the first Submit the row explains the gold. The Blueprint Key has the longer explanation.

On the shortest phones, the level and tool buttons move below the palette so the staff, the row, Submit and the pieces fit together.

## The palette is a clue

The palette holds exactly the pieces of the answer. Before a layer opens, it tells a student how many notes there are, which values, and whether there are ties or accents. In 300 generated puzzles per level, no puzzle had only one possible order. The median ran from 36 orders at Uno1 to 2,112 at Uno5 and 11,880 at UIL IV, and at most 3% had four or fewer.

**Decided: keep it.** It narrows the search without placing anything, it makes Uno1 approachable, and it lets a student notice “I still have a tie left.” The cost is that some students will solve by elimination near the end of a puzzle. A later option for strong ears could add a few extra pieces. Test that against real play first.

## Files

| File in `src/apps/rhythm-craft/` | Job |
| --- | --- |
| `listen.ts` | Layers, what is right, what is new, bonuses and next steps. No DOM. |
| `listen-view.ts`, `listen.css` | The empty sheet, the roll, the gold marks and the row of words |
| `listen-settings.ts` | The saved setting |

## Decided with Justin, December 27, 2026

- Rhythm first and pitch second is ordinary dictation. It pays the same as finding both at once.
- The roll says “Earn extra by ear”. The exact number appears after a Submit, as what was earned.
- The first pitch is a reference and earns nothing.
- For fading (#148), the base reward stays equal and listening on one's own earns the bonus.
- A student can roll the blueprint back up. That restores no bonus.
- The palette keeps the exact pieces.
- Dynamics stay by ear, with a wider range and no neighboring levels in a puzzle.
- Every Submit recognizes partial mastery. The principle is in the canon as P15 and applies to the whole suite.

## Open questions

1. Do students play the target once more before they reveal? That is the test of the whole idea.
2. After a Submit, can a sixth grader say what was right, what it earned and what to try, without help?
3. Do students read the gold as “right”, or do they need the key?
4. Is *p* still easy to hear on a Chromebook in a real classroom?
5. A placed note sounds wherever a drag pauses. Do students predict first, or slide until it matches? Sounding only on release would ask for a guess.

## Checks

```sh
node --test tests/rhythm-craft-listen.test.ts
npm run test:browser -- --check rhythm-craft-listen-browser-check.mjs
```

Physical touchscreens, screen readers and students remain untested.
