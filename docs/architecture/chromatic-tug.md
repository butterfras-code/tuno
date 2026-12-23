# Chromatic Tug preview

Run `npm run dev:official`, open [the local preview](http://127.0.0.1:5173/notes/?tug&theme=sunny), then use Practice → Choose Notes. Run `node scripts/chromatic-tug-dev-rehearsal.mjs` against that server. The conditional import in [practice-view.ts](../../src/apps/tunotes/ui/practice-view.ts) is limited to local development and personal Practice outside a room. The existing configurator remains available through Presets / Custom. Changes stay in the dialog until Apply or Practice.

## Written span and collection

[Range operations](../../src/apps/tunotes/domain/tug-range.ts) use semitones for transposition, staff positions for size, and a separate major signature. Unlinking holds the other control fixed. Relinking chooses the key from the written start. A new subject takes its catalog starter and compatible input. The initial Soprano example uses five notes from F4. Instrument transposition, fingering maps and the catalog remain authoritative.

A preset's optional [collection](../../src/apps/tunotes/domain/collection.ts) version 1 stores link state and two disjoint lists of spelling overrides. For example, adding F♯ and removing G from F major uses

```json
{"version":1,"linked":true,"include":["F♯"],"exclude":["G"]}
```

The two range fields retain the logical span even when an endpoint is excluded. The starting spelling repeats each octave. Other positions follow the signature unless overridden. A spelling outside the current span remains available when the range grows. Counts and playback use the resulting written pool. Distinct spellings can share one sounding pitch. The compact staff is a view of that pool. It never supplies the exercise.

D♯, G♯ and A♯ starts use the corresponding flat major signature and show the requested sharp on each tonic. This preserves major intervals without double sharps. The leading tone and tonic can share a letter. This mixed spelling needs musician review. An incompatible answer method blocks launch and stays selected until the student changes the method or repairs the range. The note-name board for collections has a row for each accidental, including key-required C♭ and E♯.

## Compatibility and rollout

- Existing sources omit the field and follow the original normalization path. The graphical editor retains compatible boundaries. Replacing individual spelling settings requires explicit confirmation. Disjoint, keyless and multi-clef imports keep their source until deliberately converted.
- Backup schema 7 and the existing range and activity envelopes remain in use. The last personal range, saved presets, profiles, shared activities and the classroom adapter carry the same source. The separate recent-instrument shortcuts still resolve catalog IDs only. Validators reject unknown collection versions, duplicate or conflicting spellings, incompatible legacy modifiers and empty pools. Portable ranges must match the regenerated pool and expansion plan.
- Practice and Challenge use the same resolved notes. There is no implicit expansion beyond an explicitly edited span. Existing observation and scoring identifiers are unchanged. The scene and character add no stored settings.
- Older strict readers can reject a new source. Before enabling creation beyond development, distribute compatible client and Worker readers first, refresh offline clients, and verify edited links and backups on the supported versions. Keep older sources unmodified. Never strip overrides to force an import. A rollout to older, incompatible readers would need a version negotiation or upgrade prompt.

The [asset inventory](../licensing/asset-inventory.md#chromatic-tug-local-study) records the official study. The scene owns input, timing, tension and rope geometry. The pose supplies the jaw anchor and layers. Official builds currently use Percy regardless of buddy preference. Uno, Trooper, Daisy and Ollie need dedicated tug poses with tested anchor paths, and the two art families need separate review. Community uses Pip.
