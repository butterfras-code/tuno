# Control styles and visual baselines

Phase A keeps the shared styles in a development specimen. No deployed entry imports [controls.css](../../src/shared/ui/controls.css). The [specimen](../../scripts/controls/specimen.ts) renders the existing [factories](../../src/shared/ui/components.ts) three ways. Switch themes in the generated HTML to compare the proposed controls, a diagnostic palette and plain factory markup. The controls demonstrate states only. They do not start activities, save preferences or delete data.

## Run a comparison

Use the pinned Node version and the repository's Playwright browsers. Stop any dev server before building. From the repository root, choose fresh directories outside `dist/` for each run.

```sh
npm ci
npm run build:official
node scripts/control-baseline.mjs --output screenshots/controls-base
node scripts/control-baseline.mjs --reference screenshots/controls-base --output screenshots/controls-repeat
```

First prove the unchanged build matches itself. Then rebuild the candidate and use the same reference with another new output directory. Open `specimen.html` from any completed capture locally. The script bundles its CSS, fonts and factories in memory and serves it on the test host only. A guard checks hosted HTML, CSS and JS for specimen markers before serving. No browser installation or new package is required by the student apps.

- For a quick check append `--profiles chromebook` to both commands. Comma-separated IDs come from [viewport profiles](../../scripts/viewport-profiles.mjs). The default covers all four primary profiles, narrow and phone-landscape. Fold dimensions remain provisional.
- Use `TUNO_BROWSER=firefox` for a separate pair. Run `npm run build:community` for another edition. Keep references separate by edition, browser and environment. Fresh output directories prevent accidental replacement. Avoid concurrent rebuilds.
- The four app captures are Home, tuNotes setup, Uno234 Perform → Calibrate and metronome. Each registry theme also gets five full-page specimen captures. Default includes primary, secondary, CTA, delete, named icon, disabled, toggle, select, labelled field and native radio options. The next three isolate keyboard focus, pointer hover and mouse down. Selected shows persistent toggles after release. Touch profiles still exercise a synthetic pointer. Hover styling follows the device media query.
- The default matrix has 216 images per edition and engine. `manifest.json` records release revision, dirty flag, build ID, browser, environment, each element's computed styles, bounds and overflow, and color-pair checks. A dirty build's revision alone cannot identify its input. Preserve the exact source or diff with review evidence. Avoid committing generated files.
- Compare on the same OS image with the same fonts and browser revision. Keep locale, date, RNG seed, scale, media preferences and viewport identical. Each profile/theme has a fresh context. The script waits for offline preparation, target content, fonts, images and layout. It does not test real-time audio, animation, projector readability or physical touch.
- Phase A requires **zero changed pixels**. Identical PNG bytes pass directly. Otherwise the browser decodes both images and compares every RGBA pixel. Every run checks that a one-channel change in one pixel is detected. The candidate directory contains the new image, a before image on failure, and a pink difference overlay for equal-sized failures. Size changes fail separately. Never soften the threshold to hide instability. Diagnose the capture or rendering first. A later intentional normalization needs scoped before/after review and explicit approval before replacing a reference.

## Ownership for the first adoption

Use `button`, `row`, `field`, `select` and `segmentedOption` for semantics. Keep component CSS out of the factory module so existing consumers retain their cascade. The specimen imports tokens and fonts first, followed by the opt-in sheet and its own page layout. For a future migration, put `.ui-controls` on the intended container, add `.ui-control`, `.ui-row` or `.ui-field` only to the corresponding migrated elements, and remove conflicting old declarations in the same scope. Include the marker on a portaled container if needed. Do not add an app-wide import during Phase A.

| Purpose | Visual contract |
| --- | --- |
| Ordinary button or select | Ink on tint, shared type, radius and minimum height. Button pointer states stay off native selects. |
| Primary action | `.control--primary` uses accent and on-accent. |
| Highlighted start action | `.control--cta` uses CTA, on-CTA, line and edge. The default fill reads the existing `--cta` at the container. |
| Destructive action | `.control--destructive` uses destructive and its own foreground. Reserve it for loss of work. |
| Persistent toggle | `aria-pressed` drives the teal pair and a check. Mouse down has a separate inset treatment. |
| Icon only | `.control--icon` keeps a full target. Supply an accessible name. |

Set both colors together at the consumption scope. The test palette deliberately assigns different foregrounds to each fill. [Pair checks](../../scripts/controls/measure.mjs) require matching resolved colors and at least 4.5 to 1 on opaque enabled action text. This check does not cover translucent art, disabled controls or notation. Keep segmented radio behavior native. Let the activity own columns, seams, play geometry and scrolling. Preserve the lower tool controls and simultaneous tuner, reference tone and metronome use. Keep `--music-*` and gameplay feedback independent. See [responsive guidance](../responsive-design.md) and [branding](branding.md).

## Existing issues and next step

Under the Shed currently gives the calibration dialog near-white text on white. The baseline deliberately captures that defect. In Yard Sweeper the covered tile focus ring also has low contrast in this theme. The board is outside this matrix. Track accessibility corrections separately from pixel parity. Related work includes [#151](https://github.com/butterfras-code/tuno/issues/151), [#156](https://github.com/butterfras-code/tuno/issues/156) and [#157](https://github.com/butterfras-code/tuno/issues/157).

The proposed first pilot is the idle tuner start action. Reuse CTA paint while preserving microphone state, icon readability, denied access, geometry and live audio. Expand the comparison cases before adopting it.
