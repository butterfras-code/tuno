# Christmas week readability and layout review

[Seasonal readability #155](https://github.com/butterfras-code/tuno/issues/155) and
[responsive layouts #157](https://github.com/butterfras-code/tuno/issues/157) · December 14, 2026

The baseline was `80abd17` on dev, including the earlier holiday work in #164, the buddy picker, the landscape Practice fix and the Teacher Resources hub. Christmas Blanket uses `wonderland`, the former Holiday Max identifier. The saved `fireside` alias also resolves to it. There is no second Max scene to activate. The [theme tests](../../tests/theme.test.ts) cover migration and the December default.

## Before and after

Official Chromium captures at the same CSS dimensions. Each pair shows the same region, with the full viewport for Ready. Select an image for the original pixels.

| Reproduction and impact | Before | After |
| --- | --- | --- |
| **Challenge, 844 × 390.** Start Challenge and wait. The buddy covered the scoring formula. The cue and rules now determine how much room the buddy can use. | ![Buddy covers Correct notes](../evidence/christmas-week/ready-before.png) | ![Full instructions above Ready](../evidence/christmas-week/ready-after.png) |
| **Pause, 844 × 390.** The same positioning hid the unranked warning. The compact bottom keyboard retains its separate text-only pause layout. | ![Obscured warning](../evidence/christmas-week/pause-before.png) | ![Unranked warning visible](../evidence/christmas-week/pause-after.png) |
| **Tone, 1366 × 650.** Tab to C. The focused natural used to cover half of C♯, including the letter and part of its hit area. | ![C hides part of C sharp](../evidence/christmas-week/white-before.png) | ![C sharp remains fully exposed](../evidence/christmas-week/white-after.png) |
| **Tone, 1366 × 650.** Tab again. The focus outline now follows the key label as the key changes color. | ![Teal on a dark key](../evidence/christmas-week/black-before.png) | ![Cream ring on C sharp](../evidence/christmas-week/black-after.png) |
| **Navigation, 1366 × 650.** Focus Tools. Moving the ring onto the button keeps it clear of the changing window, lights and plaid. | ![Red outline on the window](../evidence/christmas-week/tools-before.png) | ![Dark outline on cream](../evidence/christmas-week/tools-after.png) |
| **Tone, 911 × 512.** Activate Mic overlapped Sound. The pitch meter now uses its own available width to arrange the readout. | ![Mic over Sound](../evidence/christmas-week/mic-before.png) | ![Mic within its meter](../evidence/christmas-week/mic-after.png) |
| **Worksheet polish, 320 × 568.** The last letter of Identification wrapped alone. The grid now reserves room for the longest word. All three choices were operable before the fix. | ![Stranded final letter](../evidence/christmas-week/document-before.png) | ![Two whole words](../evidence/christmas-week/document-after.png) |

## Seasonal measurements

Ratios use relative sRGB luminance, with 4.5 to 1 for ordinary text and 3 to 1 for focus and essential graphical cues. For the header, compare an opaque ring pixel with the same location in the unfocused capture. For the piano, compare with both gradient stops. These are local samples. The whole painting has no single background color.

| Element | Baseline | Revised |
| --- | --- | --- |
| Tools focus | #9a2640 against window sample #425860, **1.03:1** | #243e36 on #fffdf6, **11.35:1** |
| C♯ focus | #17634c against #171d1d to #334642, **1.40–2.38:1** | #fffbee, **9.68–16.49:1** |
| Selected key | #253128 on #ffd485, 9.69:1 | Same label and focus color |
| Accent button and muted copy | #fffdf6 on #9a2640, 7.57:1. #59574f on #fffdf6, 7.11:1 | Unchanged |
| Notation and staff | #302a26 and #655d54 on #fff9ec, 13.48:1 and 6.16:1 | Unchanged |
| Correct and incorrect music tokens | #146045 and #963328 on #fff9ec, 7.18:1 and 7.15:1 | Unchanged |

Axe's color-contrast rule reported no violations in the sampled Christmas route states below. Manual focus checks caught both failures above. Automated text results exclude some gradients, artwork and disabled controls. The [music check](../../scripts/music-paper-browser-check.mjs) separately checks unavailable accidentals, range highlighting and actual SVG marks. Dark notation stayed on warm paper in all four themes, including Under the Shed. Keep the quiet paper, lighting, stitching and plaid.

## Responsive matrix

Each row covered Sunny Yard, Under the Shed, Christmas Blanket and Classic in Chromium. The route sweep checked horizontal overflow and label bounds on Home, Teacher Resources, coloring, worksheets, Arcade landing, Tune, Tone, UnoMet, tuNotes setup, Band instruments, Practice, Challenge Ready and Uno234 Counts. Screenshot review sampled the layouts, with extra attention to Christmas. The interaction checks below used their own profiles and themes.

| CSS viewport | What to check again | Result |
| --- | --- | --- |
| 1920 × 1080 | Staff, answer keys, buddy and projector lobby | Clear in captures |
| 1366 × 768, 1366 × 650 | Keyboard navigation, score changes, tool tabs and shortcuts | Focus issues fixed. Practice answers remained reachable |
| 1280 × 720, 1280 × 600 | Short classroom windows, setup and active controls | No page overflow in active tuNotes |
| 768 × 1024, 768 × 800 | Range picker, meter, worksheet settings | Controls fit. Setup lists scroll |
| 390 × 844, 400 × 650, 400 × 550 | Labels, dialogs, buddy and pitch controls | Compact layout usable. Phone piano scrolls within its rail |
| 360 × 640, 320 × 568 | Narrow keyboard and document choices | Worksheet label fixed. Small accidental targets still warrant touch review |
| 844 × 390 | Ready, Pause, 100% Practice score, Pass and Play handoff | Both overlaps fixed. Prior Practice fix held |

At 911, 950, 990, 1000, 1040, 1093 and 1120 px wide, the resource shortcuts fit above their 900 px cutoff. The hub remains available below it. Rechecked the meter, Ready and worksheet navigation at these widths and at 667 × 360 and 740 × 360.

Chromium tab zoom at 125%, 150% and 200% on 1366 × 768 yielded 1093 × 614, 911 × 512 and 683 × 384. Also checked an 18 px minimum font at 1366 × 650. Home, worksheets, Tone, UnoMet, Practice, Ready and Counts had no page-wide horizontal overflow. Practice and Ready stayed in view. At high zoom, secondary tools and some rhythm controls require vertical scrolling. The tests do not establish that every control fits simultaneously. Fold8 sizes remain provisional.

## Characters and interaction

- Reviewed Uno, Percy, Trooper and Daisy in Storybook and Classic during UnoMet playback. Checked head taps, tempo dragging, vertical and side wags, tail attachment and reduced motion. Sampled drummer contact and rebound, and tuner and note rewards. No reproducible detached parts, clipped features, layering errors or abrupt reward changes appeared in the inspected poses. The confirmed reading obstruction came from the Challenge layout. No illustration or animation changes were needed.
- Checked range and instrument selection, accidentals, keyboard and touch input, feedback, progress, pause and resume. Pass and Play kept the incoming player and instructions clear of the buddy. Reviewed Counts, Perform and Feedback, including the drummer's separation from the pad. About, appearance and picker dialogs retained reachable controls. No additional arcade landing or Class Mode defect was confirmed. Gameplay review stays with #149.
- Local Wrangler rehearsals used synthetic rooms and separate participants. Teacher controls, waiting-room practice, seasonal Submit focus and the projector lobby passed. The projector check exercised 48 theme and viewport combinations, including code clearance from the QR image. No room credentials or student captures are included.

## Regression results

- Node 24.22.1 passed type checking, all 736 tests and the official build. Both editions passed release integrity, brand, offline installation and local teacher checks.
- Chromium and Firefox passed 133 tool layout checks each, 90 tuNotes viewport and mode combinations each, and the worksheet, buddy and note motion checks. One Chromium layout run timed out waiting for the active metronome beat. A repeat passed without a code change.
- Chromium also passed theme switching, music paper, resources, tempo, responsive rhythm workspace, practice visibility, Challenge, range picker and feedback checks. The shared fingering check passed. Horn completed all profiles before the combined run was stopped and the remaining seven instrument checks passed separately.
- The baseline review included hosted and offline animation, drummer contact, Pass and Play rotation and the Wrangler lobby rehearsals. Rechecked both editions’ teacher interfaces and reviewed the changed controls in the official build.

## Recheck

Use Node 24 and the [project validation instructions](../../AGENTS.md#validation). Run `npm run check`, then the [layout](../../scripts/layout-browser-check.mjs), [notes viewport](../../scripts/notes-viewport-browser-check.mjs) and [worksheet](../../scripts/worksheets-browser-check.mjs) checks with Node. Repeat with `TUNO_BROWSER=firefox`. The new assertions cover meter containment, accidental focus and hit testing, cue and rules clearance, and whole-word wrapping.

Physical acceptance remains open. Check a school Chromebook with keyboard and trackpad, a real small touch screen and foldable in both orientations, and a classroom projector from the back row. Confirm focus, score changes, accidental selection and feedback during real playing. Check mic response, speakers and beat gestures at teaching pace. Defer further artwork and spacing polish until that review.
