# Saved work this version cannot read — 2026-12-23

One saved range, result or history context that this version cannot read no longer hides the rest of a student's work. It stays in storage unchanged. The [storage contract](../architecture.md#tunotes-writer-ownership) gives the rules.

## Before

A newer tuNotes could save one range that an older open tab, or a rolled-back release, did not understand. The older version then showed no profiles or ranges, could not save, and offered to delete the saved data. Any later slice of the [musical model](../architecture/musical-model.md) that writes a new kind of range would have caused this.

## Checks

- `tests/tunotes-unread.test.ts`: identical content for today's saved work; survival through play, save, reload, export and import; result IDs; two tabs; shared links; full lists; repeated and built-in IDs; edits beside a set-aside range with the same ID, stored in either order; newer and damaged messages; refusals.
- `scripts/notes-unread-browser-check.mjs`, Chromium and Firefox at the four primary viewport profiles: the message on setup, in My Presets, in Profiles and backups and before an import; a saved name that contains HTML; practice on the stand-in range; no replaced choice.
- Two production builds in one browser profile, Chromium and Firefox: the build before this change, this build, then the earlier build again. Opening changed no stored byte, exports were identical, and the earlier build continued to play and save.

## Changed meaning

Before, one damaged record refused a whole schema 7 backup. Now the backup opens, the damaged record is set aside, and the player reads what was set aside before confirming the import.

## Not covered

An unknown field on a profile, or on the whole file, still refuses the file. Physical devices were not tested.
