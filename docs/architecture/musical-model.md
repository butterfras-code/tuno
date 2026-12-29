# Musical model: spelling, sound and input-aware rules

tUno teaches written notes. F♯ and G♭ sound the same and are different notes to a reader. This page records which rules are deliberate, where each one lives and which tests protect it. Rhythm has [its own model](../rhythm/music-model.md).

## Five layers

| Layer | Question | Owner |
|---|---|---|
| 1. Vocabulary | What note is written? | `src/music/spelling.ts`, adapted by `src/apps/tunotes/domain/notation.ts` |
| 2. Input eligibility | Can this input answer that note? | `answer-layout.ts`, `playablePreset()`, `instrumentAvailability()`, `movableReady()` |
| 3. Sequencing | May this note follow that one? | [Shared target choices](../../src/apps/tunotes/domain/playability.ts) |
| 4. Activity rules | Timing, retries, scoring, teaching order | Each engine |
| 5. Answer equality | Is this answer right? | `acceptsNote()`, with `enharmonic.ts` for names |

Keep them separate. Vocabulary never chooses the next note. An input may hide a note it cannot answer, and it may never rename one.

## The spelling module

`src/music/spelling.ts` is the one place that calculates spelling. It is pure and imports nothing.

- **Written and sounding stay apart.** A written note is a letter, an accidental and an octave. Its sound is calculated: `chromatic()` uses MIDI numbers, with C4 as 60. The octave belongs to the letter, so B♯3 sounds like C4 and C♭4 sounds like B3.
- **Two sharps or two flats is the limit.** Anything further throws `UnsupportedSpelling`. Nothing clamps or drops an accidental.
- **Keys sit on the line of fifths.** `majorScale()` gives seven different letters. `majorRun()` continues by letter from any scale degree, and refuses a starting note outside the key.
- **An interval is two numbers.** `transpose()` needs staff steps and semitones. Up two semitones from F♯ is G♯ by one step, or A♭ by two.
- **A sound is named from its context.** `spellSound()` uses the exercise's own notes, then the key. Without a match it returns nothing, and the caller decides.
- **A respelling is visible.** `conventionalTonic()` turns G♯ major into A♭ major. A screen that uses it must say so.

| Request | Result |
|---|---|
| `majorRun` from G♯4 in G♯ major | G♯4 A♯4 B♯4 C♯5 D♯5 E♯5 F𝄪5 G♯5 |
| `transpose` E♯4 up a major second | F𝄪4 |
| `transpose` B𝄪4 up a major second | Refused: it needs a triple sharp |
| `spellSound(61)` in D♭ major, then in A major | D♭4, then C♯4 |

`notation.ts` is the adapter for the app. It keeps the names, messages and types that the app already uses, and adds clefs and staff places. Its `Accidental` type still ends at one sharp or flat. A double accidental is refused everywhere except in [version 2 saved ranges](range-collections.md#version-2), which have their own reader.

Not included yet: sending double accidentals, minor scales, and spelled instrument intervals in the catalog.

## Printed signs

`printedAccidentals()` in `src/music/accidentals.ts` decides which sharps, flats and naturals to print. Notation has no single rule, so each caller names its context.

| Context | Used by | Rule |
|---|---|---|
| `prompts` | Practice, Challenge, single-note worksheets, range previews, the Yard Guard queue, Uno Says replies | Each note repeats its own sign. A note that returns to the key after a changed one also gets a reminder |
| `measure` | One line of a continuous worksheet | A sign holds for its own place until another sign replaces it. Each line starts fresh |

A place is a letter and an octave: F♯4 does not change F5. A row of prompts reads the same whether a student answers each note alone or carries the signs across. The reminder belongs to the notes now on the staff, so it goes when the changed note leaves.

`accidentalGlyph()` in `ui/staff.ts` draws the sign. Do not draw a sign without asking the shared rule first.

### Double sharps and double flats

Every staff can draw and describe 𝄪 and 𝄫: prompts, previews, queues, range cards, Chromatic Tug's staff and worksheets, in all five clefs. The answer board and every engine can ask and accept one. [Chromatic Tug](chromatic-tug.md#where-it-is-open) can choose one, as part of a [theoretical key](#theoretical-keys), and save it as a [version 2 range](range-collections.md#version-2). **Nothing can send one yet.** Links and class messages take `WrittenPitch`, which ends at one sharp or flat.

- **One new sign replaces the old one.** After F𝄪, F♯ prints ♯ and F prints ♮. The older ♮♯ and ♮♮ are not used.
- **Clear space.** `signRoom()` moves the note right to make room for the wider sign. A double sign keeps the space that single signs have. Drawings without one did not change.
- **Speech.** “Double sharp before the note”, and “F double sharp 5” where a name is allowed.
- **Text.** Nunito has no 𝄪 or 𝄫, and many devices have no font that does. Both text families take the two signs from [accidentals.ttf](../../src/assets/fonts/accidentals.ttf), built by [accidental-font.py](../../scripts/accidental-font.py). A worksheet's answer key draws them as shapes, because Chromium paints the downloaded page before a second embedded font is ready.

## Theoretical keys

G♯ major has eight sharps: six single and F𝄪. D♯ major has nine and A♯ major ten. A♭, E♭ and B♭ major have the same sounds and are easier to read, so nobody meets the sharp versions by accident. A student can choose one in Chromatic Tug, [where it is open](chromatic-tug.md#where-it-is-open).

- **The key follows the written start.** `majorKey()` gives G♯ the key of G♯ major. No range borrows the signature of A♭ under a G♯ start. All 21 notes with at most one sharp or flat have a key inside the two-sharp limit, including E♯, B♯ and F♭.
- **Every scale has seven letters.** G♯ A♯ B♯ C♯ D♯ E♯ F𝄪. **Key signature** and **On notes** print the same notes.
- **`signatureOrder()` prints each letter once**, single signs in their usual order and then the double signs: C♯ G♯ D♯ A♯ E♯ B♯ F𝄪. Engravers have used other orders for these rare signatures. This one lets the double sign stand next to the music, where it is noticed.
- **`printedSignature()` places them** for every staff and for worksheets. Each letter keeps its usual line or space in each clef. A double flat gets 14 more units, because it reaches further left. The 15 ordinary signatures print exactly as before.
- **Moving prefers ordinary keys** (R21) and **a chosen spelling stays** (R22).
- **Note choices follow a respelling.** Removing G from A♭ major removes F𝄪 from G♯ major. The note editor shows a row for double signs only when the key or a choice uses one.
- **It is saved, and not sent yet.** Saved work, history and backups hold one as a [version 2 range](range-collections.md#version-2). `fitsStorage()` is false for these keys, even for three notes without a double sign: version 1 cannot hold them. `normalizePreset()` still refuses them, so games cannot contain one. Practice and Challenge [read one from a link or class](range-collections.md#sending).
- **Custom edits version 1 ranges**, so `storedSource()` opens it with the ordinary key and the same sounds. It does the same for a saved version 2 range, says so, and leaves the saved range alone.

## Names on screen and in speech

- **The exercise names the note.** A key, microphone or answer readout uses `soundLabel()`: the note being asked, then the exercise's own notes, then its key. In D♭ major a student who plays D♭ sees D♭, not C♯. The standalone tuner has no exercise, so it keeps its usual names.
- **Written and sounding stay apart.** The microphone readout is the written note. Its title gives the sounding note, which has the tuner's usual name when the instrument transposes.
- **A staff description says what is printed.** “First space from bottom, sharp before the note.” It never says the note's name before the student answers. Two staves that look different always have different descriptions.
- **Hidden descriptions use words.** `spokenPitch()` gives “F sharp 4”, because speech software does not read ♯ and ♭ reliably. Visible text keeps the symbols.
- **A piano key may have two names.** When the exercise contains F♯ and G♭, that key is “F sharp or G flat”. Either one is right on a piano.

## Input-aware rules

The owner extended [B05](../pedagogy.md#b05-in-detail) to every generated sequence in December 2026. R1–R5 now use the same eligibility check.

| # | Rule | Layer | Why | Status |
|---|---|---|---|---|
| R1 | Uno Says, fingering: neighbouring notes share no accepted hand shape, including alternates | 3 | The player can hold and change. The app can tell when a new note begins | Deliberate |
| R2 | Uno Says, fingering: the first note cannot be played Open | 3 | Release-to-Open stays natural and clear | Deliberate |
| R3 | Uno Says, microphone: neighbouring notes never sound the same. An octave counts as different | 3 | A repeated attack is not reliably heard | Deliberate |
| R4 | Practice and Challenge enforce R1–R2 before bag draws, lookahead and adaptive weighting | 3 | Keep each transition playable | Deliberate |
| R5 | Yard Guard enforces R1–R2 on opening, refill and range changes | 3 | Each card must fit its new neighbor | Deliberate |
| R6 | Practice, Class Mode and Yard Guard avoid the same written note twice when possible | 3 | Variety | Deliberate |
| R7 | Practice, microphone: a held note counts once. The same sound counts again after 250 ms of quiet | 2 | One long note cannot answer two prompts | Deliberate |
| R8 | Practice and Challenge microphone targets follow R3 | 3 | F♯4 and G♭4 are one sound | Deliberate |
| R9 | Local Hot Dog applies R1–R2 per student and R3 across the shared microphone. Direct answers may repeat | 3 | Each hand has its own history and one microphone hears the whole relay | Deliberate |
| R10 | Uno Says waits 120 ms for fingers to settle and forgives a released partial shape | 4 | Fair to beginners | Deliberate |
| R11 | Shortest response windows are 1.0, 1.5 and 2.0 seconds for names, fingering and microphone | 4 | Physical answers take longer | Deliberate |
| R12 | Yard Guard has no microphone | 2 | Speaker bleed and delay | Deliberate |
| R13 | An instrument input is offered only when its chart covers every note of the chosen range. Notes that Adaptive added do not count | 2 | No unanswerable prompt | Deliberate |
| R14 | Movable Do needs a written key and supported degrees | 2 | [Seventeen syllables](#chromatic-solfège) distinguish written functions | Deliberate |
| R15 | Note Names always shows the same 17 everyday buttons. While a question contains an uncommon name, the buttons of that family show a second name | 2 | A clear board that never moves, and complete scales in every key. Teaching reason: [B08](../pedagogy.md#behavior-catalog) | Owner decision, December 2026. For a short time E♯, B♯, C♭ and F♭ had their own buttons in keys that use them |
| R20 | In Note Names, an uncommon name is also right by its everyday partner: G for F𝄪, E for F♭, F♯ for E𝄪. Everyday names accept only themselves | 5 | [B02 and B08](../pedagogy.md#behavior-catalog) | Owner decision, December 2026 |
| R21 | In Chromatic Tug, moving the start by semitones and stepping through keys lead to the 15 ordinary major keys. One semitone above G is A♭ | 1 | Common keys first. A theoretical key is a deliberate choice | Owner decision, December 2026 |
| R22 | A chosen spelling stays through a change of size, notation, note choices or link. Moving the start or the key replaces it. Undo restores it | 1 | The app never simplifies a student's spelling unseen | Owner decision, December 2026 |
| R16 | Games keep a sharp or flat that a player added outside the key, such as E♯ in C major, for piano, fingering and microphone. Only Note Names removes it | 2 | A note can be playable without a name button | Deliberate |
| R17 | In Practice and Class Mode, adding sharps or flats adds only everyday names, for every input. The key’s own notes are always complete | 1 and 2 | “Add sharps” in C major should not surprise a beginner with E♯ | Key notes changed at the owner’s request, December 2026. The rule for added notes is **owner review** |
| R23 | Adaptive adds only notes the current input can play, by fingering chart or microphone range. It passes over the others and never changes the input | 1 and 2 | A string player keeps their fingerings | December 2026. **Owner review** |
| R18 | Piano answers ignore the octave. Microphone answers do not | 5 | The screen piano is short. A played note has a real octave. Mallet Percussion counts three octaves, because xylophone and bells sound above the written note | Deliberate. Mallets: December 2026, **owner review** |
| R19 | Adaptive practice repeats contrasts, but never the same written note twice in a row | 4 | Teaches confused pairs | Deliberate |

### Activity audit

Use `sequenceProblem` before starting and `targetChoices` before each draw. Pass the selected chart or concert-to-written offset. For orchestral strings a fresh right-hand attack distinguishes even an exact repeat, so every charted note can open or follow itself. See the [director guide](../validation/orchestral-strings.md). For held shapes an opening must have a successor. Since hand overlap is symmetric, any valid pair remains playable in either direction. Unreachable candidates (for example D5 on the two-octave horn card) cannot enter the sequence. A single sound or mutually overlapping shapes block a continuing round. Never widen a range to make a pair. A detector limit can also remove candidates. The existing mic notice identifies affected ranges.

| Activity | Input | Previous behavior | Corrected behavior | Test coverage |
|---|---|---|---|---|
| Practice, Auto Every, shared and independent rounds | Hand, slide, mic | Solo lift flag controlled Open starts. Primary positions and spelling could hide repeats | Check every shape and audible pitch before shuffle, adaptive review, lookahead and short runs | target-playability, tunotes-open-lift, tunotes-slide, sent-ranges |
| Challenge, timed and target | Hand, mic | No lift flag and sometimes no initialized chart at first draw | Use the chosen input before countdown and through advancement | target-playability, tunotes-fingering |
| Uno Says | Hand, mic, direct | Separate neighbor graph and mic filter | Shared choices on every extension. Replay the same learned prefix after Watch. Direct repeats remain legal | tunotes-memory, musical-model-rules |
| Yard Guard | Hand, direct | Unfiltered opener, unsafe fallback and retained queue neighbors | Filter the opening and every new or retained neighbor before weighting. No mic offered | target-playability, yard-guard, sent-ranges |
| Local Hot Dog, including assigned games | Per-seat hand, shared mic, direct | Independent random index per turn | Keep each hand’s last target through rotations. Compare consecutive mic turns at concert pitch | target-playability, hot-dog |
| Local multiplayer and live class note prompts | Names, solfège | Written prompts and seeded replay | Preserve shared prompts, keys, scoring and independent ranges. No physical input selected | musical-model-rules, sent-ranges, multiplayer |
| Class Hot Dog, Doghouse and waiting practice | Names | Written answers and scheduled reviews | Preserve the live protocol and private reviews. Independent games use the engines above | hot-dog, waiting-practice, class rehearsals |
| Entry Ticket, preview, worksheets, tuner and reference playback | Names, display, print or free playing | No sequence of measured hand or mic responses | Keep the printed pitches and name rules | contextual-answers, worksheet and board tests |
| Fingering warm-up | Authored hand cues | Instrument-specific hold, change and lift | Keep the exact actions. Only mapped lessons are offered | fingering-warm-up, target-playability |
| Slide warm-up | Trombone | Compared only primary positions | Walk the selected range using disjoint positions, including alternates | target-playability, tunotes-slide |
| Yard Sweeper, Mutt Merge, Rhythm Craft and Uno234 | Tiles, notation, counts or rhythm | No pitched response sequence | Preserve authored rests, ties, playback and scoring | Game and rhythm suites |

The release timers and explicit Open control remain independent of generation. Correct Only retries the same question. A fresh game starts a new sequence. During a relay each student's turns form one sequence. In Uno Says the response restarts after a demonstration and a new response window. Only the new tail is drawn. Rewriting the prefix would change the memory task.

## E♯, B♯, C♭ and F♭

F♯ major needs E♯. C♯ major needs E♯ and B♯. G♭ major needs C♭. C♭ major needs C♭ and F♭. No other major key uses them.

- **`namedInKey(pitch, key)` is the one rule** for Practice, Challenge, Class Mode, Yard Guard and Note Names in games: every note of the key, and everyday names as added notes. Worksheets and other game inputs keep every configured note.
- **They have no button of their own.** [Contextual answers](#contextual-answers) put them on C, F, E and B while a question needs them.
- **An everyday name still accepts only itself.** For a written F, E♯ is wrong: “Same sound! It’s written F.”
- **The Custom editor offers E♯ as an endpoint only in keys that use it.** When the key changes, such an endpoint returns to its plain letter.
- **C♭ major can be practised.** It could be saved before, but not started.

What was made earlier keeps working:

| Earlier work | Now |
|---|---|
| A saved range in one of these keys | Gains its missing notes. The stored range does not change |
| Its practice history | Continues. The new notes give the exercise a new history ID, which starts from the old history. Best scores count for both. The old history stays |
| A link or QR code | Opens with exactly the notes it was sent with |
| A Yard Guard link | Same format and growth steps. The game adds the key’s own notes when it plays |

**Class Mode sends the whole key**, including C♭ major. A page that cannot read these notes is [held and updated](class-formats.md). It never gets a shorter range. Before December 2026 a class got the everyday names only, and the teacher read which notes were left out. [Sending can be turned off](range-collections.md#sending). Then these keys are refused with a reason.

## Contextual answers

`src/apps/tunotes/domain/enharmonic.ts` holds the whole rule. Every activity and the class server use it through `acceptsNote()`.

- **`familiarName()` gives the everyday partner** one letter away: E♯ → F, B♯ → C, C♭ → B, F♭ → E, F𝄪 → G, E𝄪 → F♯, C𝄫 → B♭. The 17 everyday names have no partner, so F♯ and G♭ never stand in for each other. For E𝄪, F♯ is right and G♭ is “Same sound!”
- **`contextualNames()` gives the second names for the board**, a whole family at a time: the four uncommon single accidentals, the seven double sharps or the seven double flats. All buttons of the family can be pressed, also those outside the range. So neither the names nor the active buttons point at the answer.
- **The question decides, not the range.** `noteEntry()` asks for the notes in the question now. Practice adds the next note while Auto Every already accepts it. Uno Says gives the whole reply, because a change from note to note would show which hidden note is the uncommon one.
- **Buttons never move, resize or get replaced.** Only the label changes. A button that loses its place in the question while it has focus stays focused and answers nothing.
- **Records keep the written name.** `Practice` stores F𝄪 as the answer when the student gave G, because version 1 history refuses a correct answer with another name. `lastEquivalent` remembers G for the feedback line only. A page also sends a class the written name, so an older class server understands it.
- **Feedback.** An answer by partner says “Correct! F𝄪 sounds like G.” The exact spelling, a piano key, a fingering and a sung note get ordinary praise.
- **Keyboard.** Up or Down with a letter works as before. With Shift as well it means 𝄪 or 𝄫, and only where the exercise has one. Shift is read from each key event, so the order does not matter and a release outside the page cannot leave it on. Some keyboards do not report three keys at once. The partner’s ordinary keys always work.
- **Solfège follows spelling.** F𝄪 is Fa in traditional fixed Do. Movable Do follows the written degree and its change from the signature.
- **In a class, nothing tells before the class does.** The relay and the Doghouse show “E♯ sounds like F” beside the server’s own “Correct!”. In teacher-led notes it waits until the teacher reveals the answer. Until then the receipt names the button, “F / E♯”, because the written name alone would tell a student who pressed F that the answer was right (`boardName()`).

## One accidental at a time

Every game message and version 1 range holds at most one sharp or flat. **Do not widen the `Accidental` type to add double accidentals.** When we tried, the compiler reported one line, every test passed, and F𝄪 was labelled, stored and drawn as F. Each consumer needs its own reviewed change. Drawing and running exercises have had theirs: a `Preset` pool, a question and an answer use the wider `Spelling`. Storage has not. `storable()` and `fitsStorage()` stand between them: a range with 𝄪 or 𝄫, or in a key past seven signs, can be played, and only a [version 2 range](range-collections.md#version-2) can hold it. `openSaved()` is the one reader for that, from saved work, a link or a class.

`tests/musical-spelling.test.ts` lists every file that may use the spelling module directly. Add a file there only with the change that opens that screen or format. Readers come first: a released version must be able to keep an unfamiliar range safely before any version writes one. Saved ranges, results and history now meet that rule: an unfamiliar row is [set aside, kept unchanged and never simplified](../architecture.md#tunotes-writer-ownership). Links and class messages refuse what they do not know.

[Ranges with individual note choices](range-collections.md) are the first new format, in two versions. Version 2 adds 𝄪, 𝄫 and keys past seven signs. This release reads both. Chromatic Tug writes both. [Links and classes](range-collections.md#sending) carry version 1, and read version 2 before anything sends it.

## Safety net

| Tests | Protect |
|---|---|
| `tests/musical-model-recordings.test.ts` | Notes, history IDs, expansion, eligibility and seeded sequences for every card. All keys and policies. A saved backup and links |
| `tests/musical-model-rules.test.ts` | R1–R20, impossible ranges, transposition and octaves |
| `tests/musical-model-boundaries.test.ts` | The one-accidental contract, staff descriptions, exercise names, and known defects labelled as defects |
| `tests/catalog-history.test.ts` | Links, assignments and progress when a [built-in range changes](range-collections.md#when-a-built-in-range-changes) |
| `tests/tunotes-unread.test.ts` | Saved work this version cannot read survives play, save, reload, export, import and a second tab |
| `tests/tunotes-collections.test.ts` | Ranges with individual note choices: exact notes, safe refusal, no growth, sent whole |
| `tests/sent-ranges.test.ts` | A received range: no Open at the start of Practice or Uno Says, no fingering or mic pitch twice in a row |
| `tests/saved-range-v2.test.ts` | Version 2 ranges: hand-written notes, one stored form, refusal, mixed and damaged records, two tabs, failed import, read from links and classes, sent only with the switch on |
| `scripts/notes-written-ranges-browser-check.mjs` | Version 2 ranges on screen: Practice, Custom, My Presets, games, backup |
| `scripts/tug-releases-rehearsal.mjs` | What earlier releases do with ranges saved from Chromatic Tug. Run by hand; not in the suite |
| `scripts/saved-range-releases-rehearsal.mjs` | What an older release does with a version 2 range. Run by hand; not in the suite |
| `scripts/notes-double-accidentals-browser-check.mjs` | 𝄪 and 𝄫: clear space in every clef and key, speech, text, 12 screen sizes, print and download |
| `tests/accidentals.test.ts` | Printed signs in both contexts, checked by reading every line back |
| `tests/uncommon-accidentals.test.ts` | E♯, B♯, C♭ and F♭: complete keys, buttons, answers, earlier links and history, and what a class receives |
| `tests/contextual-answers.test.ts` | R20: all 35 × 35 name pairs, families, records, every engine, Shift, and refusal to store a double accidental |
| `tests/theoretical-keys.test.ts` | R21 and R22, signatures in five clefs, 21 major scales written both ways, note choices, and refusal to store one |
| `scripts/notes-theoretical-keys-browser-check.mjs` | Signatures on every staff with clear space, and Practice in G♯ major at four sizes |
| `scripts/chromatic-tug-keys-rehearsal.mjs` | The whole path in Chromatic Tug, and that the choice returns. Needs [a build with Tug open](chromatic-tug.md#where-it-is-open) |
| `scripts/notes-contextual-answers-browser-check.mjs` | The board in place at seven sizes, speech, taps, keys, focus, piano, solfège and Uno Says |
| `tests/musical-spelling.test.ts` | All 35 spellings in nine octaves, 21 major scales, transposition, naming and refusals. Agreement between module and adapter |

The [fixture guide](../../tests/fixtures/musical-model/README.md) explains when a recording may change.

## Chromatic solfège

In tuNotes choose **Vocal**, a voice and a random pool, then **Solfège → Movable Do**.
Use 1–7 for Do through Ti. Hold Up or Down before the number to raise or lower
the written degree. The board keeps each degree in one column (B01, B02).
Diatonic practice uses one row. An altered range shows the entire layout, with
unavailable choices disabled by the pool, never by the current question (P01).

| Change | 1 | 2 | 3 | 4 | 5 | 6 | 7 |
|---|---|---|---|---|---|---|---|
| Raised | Di | Ri | | Fi | Si | Li | |
| In key | Do | Re | Mi | Fa | Sol | La | Ti |
| Lowered | | Ra | Me | | Se | Le | Te |

Count letters from the written tonic, then subtract the signature accidental
from the printed pitch's accidental. In F major B♭ is Fa and B♮ is Fi. In G major
F♯ is Ti and F♮ is Te. In C, F♯ and G♭ sound alike but answer Fi and Se (B08).
Blank cells and offsets beyond one semitone have no answer. They prevent a
movable selection. Yard Guard skips unsupported additions when growing the
range. The written tonic stays fixed throughout a drill, including for any Do
reference. For sung feedback use the same pitchSyllable function with the
exercise key. Traditional fixed Do uses letters alone. New movable observations
store doAccidental alongside doLetter so that zero means a natural tonic and
absence preserves historical letter-only grading.

The 36 UIL 1–3 cards keep their original notes. Additional random pitch pools
use the existing level 3 sounding limits for each part, with octave treble for
tenor. C, F and G name the relative major. Start on La when singing minor.
Natural and descending melodic minor use the signature. Harmonic replaces Sol
with Si. Ascending melodic replaces Fa and Sol with Fi and Si. These choices
practice identifying individual notes in random order. They do not play an
ordered scale. The full 17-spelling pool uses C to fit the everyday note board.

The [UIL choir sight-reading criteria](https://www.uiltexas.org/music/concert-sight-reading/choir-sight-reading-criteria)
for Level 5 (6A/5A Varsity) permit relative minor modulation and specify stepwise
approach and departure for the featured alterations. The Level 5 pool adds Fi,
Si, Di and Te to the major notes for isolated recognition. It does not simulate
a UIL piece, enforce melodic motion or prescribe middle school repertoire.
