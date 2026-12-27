# Reading ranges with individual note choices — 2026-12-23

tuNotes reads the [collection format](../architecture/range-collections.md), version 1. Nothing writes or sends one.

## Checks

- **Agreement with the future writer.** One million generated ranges were resolved by this reader and by Chromatic Tug at `8232147`. Every range that both accept gives the same notes, order and history ID. This reader refuses more, only for the documented reasons.
- **One profile, three builds,** Chromium and Firefox. The slice 3a build set 24 such ranges aside. This build opened the 17 readable ones and the student's saved choice without help. Going back to 3a and forward again kept every range, result and history entry. Both builds exported the same bytes.
- **Older student pages.** Pages from before this change joined a room on the current class server and received an assigned collection, which the server normally refuses. In a live Challenge, a range with F♯ and B♭ added was played without them, and a range with F and B removed still asked them. Ranges that start on a black key showed a blank page. Independent practice did not start.
- `tests/tunotes-collections.test.ts`, `scripts/notes-collections-browser-check.mjs` at the four primary viewport profiles in both browsers, and `classroom/collection-range-browser-test.mjs`.

## Not covered

Physical devices were not tested. Nobody has judged these ranges as a musician or in a class. No screen offered them then.

# Saving ranges from Chromatic Tug — 2026-12-26

Chromatic Tug [saves both versions](../architecture/chromatic-tug.md#saving) on beta, and on tuno.cc from the first release after December 26, 2026.

## Earlier releases

`scripts/tug-releases-rehearsal.mjs` used real builds of two releases, with their own offline copies, in Chromium and Firefox. This build saved a G♯ major range (version 2) and an F major one (version 1).

| | `82e9a5a`, on tuno.cc until 2026-12-26 | `81ce5ca`, on tuno.cc since then |
| --- | --- | --- |
| An offline copy with offline work updates, then saves from the Tug | All earlier work is there | All earlier work is there |
| Opens a store with Tug ranges | “Progress couldn’t be saved on this device. You can keep playing. Your progress is still in memory.” and “No saved profiles”. It starts on the first built-in range | Everything opens, with no message. The Tug ranges are kept |
| A round played there | Not kept. The stored work does not change | Kept |
| Imports a backup with Tug ranges | Refused: “Backup contains unsupported fields.” The earlier data stays | Accepted, with the Tug ranges |
| Returns to this build | Everything opens again | Everything opens |
| Two tabs in turn, the older one open first | The older tab says the same after the first Tug range is saved. Nothing is lost | Both save. Nothing is lost |
| A guest's last range from the Tug | Starts on the first built-in range. The choice returns in this build | Opens it |

In both, an older tab that has a range in use writes that range back when it plays. A rename made meanwhile returns to the old name, and a deleted range comes back without its history. For `82e9a5a` this needs a store without note choices, because it cannot save otherwise. This is why [the notes of a preset are never changed in place](../architecture/chromatic-tug.md#saving).

## Not covered

Physical devices were not tested. Nobody has judged the flow as a musician or with students.
