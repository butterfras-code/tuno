# Ranges with individual note choices

A collection is a range that also adds or removes single spellings, such as “C major, C4 to C5, with F♯ and without B”. tuNotes can **read** this format, version 1. No released screen creates one, and nothing sends one. Chromatic Tug will be the first writer.

The code is `src/apps/tunotes/domain/collection.ts`. It exports the format, its validation and its notes. Editing helpers belong to the screen that edits.

## Format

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

The same stored source must always give the same written notes in the same order. History, results and links depend on it. **A change to any rule here needs version 2.**

1. Start with the key's note on each staff step of `range`. The starting note keeps its accidental in every octave.
2. Remove `exclude`. Add `bulk` and `include` in every octave of the span.
3. When a linked range starts on a black key, added notes are limited by sound, not by staff position. The D♭ and C♯ versions of one range then cover the same sounds.
4. Order by sound, then by staff position. F♯ and G♭ stay two notes.

`range` holds the configured ends. The real lowest and highest notes can differ, so labels use `rangeSpan()`. A name inside shared data is never used to decide a note.

A collection never grows. Adaptive practice and Yard Guard add no notes to it. It cannot be combined with ledger limits, line or space filters, expansion, a missing key or the Custom editor's settings.

## What is refused

| Range | Saved work | Link or class message |
|---|---|---|
| A later version, an unknown field or an unknown instrument | Kept, “needs a newer version” | Refused with a reason |
| Contradictory or impossible values | Kept, “can’t be opened” | Refused |
| A G♯, D♯ or A♯ major start stored with the A♭, E♭ or B♭ signature | Kept, “can’t be opened” | Refused |

Ranges with E♯, B♯, C♭ or F♭, and C♭ major, were refused until those notes [could be answered](musical-model.md#e-b-c-and-f). They open now with the same notes that Chromatic Tug recorded. A page from before that change still keeps such a saved range and says it needs a newer version. Version 1 did not change.

The last row spells B♯ as C and F𝄪 as G. Real G♯ major needs double accidentals. Chromatic Tug can now [play it](musical-model.md#theoretical-keys), and version 1 cannot hold it. Saving it needs version 2, read by released pages before any page writes it.

## Nothing sends one yet

`requireSendable()` in `src/shared/sharing/activity-link.ts` stops links, class launches, projector demos and prepared lessons. The class server repeats the check. Saving, exporting and importing a range that already exists is allowed: it preserves the student's work. In Hot Dog Relay a student's own range still goes to the class server, which deals from it and returns it only to that student.

The class server is deployed separately from the site. Deploy it with this change, or its repeat check is missing and the relay refuses such a range.

Before removing it, every page that can receive a range has to refuse what it cannot read. Student pages now validate an assigned range and ask for a refresh. **Pages from before this change do not.** In a live Challenge they ignore `collection` and practice different notes. Class Mode now [knows what each joined page can read](class-formats.md) and holds back what it cannot. The safeguards stay until the maintainer approves sending.

## Order of release

1. Keep unreadable rows safe. Done in slice 3a.
2. Read version 1. Done in slice 3b.
3. Turn on writing, after both are released and students have had time to update.

## Protection

- `tests/tunotes-collections.test.ts`, with ranges and links [written by Chromatic Tug's own code](../../tests/fixtures/musical-model/README.md).
- `scripts/notes-collections-browser-check.mjs` and `classroom/collection-range-browser-test.mjs`.
