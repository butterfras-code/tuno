# Reading ranges with individual note choices — 2026-12-23

tuNotes reads the [collection format](../architecture/range-collections.md), version 1. Nothing writes or sends one.

## Checks

- **Agreement with the future writer.** One million generated ranges were resolved by this reader and by Chromatic Tug at `8232147`. Every range that both accept gives the same notes, order and history ID. This reader refuses more, only for the documented reasons.
- **One profile, three builds,** Chromium and Firefox. The slice 3a build set 24 such ranges aside. This build opened the 17 readable ones and the student's saved choice without help. Going back to 3a and forward again kept every range, result and history entry. Both builds exported the same bytes.
- **Older student pages.** Pages from before this change joined a room on the current class server and received an assigned collection, which the server normally refuses. In a live Challenge, a range with F♯ and B♭ added was played without them, and a range with F and B removed still asked them. Ranges that start on a black key showed a blank page. Independent practice did not start.
- `tests/tunotes-collections.test.ts`, `scripts/notes-collections-browser-check.mjs` at the four primary viewport profiles in both browsers, and `classroom/collection-range-browser-test.mjs`.

## Not covered

Physical devices were not tested. Nobody has judged these ranges as a musician or in a class. No screen offers them yet.
