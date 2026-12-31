# Chromatic Tug

## Where it is open

[`scripts/chromatic-tug-switch.mjs`](../../scripts/chromatic-tug-switch.mjs) is the only place that decides. It covers the chooser, its [result screen](round-outro.md) and saving from it.

Tug is open in every build: local builds, `npm run dev`, the previews of every branch, beta.tuno.cc and tuno.cc. It opens on tuno.cc with the first release after December 26, 2026, on the maintainer's decision. New work assumes it. Build nothing new around the older range chooser, which remains only where Tug does not reach yet: games, class activities, shared links and note-names-only setups.

**To close Tug on tuno.cc, change `openOnProduction` to `false`.** Nothing else can be closed. Cloudflare Pages builds each branch separately, so `CF_PAGES` and `CF_PAGES_BRANCH` tell the same commit apart. The class Worker serves no pages and has no part in this. A closed build leaves the screens out of its files. `release.json` says which it is, as `chromaticTug`, and the address `?tug` changes nothing.

`tests/chromatic-tug-switch.test.mjs` checks every place and that a closed build contains none of the code. `scripts/chromatic-tug-gate.mjs open|closed` checks one build, or a deployed site with `TUNO_URL`.

## In the tuNotes workspace

Open `/notes/`. Practice and Challenge share one live editor. Its initial range is the shell's actual selection, including the keyless treble default. **Reset** still offers the five notes in F. **Presets / Custom** retains the ordinary chooser, including its guidance about individual note choices. Shared links, class activities, games and note-names-only setups keep their existing entry paths.

- The rope and sentence preview the written selection. The original Input control and sentence use the same answer controller. An unavailable combination blocks Start and explains why. There is one editor, always on the setup screen. A draft lasts until a round starts; **Last range** and **Undo** go back. Save, rename and delete are explicit storage operations.
- Start commits through the preset setup and launches the existing engine. The staff already names every note, so personal Practice starts without the beginner introduction. Shared and class activities still offer it. The first fingering warm-up still runs. Assigned introductions, timing, scoring, adaptive learning and the answer surface belong to the existing controllers. **Change notes** returns to the live selection after Practice, leaving a temporary tricky-note run behind.
- Multi Player takes the solo notes once for Player 1. Each seat then owns its range. An incompatible spelling remains visible with Start disabled. Copy, the shared answer method, the play style and Challenge rules belong to the roster. Returning to solo leaves the roster alone. A new roster starts with Pass and Play when a pair will not fit.
- The sentence comes first: who plays and how to answer, then which notes. It is centered, with **Presets / Custom** at the end of its first line. It takes three lines wherever three fit, and more on narrow phones. Each field is as tall to a finger as its line (`--line`: 40px on touch screens, 34px or more with a mouse), and only its outline is slimmer (`--color-height`). Lines touch and never overlap, so a tap belongs to one field. Fields keep fixed widths, so a pull never wraps a line or moves the rope.
- One Start button, placed by the screen in CSS (`.tug-layout`). It is as tall as elsewhere in tuNotes in every mode, and never names the instrument, because the sentence already does. On computers and tablets it stands to the right of the sentence. A computer window too narrow for that gives it a line of its own above the sentence. On phones it stays over the bottom right corner, by the thumb, and settles below the mode choices at the end of the page. There it steps aside while the student touches the rope or the note grid, opens the key or size list, or types a size, and returns 0.7 seconds after the finger lifts. A phone held sideways gives it a row of its own along the bottom, since it would cover settings there. Its place in the reading order never changes.
- One row sits right above the music, left aligned with it: the name of the range, the number of notes, **Last range**, **Undo** and **Reset**. Key signature or On notes, Labels and **Edit notes** are part of the music, so they sit inside its panel.
- Percy belongs to the rope, so the scene has no change-buddy button. The practice buddy is chosen in **Appearance**, at the bottom of every page, or beside the buddy during a round.
- Two colors have a meaning on the setup:

  | Color | Meaning |
  | --- | --- |
  | Gold | Go: Start, and nothing else |
  | Green (the theme's accent) | Configure: an outline for a field or a choice that is off, solid for the choice that is on and for the input half of Start |

  The words and pressed states say the same without color. A green ring marks the starting note, the first thing the sentence sets.
- Music always lies on paper (`.tug-paper`), in every theme. Inside it the theme's colors become the paper's (`--music-*`), so notes, staff lines and labels never depend on a dark page behind them. `tug-contrast-browser-check.mjs` measures the pixels behind them in setup, the key list, editing, a pull, results and an Entry Ticket: at least 4.5 to 1 for words and 3 to 1 for notation.
- Practice, Challenge and Multi Player all put their mode choices below the rope. **Try fingerings** and **Try slide positions** are in **Input → Fingering**.
- See P02, P06, P11 and B06 in the [canon](../pedagogy.md).

Make a build for the rehearsals. Each starts its own server:

```sh
npm run build:official
node scripts/tug-workspace-rehearsal.mjs
node scripts/tug-saving-rehearsal.mjs
node scripts/chromatic-tug-keys-rehearsal.mjs
node scripts/chromatic-tug-geometry.mjs
node scripts/chromatic-tug-redraw.mjs
node scripts/chromatic-tug-dev-rehearsal.mjs
node scripts/round-outro-rehearsal.mjs
```

Where Start sits, and how it steps aside for the rope, is in `tug-start-browser-check.mjs`, which releases run. The same check walks the settings by keyboard: focus always stops clear of Start.

A pull never moves the rope. The rows above it keep their height until the pull is over, and a message lies over the next row meanwhile. Save fits on the line it joins at every width. `tug-pull-browser-check.mjs` pulls at widths from 320 to 1920, on short screens too, with long names and messages.

`TUNO_BROWSER=firefox` runs them in Firefox, except the `dev` one. `TUNO_HOSTED=<folder>` uses another build, and `TUNO_URL=http://127.0.0.1:5173` a running dev server.

## In an Entry Ticket

[Entry Ticket](board.md) on Show & Tail opens Tug in a window with **Apply** and **Cancel**, for one part at a time. [ticket-tug.ts](../../src/board/ticket-tug.ts) supplies the window, an in-memory store and the part’s current notes. The range belongs to the board. It never reads or changes a range saved in tuNotes, unlike [Rhythm Craft](rhythm-craft-melody.md), which shares that range on purpose.

The host passes `only`, because the ticket has already chosen the part. Tug then leaves out the part and answer menus, **Presets / Custom**, **Save…** and the choice between a key signature and signs on the notes, which a ticket always reads with its signature. **Reset** returns to the notes the window opened with. `refuse` says why the ticket cannot use a range, such as one past the instrument’s written range, and **Apply** waits. Keys past seven signs and double sharps or flats are refused too, as in Multi Player. In a build with Tug closed, Setup offers a size and a concert key instead, and still opens boards made with Tug.

## Saving

| Step | What happens |
| --- | --- |
| Try a range | It is played from one working place, `custom-tug`. It is recorded there and returns as the last range used. It is not a preset, and it never replaces the student's Custom range |
| Save… | Adds a preset with a name. Nothing else makes one. The short runs of the result screen stay temporary |
| Change a saved range | The changed notes are an unsaved range. Saving them adds another preset |
| Rename… | Changes the name only |
| Delete… | After a question, removes the preset with its scores and history, in one stored step |

**The notes of a preset are never changed in place.** A page from an earlier release that is still open writes back the range it knows. In place, that would silently undo the student's edit. For the same reason, such a page can bring back an old name or a deleted range, without its history. It loses nothing.

A list with 100 ranges is full. A range that is not saved can still be played, but it has no place, so its score is not kept, and the Tug says so. When storage fails, the Tug shows the store's own message and the stored work stays as it was.

`storedForm()` in [saved-range.ts](../../src/apps/tunotes/domain/saved-range.ts) is the only writer. See [the stored form](range-collections.md#version-2).

## Written span and collection

[Range operations](../../src/apps/tunotes/domain/tug-range.ts) use semitones for transposition, staff positions for size, and a separate major signature. Unlinking holds the other control fixed. Relinking chooses the key from the written start. A new subject takes its catalog starter and compatible input. The initial Soprano example uses five notes from F4. Instrument transposition, fingering maps and the catalog remain authoritative.

A preset's optional [collection](../../src/apps/tunotes/domain/collection.ts) version 1 stores link state and two disjoint lists of spelling overrides. For example, adding F♯ and removing G from F major uses

```json
{"version":1,"linked":true,"include":["F♯"],"exclude":["G"]}
```

The optional `bulk` array holds independent rows (−1 for flats, 0 for naturals, 1 for sharps). No active rows is the default for older collections. The grid starts with the key and linked or unlinked start, adds the enabled rows and explicit inclusions, then applies exclusions. Turning off a row removes only that rule. Moving the span or changing the key resolves the same rules again. **Use notes in key** clears rows and both lists without changing the link.

The two range fields retain the logical span even when an endpoint is excluded. The starting spelling repeats each octave. Other positions follow the signature unless overridden. A spelling outside the current span remains available when the range grows. Counts, generated titles, endpoint cards, summaries and Practice questions use the resulting written pool. For example, adding F♯ to eight positions from F4 in F major preserves the configured F4–F5 span and selects ten notes from F4 through F♯5. The amber ring follows the configured starting pitch if it is still selected. Distinct spellings can share one sounding pitch. The compact staff is a view of that pool. It never supplies the exercise.

## Reader boundary

The [Slice 3b contract](range-collections.md) owns validation, staff steps, pitch order and answerability. [Editing helpers](../../src/apps/tunotes/domain/tug-edits.ts) change rules only. A linked change between supported enharmonic tonics exchanges the corresponding inclusion and exclusion names. Bulk rows keep their named accidentals. The three-position F♯4 and G♭4 examples preserve sound. The preview matches respelled notes by sound, moves pitches on transposition, fades changed key context and reveals new selections. Reduced motion skips these transitions.

A draft may be empty or ahead of the reader. Undo restores its configured fields without requiring a playable pool. The preview explains the block and disables Apply and Practice until normalization succeeds. No borrowed signature leaves the dialog. G♯, D♯ and A♯ major keep their own tonic and double sharps. All 15 conventional major keys use the shared single-accidental model. The answer board can now include E♯, B♯, C♭ and F♭ from the key or from individual choices. The staff uses the shared printed-accidental rule for a continuous range. Never remove an unsupported note to make a range playable.

An incompatible method stays selected with an explanation. Existing fingering, microphone, solfège and activity sequencing policies still apply. An edited collection has no implicit expansion.

## Compatibility and rollout

- Saved sources use schema 7. Keep instrument IDs, ordering, fingerprints and unreadable records through the shared store. The classic editor starts a separate range when it cannot edit individual choices. Protected IDs remain reserved.
- Readers for both stored versions reached tuno.cc on 2026-12-26 in `81ce5ca`. Writing is on for beta, and for tuno.cc from the next release. The [release check](../validation/tunotes-collections.md) covers pages from before that release. The maintainer decided on 2026-12-26 to open it on tuno.cc.
- Ranges with note choices are sent whole, to classes and in links. Ranges with doubles or a key past seven signs stay here until [their switch](range-collections.md#sending) is on. In a game that cannot play a student's own range, the student is told and chooses another.

The [asset inventory](../licensing/asset-inventory.md#chromatic-tug-local-study) records the official study. Clicking or tapping the character advances to the next visible ruler stop without changing the starting pitch. At the last stop the character reacts without changing the range or undo history. The scene owns input, timing, tension and rope geometry. The round toy rotates with the braid around an upright number. The grid shares the count row with Done and the restore action while editing. Short landscape screens place the pitch grid and yard side by side. The glowing rainbow travels toward the handle when the resolved written notes include a spelling outside the current key. Exclusions alone leave a diatonic rope plain. An addition that becomes diatonic or moves out of range stays saved and can bring back the rainbow when it becomes chromatic again. Reduced motion keeps the colors and glow still. The pose supplies the jaw anchor and layers. Official builds currently use Percy regardless of buddy preference. Uno, Trooper, Daisy and Ollie need dedicated tug poses with tested anchor paths, and the two art families need separate review. Community uses Pip.

## Result screen

The same switch opens [a matching result screen](round-outro.md) after personal Practice and answered solo Challenges. It reuses the scene with fixed goals in place of the ruler.
