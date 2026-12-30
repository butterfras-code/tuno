# Dependency provenance

The current application and equal-tempered pitch calculations were written in this repository. The detector and signal fixtures now adapt code from the user-owned pitch-tracker repository. Local Figma artwork and fonts are bundled as described below. The launcher and three app bundles include qrcode 1.5.4 and dijkstrajs 1.0.3 (both MIT) for QR sharing and joining. The [browser notices](../scripts/browser-notices.mjs) retain package notices and earlier source credits in the JavaScript. The MusicXML module uses @xmldom/xmldom 0.9.12 (MIT), absent from the current app output. Recheck notices if that module ships.

Only the official Teacher Resources route loads the [packet assembler](../src/site/packet.ts), on the first custom download. It bundles pdf-lib 1.17.1, @pdf-lib/standard-fonts 1.0.0 and @pdf-lib/upng 1.0.1 (MIT), pako 1.0.11 (MIT and Zlib) and tslib 1.14.1 (0BSD). The [suite build](../scripts/suite-build.mjs) retains the upstream notices in this separate module. It is outside the launcher and practice bundle graphs and the offline cache.

Development dependencies are pinned in `package.json`; exact transitive versions and registry integrity hashes are recorded in `package-lock.json`. The initial inventory below uses the installed package manifests.

| Package | Version | License | Use |
| --- | --- | --- | --- |
| TypeScript | 7.0.2 | Apache-2.0 | Static type checking |
| esbuild | 0.28.2 | MIT | Bundling and local development server |
| @types/node | 24.13.6 | MIT | Types for the Node test runner |
| Playwright | 1.63.0 | Apache-2.0 | Automated browser checks |
| playwright-core | 1.63.0 | Apache-2.0 | Transitive browser automation implementation |
| fflate | 0.8.3 | MIT | Development-only screenshot ZIP packaging |
| undici-types | 7.18.2 | MIT | Transitive Node type definitions |

Platform-specific tool binaries are development tooling as well. Browser binaries downloaded for Playwright are test infrastructure and are not shipped in either app artifact. Retain upstream licenses if redistributing tools or their binaries.

The project code, documentation, and original artwork are licensed under GNU GPL version 3 only (`GPL-3.0-only`); see [the full license](../LICENSE.txt). Copyright © 2026 Justin Butterfras. `private: true` continues to prevent accidental npm publication. Bundled fonts retain their SIL Open Font License 1.1 terms; development dependencies retain the licenses listed above. Design-reference photographs retain their existing rights and are excluded from the project license grant. The browser bundle also contains project source, generated bundler scaffolding, and the artwork/fonts below. No new npm dependencies were added for the design implementation.

## Bundled visual assets

The owner-supplied [ToneSavvy screenshot](https://github.com/butterfras-code/tuno/blob/8964e7890caf3bb097877291f0117f83db3b5d01/docs/rhythm/reference/README.md) is a documentation-only third-party reference. Its existing rights are retained, it is excluded from the project's GPL grant, and it is not an application asset.

Imported 2026-09-19 from the user-supplied [tUno Figma design](https://www.figma.com/design/ubcjXuq2G1t6Fv8dfkJhKR/?node-id=5-2). Exports retain their original geometry except for the coordinate adaptation and issue #15 refinements documented below:

| Local asset | Origin | Rights/provenance |
| --- | --- | --- |
| `src/official/assets/uno-happy.svg` | Shared component `4:2`, inner artwork `4:3` | User-provided project artwork; the current 320px tail path is scaled into the existing 300px animation canvas. Figma describes it as an initial vector study from Uno reference photos. Covered by the project’s GPLv3 grant. |
| `src/official/assets/pitch-bone.svg` | Tuner marker `5:66` | User-provided project artwork; retained exact export. |
| `src/assets/tempo-drag-hint.svg` | Metronome gesture hint `45:401` | User-provided project artwork; retained exact vector geometry for the visible hold/drag affordance. |
| `src/assets/fonts/nunito.ttf` | [Google Fonts Nunito source](https://github.com/google/fonts/tree/main/ofl/nunito) | Unmodified `Nunito[wght].ttf`, SIL Open Font License 1.1; notice in `nunito-OFL.txt`. |
| `src/assets/fonts/nunito-sans.ttf` | [Google Fonts Nunito Sans source](https://github.com/google/fonts/tree/main/ofl/nunitosans) | Unmodified `NunitoSans[YTLC,opsz,wdth,wght].ttf`, SIL Open Font License 1.1; notice in `nunito-sans-OFL.txt`. |

Font filenames were simplified locally; font data and internal names were not modified. Both complete font notices are included in both built artifacts via Font licenses in the About dialog, and at the top of the shared font stylesheet in `dist/hosted/fonts/`. Asset requests never depend on expiring Figma links or a font CDN at runtime. Original project artwork is covered by the project’s GPLv3 grant.

## Pitch-tracker reuse — 2026-09-19

Source: local sibling `pitch-tracker`, revision `75214e7452f286fa50ac317ed06f5c552025275e`, reused at the owner's explicit request.

- `src/shared/audio/detector.ts` (also exported by `src/audio/detector.ts`) adapts `src/domain/pitch.ts` YIN detection and Butterworth filtering. It returns separate frequency, RMS, and YIN quality evidence, extends the candidate range to 1,760 Hz, and includes the upper-boundary period candidate. Quality is a periodicity measure, not a calibrated probability.
- `tests/fixtures/pitch-signal.ts` retains the deterministic upstream fixture generator. Regression cases cover clean and overtone-rich signals, silence, noise, and low amplitude.
- `src/audio/controller.ts` adapts microphone cancellation generations, capture constraints, disconnected-track cleanup, and gain-ramp patterns from `src/audio/microphone.ts`. The controller is rewritten around tUno's store; teacher scoring and DOM dependencies are excluded. Microphone and tone have independent cancellation. `src/shared/audio/microphone.ts` extracts the same capture lifecycle for tuNotes without importing tUno policy or playback.

No license file was found in the source checkout. The owner authorized this reuse and subsequently selected GPLv3 for tUno, including these project adaptations; this does not relicense the separate upstream checkout. No runtime dependencies were added.

## Installation assets — 2026-09-19

`src/official/assets/icons/app-icon.svg` wraps the existing approved Uno vector in the warm canvas color with padding. Its paths retain the original artwork; it is an installation icon, not a replacement wordmark or new character design. The committed 192px and 512px PNGs were rasterized with `rsvg-convert -w SIZE -h SIZE -o src/official/assets/icons/icon-SIZE.png src/official/assets/icons/app-icon.svg`. Builds copy these files without requiring a rasterizer or adding dependencies. Artwork rights remain as described above.

The manifest and install-event behavior follow [MDN's installability guidance](https://developer.mozilla.org/en-US/docs/Web/Progressive_web_apps/Guides/Making_PWAs_installable). The optional prompt depends on browser support; native OS installation remains a manual verification item.

## Uno animation assets — 2026-09-19

Original SVG exports from the same user-owned Figma file:

| Asset | Figma node |
| --- | --- |
| `src/official/assets/uno-rest.svg` | Rest artwork `7:141` |
| `src/official/assets/uno-beg.svg` | Raised-paw artwork `7:193` |
| `src/official/assets/uno-head-left.svg` | Left-facing head `32:478` |

`src/official/shared/ui/uno.ts` assembles the happy-sit paths into independent body, head and tail groups. The shared three-quarter begging pose and the revised resting profile were drawn for the pack update using the owner’s references. Yard Guard also bundles the corresponding Daisy, Trooper and Percy artwork from `src/official/assets/yard-pack/`. Issue #15 refines the rest window and adds a closed eye plus moon/stars for the microphone-off scene. The volume slider bone (`src/official/assets/volume-bone.svg`) has also been redrawn for a cleaner small-size silhouette. All artwork is embedded in both builds, with no runtime Figma requests or added packages. Rights/provenance are unchanged from the bundled visual assets above.

## tuNotes notation — 2026-09-26

`src/apps/tunotes/ui/staff.ts` contains original project-owned SVG paths for treble, bass and C clefs, a hollow whole-note head, staff and ledger lines. These were drawn for this repository and use the project’s GPL-3.0-only license. There is no music-font, notation-library or external glyph dependency. Alto/tenor position fixtures are included for later stages; only treble/bass presets are exposed in Stage 1. Teacher review of notation legibility remains pending. Stage 2 adds original vector sharp, flat and natural paths, explicit clef-specific signature positions, and exposes all four clefs. No notation dependencies were added.
