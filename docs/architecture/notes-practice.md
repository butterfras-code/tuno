# How tuNotes Practice and Challenge work

These are the current rules for a round: what counts, what comes next and what a student sees afterward. Read the [Pedagogical Design Canon](../pedagogy.md) before changing them. Code paths are inside `src/apps/tunotes/`.

Related pages: [musical model](musical-model.md) for note names and which notes may follow each other, [microphone input](../validation/tunotes-microphone.md), [Chromatic Tug](chromatic-tug.md) for setup and [the matching result screen](round-outro.md).

## Answering

[`engine/practice.ts`](../../src/apps/tunotes/engine/practice.ts) owns questions, answers and time.

- **One answer per question.** A held key or a late event never answers the next question.
- **Normal** moves on at once after any answer.
- **Correct Only** counts the miss, resets the streak and asks the same note again.
- **Order.** Without Adaptive, every note in the range comes up once before any repeats. The same note is not asked twice in a row when there is another choice. Orchestral strings played by fingering are the exception. Each string tap is a new attack, so a note may repeat.
- **String placement.** A misplaced finger on the right string can get one correction before the answer is scored. The clock keeps running. See the [Canon](../pedagogy.md#b03-in-detail).
- **Taps.** In Practice, Challenge and Multi Player, a note name counts when the finger lifts on the same button. Sliding off cancels it. Uno Says, Yard Guard and Hot Dog count the press itself.
- **Pauses.** Leaving the page pauses play, and the student chooses when to resume. Paused time never counts.

### Auto Every

- Each note lasts 1 to 4 beats at 30–150 BPM. The default is 4 beats at 80 BPM.
- A wrong answer can be retried until the note ends. A note with no right answer counts once as a miss.
- The next note may be answered up to half a beat early. Credit comes on the downbeat.
- An answer that fits the current unanswered note goes to that note first.

[Architecture](../architecture.md#auto-every-count-in-and-tempo) covers the count-in and clock.

## Adaptive

[`engine/adaptive.ts`](../../src/apps/tunotes/engine/adaptive.ts) decides what to ask next. Adaptive is the student's choice. When it is off, they get exactly the range they chose.

- **A note is known** after at least five answers with the last five right, all given the same way, such as names, fingering or microphone. Speed never matters.
- **Missed notes come up more often.** The last 10 answers for each note count. Notes not yet seen get a small boost.
- **Focus.** Every 10 answers, Adaptive looks back over the last 20. Below 70%, the next 10 questions focus on up to four of the most-missed notes. Every fifth question reviews the wider set. No note is dropped.
- **Mixed-up names.** The same check finds one name given for another at least three times. Those two are then asked back to back. Only note-name answers can show this. The every-fifth review comes first.
- **Growth.** The next line or space is added, with any sharps or flats the range uses, only when all of these are true:
  - at least 20 answers since the round began or last grew
  - at least 90% over the last 20 answers
  - every current note is known
  - no focus block is running
- **Direction.** Growth alternates lower and higher and stops at the instrument's full range, or four ledger lines for staff sets. "Above" and "below" ledger sets grow one way. Custom ranges never grow.

## Challenge

[`engine/challenge.ts`](../../src/apps/tunotes/engine/challenge.ts) owns the rules and the clock.

| | Timed | Goal |
| --- | --- | --- |
| Length | 15–300 seconds, normally 60 | 1–100 correct notes, normally 10 |
| Limit | The chosen time | 120 seconds |
| Result | Correct × accuracy | Time to reach the goal |
| Needed to rank | At least one answer | The goal, with at least 80% accuracy |

- A three-second count-in comes first. Nothing counts before play starts or after time runs out.
- Paused or unfinished rounds show results without a rank.
- With Correct Only on, a miss holds for 0.8 seconds before the same note returns.

The code calls Goal `target`.

## Multi Player

[`engine/multiplayer.ts`](../../src/apps/tunotes/engine/multiplayer.ts) owns turns and ranking.

- One to eight players go in roster order, and everyone plays once. With an odd number, the last player in a paired style plays alone.
- Each player has their own notes and learning history. The round shares its rules and Adaptive setting.
- Ranking uses exact scores, not the rounded ones on screen. Goal rounds compare whole milliseconds. Exact ties share a rank.
- Unranked players are listed afterward in roster order. Players with the same name get seat numbers.
- **Side by Side** needs at least 960 × 600 CSS pixels. Setup opens on Pass and Play when there is less room. A round that no longer fits shows a warning and keeps going.

| Side by Side keys | A B C D E F G | ♭ ♮ ♯ |
| --- | --- | --- |
| Left player | Q W E R T Y U | 1 2 3 |
| Right player | Z X C V B N M | 8 9 0 |

## Treats

[`engine/progress.ts`](../../src/apps/tunotes/engine/progress.ts) decides when a treat comes. [Companion motion](../design/companion-motion.md) covers how the buddy reacts.

- **First treat:** at 10 correct, or at the student's best from their last five comparable rounds if that is higher. In a Goal round it comes at the goal.
- **Later treats:** after a fifth of the first goal or recent best streak, whichever is higher. Recent misses shorten the wait. It is never under three correct notes.
- A miss never earns a treat, removes one or resets progress toward one.
- Treats never change a score, a rank or what Adaptive does.

## Before a round

**Meet your notes** shows each note with its name, from low to high. It is offered for the 12 staff sets and each instrument's main Big 5. Personal Practice from Chromatic Tug skips it, because that staff already names every note.

- It never starts the round by itself, and the student can skip it.
- It counts toward nothing: no score, time, learning or treats.
- With reduced motion it stands still.

## After a round

- **New ways to play.** After at least 20 answers at 90% or better, personal Practice offers other ways to use the same notes, or more notes. The choices are equal and never lead back to an easier way. **Not now** stays quiet until the page reloads.
- Classes, shared links, Challenge and games never show those invitations. The [Chromatic Tug result screen](round-outro.md) makes its own suggestions.
- With no answers, results say "No notes attempted." and leave out the score, accuracy and streak. A real zero still appears as a score.
