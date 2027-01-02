# Responsive design standard

All UI work targets four primary contexts: classroom display, student Chromebook,
standard phone, and Galaxy Z Fold8 cover screen. The executable source of viewport
sizes is [viewport-profiles.mjs](../scripts/viewport-profiles.mjs). Sizes are CSS
viewport pixels (available browser content), not hardware resolution or promises
of device emulation. These are test targets, not required CSS breakpoints; use
fluid layout and content-driven breakpoints between them.

## Shared navigation

Follow the [application shell](architecture/application-shell.md) for frame sizing, menus and role-specific controls. Change the workspace width freely while keeping navigation aligned to the viewport. Compare Uno234 and Mutt Merge at 1366 × 650. Rotate a phone with the selector open and check focus, labels, the task and the utility footer. Keep the frame in normal flow so zoom and long settings can scroll.

## Recompose around the task

When the aspect ratio or available space changes, rearrange the activity first. Prioritize in this order.

1. Musical prompt and immediate feedback
2. Primary response controls
3. Essential activity controls
4. Secondary configuration and navigation
5. Decorative artwork and supplemental information

In landscape, put Uno234 notation beside the response palette or arrange UnoMet tempo, character and transport horizontally. Keep large notation and reachable inputs together in compact portrait. Let Pass and Play expand the character and staff only when the player panel has room. Keep answer targets stable across prompts. Prefer progressive disclosure before shrinking notation, text or targets. Minimize scrolling during practice. Allow scrolling for reports, settings, long selections and references.

After building, run `node scripts/practice-visibility-browser-check.mjs` and `node scripts/notes-viewport-browser-check.mjs`. Inspect actual control bounds before and after correction and distinguish setup, active response and results. Include the 844 × 390 landscape check.

### Pass and Play

Use the measured play area after navigation and browser chrome. In [the play surface](../src/apps/tunotes/ui/play-surface.ts), a single turn gets a split layout when the area is at least 540 CSS pixels wide, under 470 high and at least 1.5 times as wide as it is tall. The left two fifths hold the player, timer, progress, Uno and paper. The right three fifths reserve stable columns for names and accidentals or solfège. Preserve the portrait stack and the other multiplayer seating arrangements. During handoff and pause, use this same space for Uno and instructions.

The [handoff review](../scripts/pass-and-play-review.mjs) rotates a live turn across the standard profiles plus 667 × 375 and 740 × 360. Inspect the 844 × 390 prompt, accidental placement, pause and resume, and the incoming player's name. Ensure that reflow never starts a turn.

On a phone, tap the tempo steps and Tap tempo quickly, then try the beat accents, octave buttons and piano keys. Repeated taps should stay at the same zoom level. Check that two fingers can still pinch to zoom.

## Spacing roles

Choose a gap by the relationship it shows. The roles in [tokens.css](../src/tokens.css) name the shared scale.

| Role | Size | Use it between |
| --- | --- | --- |
| `--gap-label` | 4px | a label and its control |
| `--gap-sibling` | 8px | controls in one decision |
| `--gap-related` | 12px | the music and the controls that answer it |
| `--gap-group` | 24px | separate decisions |
| `--pad-card` | 16px | the edge of an activity or setup card and its contents |
| `--pad-browse` | 24px | the edge of a card on pages for browsing |

### Vertical spacing

Use the vertical roles for rows and for space above and below content. They draw directly from the scale so a vertical adjustment leaves horizontal layout alone. Keep the existing roles above for unchanged layouts and horizontal uses.

| Role | Default | What it separates |
| --- | --- | --- |
| `--vertical-gap-label` | 4px | A label and its field |
| `--vertical-gap-text` | 4px | A heading and its description, or a caption and its detail |
| `--vertical-gap-sibling` | 8px | Options in one choice, or actions in one set |
| `--vertical-gap-related` | 12px | A prompt and its response, such as music and the controls that answer it |
| `--vertical-gap-section` | 16px | Sections of one task, such as a preview and its settings |
| `--vertical-gap-group` | 24px | Separate decisions |
| `--vertical-pad-control` | 8px | A button or field edge and its contents |
| `--vertical-pad-card` | 16px | An activity or setup card edge and its contents |
| `--vertical-pad-browse` | 24px | A browsing card edge and its contents |
| `--vertical-pad-dialog` | 24px | A dialog edge and its contents |

When space is tight, keep the same relationship. Use `--vertical-gap-sibling-compact` (4px) or `--vertical-gap-related-compact` (8px) to keep a set of controls or the music and its answers together. For compact surfaces use `--vertical-pad-control-compact` (4px), `--vertical-pad-card-compact` (8px) or `--vertical-pad-dialog-compact` (16px). Preserve the tap area.

For a wrapping set of actions, `gap: var(--vertical-gap-sibling) 12px` changes only the row spacing when the old gap was 12px. A single horizontal row that never wraps needs no vertical gap. For a card, `padding-block` and `padding-inline` let the two axes vary independently. Check later shorthand overrides and preserve safe area insets. Keep measured distances shared with layout code local and document what depends on them.

### Control height

Height has its own roles, because it runs out first:

| Role | Size | Use it for |
| --- | --- | --- |
| `--vertical-tap` | 44px | the height every control takes a tap in |
| `--vertical-size-segment` | 36px | the visible height of a secondary choice, such as modes and ways to answer |
| `--vertical-size-sentence` | 32px | the visible height of a field inside a sentence |
| `--vertical-pad-segment`, `--vertical-pad-sentence` | 3px, 6px | the empty space above and below it that still takes the tap |
| `--vertical-gap-sentence` | 4px | between the lines of a sentence |

A secondary control looks slim and still takes a 44px tap. Its clear edge reaches into the gaps beside it, so those gaps cost nothing. See [input-workspace.css](../src/shared/ui/input-workspace.css). Give the height this saves to the music and the dogs: students play for the treats, so the dog ranks almost level with the staff and the controls. Put a message in space that is already there, such as the foot of the paper or the sky over the dig, before giving it a row. Use the width beside a control before adding a row below it.

Use a plain length when a drawing, a measured fit or a touch target sets the size. Most older styles still use plain lengths, and that is fine. Change them when you work on that screen anyway. [A test](../tests/spacing-roles.test.mjs) fails when a stylesheet gains plain spacing lengths. Use a role, or run `node scripts/spacing-lengths.mjs --write` and say why in the pull request.

Spend spare height on the music and the dog first, then on the answers. An activity fills its screen: in Practice the staff and Uno share the height beside each other, or stacked on a tall screen, and in Perform the music grows, the drummer plays beside or above the pad, and the pad keeps one size near the hand. Never stretch a button to fill a screen. Only pages for browsing scroll.

Never size a student’s screen with plain `vh`. On a tablet or phone it counts the space behind the browser’s own bar, so the bottom of the screen ends up out of sight. Use `dvh` for a screen that fills the visible area and does not scroll. Use `svh` for a part of a page that scrolls: it is the height with the bar showing, so nothing changes size during a scroll. On a computer all three are the same, so desktop checks cannot catch this mistake.

## Short screens

New height rules use `max-height` of 700, 620 or 500 pixels: a Chromebook, a short laptop window and a phone on its side. They are design targets, not new test sizes: check them in the sizes a suite already visits. Older rules use many other heights. Move one to the nearest of these when you change it, and check both sides of the new limit.

## Target profiles

- Classroom: 1920 × 1080; secondary 1280 × 720. Prioritize large notation and
  unmistakable pitch/beat feedback. Review readability from the back of the room.
- Chromebook: 1366 × 650; secondary 1280 × 600. Allow for browser chrome and
  school display scaling. Exercise and primary response controls should be usable
  together without repeated scrolling. All actions must work with a keyboard.
- Phone: 390 × 844; secondary 360 × 640. Prioritize readable music, touch input,
  reachable dialogs, and usable space when browser controls or the keyboard appear.
- Galaxy Z Fold8 cover: **provisional** 400 × 650; short stress case 400 × 550.
  These are chosen layout fixtures, not measured Fold8 specifications. The inner
  screen is a secondary, also provisional 768 × 800 fixture.

Retain 320 × 568 narrow, 844 × 390 landscape, and 768 × 1024 tablet coverage.
Do not remove existing scenario-specific regression sizes when adopting profiles.

## Acceptance criteria

For every affected screen, check setup, active exercise/input, feedback/results,
and relevant menus/dialogs at all four primary profiles and applicable secondary
profiles. Screens must adapt between targets as well as at their exact sizes.

- No accidental page-wide horizontal scrolling, overlapping controls, clipped
  labels, or unreachable actions. Intentional notation/piano scrolling stays in
  its own region and must keep the selected item reachable.
- Dialogs fit the viewport; long contents scroll internally and their close/action
  controls remain reachable. Ordinary page scrolling is allowed.
- Preserve the existing 48px control-height design guidance for primary touch
  controls. Other touch targets, including tuNotes answer buttons, are at least
  44px. Color is never the only signal. Keep visible keyboard focus and equivalent keyboard actions. The focus ring shows while someone moves with the keyboard, and a tap or click hides it ([focus-ring.ts](../src/shared/ui/focus-ring.ts)); do not
  depend on hover. See [design handoff](https://github.com/butterfras-code/tuno/blob/8964e7890caf3bb097877291f0117f83db3b5d01/docs/design-handoff.md).
- Keep exercise and primary response controls visible together where feasible;
  short screens must not require repeatedly scrolling between stimulus and input.
  Do not shrink notation or text until it becomes unreadable to force a fit.
- Check 200% browser zoom, enlarged text, reduced motion, and landscape. CSS zoom
  and narrow viewport tests supplement, but do not replace, real browser zoom.
- Resizing, rotating, folding, and unfolding preserve exercise identity, answers,
  settings, and feedback. Input controls remain usable. Honor existing safe audio
  interruption behavior; never introduce automatic playback to restore a session.
- Classroom review checks notation, pitch/beat cues, contrast, and text at actual
  viewing distance. A large screenshot alone cannot establish readability.

## Automated checks

Run `npm run test:responsive` for a build and cross-app viewport smoke check.
Use `TUNO_BROWSER=firefox npm run test:responsive` for Firefox. Both engines run
this check as part of `npm run verify`; `npm run test:browser` includes it too.
To check an existing candidate without rebuilding, run
`node scripts/viewport-browser-check.mjs` (optionally with `TUNO_BROWSER=firefox`).

For active practice, run [practice visibility](../scripts/practice-visibility-browser-check.mjs)
with `node scripts/practice-visibility-browser-check.mjs` on the built candidate.
It records viewport bounds and screenshots in `dist/validation/practice-<engine>/`
for default Counts, Perform, count-in, checked counts, tuner, tone and both metronome views.
Check the score and response together, including the split landscape layout.
[Notes viewport](../scripts/notes-viewport-browser-check.mjs) checks fitted solo and
multiplayer stages, feedback, clipping and local SVG references. Setup, expanded
details, longer custom palettes and results may need scrolling.

The smoke check imports the shared profiles, visits the launcher and all five
public tool routes, checks page overflow and common information-dialog containment,
and saves viewport screenshots plus a JSON report under
`dist/validation/viewports-<engine>/`. It does not certify all activity states,
focus styling, touch accuracy, real zoom, or hardware support. Use the existing
activity-specific browser checks and visual review for those acceptance criteria.
New or updated activity checks should import `primaryViewports` or
`viewportProfiles` instead of copying the standard's dimensions.

Review the screenshots for affected screens and record failures honestly. Builds
replace `dist/`; retain candidate evidence before rebuilding.

## Physical review and Fold8 calibration

Physical checks are optional unless requested for a release (see
[AGENTS.md](../AGENTS.md#validation)). When running them, record the candidate revision/build, device, OS, browser/version,
browser versus installed mode, display/text scaling, viewport, scenarios, and
pass/fail/untested result. Check a real managed Chromebook, phone, the owner's
Galaxy Z Fold8, and the actual classroom display. Existing microphone, offline,
installation, and other release checks still apply.

On the Fold8, measure the cover and inner screens at normal display/text settings
in the browser used for tUno. Through browser remote debugging, capture:

```js
({
  width: window.innerWidth,
  height: window.innerHeight,
  devicePixelRatio: window.devicePixelRatio,
  visualViewport: window.visualViewport && {
    width: window.visualViewport.width,
    height: window.visualViewport.height,
    scale: window.visualViewport.scale,
  },
})
```

Record browser controls expanded/collapsed and keyboard-open behavior separately.
Replace the provisional cover and inner dimensions in the shared module and this
document with measured defaults, retaining the short-height stress fixture.
Do not mark the profiles measured until those observations are available.

With an exercise in progress, enter an answer and change a setting, then unfold
and fold without reloading. Confirm exercise, answer, settings, and feedback are
retained and controls remain reachable. Repeat with a dialog open and with audio
active; record any browser interruption and verify safe recovery. Automated
viewport resizing cannot establish physical folding or audio behavior.

## Reading and performing

For simultaneous reading and playing, reserve the playing hand from an accessible edge first. Measure actual line spacing, noteheads, target centers and clearance from utilities. Keep the hand stable through prompt and feedback changes. Test direct entry, rotation with another method active, return to a saved fit, cancellation during resize and enlarged text. Allow long configuration content to scroll. Record physical reach separately from browser geometry. See the [shared fingering contract](architecture/fingering.md).
