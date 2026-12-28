# Rhythm Craft Perform

A student can play the puzzle at any point: before building it, halfway through, or after it is solved. It is never required and there is no setting to turn on. Phase 1 has two ways to play, Tap and Tap + Hold. Performing pays materials of its own, which wait until the building is finished.

Relevant principles in the [Pedagogical Design Canon](../pedagogy.md): P01, P03, P04, P05, P06, P10, P11, P12, P13 and P15. Relevant behaviors: B02, B07 and B08. It builds on [Listen First](rhythm-craft-listen-first.md) and [melodic mode](rhythm-craft-melody.md), and leaves their rules and rewards alone.

## How it fits together

```
Uno234 (src/apps/rhythm-walk)                Rhythm Craft (src/apps/rhythm-craft)
planPassage, Capture, Transport ──┐
pad-take.ts (shared pad)  ────────┼──► perform-view.ts   the screen
createTimingPanel (sound delay) ──┘         │
assessAttempt ──► evaluateAttempt ──► perform.ts        what the take shows, facts, materials, words
                                            │
                                     view.ts           banks facts, delivers materials, keeps the workshop
```

**Uno234 owns the take.** It plans the passage, counts in, captures presses, corrects for a measured sound delay and assesses the result. Rhythm Craft has no timing rules of its own. It reads the verdict against the puzzle's own music.

| File | Job |
| --- | --- |
| `rhythm-walk/pad-take.ts` | One take on a pad: the press that starts it, Space or a pointer, and every way it can end. Taken out of Uno234's `performance.ts`, which now uses it too. |
| `perform.ts` | What a take shows, facts, materials, next steps, allowed views. No DOM. |
| `perform-view.ts`, `perform.css` | The Perform screen |
| `perform-score.ts` | The music, the beat numbers, the student's presses and the playhead |
| `perform-settings.ts` | Tap or Tap + Hold, and the metronome, in `tuno:rhythm-craft:perform` |
| `playback.ts` | Also plays one measure of the target, and a take exactly as it was played |

Changes inside Uno234 are small. `evaluateAttempt` accepts an assessment that was already made. `TimingPolicy` has an optional `earlyStart`, which only Rhythm Craft sets.

**Coming in a hair early.** Uno234 treats any press before the first beat as part of the count-in, unless the student has measured their sound delay. A first note played 10 ms early is then “missing”. Many Rhythm Craft puzzles have four notes, so one lost note is a quarter of the take. `earlyStart: 0.15` counts a press up to 150 ms early as the first note. Uno234 does not set it and behaves as before.

**One slip should cost one note.** Uno234 looks for the player's own tempo and needs four notes that agree. About a fifth of Uno1 puzzles and two fifths of Uno3 puzzles have four notes or fewer. There, one late note left the whole take unread (“We couldn't line up your taps”), or bent the beat until a second note looked wrong. `fairAssessment` in `perform.ts` therefore also reads the take against the clicks, with Uno234's own fallback for very short pieces. It keeps the reading with more notes right. An unread take is read by the clicks only if at least half of it is on them. In simulated takes with one note a third of a beat late, unread takes at Uno3 went from 15% to 0%, and the other notes in four-note puzzles stayed right every time, up from 87%. A steady player who is slower than the clicks still keeps their own tempo.

Solo play only, like melodic mode. Classes, links and shared activities show no Perform button. Nothing about a take is stored, recorded or sent. It lives in memory until the next puzzle.

## What the student can look at

| View | Offered when |
| --- | --- |
| Memory | Always |
| My notes | The student has placed something and the puzzle is not solved |
| Rhythm | The rhythm layer has been opened in a melodic puzzle |
| Blueprint | The full blueprint has been opened, or was never hidden |
| Notation | The puzzle is solved |

- The take is always assessed against the puzzle, whatever is on screen. A wrong construction in **My notes** is not marked wrong here.
- The screen opens on what the student was just looking at. A solved puzzle opens on Notation.
- Performing opens no layer and places no piece. A perfect take before building says “You can play it!” and “Can you write it?”
- While the rhythm is rolled up, the results draw only the student's own presses, on an empty beat ruler. They give counts, not places: no missing, early or late marks, no number of long notes, and no “you skipped a note in measure 2”. Screen readers and the playhead get the same.
- **How many notes there are** is shown as “5 of 7”. The palette already gives it away.
- Going back returns the same pieces, undo history, layers and scroll position.

## A take

- Every take starts with a count-in of whole measures, at least four beats, heard and seen. The metronome can go on or stop after it. When it stops, the numbers on screen stop too, so the student keeps the beat.
- Presses come from Space, a mouse or a finger. The pad is the largest thing on the screen.
- Nothing is judged, marked or celebrated while the music plays. Mistakes never stop a take.
- **Restart** gives a fresh count-in. **Stop**, Escape and leaving the page drop the take without a penalty.
- Tempo is the student's choice, from 40 to 200, and never affects what a take earns.
- **Measure 1** and **Measure 2** practice one measure, as often as wanted. They give the same feedback and earn nothing. A tie across the barline is let go there.

### What each method checks

| | Tap | Tap + Hold |
| --- | --- | --- |
| Note starts, missed notes, extra presses | Yes | Yes |
| Rests | No press inside the rest | Also no sound held into the rest |
| Lengths and releases | Not checked, and the results say nothing about them | Checked on sounds of 400 ms or more |
| Ties and dots | One press for the whole sound | Also held through |

The 400 ms limit is Uno234's. A sound shorter than that is checked for its start only, and the results say how many were “too short to check”. If no sound in the puzzle is long enough at this tempo, the screen says so before the take. It suggests the fastest tempo that would work, or Tap when none does. The method still works, and nothing is promised that it cannot check.

### Listening back

During Tap and Tap + Hold, each recorded press sounds for 90 ms in the same neutral tone as **You**, even with the metronome off. The sound confirms the press without revealing the target or grading it. The starting gesture and count-in taps stay silent.

**Target** plays the puzzle. **You** plays the last take, with every press where it fell and every hold as long as it was. Nothing is moved to the beat. A measured sound delay is taken out, because the student did not cause it. Tap has no lengths, so each tap is a short sound. The take uses one plain pitch and volume, so it cannot be mistaken for the target. **Both** plays one after the other over the same music, with a moving line.

## What a take proves

Skills are kept as facts about the target, such as `time:e3` or `hold:e5`. Each has a stable name taken from the music, never from the method, the take or the screen. A fact is earned once.

| Fact | Earned when |
| --- | --- |
| `time:` | A note started in time and no extra press broke it |
| `hold:` | A note long enough to check was held for its length |
| `joined:` | The same, on a dotted or tied sound |
| `rest:` | A rest stayed quiet between two notes that were played. Doing nothing shows nothing. |
| `ear:` | A note was in time and the student knew its rhythm by ear |
| `take:notes` | One take with every note, nothing extra, quiet rests and Uno234's top rhythm tier |
| `take:holds` | The same take also held its long notes, by Uno234's top hold tier |

Takes add up. Five notes in one take and the other three in the next make eight. Only a complete take of the whole puzzle counts. Mashing the pad earns nothing, because extra presses break the notes they fall in.

### Knowing a rhythm by ear

This applies to Listen First only. In an ordinary puzzle the blueprint is in plain sight, so there is nothing to credit.

- It counts for a note while the rhythm has never been opened in this puzzle.
- **It also counts for a note whose rhythm the student already wrote from listening**, even though solving the puzzle then opened the blueprint. Building by ear and then performing pays the same as performing first. A student who did the harder thing first should not lose for it.
- A rhythm that was shown first is read, not heard. Rolling it up again does not change that.
- Opening the melody does not matter for Tap or Tap + Hold. They play no pitches, so they cannot show that a pitch was heard.

## Rewards

| Material | From performing |
| --- | --- |
| Structure | 1 for every three `time:`, `hold:` and `ear:` facts |
| Detail | 1 once any rest was kept |
| Connector | 1 once any dotted or tied sound was held |
| Decor | 1 for a whole take, 1 more for a whole take with its holds |

The amount depends only on the set of facts, and a take pays the difference from the time before. So it cannot be farmed: repeats, restarts, switching method, one-measure practice, undo and toggles add no facts.

**Earned now, delivered with the building.** Until the puzzle is solved, materials wait and the workshop shows “+3 when you finish”. The first matching Submit delivers them once, together with the building's own pay. After that, new facts pay at once, even if the student then edits the construction. Before a puzzle with waiting materials is replaced, a window says what would be left behind and offers **Keep building**.

### Examples

A puzzle of eight notes and one rest. Six of the notes are long enough to check, one is dotted.

| What the student does | Pays |
| --- | ---: |
| Tap, 5 notes in time, rest broken | 1 |
| Tap again, 7 in time, including the other 3 | +1 (all 8 now) |
| Tap again, everything right | +1 Decor, +1 Detail |
| **Tap, in full** | **4** |
| Then Tap + Hold, everything right | +2 Structure, +1 Connector, +1 Decor |
| **Tap + Hold, in full, by either route** | **8** |
| The same in Listen First, rhythm never opened | **11** (three more Structure) |
| Any of it again | 0 |

Building that puzzle pays 10 in ordinary play, so a complete performance adds less than the building does.

### Effect on the workshop

Simulated puzzles to finish the house, and all four builds, when every puzzle is completed perfectly:

| Level | Building only | Listen First, all by ear | Building + Tap | Building + Tap + Hold | Everything: by ear, with holds |
| --- | --- | --- | --- | --- | --- |
| Uno1 | 11.7 / 44.3 | 6.3 / 22.4 | 10.3 / 37.3 | 8.2 / 30.1 | 4.6 / 16.0 |
| Uno3 | 9.4 / 37.3 | 5.7 / 18.5 | 7.6 / 26.4 | 6.6 / 23.6 | 4.2 / 13.8 |
| Uno5 | 6.9 / 25.5 | 4.0 / 12.9 | 5.9 / 20.8 | 5.3 / 19.1 | 2.9 / 10.1 |
| UIL IV | 8.9 / 34.4 | 4.8 / 16.6 | 8.8 / 33.8 | 5.7 / 20.3 | 3.7 / 13.3 |

Materials for one average puzzle:

| Level | Building only | Listen First | + Tap | + Tap + Hold | Everything |
| --- | ---: | ---: | ---: | ---: | ---: |
| Uno1 | 8.3 | 16.7 | 10.9 | 13.2 | 24.1 |
| Uno3 | 14.3 | 28.3 | 17.1 | 20.7 | 36.1 |
| Uno5 | 17.2 | 34.8 | 21.4 | 24.8 | 48.3 |
| UIL IV | 16.9 | 32.8 | 22.0 | 24.2 | 43.8 |

- Tap adds 20 to 30% and Tap + Hold 40 to 60%. Performing never pays more than building the same puzzle in ordinary play.
- Listening first still pays more than performing. It asks for more.
- Everything together takes the full set of builds from about 44 puzzles to 16 at Uno1. That is a perfect student using every part of every puzzle.
- **Recommendation: leave upgrade costs alone.** The maximum is not trivial, but at Uno5 a house in three puzzles is close to it. If real students get there, first pay the ear fact in performance once per four notes instead of three. Raising costs would punish students who only build.

## Later phases

Nothing below is built. These notes record what was decided and where it would connect.

**Where a new method plugs in.** A method needs an input that produces timed presses, a view that says what it asks for, and fact kinds of its own (`pitch:`, `fingering:`). Facts already earned with Tap stay earned, so a harder method pays only for its new skill. `PlayStyle` stays Uno234's; a pitched press needs the pitch beside the time in the capture record, not a second engine.

### Pitched input (Phase 2, melodic puzzles)

Decided:

- The student picks a preferred method before a puzzle is made, and the generator only writes what that method can play. It should use tuNotes' range and collection code.
- Switching method inside a puzzle never changes the target without asking. If the new method cannot play it, say why and offer another.
- A fingering shows a fingering. Never claim to tell apart two pitches that share one.

Found while reading the code, for that design:

- **The shared piano has 15 keys from its starting note** (`shared/input/piano-keyboard.ts`). Starting on C leaves out a low B♭ just beneath it. The start has to come from the puzzle's range, and a wider range needs scrolling or two octaves. Neither works at speed on a phone.
- **Fingerings settle for up to 350 ms** (`FINGERING_SETTLE_MS`), so a chord can form. That is longer than an eighth note at 100. The attack time has to be the first finger's contact (`attackStart`), with the chord judged later. Matching chords already submit on contact.
- **Open has no attack.** tuNotes recognizes it by a wait or a release. In rhythm, an Open note after a rest cannot be told from a resting hand, and neither can a repeated fingering. So generation has to avoid a first note on Open, Open straight after a rest, and neighbors that share a fingering, also across a rest. Fingers must lift in rests. An alternate fingering can make a passage playable, so generation should look for one before it rejects a melody.
- A tongue key would solve all of these and is not mandatory by decision. It could be an option.

Unresolved, for Justin:

1. Does fingering play sound each note, or stay silent like a fingering drill?
2. If a puzzle cannot be played by any alternate, is it left out for that method or generated again with the student's consent?
3. Should solfège and note names be performed in time, or as an untimed step?
4. What is the widest range worth supporting on a phone keyboard?
5. Does a pitched take replace Tap for rhythm facts, or can both add up? The facts as designed let them add up.

### Microphone (Phase 3)

The [Microphone Lab](../rhythm/microphone-lab.md) hears a sustained pitch. It is not an attack detector, and the target cannot sound while it listens. It needs its own accuracy evidence before it can pay anything.

## Open questions

1. Does a student press Perform without being told to, play again after a miss, or choose Tap + Hold on their own? That is the acceptance test.
2. Is “+3 when you finish” an invitation or a nag?
3. Is four beats of count-in enough for a sixth grader at 60?
4. On a classroom Chromebook with a Bluetooth headset, do students find **Check timing**?
5. In Listen First, do students play before they write, and does it help the writing?

## Checks

```sh
node --test tests/rhythm-craft-perform.test.ts
npm run test:browser -- --check rhythm-craft-perform-browser-check.mjs
```

The browser check plays whole takes in real time through the real keyboard and pointer. Physical touchscreens, Bluetooth audio, screen readers and students remain untested.
