# Ranges with individual note choices

A collection is a range that also adds or removes single spellings, such as “C major, C4 to C5, with F♯ and without B”. tuNotes reads version 1 and [version 2](#version-2). [Chromatic Tug](chromatic-tug.md#saving) writes both where it is open. [Links and classes](#sending) carry both versions whole in Practice and Challenge. Games use version 1 only.

The code for version 1 is `src/apps/tunotes/domain/collection.ts`. It exports the format, its validation and its notes. `src/apps/tunotes/domain/saved-range.ts` reads version 2, and its `storedForm()` is the only writer of both. Editing helpers belong to the screen that edits.

## Format, version 1

A saved range (`PresetSource`) may have one new field. This example is shortened:

```json
"range": ["C4", "C5"], "key": "C major", "content": "lines-and-spaces", "accidentals": "key-only",
"collection": { "version": 1, "linked": true, "bulk": [1], "include": ["B♭"], "exclude": ["E♯", "B♯"] }
```

| Field | Meaning |
|---|---|
| `linked` | `true`: the starting note is the tonic, with the same spelling. `false`: any starting note. The key signature sets the others |
| `bulk` | Optional. Adds every flat (−1), natural (0) or sharp (1) spelling in the span |
| `include`, `exclude` | Spellings without an octave, at most 21 each. `exclude` wins over everything |

A saved range may also name its `instrument`, with or without a collection.

## The notes are part of the format

The same stored source must always give the same written notes in the same order. History, results and links depend on it. **A change to any rule here needs a new version.** Version 2 kept these rules.

1. Start with the key's note on each staff step of `range`. The starting note keeps its accidental in every octave.
2. Remove `exclude`. Add `bulk` and `include` in every octave of the span.
3. When a linked range starts on a black key, added notes are limited by sound, not by staff position. The D♭ and C♯ versions of one range then cover the same sounds.
4. Order by sound, then by staff position. F♯ and G♭ stay two notes.

`range` holds the configured ends. The real lowest and highest notes can differ, so labels use `rangeSpan()`. A name inside shared data is never used to decide a note.

A collection never grows. Adaptive practice and Yard Guard add no notes to it. It cannot be combined with ledger limits, line or space filters, expansion, a missing key or the Custom editor's settings.

## What is refused

| Range | Saved work | Link or class message |
|---|---|---|
| Version 3 or later, an unknown field or an unknown instrument | Kept, “needs a newer version” | Refused with a reason |
| Contradictory or impossible values | Kept, “can’t be opened” | Refused |
| A G♯, D♯ or A♯ major start stored with the A♭, E♭ or B♭ signature | Kept, “can’t be opened” | Refused |

Ranges with E♯, B♯, C♭ or F♭, and C♭ major, were refused until those notes [could be answered](musical-model.md#e-b-c-and-f). They open now with the same notes that Chromatic Tug recorded. A page from before that change still keeps such a saved range and says it needs a newer version. Version 1 did not change.

The last row spells B♯ as C and F𝄪 as G. Real G♯ major needs double accidentals. Chromatic Tug can now [play it](musical-model.md#theoretical-keys), and version 1 cannot hold it. [Version 2](#version-2) can.

## Version 2

Version 2 holds what version 1 cannot: a major key past seven signs, and note choices with 𝄪 or 𝄫. It has the same fields as version 1 and gives notes by the same rules. This is G♯ major from G♯3 to G♯4 with G added and A♯ removed:

```json
{ "id": "custom-1", "name": "G♯ study", "clef": "treble", "range": ["G#3", "G#4"], "content": "lines-and-spaces",
  "key": { "tonic": { "letter": "G", "accidental": 1, "octave": 4 }, "fifths": 8, "mode": "major" }, "accidentals": "key-only",
  "collection": { "version": 2, "linked": true, "include": ["G"], "exclude": ["A♯"] } }
```

Its notes are G♯3 B♯3 C♯4 D♯4 E♯4 F𝄪4 G4 G♯4.

| Field | Rule in version 2 |
|---|---|
| `id`, `name`, `clef`, `instrument` | As in version 1. `instrument` is optional and names an instrument in the catalog |
| `range` | The written start, with at most one sharp or flat, and the key’s own note on the last staff step. Doubles are written `F##5` and `Bbb4` |
| `key` | The major key of any tonic with at most one sharp or flat, from F♭ (−8) to B♯ (12). `fifths` must match the tonic. The tonic always has `"octave": 4`, as version 1 writes it |
| `content`, `accidentals` | Always `lines-and-spaces` and `key-only` |
| `linked`, `bulk` | As in version 1. `bulk` is still −1, 0 or 1, in that order, and is left out when empty |
| `include`, `exclude` | At most 35 spellings in total, now with 𝄪 and 𝄫. Always present, in the order C D E F G A B and, for one letter, 𝄫 ♭ ♮ ♯ 𝄪 |

No other field is allowed.

**Octaves follow the written letter**, as everywhere in tUno. B♯3 sounds like C4 and stays in octave 3. C𝄫4 sounds like B♭3 and stays in octave 4. The limit is octave 8 of the letter, whatever the sound. In a range that is limited by staff position, C4 to C5 therefore includes B𝄪4 and C𝄫4, although both sound outside C4 to C5.

### When a range needs version 2

A range is version 2 if, and only if, at least one of these is true:

1. Its key has more than seven signs. This holds even when none of its notes has a double sign: G♯ A♯ B♯ in G♯ major needs the key.
2. `include` names a double sharp or flat. This holds even when the span leaves that note out, because the choice comes back when the range grows.

**Everything else is version 1.** A double in `exclude` alone does not count. In an ordinary key it removes nothing, so it is left out. In a key past seven signs the key itself decides.

**One range has one stored form.** The version, the end note, the tonic and the order of the lists all follow from the range. A reader does not repair another form. It keeps the record, does not open it and says “can’t be opened”. That includes a version 2 record that version 1 could hold. Such a record can only come from a mistake, and accepting it would give one range two forms with two histories.

A choice that has no effect now, such as removing D♭ in G♯ major, is still a choice. It is stored, as in version 1.

### What reads it

| Place | Version 2 |
|---|---|
| Saved ranges, profile defaults, the selected range, backups | Opened with the exact spelling |
| The range a guest chose last (`tunotes:class-personal-range`) | Opened by Practice and Challenge. Written there where Tug is open |
| Recent instruments | They hold catalog names only, so no range is stored there |
| Practice and Challenge | Played, and recorded under the range where Tug is open. Where it is closed, **nothing about the round is recorded**, and choosing it lasts for the visit |
| Custom editor | Starts a new range in the ordinary key and says so. The saved range stays |
| Uno Says, Yard Guard, Hot Dog Relay, local multiplayer, worksheets | Listed with the reason and not opened. Theoretical keys have never been offered there |
| Practice and Challenge from a link or a class, and the class server | [Sent and read](#sending) with the exact spelling |
| Games, relay turns and local multiplayer from a link or a class | Refused with a reason |

`openSaved()` opens either version from the student’s own storage. `normalizePreset()` still reads version 1 only, and every game goes through it. **Do not teach `normalizePreset()` version 2.** `validateRangeSource()` in `sharing.ts` is the one place that opens version 2 in a link or class message, and only for Practice and Challenge.

**The class server contains `saved-range.ts`.** Until December 2026 a rule and a test kept it out, because nothing could receive version 2. Now the server has to check the notes of a range before it passes them on, with the same reader as the pages. A second reader could disagree with the first. The test now requires the reader and still keeps out `persistence/`, the code that saves a student’s work.

### Practice history

A history or result entry names its key and lists its notes. An entry with a key past seven signs or a double in its list has `2` in its second place, where every earlier entry has `1`:

```json
["custom-1", 2, "treble", "G#", "key-only", ["G♯3", "B♯3", "C♯4", "D♯4", "E♯4", "F𝄪4", "G4", "G♯4"], "practice", false, "letters"]
```

Only an entry with `2` may hold doubles in `pitch` and `answer`, and an entry that does not need `2` may not have it. Answers keep the written name. Whether the student used a [familiar partner](musical-model.md#contextual-answers) is not stored. That would be a new field, and needs its own reader first.

Where Tug is open, rounds write such entries. Where it is closed, they are read and kept, and `NotesStore.records()` stops new ones.

### Kept, never converted

- A record that exists is kept in saved work, exports and imports with the same content. Fields are written in the usual order, as for version 1.
- A record that cannot be opened is kept exactly as found.
- Only an explicit save, or a round on the range being tried, makes a version 2 record. A changed copy of a version 2 range is an unsaved one until the student saves it.

### Pages that do not know version 2

| Page | With a version 2 record in saved work |
|---|---|
| `82e9a5a`, on tuno.cc until 2026-12-26 | **Opens none of the student’s saved work.** It predates step 1 of the [order of release](#order-of-release). It plays from memory and says that progress can’t be saved. The stored data is not changed unless someone chooses to delete all data. An import with such a record is refused, and the earlier data stays |
| Pages with step 1 only, never on tuno.cc | Keeps it, skips it and uses everything else. For a key past seven signs it says “can’t be opened”, not “needs a newer version” |

Version 1 collections have the same effect there. `81ce5ca`, on tuno.cc since 2026-12-26, opens and keeps both. A forgotten tab from before it is enough to show the first row. The student loses only what they do in that old tab. [What each release did](../validation/tunotes-collections.md).

## Sending

`src/shared/sharing/sending.ts` holds what tUno puts into new links and class activities. The pages and the class server share it.

| Switch | Data | Now |
|---|---|---|
| `completeKeys` | E♯, B♯, C♭, F♭ and C♭ major in a class’s tuNotes ranges. Links and games have always had them | On |
| `noteChoices` | Version 1 ranges: links, class launches, projector demos, prepared lessons and a student’s own range in a class activity | On |
| `doubles` | Version 2 ranges, in Practice and Challenge only | On |

- **Whole or not at all.** `requireSendable()` stops a link. `requireClassSendable()` stops a class launch, a demo or a prepared lesson, and the class server repeats it. Each gives a reason. Nothing shortens or respells a range.
- Both tuno.cc and its class server reported `5fbe8726` with the `range-collection-2` reader before the maintainer approved sending on 2026-12-29. The person who opens a link cannot be asked first what their page reads. A page that is older refuses the range and says so.
- **Turning a switch off stops new sending only.** Links, rooms and saved lessons that already hold such a range keep working. See [rolling back](class-formats.md#rolling-back).
- **Older class servers shortened tuNotes launches.** So the class server tells the teacher’s page what it sends, as `classMode.sends`. Without that list, the page refuses such a range: “Class Mode is updating, so this range can’t be sent right now.” This can happen for a few minutes during a release, because the site and the class server are deployed separately.
- **A student’s own range stays on the device** in Practice, Challenge, Uno Says and Yard Guard. In Hot Dog Relay it goes to the class server, which deals from it and returns it only to that student. `personalRange()` offers it where the activity can play it.
- **A range from a link or a class never replaces the student’s own.** Practice plays it under the ID `receivedRange` and does not keep it.
- **A link has one form.** Whoever wrote the range, `storedForm()` writes it.

`82e9a5a` refuses a link with note choices and says that the activity could not be loaded. `81ce5ca` and later open it. Both were checked with real builds.

## Built-in instrument ranges

[`presets.ts`](../../src/apps/tunotes/domain/presets.ts) holds the values.

- **They are teaching choices.** A band director chose them. Do not invent ranges or work them out by formula.
- **The full range is a limit.** Adaptive can grow up to it. It is not a range to choose.
- **String Big 5 sets** start on each of the four open strings and use the first five notes of that string's major scale.
- **Mallet Percussion** keeps the internal ID `keyboards`, so saved progress and links still work.

## When a built-in range changes

A link, a class assignment and a prepared lesson name a built-in range by its ID and carry its whole definition. Saved progress counts Adaptive steps toward its full range. All of them outlive a change to the catalog.

| Change | What to do | What an earlier link does |
|---|---|---|
| Name only | Nothing | Opens with the new name |
| Full range | Copy the old definition to `src/apps/tunotes/domain/catalog-history.ts` in the same change | Opens with the same notes, and Adaptive grows by the steps that were sent |
| Notes, key or clef | The same | Opens with the same notes, steps, clef and its old name, because the new name could be wrong for them |
| ID | Never change, reuse or remove one | |

- **A range is recognized by its music**, not by the name in a link. A definition that tUno never had is refused, so a sender cannot invent a full range.
- **Saved progress past a smaller limit stays.** Notes past the limit are kept in the history and not asked. The other direction does not run ahead to fill their steps: Adaptive continues with the notes the student has met (`fittingLearning()`).
- **New notes are a new exercise.** Progress on the old notes stays in saved work and does not carry over to the new ones.
- **Pages of the release before the change** do not know the new definition. They refuse it, and a class [holds them](class-formats.md#getting-a-page-up-to-date) with a way to update.
- **Fingering charts are not covered.** A Yard Guard link with Adaptive records the steps that its chart can play. A chart with more or fewer notes needs its own rule before it changes.

`tests/catalog-history.test.ts` opens every recorded definition, and runs a copy of the source with a changed catalog. No definition has changed yet, so the list is empty.

## Order of release

1. Keep unreadable rows safe. Done in slice 3a.
2. Read version 1. Done in slice 3b.
3. Read version 2. Done in slice 9D.
4. Turn on writing. Done for beta in slice 9E, with [one switch](chromatic-tug.md#where-it-is-open). All three readers reached tuno.cc on 2026-12-26. The maintainer opened it for tuno.cc the same day, from the next release.

## Protection

- `tests/tunotes-collections.test.ts`, with ranges and links [written by Chromatic Tug's own code](../../tests/fixtures/musical-model/README.md), and `tests/sent-ranges.test.ts` for how a received range is played.
- `tests/saved-range-v2.test.ts`, with [version 2 records entered by hand](../../tests/fixtures/musical-model/README.md) from this page, not made by the reader.
- `tests/tug-saving.test.ts` and `scripts/tug-saving-rehearsal.mjs` for writing, renaming, deleting, history, backups and failed saves.
- `scripts/tug-releases-rehearsal.mjs`, with real builds of earlier releases, offline copies and two tabs in turn. `classroom/tug-class-browser-test.mjs` for the class.
- `scripts/notes-collections-browser-check.mjs`, `scripts/notes-written-ranges-browser-check.mjs` and `classroom/collection-range-browser-test.mjs`.
