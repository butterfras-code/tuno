# Shared controls and visual baselines

The [tuner microphone](../../src/ui/views/tuner.ts) is the first production consumer of [controls.css](../../src/shared/ui/controls.css). Tune, Tone and UnoMet load one bundle. The three main audio transports, their compact counterparts and the [settings of the Tuner and UnoMet](#settings-beside-a-start) opt in. Wake and Tone's settings still use local styles. See [B2 production actions](#b2-production-actions) for the tuNotes and Uno234 rollout. The [development specimen](../../scripts/controls/specimen.ts) shows factory markup with shared styles, a diagnostic palette and plain markup. Its actions are illustrative.

## Migrate one control

1. Identify the action, its accessible name and every state. Inspect the winning rules in each theme, including responsive selectors and any consumers of class names in JS and tests. Add the **unmodified** consumer to the [capture scenarios](../../scripts/control-baseline.mjs) and prove its reference repeats before editing production styles.
2. Choose the role below. Import controls.css once at the application entry, as in [the practice entry](../../src/styles.css). Keep CSS imports out of shared factories. Add only newly reviewed emitted files to the [deployment allowlist](../../scripts/controls/deployment.mjs). Check sibling routes in the same bundle.
3. Add `.ui-controls` to the smallest containing group for inherited tokens. It styles no descendants by itself. Opt in individual elements with `.ui-control`, `.ui-row` or `.ui-field`. Portaled content needs its own token scope. Preserve native semantics and listeners from [the factories](../../src/shared/ui/components.ts).
4. Retire conflicting local paint and obsolete selectors. Keep layout constraints where they serve the task. Test the result before opting in a sibling. Never add an ID selector to beat the old cascade.

| Purpose | Visual contract |
| --- | --- |
| Ordinary button or select | Ink on tint, shared type, radius and minimum height. Button pointer states stay off native selects. |
| Primary action | `.control--primary` pairs accent and on-accent. |
| Highlighted start action | `.control--cta` pairs CTA and on-CTA with line and edge. The scoped default fill reads the theme's `--cta`. |
| Raised audio start/stop | `.control--transport` shares the CTA paint. `aria-pressed=true` uses teal and on-teal, with a lower edge and no check. Use a changing action label. |
| Compact audio start/stop | Add `.control--compact` to a secondary `.control--transport` in a persistent tool strip. Idle uses ink on tint with no border or elevation. Running keeps the teal pair and STOP caption. |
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

## Contextual recommendations

In an opted-in group, use `actionButton('cta', ...)` for the recommended action and `actionButton('alternative', ...)` for a softer gold alternative. Call `recommendAction(button, recommended)` to change the emphasis in place. This also adopts an existing ordinary button such as a picker trigger. It preserves the element, listeners, focus, accessible name and availability. Use native `disabled` for unavailable actions. Reserve pressed or selected semantics for real state. Keep ordinary secondary controls neutral, current modes in their theme selection treatment, active audio teal and consequential actions in their safety treatment.

[Shared controls](../../src/shared/ui/controls.css) own the opaque alternative fill, ink, boundary and edge. The fill mixes the current theme's CTA with white. The raised edge, underline, inset press, keyboard ring and disabled treatment are common to both variants. The split wrapper keeps the continuous edge, with a line inside the softer half. Input remains independent. The performance pad consumes the CTA tokens at rest and retains its own capture gestures and active paint.

| Situation | Recommended action | Available alternative |
| --- | --- | --- |
| No confirmed range | Choose Notes | Start with defaults |
| Accepted preset, custom range, saved non-default or supplied activity | Start Practice, Start Challenge or game start | Change notes where editable |
| Restored explicit guest range in Practice | Continue | Change notes |
| Hot Dog | Choose Notes for all, then Start Relay after either editor commits | Per-player editor stays available |
| Multi Player | Choose for the current unconfigured player, then Start round | Start round opens the first remaining player's picker until everyone is configured |
| Choosing rhythms in the dig | Start Practice | — |
| Fresh Counts | Choose rhythms for a teacher preparing a class | Check or advance |
| Writing, including Rest or Connect | Check, then Check Again after a submission | Next Exercise |
| Counts feedback | Fix next/last count while unresolved, Check Again for pending corrections, Next exercise after success | Toolbar Next Exercise stays softer |
| Correct counts reopened without edits | Toolbar Next Exercise | Check Again |
| Perform | Ready pad, then Try again for interruptions, unavailable grades or a musical suggestion | Advance while idle |
| Successful performance | Next exercise in results, toolbar Next Exercise in Feedback | Try again |

[Note setup](../../src/apps/tunotes/ui/setup.ts) changes emphasis on commit. A draft, cancel, input change or automatically saved default is insufficient. A validated personal snapshot already records explicit guest choice, even for the default range. Continue keeps its existing preview shortcut. It does not restore a partial drill. [Profile defaults](../../src/apps/tunotes/persistence/class-range.ts) use a device-local confirmation list for the ambiguous factory preset. Temporary range choices do not replace a profile's own default. Forget choices clears that list. Uno Says also recognizes its saved subset. Hot Dog stores confirmation with its separate relay settings. Old non-default ranges and custom rosters retain start priority.

[Rhythm preferences](../../src/apps/rhythm-walk/counting-session.ts) keep an optional local confirmation flag. Reloading an automatically saved default leaves setup first. Legacy non-default generation settings count as configured. A counting-style link alone supplies no exercise. Assignments and full activity links supply material without adopting it as a local choice. Advancing once bypasses setup for this visit. [The workspace](../../src/apps/rhythm-walk/main.ts) and [feedback](../../src/apps/rhythm-walk/results.ts) use the actual panel, answer, correction guide and completed assessment. Only a graded performance with no further musical suggestion recommends advancing. Next replaces both responses. Changing panels or retrying preserves the exercise.

Use the action, counting corrections, note preferences, activity sharing and rhythm preset picker browser checks. Run `node scripts/feedback-review.mjs` for the synthetic performance scenarios. Keep the zero-pixel comparison, including the changed workspace visible behind the calibration backdrop.

## B2 production actions

The table records the initial rollout. [Contextual recommendations](#contextual-recommendations) supersede the fixed emphasis on setup, counting and feedback actions.

Use [`actionButton(role, label, onClick)`](../../src/shared/ui/components.ts) for new actions in an opted-in entry. It delegates to the native button factory and replaces the legacy marker. Pass the role explicitly. Scope `.ui-controls` to the containing group, then attach any layout hook and update accessible state in the view. Keep existing controls on the old factory until their interactions and reference images have been reviewed.

```ts
const play = actionButton('transport', 'Play tone', audio.toggleTone);
play.classList.add('tone-play');
const controls = row(play, sustain, desktopVolume.node, soundField);
controls.classList.add('tone-controls', 'ui-controls');
```

The [worksheet stylesheet](../../src/worksheets/style.css) imports local layout rules from **both** music apps. Load the recipe in the [tuNotes](../../src/apps/tunotes/main.ts) and [Uno234](../../src/apps/rhythm-walk/main.ts) entries. Use local class names in reused layout sheets. Only `app.css` and `app.js` under `tune/`, `notes/` and `rhythm/` may ship shared markers. A new filename or route needs a deployment test.

| Action | Shared role and local constraints |
| --- | --- |
| Tone and UnoMet | Transport, like the microphone. The main buttons change label and pressed state with playback. Preserve Tone’s 56px row and UnoMet’s full-width 44px phone target. The lower tools remain independent. |
| Start Practice, Continue, Start Challenge | CTA on the main half only. The wrapper owns the continuous edge. The inset focus ring uses the label color so the clipped seam stays visible. Keep the Input button, its currentColor icon, live indicator and popover separate. Other games use the same split builder. |
| Preview Start Practice and multiplayer Start round | CTA. Keep the skip hint, matching preview position and roster grid. In-round Ready, dialog confirmation and result actions retain their existing roles. |
| Next Exercise and Check / Check Again | CTA. Retain the 900 weight for the measured widths beside Erase. Classic supplies its own ink and gold edge through scoped variables. Keep the responsive dock and the count editor’s focus handling. |
| Counting feedback Check counts, Check Again and Next exercise | Primary. Use accent and on-accent even in Classic. Correction links, performance retries and secondary results actions are independent. |

### Visual review against 560bc05

[Compare the four themes at Chromebook and phone sizes](control-adoption-b2.png). The sheet pairs real Chromium captures from the official build. Button-only crops end at the border box, so exterior shadows are visible only in the surrounding page crops.

- UnoMet starts gold with a 3px edge. Both active transports use on-teal instead of surface, including the dark label in Under the Shed. Tone at rest is unchanged.
- Session starts use the shared 700 weight. Preview and Start round gain the gold edge. Feedback actions use 700 and the accent border, replacing Classic’s competing gold treatment. The main Counts controls keep their resting appearance.
- Non-transport actions underline on hover-capable pointers and show an inset press. Transports keep the accent hover border and 2px travel. Keyboard focus uses the shared ring except at the split seam. Disabled opacity is 0.6.
- The full-screen comparison covered seven profiles in official Chromium and Chromebook and phone in the other three edition/engine combinations. Of 832 images, 728 matched exactly. The 52 tuNotes changes stayed within the Start label and the 52 UnoMet changes within the transport and its edge. All measured button bounds and overflow matched. Both runs repeated with zero pixel changes. An additional 56 official Chromium crops cover preview, Challenge, multiplayer, feedback, Check Again and both Stop states.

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
node scripts/action-control-browser-check.mjs
node scripts/calibration-sweeper-browser-check.mjs
```

- Run separate pairs with `TUNO_BROWSER=firefox` and with `npm run build:community`. Never rebuild during capture. For a smoke test append `--profiles chromebook` to both capture commands. The default [profiles](../../scripts/viewport-profiles.mjs) cover all four primary sizes plus narrow, phone-landscape and tablet. Fold sizes remain provisional.
- Each edition and engine gives **448 images** across seven profiles and four themes. Each combination covers Home, tuNotes setup, Uno234 Counts, Perform → Calibrate, tone, metronome, five tuner states (idle, keyboard focus, hover, down and permission pending) and five full-page specimen states (default, focus, hover, down and selected). The pending promise avoids real permission prompts and moving audio levels. Touch profiles use a synthetic pointer.
- Open the generated `specimen.html` locally to switch themes. The host checks deployed files before adding the specimen in memory. Only approved files may contain shared markers. Specimen text and [probe colors](../../scripts/controls/probe.css) are checked even there. Inspect `manifest.json` for build identity, computed styles, dimensions and overflow. Keep the diff or exact source for dirty builds.
- Use the same OS, browser revision, fonts, locale, date, seed, scale and motion preference. Each profile/theme starts fresh. Capture waits for offline preparation, content, fonts, images and layout. **Zero changed pixels** is the comparison threshold. Different encodings are decoded and compared per RGBA pixel. A one-pixel self-test runs every time. Size changes fail. Equal-size changes produce a before image and pink diff. The command exits nonzero even for planned differences.
- For an intentional change, list each affected state, compare changed pixels to the relevant glyph, label or focus bounds, and verify geometry and overflow separately. Inspect the surrounding shell and unchanged captures. Record the reason and run a separate candidate repeat. Preserve the old reference until review. Never mask a control or loosen the threshold.
- [The shared controls check](../../scripts/shared-controls-browser-check.mjs) opens the specimen by itself, without a build, in every theme. It measures contrast, size, keyboard use, focus and the pressed look. When you add a control to `controls.css`, add it to [the specimen](../../scripts/controls/specimen.ts) and to this check. It compares no pictures.
- [The action check](../../scripts/action-control-browser-check.mjs) exercises real keyboard and emulated touch activation, hover, press, focus, synthetic disabling, split input and the counting correction loop. It verifies both resting and active palette pairs on the mounted controls.
- [The tuner check](../../scripts/tuner-control-browser-check.mjs) uses real Tab and Space, simulated permission outcomes, a synthetic 440 Hz stream and independent lower transports. It injects the test palette at runtime. [Pair checks](../../scripts/controls/measure.mjs) require matching foreground and background tokens and at least 4.5 to 1 for opaque enabled text. They cannot establish real hardware, physical touch, translucent artwork or notation readability. Run relevant audio, [responsive](../responsive-design.md) and [edition](branding.md) checks too.

## Calibration and Yard Sweeper contrast

[Before and after, desktop, Chromebook and phone](calibration-sweeper.png) · [Chromium and Firefox regression check](../../scripts/calibration-sweeper-browser-check.mjs)

The calibration differences from [#193](https://github.com/butterfras-code/tuno/pull/193) at `560bc05` are intentional. In the original 420-image official Chromium matrix, only the 28 open-dialog captures changed. The current harness adds 28 Counts captures. The dialog bounds and overflow stayed the same. All 392 other images and the 420-image candidate repeat matched exactly. Keep the zero-pixel threshold.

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

## Primary and compact audio actions

Reserve the raised gold transport for the recommended action in the current workspace. Use `actionButton('transport', ...)` with the additional `control--compact` class for an independent secondary source that remains available while another tool has focus. Apply it to the same live button on mobile. The shared variant owns the flat edge, inset hover and keyboard focus. Keep dimensions, grid placement and the caption in the tool strip. Keep `aria-pressed`, the action name, caption and icon synchronized with that source alone.

Wake uses Show’s ink and tint, keeping the microphone and the buddy’s name. Stop all audio retains its safety colors. Both icons use the foreground as a mask fill, including when the Stop all label is hidden.

[Full Chromebook workspaces](audio-hierarchy-desktop.webp) · [Full phone workspaces](audio-hierarchy-phone.webp) · [Control crops before and after](audio-hierarchy-details.webp)

Official Chromium against `ece07e8`. The workspace sheets show idle and simultaneous playback with a synthetic microphone. Ratios below use the rendered icon interior and button fill from lossless screenshots, before encoding the review sheets.

| Theme | Idle compact and Wake | Running compact | Stop all icon |
| --- | ---: | ---: | ---: |
| Sunny Yard | 10.19 | 6.73 | 5.57 |
| Under the Shed | 6.78 | 10.13 | 6.88 |
| Uno’s Christmas Blanket | 9.26 | 7.05 | 5.57 |
| tUno Classic | 9.50 | 6.45 | 5.57 |

The Stop all square in Under the Shed previously measured 1.09. The [tuner check](../../scripts/tuner-control-browser-check.mjs) checks the primary and secondary pairs separately, including keyboard activation of Wake and focus recovery after Stop all.

## Settings beside a Start

In the Tuner and UnoMet, one raised button starts the sound and everything else sits in a light outlined strip. The strip is at the top left and Start at the top right, as in tuNotes. `optionGroup(...)` in [components.ts](../../src/ui/components.ts) makes the strip and moves its buttons and selects to `.ui-control`. Its look is local to [styles.css](../../src/styles.css). Every target is at least 44px high. On a phone the strip takes the full width, and the one main button is at the bottom for a thumb: across the whole card in UnoMet, and at the right beside the treat bar in the Tuner.

Each kind of choice has one control, taken from how the rest of tUno already does it:

| Choice | Control | Where |
| --- | --- | --- |
| Two or three words | `segmented`: a track with the chosen word filled, like the tools above it and the tabs in tuNotes | Dial or Trail, 8, 15 or 22 keys |
| A longer list | `optionSelect`: the device's own menu, with an arrow | Transposition, accent, subdivision, click sound |
| Something shown or hidden | `iconToggle`: a picture, framed while shown, grey and struck through while hidden | the buddy (`buddyToggle`), the beats |
| A number on a slider | `volumePopover` | A4 reference, volume |

- `optionText` separates a setting's name from its value. A phone puts the small name above the value.
- `buddyToggle` in [buddy-head.ts](../../src/ui/buddy-head.ts) is the same button in both tools, and changes the one saved setting. In UnoMet it only hides the buddy. The beats have their own toggle, which is there only while an accent is chosen. The labels say “Accent” and “None”; the saved and shared names stay `meter`, `free` and `numbered`.
- The Tuner on a phone shows one main button at a time: Wake while the buddy sleeps, Start listening in the same corner while the buddy is hidden, and Stop beside the treat bar.
- The ±1 and ±5 steps are two of these strips.
- **Stop all audio** is in the page header, left of Share, or in the room's bar during a class. Its slot keeps the room while the button is hidden, so nothing moves when sound starts. When the header scrolls away, the button stays in the corner of the window. Tune, Tone and UnoMet use the full width of an ordinary card and stay in the same place in all three tools, also while Tone's card is wider. [The layout check](../../scripts/layout-browser-check.mjs) compares all of these positions with and without sound.
- Tone's card alone fills the window. Its white keys are 48 to 96px wide. Three octaves show where they fit, 8, 15 or 22 keys can be chosen, and a choice that does not fit is disabled. A change of range never changes the note.

[The tuner check](../../scripts/tuner-control-browser-check.mjs) lists every one of these controls by name, tool and role, so another control fails it until it is reviewed. It also checks that only the three Starts are raised, that every setting has 4.5 to 1 contrast in each theme, what each kind of choice shows, and that the Tuner's settings show keyboard focus.

Tone's two rows still use the raised buttons.

## Compact audio and classroom relay contrast

[Before and after in all four themes](relay-compact-contrast.png) · [Transport checks](../../scripts/tuner-control-browser-check.mjs) · [Live relay rehearsal](../../classroom/hot-dog-browser-test.mjs)

In the original #197 comparison, the lower actions used the same transport colors as the main actions. The [compact variant](#primary-and-compact-audio-actions) supersedes the idle treatment below. Their columns retain local sizing, a flat edge and an inset focus ring inside the clipped cards. The microphone keeps its glyph while START changes to STOP. Tone and UnoMet also switch their glyphs. Each action reads its own audio state.

Official Chromium measurements against `0caed07`, rounded to two decimals. The relay column compares opaque ink with the pixels behind the title, turn, progress and count-in text, captured again with glyphs transparent. The regression check also composites the message backgrounds over black and white. The audio columns use rendered icon interiors and adjacent button fills. Captions sit on the tool cards.

| Theme | Relay minimum | Idle icon | Active icon | Caption |
| --- | ---: | ---: | ---: | ---: |
| Sunny Yard | 1.43 → 9.62 | 11.44 → 9.18 | 6.80 → 6.73 | 6.51 |
| Under the Shed | 1.00 → 8.65 | 1.85 → 9.09 | 1.56 → 10.13 | 10.05 |
| Uno’s Christmas Blanket | 1.00 → 8.87 | 10.58 → 9.69 | 7.18 → 7.05 | 7.11 |
| tUno Classic | 11.00 → 11.74 | 10.42 → 9.17 | 6.56 → 6.45 | 7.86 |

The four primary sizes plus tablet, narrow and phone landscape retained the measured relay prompt, response and compact button bounds. In the 64-image Chromebook comparison, only the 28 Tune, Tone and UnoMet captures changed. All measured geometry and overflow matched. Both baseline and candidate repeated exactly.

## Separate work

Neon layout remains outside this pilot. Related work includes [#151](https://github.com/butterfras-code/tuno/issues/151), [#156](https://github.com/butterfras-code/tuno/issues/156) and [#157](https://github.com/butterfras-code/tuno/issues/157).

## Class Mode submission and safety controls

Use [the local receipt rehearsal](../../classroom/receipt-browser-test.mjs) against [Wrangler](../../classroom/README.md#run-locally) for this consumer. A static control specimen cannot exercise authoritative acknowledgment. Capture each revision in a separate directory with `TUNO_EVIDENCE_DIR` and run with `--layouts`. Check the action, Erase position, status, roster, isolated projector and both steps of End class. Use synthetic rooms and keep credentials and join information out of evidence.

The Uno234 student action uses the existing native button factory and toggles the primary role. Importing `actionButton` in the classroom module also ships the practice marker in `launcher.js` through the embedded teacher view. Keep the shared deployment guard unchanged. Keep the button width stable through sending and receipt so a second tap cannot erase work. Preserve keyboard focus with `aria-disabled` and guard activation explicitly. Update the single polite status only when its message changes. Match the full written answer against the current seat's accepted value. A generic room update is insufficient to release a pending send. Keep a newer local draft even if it matches the previous accepted answer.

The suite also mounts confirmations on routes outside the shared recipe's deployment allowlist. Use the classroom-scoped destructive tint, foreground and border on both steps of End class. Consolidate when the shared sheet supports those routes. Test the intended action by accessible name or `[data-confirm]`, independently of paint. Do not use a positive primary style to identify destructive confirmations.
