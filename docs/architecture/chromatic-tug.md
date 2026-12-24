# Chromatic Tug preview

Run `npm run dev:official`, open [the local preview](http://127.0.0.1:5173/notes/?tug&theme=sunny), then use Practice → Choose Notes. Run `node scripts/chromatic-tug-dev-rehearsal.mjs` against that server. The conditional import in [practice-view.ts](../../src/apps/tunotes/ui/practice-view.ts) is limited to personal Practice outside a room. The Cloudflare Pages preview for `feature/tunotes-chromatic-tug` enables it by default at `/notes/`. Other hosted branches, including production, keep the standard chooser. The existing configurator remains available through Presets / Custom. Changes stay in the dialog until Apply or Practice.

## Written span and collection

[Range operations](../../src/apps/tunotes/domain/tug-range.ts) use semitones for transposition, staff positions for size, and a separate major signature. Unlinking holds the other control fixed. Relinking chooses the key from the written start. A new subject takes its catalog starter and compatible input. The initial Soprano example uses five notes from F4. Instrument transposition, fingering maps and the catalog remain authoritative.

A preset's optional [collection](../../src/apps/tunotes/domain/collection.ts) version 1 stores link state and two disjoint lists of spelling overrides. For example, adding F♯ and removing G from F major uses

```json
{"version":1,"linked":true,"include":["F♯"],"exclude":["G"]}
```

The optional `bulk` array holds independent rows (−1 for flats, 0 for naturals, 1 for sharps). No active rows is the default for older collections. The grid starts with the key and linked or unlinked start, adds the enabled rows and explicit inclusions, then applies exclusions. Turning off a row removes only that rule. Moving the span or changing the key resolves the same rules again. **Use notes in key** clears rows and both lists without changing the link.

The two range fields retain the logical span even when an endpoint is excluded. The starting spelling repeats each octave. Other positions follow the signature unless overridden. A spelling outside the current span remains available when the range grows. Counts, generated titles, endpoint cards, summaries and Practice questions use the resulting written pool. For example, adding F♯ to eight positions from F4 in F major preserves the configured F4–F5 span and selects ten notes from F4 through F♯5. The amber ring follows the configured starting pitch if it is still selected. Distinct spellings can share one sounding pitch. The compact staff is a view of that pool. It never supplies the exercise.

Linked respelling exchanges individual edits. Active bulk rows continue to select their named accidentals in the new spelling. A change of tonic spelling exchanges the corresponding names in the inclusion and exclusion lists. For common enharmonic pairs, additions repeat from the first sound up to the next degree beyond the range, so changing staff positions cannot shift an edit by an octave.

D♯, G♯ and A♯ major use the prototype’s simplified spelling. The equivalent flat key supplies the intervals internally. The written collection spells black keys with sharps. Respelling keeps the selected notation mode. Key signature mode engraves the sharp key with double sharps where required and cancels them locally for simplified notes. On notes mode places accidentals beside the notes. For example, G♯3 major starts G♯3 A♯3 C4 C♯4 D♯4 F4 G4 G♯4. This lets two degrees share a letter and avoids double sharps in the answers. The saved range fields still describe the logical staff span, so use the resolved pitches for visible endpoints. F♯ and C♯ major retain their standard signatures and required E♯ and B♯ spellings.

An incompatible answer method blocks launch and stays selected until the student changes the method or repairs the range. The note-name board for collections has a row for each accidental, including key-required C♭ and E♯.

## Compatibility and rollout

- Existing sources omit the field and follow the original normalization path. The graphical editor retains compatible boundaries. Replacing individual spelling settings requires explicit confirmation. Disjoint, keyless and multi-clef imports keep their source until deliberately converted.
- Backup schema 7 and the existing range and activity envelopes remain in use. The last personal range, saved presets, profiles, shared activities and the classroom adapter carry the same source. The separate recent-instrument shortcuts still resolve catalog IDs only. Validators reject unknown collection versions, duplicate or conflicting spellings, incompatible legacy modifiers and empty pools. Portable ranges must match the regenerated pool and expansion plan.
- Practice and Challenge use the same resolved notes. There is no implicit expansion beyond an explicitly edited span. Existing observation and scoring identifiers are unchanged. The scene and character add no stored settings.
- Older strict readers can reject a new source. Before enabling creation beyond development, distribute compatible client and Worker readers first, refresh offline clients, and verify edited links and backups on the supported versions. Keep older sources unmodified. Never strip overrides to force an import. A rollout to older, incompatible readers would need a version negotiation or upgrade prompt.

The [asset inventory](../licensing/asset-inventory.md#chromatic-tug-local-study) records the official study. Clicking or tapping the character advances to the next visible ruler stop without changing the starting pitch. At the last stop the character reacts without changing the range or undo history. The scene owns input, timing, tension and rope geometry. The round toy rotates with the braid around an upright number. The grid shares the count row with Done and the restore action while editing. Short landscape screens place the pitch grid and yard side by side. Spelling overrides turn the braid into a glowing rainbow that travels toward the handle. Reduced motion keeps the colors and glow still. The pose supplies the jaw anchor and layers. Official builds currently use Percy regardless of buddy preference. Uno, Trooper, Daisy and Ollie need dedicated tug poses with tested anchor paths, and the two art families need separate review. Community uses Pip.
