# Workspace fit review

Compare the official edition at `d61ef55` (through #195, including #193 and #194) with this branch. Each sheet pairs the same state and viewport. A coral line marks the viewport edge on full-page captures that extend below it. Detail views crop around the affected controls. All rooms are local Wrangler test rooms with synthetic participants. Codes vary between runs.

[Classroom and projector](classroom.jpg) · [Game setup and play](games.jpg) · [Practice and shell](practice.jpg) · [Short screens and Fold8](sizes.jpg)

## Reproduction matrix

Measurements use CSS pixels in Chromium. Page overflow is document scroll height minus available height, rounded to the nearest pixel. A control gap measures the nearest edges of the two bounding boxes. Negative means overlap. Unless indicated, the size is 1366 × 650.

| Finding and reproduction | Baseline and cause | Result |
| --- | --- | --- |
| Start a local class, open the projector, launch a Hot Dog round and show Join info | The fixed toggle overlapped mute by 7.6 px. A 5rem reservation assumed a shorter button. The scoreboard consumed the viewport before the utility dock, adding 48 px of page overflow. | **Fixed.** 8 px gap, 0 page overflow. Sound and join now share a flex row. The dock takes its actual height. |
| Compare the lobby code with Join info during a relay | The lobby passed the wide-code and QR checks. The live overlay covered the board, and its code stayed 35.2 px even at 1920 × 1080. | **Lobby already clear.** The relay panel has a separate column, or a row on phones. Live code is 67.2 px at 1920 × 1080. |
| Home → Join class | The browser default backdrop left the illustrated launcher and other actions visually prominent. | **Fixed.** The dialog uses the theme backdrop and can scroll at reduced heights. |
| Visit /class/ without a room at 1280 × 600 and 1440 × 900 | A separate footer row left the connection text 14 and 4 px below the fold. | **Fixed.** Text ends 22 and 32 px above the edge. The row wraps on narrow screens. |
| Pause a class and check the student identity and teacher context rows | No clipped text reproduced in the lobby, student header or Eyes up banner. The live relay player heading did enforce a single line with ellipsis. | **No general banner change.** Allow the player heading to wrap. Long teacher rosters still scroll. |
| Compare student and projector submissions in Join class | Both buttons receive the launcher’s last-button emphasis despite only the student action being marked primary. | **Review.** See the hierarchy recommendation below. |
| Tune → Concert pitch | SHARP extends 30 px above a lane with 25 px of space. Gap −5 at 1366 × 650 and 1280 × 720, zero at 844 × 390. | **Fixed.** Gaps +4, +4 and +8. No change to the scale. |
| Compare Tune, Tone and UnoMet with the utility dock | The actual dock gap was 2 px on Chromebook and 8 px at 1440 × 900. The tall card reserved 108 px for a shorter stack. | **Fixed inside the audio cards.** 83 px at 1440 × 900. The lower controls and dock remain separate. |
| Read the lower labels and tap ±1 or ±5 | 7–8 px labels and fixed 32 px phone / 40.7 px desktop nudge heights. | **Fixed.** 10–11 px labels and 48 px nudge height. The drag marker follows the row. |
| Play Time → Hot Dog, default setup | Stacked pace, players and range preview added 173 px of page overflow, 120 at 1280 × 720. | **Fixed.** Both 0. Pace sits alongside the preview. Custom fields keep their existing four-column desktop order. |
| Play Time → Rhythm Craft, default setup | The launch bar occupied a separate row below the level card. Overflow 55 px, 105 at 1280 × 600. | **Fixed.** Both 0. Retained the buddy, gallery and rhythm preview. The active board already fit. |
| Yard Guard → Start game | Setup +25 and play +35. The play grid assumed 7rem for all surrounding UI. Nested input padding compounded the problem on the inner Fold8 (+87). | **Fixed at these sizes.** All three 0. The wide game shares available height with the real frame. |
| Uno234 → Choose rhythms → Custom | 308 px of internal scroll at 1366 × 650. The sticky footer obscured the continuation. The remaining options were reachable. | **Affordance fixed.** More below disappears at the end. Keyboard scrolling accounts for the sticky row. Long lists still scroll. |
| Compare Share activity in Tune and Uno234 | A 1399 px media rule hid the label even with 366 px in Tune’s right track and about 242 px needed. | **Fixed.** The label responds to space left by the other controls. Compact layouts retain the accessible icon. |
| Christmas Blanket → Home | At short desktop heights the centered tagline met the transition into the blanket. | **Adjusted.** The brand group moves up relative to its illustrated header. Artwork and wordmark size are unchanged. |
| Rotate to 844 × 390 or reduce the height | The shared shell was only part of each stack. Active controls fit before the secondary footer in short landscape. | **Partial by design.** Yard Guard’s active task fits while the page still scrolls 51 px to the dock. Long phone setup, secondary audio tools and the shortest stress profiles can scroll. No global clipping or scaling. |

## Hierarchy recommendation

Keep Enter and the student submission as the default. Restrict launcher emphasis to the direct entry buttons so **Join as projector** can use its existing secondary treatment. The [join comparison](classroom.jpg) shows why this needs coordination with the shared-control owner. This branch leaves both button recipes unchanged. In the waiting room the teacher has **Choose an activity** and the student has **Choose my notes**. During a relay the teacher still starts the round. Projector mute and join information affect presentation only.

## Verification

Use the [responsive profiles](../../../scripts/viewport-profiles.mjs) plus 1440 × 900 and 1024 × 768. Fold8 sizes are provisional. The [workspace regression](../../../scripts/workspace-fit-browser-check.mjs) runs against a built edition and covers the four themes, default setups, Yard Guard play, sharing, pitch clearance, tempo targets and the scroll hint. Use `TUNO_BROWSER=firefox` for the second engine. The [entry rehearsal](../../../classroom/entry-browser-test.mjs) uses its own static host. The projector rehearsal, `classroom/hot-dog-projector-browser-test.mjs`, was later removed in #213; it required [local Wrangler](../../../classroom/README.md#run-locally).

Chromium checks also used 200% browser zoom (1366 × 650 became 683 × 325), 125% root text at 400 × 550, a 30 px emulated bottom safe area, touch, Tab, Enter, Escape, rotation and reduced motion. No page-wide horizontal overflow in the zoom and text probes on Home, Tune, UnoMet, Uno234 or the three game setups. No physical phone, foldable, musician or back-of-room projector review was performed.

After #194 and #195 landed, both engines passed the 14-profile workspace check. The separate action-control and calibration/Sweeper checks also passed in Chromium. The verification plan includes all three checks in both engines (146 runs total).

Across the original pass and refresh, both editions passed builds, release metadata, brand, PWA, viewport, teacher UX and workspace checks in Chromium. The official activity checks covered simultaneous audio, mic state, preset selection, notation and input visibility, game progression, buddy artwork, handoff, pause, re-entry and reconnect. Shared navigation and translucent controls retain the existing focus and theme checks. No music, identity, persistence, input or classroom protocol code changed.

**Known test issue.** The community Rhythm Craft gameplay script expects the official buddy's head, eye, hat and tool SVG groups. Its geometry assertion also failed on an isolated community build of unchanged `d61ef55`. The official check passes. Keep the assertion intact pending an edition-aware artwork test.
