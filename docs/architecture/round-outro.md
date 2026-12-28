# Practice and Challenge results

The Practice result screen that matches Chromatic Tug: one sentence, one staff and one rope. It opens with [the same switch as Chromatic Tug](chromatic-tug.md#where-it-is-open) after personal Practice and after a personal Challenge with at least one answer. Empty Challenges, Multi Player, games, Class Mode and shared links keep the existing results.

Run `npm run dev:official`, open [tuNotes](http://127.0.0.1:5173/notes/?theme=sunny), then play a round. Run `node scripts/round-outro-rehearsal.mjs` after `npm run build:official` for every kind of round, the rope and the layout. `TUNO_BROWSER=firefox` runs it in Firefox and `OUTRO_SCREENSHOTS=<folder>` keeps pictures.

## Challenge

Play again repeats the same rules. Timed rounds show the actual Challenge score, including Correct Notes scoring. Goal rounds show correct notes against the target and active time. The heading explains an early finish, pause, timeout or missed accuracy floor. Round details retain the rules, qualification and treats.

The rope previews a move into Practice. It uses the same evidence thresholds as Practice for tricky notes, wider sets and alternate ways to answer. Without a specific recommendation, the rope offers the same notes in Practice. Selecting a target previews the change. Only **Practice →** switches modes. A short run belongs to Practice and never changes the recorded Challenge.

## Parts

| File | Owns |
| --- | --- |
| `engine/round-outro.ts` | Per-note counts for the whole round, the kind of round and every sentence |
| `engine/next-round.ts` | What the rope may offer, including wider sets and the short run |
| `ui/outro-score.ts` | The staff, rope loops, note buttons and which notes a narrow staff shows |
| `ui/round-outro.ts` | The panel, the rope's targets, focus and announcements |
| `ui/tug-scene.ts` | The buddy, rope and grip, shared with Chromatic Tug |

Every kind of round uses the same panel and styles, so a change to one carries to all of them.

## What each round offers

| Round | Upper target | Lower target |
| --- | --- | --- |
| Strong: at least 20 answers and 90% | Wider sets that keep every practiced note | Another way to answer |
| 10 or more answers, under 90% | Three to five neighboring notes that cover the most misses | None |
| 10 to 19 answers at 90% or more, under 10 answers, or none | None | None |

[`invitations`](../../src/apps/tunotes/engine/invitation.ts) still decides which ways to answer are allowed. An instrument's own fingerings come first because they need no microphone. The microphone comes next. Piano keys come last for a voice or an instrument that is not a keyboard. A target with nothing suitable is left out. When notes are outside the microphone's range, one sentence says so.

Choosing never starts a round or asks for the microphone. Only Practice does. While the browser asks, the notes and the saved range stay as they are. They change once the student answers the prompt, whatever the answer. Done, Escape or Change notes during the prompt cancels the round and brings back the way to answer from before Practice, and a later answer to the prompt does nothing. A drag is silent for screen readers until the rope is let go. The rope keeps decision B06 in [the pedagogy canon](../pedagogy.md).

## Color

The screen shares the colors of Chromatic Tug's sentence. Yellow is which notes: the upper target and the line under those words. Sage is how to answer: the lower target and the line under those words, or under the verb when nothing else says it. The words, the rope's position and the pressed state say the same without color. The sentence is not a menu. The rehearsal checks the contrast of every state in every theme.

## What the sentences may claim

`Practice` keeps the last 100 answers, so `RoundTally` counts the whole round separately. A fingering, a key or a sound does not say which note the student had in mind, so only named answers become "you said B". With Correct Only a note can take several tries, and the sentence gives notes and tries separately.

## The short run is temporary

A run such as "Just A4 to C5" is an ordinary continuous range with no note collection. `practice-view.ts` holds it only until the student leaves it. It is never a preset, a recent range, the remembered range or the range Class Mode uses.

- Its answers join the per-note history of the range it came from, so Adaptive still learns from them.
- Its result is saved with that range's ID and the run's own notes. The saved format already allows this. Five easy notes therefore never raise the best score of the whole range.
- This includes ranges with note choices and keys past seven signs. A range that has no place in a full list has no saved history for its short run either.
