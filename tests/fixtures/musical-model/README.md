# Musical model safety net

These fixtures protect how tUno spells, sounds, stores and sequences notes while the model underneath changes. [The musical model](../../../docs/architecture/musical-model.md) explains the rules.

| File | Source | May it change? |
|---|---|---|
| `reference.json`, `spelling.json` | Entered by hand by reading music, not code | Only to correct or add a musical fact |
| `recorded.json` | Recorded from `dev` `2382cd8` before the spelling module existed | Only with an intended behavior change, in the same commit |
| `saved-work-v7.json` | A backup in the current format, written once by `dev` `2382cd8` | Never. Add a new file for a new format |
| `links-v1.json` | Links created once by `dev` `2382cd8` | Never. Links already sent to students cannot be updated |
| `collections-v1.json` | Saved ranges, their notes and links written once by the Chromatic Tug branch at `8232147`. `opens` was entered by hand | Never. The same source must keep the same notes. An `opens` value may change when a slice starts to support more notes |
| `saved-ranges-v2.json` | Version 2 saved ranges, their notes and one history entry, entered by hand from [the specification](../../../docs/architecture/range-collections.md#version-2) before any writer existed | Never, once a release reads version 2. Add a row for a new case |
| `catalog-v1.json` | The definition, notes and Adaptive steps of every built-in range that can grow, written once by `221c50e5` | Never. When a definition changes, copy the old one to `catalog-history.ts`. Add a row for a new range |

`recorded.json` keeps readable notes for every card and key. Longer results are short digests, one per card, so a failure still names the card.

## A recording is not an endorsement

`recorded.json` states what tUno did, including behavior that is still under review. In the tests:

- **R1–R20** are deliberate rules unless the name says **owner review**.
- **contract** tests stay true until a slice changes them on purpose.
- **known defect** tests name the slice expected to fix them. Update the test in that slice.

## Updating a recording

1. Decide that the new behavior is intended, and say why in the commit.
2. Run `node tests/musical-model-support.ts --record`.
3. Read the diff of `recorded.json`. Every changed card must be explained by that decision.
4. Never record again just to make a refactor pass. A refactor must leave the file unchanged.
