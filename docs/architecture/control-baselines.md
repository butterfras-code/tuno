# Shared controls and visual baselines

The [tuner microphone](../../src/ui/views/tuner.ts) is the first production consumer of [controls.css](../../src/shared/ui/controls.css). Tune, Tone and UnoMet load one bundle. Only the main microphone opts in. The lower strip, Wake, settings and other tools still use local styles. The [development specimen](../../scripts/controls/specimen.ts) shows factory markup with shared styles, a diagnostic palette and plain markup. Its actions are illustrative.

## Migrate one control

1. Identify the action, its accessible name and every state. Inspect the winning rules in each theme, including responsive selectors and any consumers of class names in JS and tests. Add the **unmodified** consumer to the [capture scenarios](../../scripts/control-baseline.mjs) and prove its reference repeats before editing production styles.
2. Choose the role below. Import controls.css once in the application's stylesheet after tokens and fonts, as in [the practice entry](../../src/styles.css). Keep CSS imports out of shared factories. Add only newly reviewed emitted files to the [deployment allowlist](../../scripts/controls/deployment.mjs). Check sibling routes in the same bundle.
3. Add `.ui-controls` to the smallest containing group for inherited tokens. It styles no descendants by itself. Opt in individual elements with `.ui-control`, `.ui-row` or `.ui-field`. Portaled content needs its own token scope. Preserve native semantics and listeners from [the factories](../../src/shared/ui/components.ts).
4. Retire conflicting local paint and obsolete selectors. Keep layout constraints where they serve the task. Test the result before opting in a sibling. Never add an ID selector to beat the old cascade.

| Purpose | Visual contract |
| --- | --- |
| Ordinary button or select | Ink on tint, shared type, radius and minimum height. Button pointer states stay off native selects. |
| Primary action | `.control--primary` pairs accent and on-accent. |
| Highlighted start action | `.control--cta` pairs CTA and on-CTA with line and edge. The scoped default fill reads the theme's `--cta`. |
| Raised audio start/stop | `.control--transport` shares the CTA paint. `aria-pressed=true` uses teal and on-teal, with a lower edge and no check. Use a changing action label. |
| Destructive action | `.control--destructive` uses destructive and its own foreground. Reserve it for loss of work. |
| Persistent toggle | `aria-pressed` drives the teal pair and a check. Pointer down is transient. |
| Icon only | `.control--icon` keeps a full target. Supply an accessible name. |

### Worked example

The old `button('Start listening', audio.toggleMic, true)` produced `.control.control--primary`. Practice art repainted primary as gold, Classic targeted ordinary controls, and the local pressed rule borrowed surface for text. Adding another marker would have kept these rules in competition. B1 removes the legacy marker on this button and keeps the factory callback.

```ts
const listen = button('Start listening', audio.toggleMic);
listen.classList.replace('control', 'ui-control');
listen.classList.add('control--transport', 'tuner-mic');
// After assembling the existing row, including its unchanged siblings
options.classList.add('tuner-options', 'ui-controls');
```

The shared sheet owns type, minimum size, border, radius, elevation, hover, physical press, focus and disabled feedback. The application owns the audio state, label and pressed attribute. Pending and live input both offer Stop. Denied and unavailable input allow retry. Preserve the 44 × 48 phone target, icon-only label breakpoint, row placement and short landscape padding. Remove the microphone from local pressed paint and filter lists, leaving remaining consumers in place. The decorative 17px SVG uses a currentColor mask. Quote the data URL with `JSON.stringify` so embedded SVG quotes survive. Test for both stroke and cutout pixels.

**B1 visual review** against `a33299f`. The glyph now follows the label, correcting dark-on-dark active artwork. Under uses on-teal (#15252a) for the active label in both editions. The shared 3px focus offset replaces 4px and Classic's 2px. Classic retains its theme ring color. The hidden mobile label no longer needs the old row's 12px font. The measured geometry, CTA fill and edge, hover border and 2px press travel are unchanged. Do not apply a transport role to all highlighted buttons. Preserve the lower tools and simultaneous audio. Keep musical notation and gameplay feedback independent.

## Run a comparison

Use the pinned Node version and repository Playwright browsers. Stop any dev server before building. From the root, choose fresh directories outside the checkout.

```sh
npm ci
npm run build:official
out=$(mktemp -d)
node scripts/control-baseline.mjs --output "$out/base"
node scripts/control-baseline.mjs --reference "$out/base" --output "$out/repeat"
# After changing and rebuilding the candidate
node scripts/control-baseline.mjs --reference "$out/base" --output "$out/candidate"
node scripts/tuner-control-browser-check.mjs
```

- Run separate pairs with `TUNO_BROWSER=firefox` and with `npm run build:community`. Never rebuild during capture. For a smoke test append `--profiles chromebook` to both capture commands. The default [profiles](../../scripts/viewport-profiles.mjs) cover all four primary sizes plus narrow, phone-landscape and tablet. Fold sizes remain provisional.
- Each edition and engine gives **420 images** across seven profiles and four themes. Each combination covers Home, tuNotes setup, Uno234 Perform → Calibrate, tone, metronome, five tuner states (idle, keyboard focus, hover, down and permission pending) and five full-page specimen states (default, focus, hover, down and selected). The pending promise avoids real permission prompts and moving audio levels. Touch profiles use a synthetic pointer.
- Open the generated `specimen.html` locally to switch themes. The host checks deployed files before adding the specimen in memory. Only the approved entry may contain shared markers. Specimen text and [probe colors](../../scripts/controls/probe.css) are checked even there. Inspect `manifest.json` for build identity, computed styles, dimensions and overflow. Keep the diff or exact source for dirty builds.
- Use the same OS, browser revision, fonts, locale, date, seed, scale and motion preference. Each profile/theme starts fresh. Capture waits for offline preparation, content, fonts, images and layout. **Zero changed pixels** is the comparison threshold. Different encodings are decoded and compared per RGBA pixel. A one-pixel self-test runs every time. Size changes fail. Equal-size changes produce a before image and pink diff. The command exits nonzero even for planned differences.
- For an intentional change, list each affected state, compare changed pixels to the relevant glyph, label or focus bounds, and verify geometry and overflow separately. Inspect the surrounding shell and unchanged captures. Record the reason and run a separate candidate repeat. Preserve the old reference until review. Never mask a control or loosen the threshold.
- [The tuner check](../../scripts/tuner-control-browser-check.mjs) uses real Tab and Space, simulated permission outcomes, a synthetic 440 Hz stream and independent lower transports. It injects the test palette at runtime. [Pair checks](../../scripts/controls/measure.mjs) require matching foreground and background tokens and at least 4.5 to 1 for opaque enabled text. They cannot establish real hardware, physical touch, translucent artwork or notation readability. Run relevant audio, [responsive](../responsive-design.md) and [edition](branding.md) checks too.

## Calibration and Yard Sweeper contrast

[Before and after, desktop, Chromebook and phone](calibration-sweeper.png) · [Chromium and Firefox regression check](../../scripts/calibration-sweeper-browser-check.mjs)

The calibration differences from [#193](https://github.com/butterfras-code/tuno/pull/193) at `560bc05` are intentional. Only the 28 open-dialog captures changed in the official Chromium matrix. The dialog bounds and overflow stayed the same. All 392 other images and the 420-image candidate repeat matched exactly. Keep the zero-pixel threshold.

The original `--color-paper` was undefined, so the dialog painted white behind theme ink. The official Under the Shed landscape overrides the root surface and muted colors on the body. The dialog now uses the inherited `--color-surface` with `--color-ink` and `--color-muted`. The score keeps its own music paper. Action borders use the accent, and disabled controls replace half-opacity paint with muted text and a dashed border.

Official Chromium ratios to 1, rounded after measuring. Arrows show before and after. The covered column takes the lower of the two alternating tile contrasts for each version. The action column measures enabled text on the control fill.

| Theme and ID | Heading, instructions and labels | Guidance | Disabled Reset | Action | Covered focus |
| --- | ---: | ---: | ---: | ---: | ---: |
| Sunny Yard (`sunny`) | 11.76 → 11.64 | 6.58 → 6.51 | 2.58 → 6.51 | 10.19 | 6.80 → 9.25 |
| Under the Shed (`under`) | 1.05 → 12.58 | 1.32 → 10.05 | 2.25 → 10.05 | 6.78 | 1.50 → 9.25 |
| Uno’s Christmas Blanket (`wonderland`) | 11.56 → 11.35 | 7.24 → 7.11 | 2.49 → 7.11 | 9.26 | 9.91 → 13.71 |
| tUno Classic (`classic`) | 12.03 → 11.83 | 7.99 → 7.86 | 2.52 → 7.86 | 9.50 | 3.76 → 9.25 |

For Under the Shed, ink `#fff9e9` and guidance `#dae3d7` now sit on `#1d3431`. The previous Reset figures estimate compositing both text and fill at 50% over white. The check resolves inherited colors and transparent layers, then checks text, borders and keyboard outlines.

Yard Sweeper keeps light grass even in Under the Shed. The old ink outline gave 1.50 and 1.64 on the two greens. The new 2px dark edge (`#14251e`) gives 10.12 and 9.25. Its 2px white inner band gives 13.23 against the dark cleared surface and 12.10 against dark hazards. The bands contrast 15.99 with each other. A simultaneous pointer press makes the outer edge dashed until release. The test samples both bands along all four sides of actual focused tiles, including scroll corners, markers, clues and hazards on each size.

## Separate work

Neon layout remains outside this pilot. Related work includes [#151](https://github.com/butterfras-code/tuno/issues/151), [#156](https://github.com/butterfras-code/tuno/issues/156) and [#157](https://github.com/butterfras-code/tuno/issues/157).
