# Musical keyboard and brass fingering input

> Placing the controls is now one step everywhere: [Move my hand](../architecture/fingering.md#fit-and-stability). The dated notes below describe the Move Panel, Flip, Spacing, Resize and Adjust Input tools it replaced, and the checks run on them at the time. Students no longer see those tools. Current coverage is under [Fingering warm-up and Move my hand](#fingering-warm-up-and-move-my-hand).

Practice and single-player Challenge offer Note Names and Instrument pills. Note Names remains the default. Clicking the Instrument pill opens a popover for Piano, B♭ Trumpet, Horn in F (Dbl), Euphonium – 3V/4V, and B♭ Tuba – 3V/4V. After selection the pill displays the instrument name; clicking it opens the picker again. Escape or clicking outside dismisses the picker. The preset instrument is selected initially; students can choose any chart covering the current written-note range. Charts outside that range remain listed but disabled. Fingering supports B♭ trumpet, three- or four-valve B♭ tuba and bass-clef euphonium, and F/B♭ double horn. Tuba and euphonium valve counts are separate instrument popover choices. J/K/L (E/W/Q for horn) or simultaneous pointer contacts hold valves 1/2/3; semicolon holds valve 4 in four-valve mode; Space or Open explicitly submits no valves. Horn adds a held T thumb pad adjacent to valve 1, with a live F-side/B♭-side label. The horn rests in F; V holds the trigger to select B♭. Multiplayer retains its existing note-name controls and player keyboard mappings.

Musical keyboard uses the actual tUno piano component and styles extracted from the Tone view. It grades written pitch class in any octave and accepts enharmonic keys without transposing to concert pitch. Keys have no visible note names, but retain screen-reader labels. There are no octave controls, matching checkbox, or piano hint text. It does not generate audio in tuNotes. On mobile the tuNotes piano fits eight white keys (C through C) without horizontal scrolling, with narrower black keys and reduced side padding; the Tone keyboard is unchanged.

The lower answer area uses Uno234’s pill selector and rounded input panel, with shared styles in `src/shared/ui/input-workspace.css`. Switching pills or instruments cancels held input and pending submissions. The selected instrument is saved with each fingering observation so grading and backup validation use the same chart.

## Implementation

- `src/apps/tunotes/domain/fingering.ts`: instrument configuration, written-pitch validation, answer union, and charts including alternates: trumpet F♯3–C6, euphonium E2–B♭4, B♭ tuba E1–B♭3, and double horn C2–G5. Chart source: [Yamaha trumpet fingering chart](https://www.yamaha.com/en/musical_instrument_guide/common/images/trumpet/fingering.pdf). Low-brass charts are cross-checked against [Micah Everett](https://olemiss.edu/lowbrass/studio/fingeringcharts/euphbcfingering.pdf) and [Yamaha tuba](https://www.yamaha.com/en/musical_instrument_guide/tuba/play/play002.html); horn uses [Colin Dorman’s double-horn chart](https://colindorman.com/french-horn-exercises/fingering_charts/). Chromatic numbers come from the existing written-pitch model; there is no concert-pitch conversion or reverse lookup from fingering codes.
- `src/shared/input/held-fingers.ts` and `fingering-input.ts`: source-aware held state and instrument-independent controls. Keys and pointer contacts are tracked independently, with pointer capture and cancellation cleanup. The shared `fingering-layout.ts` supplies presentation coordinates; each finger retains its anatomical position, labels, and key.
- `src/shared/input/piano-keyboard.ts` and `piano-keyboard.css`: shared keyboard geometry, interaction handlers, and responsive styling; `src/ui/views/tone.ts` and `src/styles.css` consume this extraction. Tone retains its audio and sustain behavior.
- `src/apps/tunotes/ui/keyboard-answers.ts`: written-pitch answers and input gating.
- `src/apps/tunotes/ui/play-surface.ts`: reserves sufficient compact-layout height for the additional input methods.
- `src/shared/input/fingering-policy.ts`: isolated 350 ms flashcard settling policy. It cancels stale timers on prompt changes and locks. An intentional release can submit open only after a held answer advances to the immediately next primary-open card. Prompt changes and input cleanup do not trigger a submission.
- `src/apps/tunotes/ui/note-entry.ts` and `practice-view.ts`: compact method selection, Open action, keyboard routing, lifecycle cleanup, and the existing shared feedback surface.
- `src/apps/tunotes/engine/practice.ts` and `challenge.ts`: accept a fingering answer through existing scoring and advancement. Held physical state survives advancement; a new intentional input change is necessary to answer again.
- `src/apps/tunotes/engine/adaptive.ts`: continues observing accuracy, but does not invent a guessed pitch from a fingering code for spelling contrast exercises.
- `src/apps/tunotes/persistence/store.ts`: snapshot version 7 stores and validates fingering and musical-keyboard observations. Earlier snapshots migrate on read. Older application versions cannot read version 7 backups.
- `src/apps/tunotes/ui/multiplayer-view.ts`: accepts the shared answer type; its input behavior remains note names.
- `src/apps/tunotes/styles.css`: simple outlined valve caps, stems, and casings inside fixed touch-safe targets. Held caps move downward and tint; the casing stays still. Horn’s T control uses a compact outlined lever. Reduced motion removes the transition while preserving the pressed position. Existing shared UI tokens and element helpers are reused.
- `tests/tunotes-fingering.test.ts`, `scripts/notes-fingering-browser-check.mjs`, and `package.json`: unit and browser coverage, with the new browser script included in `test:browser`.
- Existing adaptive, challenge, and configurator tests now expect migrated snapshot version 7.

## Validation

Node 24.22.1, dependencies installed with `npm ci`.

- `npm run check`: 472 tests passed, typecheck and hosted build passed.
- New fingering browser checks: Chromium and Firefox. Real simultaneous touch contacts are exercised in Chromium through CDP, including valves 2+4. Tests cover fourth-valve scoring and backups for both instruments, repeated held keys, configuration switching, and all 16 held-state combinations. Desktop 1280 px and mobile 360 px layouts have no horizontal overflow and valve targets exceed 44 px.
- Existing tUno `browser-check.mjs`: passed in hosted and offline modes after keyboard extraction.
- Existing `notes-input-browser-check.mjs`: passed, including note-name keyboard, pointer, accidental, and touchscreen behavior.
- Existing `notes-challenge-browser-check.mjs`: passed, including hosted/offline gating, scoring, countdowns, navigation, and responsive layout.
- Existing `notes-multiplayer-browser-check.mjs`: passed, including hosted/offline rosters, independent keyboard lanes, concurrent touch, and responsive layouts.
- Shared input-panel update: Uno234 `counting-plan-browser-check.mjs` passed; tuNotes pill switching and available-method coverage passed in Chromium and Firefox. Note names retain 44px touch targets.
- `git diff --check`: passed.
- Existing `notes-browser-check.mjs`: fails at line 68, expecting two attempts after a second intentional click in Normal (instant advancement) mode. The same assertion fails on an untouched HEAD archive, confirming a pre-existing test expectation mismatch.

## Limits

An intermediate fingering held for at least 350 ms can submit; this is an explicit, unit-tested limitation of the settling policy. Holding a correct combination alone cannot answer a subsequent card. A beat-based activity can consume held state directly without this policy.

Four-valve mode adds 4 as an alternative to 1+3 and 2+4 as an alternative to 1+2+3, plus the documented common alternatives in the current range. Three-valve choices remain acceptable. Switching configurations cancels held states and pending submissions. Valve 4 occupies the last right-hand mask position (`00000001`). Scoring and saved observations accept valid masks independently of the current control layout.

Physical iOS/Android hardware and Safari were not tested. Input method and valve-count choices are session-local. Other tuba tunings, compensating/non-compensating pedal-register extensions, reversed horn triggers, multiplayer instrument mappings, and continuous beat-based evaluation are not implemented. Existing preset ranges are fully covered; no false-tone or compensating-system assumptions are needed.

Keyboard observations store their octave-matching rule. Older observations without that flag retain exact-octave grading when imported. The current piano always submits octave-agnostic answers; historical strict results remain importable.

## String Big 5 input

Violin, viola, cello and double bass are available in the same instrument picker when the exercise pitches are covered by their Big 5 charts. The shared held-input component displays four round fingertip pads, with left index = 1 through little finger = 4. F/D/S/A match those fingers on the keyboard; Space or Open submits an open string. On touch devices in landscape, strings default to the right edge with finger 1 at the top. No string or position selector is required: the displayed pitch is the grading target.

The highest held left-hand finger determines a stopped note. Any lower fingers may remain held; right-hand bits are rejected. Violin/viola use 0–1–2–3–4 and accept the next open string instead of finger 4 where available. Violin prioritizes its open strings (G3, D4, A4, E5); D4, A4, and E5 retain all fourth-finger combinations as alternatives. This also enables release-to-open for those violin notes. Cello uses 0–1–3–4–0 across adjacent strings; the A-string Big 5's upper E requires a shift and accepts finger 1. Bass uses written-pitch octaves and 0–1–4–0–1 across adjacent strings; the highest G-string Big 5 uses shifted 1/4 for C/D. This is a limited Big 5 chart, not a general fingerboard, shift trainer or validator of every possible fingering. Unsupported pitches disable that instrument choice.

Chart references: [Yamaha violin fingering and finger numbering](https://www.yamaha.com/en/musical_instrument_guide/violin/play/play003.html), [Ailbhe McDonagh's cello first-position lesson](https://www.ailbhemcdonagh.com/cello-basics-07-introduction-to-first-position.html), [CelloGuide position chart](https://celloguide.com/wp-content/uploads/2017/09/celloguide-note-chart.pdf), and [Patrick Fowler's double-bass first/third-position lesson](https://www.fowlerbass.com/switching-to-the-double-bass-chapter-2). No chart artwork is reproduced.

Validation includes exhaustive held-mask checks, all 16 string Big 5 preset pools, grading and backup round trips, rolling keyboard input, repeated notes, explicit Open, multitouch cancellation and method switching. Browser coverage uses all primary and secondary viewport profiles for setup, input/feedback, picker and results, plus both landscape regression sizes. Fold8 profiles remain provisional; real-device ergonomics and browser zoom need physical release review.


## Compact grip controls

Move, Flip, and Spacing live beside Open inside the fingering panel. Move cycles left → bottom → right; Flip reverses the finger arrangement without changing mask positions, labels, keyboard bindings, or grading. Horn's trigger stays reachable and follows the flipped arrangement. Narrow portrait layouts reserve a slim column below navigation; short landscape layouts reserve a bottom panel when selected. These controls do not open a new toolbar or dialog.

Preferences are device-local, per instrument/valve configuration and portrait/landscape orientation. Storage denial falls back to session memory. Layout changes clear held input and pending submissions, and Space activates the focused layout button rather than submitting Open. Touch landscape defaults are right/bottom-to-top for other brass and left/top-to-bottom for horn; flipping the horn produces 3–2–1–T from top to bottom. Strings default to right/top-to-bottom. Other contexts initially use the bottom panel. Spacing is saved separately per instrument/valve configuration and shared between orientations.

The fingering browser check exercises all three placements and Flip across the primary and secondary viewport profiles, including panel containment, no horizontal overflow, keyboard activation without scoring, preference reload, and cancellation during the settling window. Screenshot review supplements these checks. Physical grip comfort, Safari, real browser zoom, and the provisional Fold8 dimensions still require device review.

Validation for the compact controls: Node 24.22.1; `npm run check` (514 tests, typecheck, build); expanded fingering checks in Chromium and Firefox; viewport smoke checks in both engines; existing Chromium note-input checks; and `git diff --check` passed. After final landscape spacing changes, focused Practice/Challenge checks at 844 × 390, 667 × 375, 1280 × 600, and 1280 × 720 passed in both engines, including count/control separation and companion containment. Reviewed screenshots are under `dist/validation/grip-*` (generated, not committed).


## Lifting for Open in solo Practice

Owner decision, December 2026 ([B03](../pedagogy.md#b03-in-detail)). This applies to Practice outside a class. [Release to open](#release-to-open) below still describes Challenge, the games and Class Mode.

When a player lets go, compared with when the next note appears:

| Pace | Next note appears | A hand that lets go as soon as the answer counts |
| --- | --- | --- |
| Normal | At once, with the fingers still down | Always lifts after the note appears |
| Correct Only | 250 ms after a right answer, 800 ms after a miss | Has usually let go already |
| Auto Every | At the end of the current note, up to 8 seconds later | Has let go already |

An open note counts when the hand is up, by one of three routes:

| The hand | Counts |
| --- | --- |
| Let go of the previous answer at least 300 ms after the open note appeared | 350 ms after the lift, as before |
| Let go sooner than that, or before the note appeared | Once the note has been showing for 1 second |
| Tried another finger on the open note and let go | 1 second after that lift |

Auto Every sets its own pace, so the second and third routes wait for three quarters of the note instead of 1 second. With **Show next note**, the student has already seen the note, so any lift near the change counts after 350 ms. The hand must always be up for at least 350 ms.

A hand that let go before the note appeared counts only when the student fingered the note just before it, right or wrong. Losing focus, hiding the page, pausing, moving the panel and changing input all forget that. After one of those, a press and lift, Open or Space answers.

Effect on scores and history:

- The answer is an ordinary right answer. It feeds accuracy, streaks, treats, adaptive practice and the invitation in the same way.
- History keeps the real time from the note appearing, so these open notes record about 1 second. The average response time can rise for a student who lets go early.
- A student who stops playing can be credited for one open note at most, directly after their last fingered answer. A student who never plays is never credited.

Order: a round starts on a fingered note, and no two open notes are neighbors, wherever the notes allow it. The shuffled bag puts the open note back for later, so notes stay evenly shared. Adaptive practice removes the open notes before it weighs the rest. Correct Only still repeats a missed open note. A note already previewed by Auto Every keeps its place if the student changes input. If the new input can't play the current note, its replacement is fingered. The short run on slipped notes and the notes Adaptive adds follow the same order and lift rule. Nothing counts once a round has finished.

What is open comes from the chart: the first listed fingering for winds, and any open string for strings. The viola chart lists fourth finger before the open G, D and A strings. Both answers are right, and lifting now works for them in solo Practice. Horn notes with only an open alternate never answer themselves.

Tests: `tests/tunotes-open-lift.test.ts`, `scripts/notes-open-lift-browser-check.mjs`, and `OUTRO_ONLY=lift` in `scripts/round-outro-rehearsal.mjs` for the rope result screen. The browser check uses real touches in Chromium. Firefox automation cannot hold a touch, so it holds a mouse pointer. No phone, tablet or student has tried the timing yet.

## Release to open

After a held fingering submits an answer, releasing all fingers on the immediately next card submits Open after the normal 350 ms settling window, provided that card's primary fingering in the selected chart is the all-zero mask. Primary means the first chart entry; an open alternate alone does not enable this shortcut. Partial releases may roll into the full release within the settling window. Adding a finger cancels the release shortcut.

Outside solo Practice, the first card, repeated open cards, and release before the next card appears still need Open or Space. Both explicit controls remain available. Cancelled pointers, lost focus, rotation, Move/Flip, instrument changes, pauses, and stale prompts cannot submit open. A hold retained through feedback can release once the next card is active; a release during feedback is not queued.

Policy tests cover the settling boundary, synchronous advancement, delayed advancement, interrupted releases, stale sessions/prompts, explicit Open, and repeated open cards. The browser fixture exercises keyboard and pointer releases through the production note-entry and scoring engine, plus pointer cancellation and layout cleanup.

Release-to-open validation: Node 24.22.1 with `npm ci`; `npm run check` passed (518 tests, typecheck, build). Chromium and Firefox completed the existing viewport/activity sections and the new keyboard/pointer release cases. After updating the horn test's former release-does-nothing expectation, the complete deterministic input-fixture section passed in both engines. `git diff --check` passed. No visual layout changes were made for this behavior.

Violin open-string priority validation: `npm run check` passed with 519 tests. Exhaustive mask checks retain every fourth-finger alternative for D4/A4/E5 and keep B5 fingered. The deterministic browser input fixture passed in Chromium and Firefox, including E4 → D4, B4 → A4, and F♯5 → E5 release-to-open transitions. No visual layout changes were required.


## Finger spacing and horn hand geometry

`src/shared/input/fingering-layout.ts` defines Compact (68 px), Regular (84 px, the default), and Wide (100 px) center-to-center steps. Main finger positions lie on one local axis. A thumb descriptor supplies its index, anchor finger, and along/across offsets; the horn trigger is three quarters of a step beyond valve 1 and one step toward the thumb. The input component renders these centered coordinates without changing held state, masks, keyboard bindings, or fingering definitions.

CSS maps these coordinates onto horizontal or vertical layouts using the instrument's hand. Flip turns both axes together so the thumb follows the fingers without changing handedness. Move only repositions the panel. Flipped vertical horn order is valve 3, valve 2, valve 1, then T below and to the left of valve 1, on either panel side. No viewport-specific trigger anchoring or reordering remains. Container bounds constrain the same step for all controls, including the trigger. Short portrait columns keep the method selector in one row and place Open/Move/Flip/Spacing in two rows; short landscape uses a horizontal action row. Touch targets remain 64 × 64 px across presets; `--play-scale` compensates for the existing play-surface scaling so large displays do not enlarge hand distances.

Spacing cycles immediately, with the current preset exposed through its accessible label and title. `tunotes:finger-spacing:<instrument-choice>` uses the same local-storage/session-memory convention as Move and Flip, while retaining one spacing preference through orientation changes. The existing shared `FINGERING_SETTLE_MS` in `engine/fingering-policy.ts` is 350; no other evaluation logic changes.

Validation exercises all three presets and both flip states at every Move position for horn, trumpet, four-valve tuba/euphonium, and all four string instruments. It checks target overlap, panel/viewport containment, bounded reach, fixed target size, preference reload/rotation, visible V shortcut, keyboard entry, and automatic evaluation. Chromium also exercises simultaneous valve/trigger touches and partial release under every spacing preset. Generated screenshots live under `dist/validation/`; they are not committed.

Physical hand comfort, Safari, actual browser zoom/enlarged text, and classroom viewing distance require device review. Fold8 dimensions remain provisional.

The deterministic input fixture can be run independently against an existing build with `TUNO_FINGERING_FIXTURE_ONLY=1 node scripts/notes-fingering-browser-check.mjs` (add `TUNO_BROWSER=firefox` for Firefox). It also covers keyboard activation of Spacing and session persistence when a storage write fails but an older preference remains readable.

Refinement validation (2026-10-29): Node 24.22.1 with `npm ci`; `npm run check` (528 tests, typecheck, hosted build); the expanded fingering activity checks and focused input fixtures in Chromium and Firefox; viewport smoke checks in both engines; existing Chromium note-input checks; and `git diff --check` passed. Reviewed screenshots include all primary profiles, narrow/short columns, compact/wide spacing, landscape bottom/side layouts, and low-brass/string regressions.

Handedness correction: the thumb side comes from the instrument, never the panel edge. The browser regression checks the signed orientation of valve 1, valve 2, and T across all presets, Move positions, and Flip states; flipped vertical T must be below and left of valve 1. `npm run check` (528 tests) and `TUNO_FINGERING_INSTRUMENTS=horn-f node scripts/notes-fingering-browser-check.mjs` passed in Chromium and Firefox, including all 12 viewport profiles and the full input fixtures. Reviewed portrait, landscape, and classroom screenshots confirm the corrected thumb side.


## Touchscreen gesture protection

The complete `.fingering-input` surface, including spaces between targets, uses `touch-action: none`. Non-passive `touchstart`/`touchmove` handlers and Safari `gesturestart`/`gesturechange` guards on that component cancel browser gestures while it is enabled. The previous button-level touch guard is delegated to the containing surface. Pointer capture, held-source tracking, release/cancellation, and evaluation timing are unchanged. Page zoom outside the playing surface remains available; there is no document-wide gesture handler or restrictive viewport metadata. See the [Pointer Events touch-action specification](https://www.w3.org/TR/pointerevents/#the-touch-action-css-property) and [Apple gesture-event handling](https://developer.apple.com/library/archive/documentation/AppleApplications/Reference/SafariWebContent/HandlingEvents/HandlingEvents.html).

Validation: `npm run check` passed (528 tests, typecheck, hosted build). The horn viewport matrix and full input fixture passed in Chromium and Firefox. Chromium touchscreen checks at 1366 × 650 and 360 × 740 enter T, then valve 1, then valve 2 for each spacing preset, move the held contacts in a pinch-like pattern, and add/move/remove a contact in a gap. T+1+2 remains held, viewport scale stays unchanged, and partial release retains the other contacts. Synthetic guard checks in both engines verify cancellation inside the surface and ordinary event handling outside it. Actual laptop hardware/browser confirmation and native Safari gesture recognition remain untested.

Horn keyboard mirroring: E holds valve 1, W holds valve 2, Q holds valve 3, and V holds the trigger. This mapping stays fixed across Move, Flip, spacing, and orientation changes. The displayed key hints, accessible shortcuts, and Practice help match. Fingering masks and accepted answers are unchanged. Validation passed: `npm run check` (528 tests), the horn viewport matrix and full input fixtures in Chromium/Firefox, including all horn key chords in both Flip states and both trigger press orders, plus screenshot review and `git diff --check`.


## Larger hand controls after Fold8 cover-screen feedback

Targets are now 64 × 64 CSS px, with 56 px valve caps and 48 px string pads. Spacing stays independent of target size. The shared hand coordinates keep the horn trigger diagonally adjacent to valve 1 (along −0.75, across 1), preserving its left-hand geometry through Move and Flip. Full trigger evaluation and the 350 ms settling window are unchanged.

Standard narrow side panels grow to 136 px and give the instrument label more width, keeping four-valve labels from consuming finger space. Side-panel widths reserve additional space for thumb controls: up to 176 px on narrow screens (leaving at least 160 px before page insets) and a 168 px hand lane beside the layout tools on larger screens. The music uses the remaining width. Horizontal thumb layouts reserve 168 px of height; other instruments retain their 112 px row. The input panel compensates for play-stage scaling so its width can accommodate the fixed targets. Compact thumb layouts reserve additional stage height; landscape Challenge places actions beside the scene and uses the available scene height for notation. Presets remain capped at 68/84/100 CSS px rather than growing with the display.

The user's cover-screen screenshots motivated this revision; their screenshot resolution does not establish a CSS viewport or physical pixel size. Fold8 viewport fixtures remain provisional. Actual comfort and simultaneous thumb/valve reach need another check on that device.

Validation: Node 24.22.1, `npm ci`, `npm run check` (528 tests, typecheck, hosted build), and the final hosted build passed. The complete fingering browser check passed in Chromium and Firefox for all eight instruments across all 12 primary/secondary viewport profiles, including all placements, Flip states, spacing presets, rotation, persistence, and the deterministic input fixtures. Reviewed primary-profile and narrow/landscape screenshots, including horn and string/four-valve layouts. `git diff --check` passed. Real browser zoom, Safari, and physical-device comfort remain unverified.

## User-controlled arrangement size

Resize enters an explicit edit mode with a draggable corner handle. The finger pads, labels, thumb control, and spacing scale together. Done (or Escape) returns to held fingering input. While editing, valve/trigger presses and Open cannot submit an answer; normal momentary input and the shared 350 ms settling policy resume afterward. This does not pause the Challenge timer.

`src/shared/input/fingering-resize.ts` owns the presentation-only geometry, pointer capture, resize handle, and keyboard adjustment. Arrow keys adjust size, Home restores the default, and End fills the available area. A ResizeObserver fits the requested size to the available input rectangle. The baseline is 64 px targets and the existing spacing presets; the smallest user setting is 75% (48 px targets where the viewport supports them). Side panels can expand while reserving room for music, and the horizontal panel no longer has the previous 480 px width cap. The arrangement retains its proportions when it reaches an area boundary.

`note-entry.ts` gates input during editing and stores requested size under `tunotes:finger-scale:<instrument>:<orientation>`, with the existing session-memory fallback when storage fails. Move, Flip, and Spacing remain available. Rotation exits edit mode and restores that orientation's preference. A drag interrupted by rotation is saved to the orientation where it began. Sizes are relative to the baseline, not promised physical inches: the user's approximately two-inch horn valve span is a hand-fit reference, not a CSS-inch calibration.

Validation: Node 24.22.1 and `npm run check` passed (538 tests, typecheck, hosted build). Chromium and Firefox ran the eight-instrument, 12-profile matrix and deterministic held-input/gesture/scoring fixtures. After the final panel-width and navigation correction, both engines repeated the horn/string matrix and input fixtures, including drag, fill/reset, disabled submission while resizing, orientation persistence, storage denial, control containment, and navigation-label overlap. Reviewed primary-profile and narrow/landscape screenshots. The side-panel width is bounded by the attainable hand footprint; navigation retains its label widths and wraps the other header actions when needed. `git diff --check` passed. Physical-device comfort, real browser zoom, and native Safari behavior remain unverified.

## Consecutive primary fingerings

Practice and Challenge select a different primary fingering for the next prompt whenever the active pool permits it. This applies only while Instrument input uses a fingering chart, and follows the selected instrument and valve configuration even when these differ from the preset. Alternate fingerings remain valid answers. Adaptive selection filters its candidates before weighting; shuffled selection defers matching cards and, when necessary, inserts a different-fingering card from the pool so deferred notes still appear. Solo Practice also starts on a fingered note and separates every pair of open notes. Pools containing only one primary fingering retain repeats, and Until correct retains the current note after a mistake. Note Names and piano selection retain their existing behavior.

Regression coverage includes shared-fingering pitches across octaves, depleted bags, adaptive selection, single-fingering pools, input-mode switching, and a browser fixture using the active input chart. Existing held-finger and release-to-open checks continue to cover direct transitions.

## Fixed panel and movable hand arrangement

Resizing now consumes the free space inside the existing input area; it never widens the panel or borrows staff space. This supersedes the expanding-panel behavior above. The Resize/Done label retains its intrinsic width so entering edit mode does not reflow the toolbar.

In Resize mode, drag the outlined arrangement to reposition it, or drag the corner handle to scale it. The entire outline is a drag target, including the spaces between pads. A focused outline supports arrow-key movement and Home to center; the focused corner retains its existing size shortcuts. Done or Escape returns to playing. Move still chooses left/bottom/right placement of the panel, and Flip still changes the hand arrangement.

The shared resize helper represents position as normalized x/y values within the remaining free space (0 = leading edge, 0.5 = center, 1 = trailing edge). Pads, labels, and thumb controls share one translation and remain within the input area at every size. The position preference uses `tunotes:finger-position:<instrument>:<orientation>` with the same storage/session fallback as size. Size changes and viewport changes preserve the requested alignment, so a string player can align controls toward the phone's edge without sacrificing notation width. Controls cannot move into the staff or layout-tool area.

Validation: `npm run check` passed on Node 24.22.1 (543 tests, typecheck, hosted build). Chromium and Firefox passed the horn/string matrix across all 12 profiles and the shared keyboard, multitouch, gesture, transition, scoring, open-fingering, and storage fixtures. Added checks for fixed panel/staff bounds, pointer dragging to the input edges, containment, keyboard centering, and position persistence through reload/rotation. Reviewed primary-profile and narrow/landscape screenshots; narrow toolbar labels retain 44 px touch targets. Physical left-hand grip comfort and real-device touch dragging still need testing on the Fold cover screen.

## Adjustment controls

The panel-placement action is now **Move Panel**, and the edit-mode entry is **Adjust Input** (return with **Done** or Escape). The panel starts with “Hold fingers for best experience.” Open, Move Panel, and Adjust Input sit below the input. While adjusting, the transparent outline places Move at top left, Flip at top right, Spacing at bottom center, and Resize at bottom right. Flip and Spacing retain accessible labels and hover titles. These overlay controls do not change the available hand or staff space. Size/position editing, persistence, and held-input behavior are unchanged.

Validation: Node 24.22.1, `npm run check` (543 tests, typecheck, hosted build), and final typecheck/build passed. Chromium and Firefox checks cover horn and strings at all 12 viewport profiles, including hidden/visible adjustment-tool assertions, keyboard activation, spacing/flip preferences, fixed panel/staff bounds, and the shared held-input fixtures. Primary and narrow/landscape screenshots were reviewed; `git diff --check` passed.

## Ten-position fingering codes

[The fingering model specification](../fingering-model-spec.md) defines
`left|right[|string]`, with five anatomical positions per hand and thumbs in the
middle. Shared parsing supports simultaneous control groups and canonical ordering.
Instrument validation and pitch acceptance remain separate from syntax validation.
Existing input emits primary-control states only; chart data may express groups
and optional string identity without adding string-selection controls.

All existing brass and string charts now use this format. Named finger positions
replace numeric mask offsets in held input and display state, including the horn
thumb indicator. The horn thumb and string little finger are distinct. Keyboard
bindings, visual ordering, settling, cancellation, and lower-held-string-finger
allowances remain unchanged. Primary-fingering avoidance compares hand states,
ignoring optional string identity for the current finger-only input.

The initial migration used schema 6 with the `mask` field and existing storage key. Supported
older snapshots and backups migrate on reading, resolve the explicit instrument
before preset fallback, and retain incorrect answers as well as correct ones.
No string is inferred from old data. Failed validation preserves existing stored
data; that initial implementation wrote schema 6. The consumer migration below supersedes
its field names and output version. Existing string charts remain
unspecified by string: string-specific exercises need verified per-string entries
and exercise context in a later change.

Validation: Node 24.22.1, `npm ci`, and `npm run check` passed (549 tests,
typecheck, hosted build). Regression hashes captured from base commit `374a2e3`
verify every original pitch and ordered fingering alternative across all ten chart
configurations. Tests cover all ten positions, grouped controls, malformed codes,
string-context matching, legacy schemas 0–5, repeated migration, preset fallback,
incorrect historical answers, and storage failure preservation.

Chromium and Firefox completed the eight-instrument matrix across all 12 viewport
profiles. The subsequent deterministic fixture exposed one remaining legacy
expectation in the test's generated horn chords (the application returned the
correct ten-position code). After updating that expectation, both engines passed
the complete fixture-only rerun, including keyboard/touch input, horn chords,
scoring, release-to-open, cancellation, repeated notes, and storage checks.
Reviewed primary-profile horn and violin screenshots, four-valve layouts, and
narrow/landscape, menu, and results screenshots. `git diff --check` passed.
Physical-device touch behavior, native Safari, and real browser zoom remain
unverified; no visual layout changes are introduced by this migration.


## Fingering consumers and schema 7

All active fingering consumers use `FingeringCode` and `code`: chart helpers,
held-input state, UI callbacks, Practice/Challenge answers, observations, and
browser fixtures. The input element exposes `data-code`. The legacy `mask` name
is confined to backward-compatible persistence decoding and its regression tests.

Practice rejects malformed codes before recording an attempt and canonicalizes
valid codes before scoring and recording them. The settling policy canonicalizes
groups before comparing states, so equivalent control order does not restart the
timer. Open-hand checks ignore optional string identity, including release-to-open
and the UI's primary-fingering check. Current physical input remains finger-only.

Schema 7 writes the `code` field. Versions 0–5 read eight-position `mask` values;
version 6 reads ten-position `mask` values. Import rejects mixed or wrong-version
field names, and every successful import/export normalizes to schema 7.

Validation: `npm run check` passed on Node 24.22.1 (554 tests, typecheck,
hosted build). Both Chromium and Firefox passed the complete deterministic input
fixture with `TUNO_FINGERING_FIXTURE_ONLY=1`, including the renamed DOM attribute,
keyboard and touch holds, scoring, cancellation, repeated notes, horn chords,
release-to-open, and storage checks. New regressions cover canonical settling,
open-hand string metadata, invalid-attempt rejection, string-independent prompt
selection, and schema 6-to-7 conversion with strict field validation.
The earlier 12-profile layout matrix and screenshot review remain applicable:
this follow-up changes data handling and attribute names, not layout or controls.
`git diff --check` passed.

## Shared input layout and horn default

New layouts start with a bottom panel for every instrument, including landscape.
The horn's horizontal baseline is 3–2–1 from left to right, with T below and to
the right of valve 1, matching the left hand. Move Panel and Adjust Input remain
available; switching instruments keeps panel placement, Flip, size, and hand
position. Portrait and landscape retain separate fits. Instrument anatomy and
keyboard shortcuts remain part of the instrument configuration.

Short landscape puts the score, notation, and Practice actions in separate
columns, including the 667 × 375 regression size, so the bottom panel does not
force the score and Pause/Finish controls to overlap.

The shared keys are `tunotes:grip:<orientation>`,
`tunotes:finger-scale:<orientation>`, `tunotes:finger-position:<orientation>`,
and `tunotes:finger-spacing`. When a shared preference is first loaded, the
current instrument's older preference is adopted if available. Later instrument
changes use the shared fit. Migrating a bottom horn layout reverses its saved
Flip flag to preserve the user's physical arrangement under the corrected
baseline. Session caches also retain the shared fit when storage writes fail.

Browser regressions cover the fresh horn default at all 12 viewport profiles,
shared preferences across brass and strings, reload, rotation, legacy migration
in both Flip states, and unavailable storage.

Validation: Node 24.22.1, `npm ci`, and `npm run check` passed (559 tests,
typecheck, hosted build). Chromium and Firefox passed the complete eight-instrument
matrix across all 12 profiles, the 844 × 390 and 667 × 375 bottom-panel checks,
and the deterministic input/scoring and preference fixtures. Chromium viewport
smoke checks passed all 12 profiles. Reviewed primary-profile horn screenshots,
short landscape Practice/Challenge, and four-valve layouts. `git diff --check`
passed. Physical-device comfort, native Safari, and real browser zoom remain
unverified.

## Fingering warm-up and Move my hand

Automated coverage: `tests/fingering-warm-up.test.ts` plays every instrument with and without lights and never sends an explicit Open. It reaches Open by a normal lift, one finger at a time, a wrong finger, an early lift, Show me and lost focus. `scripts/notes-warm-up-browser-check.mjs` covers first use by each route, Skip, replay, the places it must stay closed, unchanged saved choices and layout at every viewport profile in Chromium and Firefox.

Every instrument starts from a resting hand. `tests/hand-reading.test.ts`, `tests/hand-sensor.test.ts` and `tests/hand-geometry.test.ts` cover order, layout, touches, saved fits, exact places and when the hand step is asked.

- `scripts/notes-hand-first-browser-check.mjs` plays the warm-up on phones upright and sideways, the narrowest phone and a Chromebook, with three and four fingers, awkward spots, extra fingers, a palm, interruptions, turning, one finger, keys, mouse and themes.
- `scripts/notes-move-hand-browser-check.mjs` opens Move my hand in Practice, Challenge, Uno Says, Yard Guard and Hot Dog Relay. Each scene checks that nothing is answered, the activity waits, the pads land where they should and nothing is covered. Practice uses all four layouts, and the games use two, on the narrowest phone and a sideways one. It includes Adjust, earlier layouts, the keyboard alone and a class pause.
- `scripts/notes-games-hand-browser-check.mjs` starts every scene with a browser that remembers nothing. In Yard Guard, Uno Says, Hot Dog Relay and Challenge it rests a hand at the bottom, left, right and high on the screen, upright and sideways, for trumpet, horn, four-valve euphonium and violin. All four play on the smallest phone and the shortest sideways one, and one of them at each other phone and tablet size. The place takes turns, so not every combination is played. It compares the center and size of every pad on the hand screen with the pads in play (2 px), and checks that everything needed is large enough, on screen, uncovered and does not scroll. It also covers larger text, Place them for me, Skip, the old tip, the keyboard alone, turning, the background, a paused yard, two instruments in one relay, refused storage and one hand carried through every activity.
- `scripts/notes-fingering-browser-check.mjs` covers sizes, spacing, order, Reset, rotation, refused storage and real held chords after an adjustment. The yard-guard and hot-dog checks cover pausing around it.

Name part of a scene to run only that one. `TUNO_SHARD=1/4` splits either hand check. Chromium receives simulated multi-touch and Firefox receives scripted pointer events. Neither shows what a real phone does with three or four resting fingers, so use `/notes/?touches` on real devices: iPhone and Android, upright and sideways, trumpet, horn, a four-valve instrument and violin.

Playtest with students before release: whether they lift without being told twice, whether resting a hand is clear without help, whether 700 ms feels right on the open note, and whether four notes are enough. Real phones, Chromebooks, Safari and screen readers are untested.
