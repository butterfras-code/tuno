import type { PresetSource } from './presets.ts';

/** Definitions that built-in ranges had in earlier releases. Links, class assignments, prepared lessons and saved
 * progress made with one keep its exact notes and its own full range.
 *
 * Before changing the clef, notes, key or full range of a built-in range, copy its complete old definition here.
 * `tests/fixtures/musical-model/catalog-v1.json` has them. Only a new name needs no entry: a range is recognized by
 * its music. Never remove or edit an entry, and never give its ID to another range.
 * See docs/architecture/range-collections.md#when-a-built-in-range-changes. */
export const earlierDefinitions: readonly PresetSource[] = [];
