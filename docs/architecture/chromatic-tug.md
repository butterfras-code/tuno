# Chromatic Tug preview

Run `npm run dev:official`, open [the local preview](http://127.0.0.1:5173/notes/?tug&theme=sunny), then use Practice → Choose Notes. Run `node scripts/chromatic-tug-dev-rehearsal.mjs` and `node scripts/chromatic-tug-geometry.mjs` against that server. Repeat the geometry check with `TUNO_BROWSER=firefox`. The conditional import in [practice-view.ts](../../src/apps/tunotes/ui/practice-view.ts) is limited to personal Practice outside a room. The Cloudflare Pages preview for `feature/tunotes-chromatic-tug` enables it by default at `/notes/`. Hosted dev and production always keep the standard chooser, even with `?tug`. Run `node scripts/chromatic-tug-gate.mjs` against an ordinary hosted build, or add `--local` to check the default local route while the dev server runs. Both checks apply a classic custom range and verify that no collection field is written. The existing configurator remains available through Presets / Custom. Changes stay in the dialog until Apply or Practice.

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

A draft may be empty or ahead of the reader. Undo restores its configured fields without requiring a playable pool. The preview explains the block and disables Apply and Practice until normalization succeeds. D♯, G♯ and A♯ major require true tonic storage, double accidentals in exercises and compatible answers. The compact staff can already draw and describe them, but the dialog never asks it to. No borrowed signature leaves the dialog. All 15 conventional major keys use the shared single-accidental model. The answer board can now include E♯, B♯, C♭ and F♭ from the key or from individual choices. The staff uses the shared printed-accidental rule for a continuous range. Never remove an unsupported note to make a range playable.

An incompatible method stays selected with an explanation. Existing fingering, microphone, solfège and activity sequencing policies still apply. An edited collection has no implicit expansion.

## Compatibility and rollout

- Saved sources use schema 7. Keep instrument IDs, ordering, fingerprints and unreadable records through the shared store. The classic editor starts a separate range when it cannot edit individual choices. Protected IDs remain reserved.
- The writer is for local development and this feature branch’s Pages preview only. Keep released creation off until compatible readers have reached supported clients and Workers, offline upgrades are verified, and musical acceptance is complete.
- Keep the shared sending guard for links, launches, demonstrations and prepared lessons until classroom capability negotiation is approved. A successful local round trip does not establish mixed-version safety.

The [asset inventory](../licensing/asset-inventory.md#chromatic-tug-local-study) records the official study. Clicking or tapping the character advances to the next visible ruler stop without changing the starting pitch. At the last stop the character reacts without changing the range or undo history. The scene owns input, timing, tension and rope geometry. The round toy rotates with the braid around an upright number. The grid shares the count row with Done and the restore action while editing. Short landscape screens place the pitch grid and yard side by side. The glowing rainbow travels toward the handle when the resolved written notes include a spelling outside the current key. Exclusions alone leave a diatonic rope plain. An addition that becomes diatonic or moves out of range stays saved and can bring back the rainbow when it becomes chromatic again. Reduced motion keeps the colors and glow still. The pose supplies the jaw anchor and layers. Official builds currently use Percy regardless of buddy preference. Uno, Trooper, Daisy and Ollie need dedicated tug poses with tested anchor paths, and the two art families need separate review. Community uses Pip.

## Result screen

The same switch shows [a matching result screen](round-outro.md) after personal Practice. It reuses the scene with fixed goals in place of the ruler.
