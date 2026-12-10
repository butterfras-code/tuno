# Classroom testing fixes — 2026-12-10

Candidate: feature branch `t3/classroom-testing-fixes`, proposed for `dev` through a feature pull request. No branch integration or production publication is authorized by this report.

## Findings and changes

| Issue | Confirmed finding | Change |
| --- | --- | --- |
| Challenge reporting | Clients sent only a final snapshot. Teacher rows displayed a correct/attempts ratio and omitted incorrect totals and elapsed time. | Send cumulative snapshots at most once per second; teacher rows display correct and incorrect totals live. Target challenges also show elapsed seconds and progress toward the correct-note target. Timed challenges omit individual elapsed times. Final snapshots remain visible and immutable. |
| Rest / Connect | The editor omitted each control when its applicability flag was false. Moving selection could therefore remove a control; correction highlighting was not the cause of that removal. | Always render and enable both controls during active count editing, including short notes, and distinguish selected controls. Retain entered markings in answers and classroom submissions. An unnecessary Connect is assessed as incorrect on Check, while correctly unmarked short units retain their existing unscored duration status. Existing focus, correction and awaiting-check feedback remains. |
| Relay scrolling | Stacked headers, decorations, feedback, keyboard rows and footer exceeded short viewports. The spelling grid also scrolled horizontally at narrow widths. | Dedicate solo gameplay space to the relay, retain navigation in the gameplay actions, compact secondary spacing, use seven-column narrow spelling controls, and use side-by-side notation/input on short landscape screens. Class relay similarly compacts status and reflows notation/input. No overflow clipping is used to meet the requirement. |
| Missing relay prompt | Class relay acknowledged readiness before creating a visible SVG; notation was withheld until the server start time. The server could eliminate an unconfirmed connected client. These are confirmed timing/safety gaps, but spontaneous classroom incidents were not independently reproduced. | Deliver the active student's notation during cue, render before acknowledging readiness, wait for two animation frames and a visible in-viewport notehead, and unlock answers only after server confirmation. Server-owned start/deadline timing remains authoritative. Missing/late readiness re-cues a connected client without eliminating them. Offline seats and explicit teacher skips retain their established behavior. |

The scrolling defect and readiness ordering are separate confirmed defects. There is insufficient evidence to attribute all reported missing notes to either one. Solo relay generation and SVG lifecycle inspection did not establish an additional intermittent root cause.

## Data integrity

Progress and final results are absolute cumulative snapshots, not response increments. The Worker validates numeric bounds, rejects regressing totals/time, scopes progress to the launch round, and keeps progress separate from submitted results. Duplicate final messages cannot replace accepted results. Final retries resend the acknowledgement, so a lost acknowledgement does not strand the student. Local seeded input replay and final retry remain in place across reload/reconnect.

## Verification

- Node 24.22.1; dependencies installed with `npm ci` for the app and classroom service.
- `npm run check`: TypeScript, all **699 tests**, and hosted builds passed. Latest CSS refinements also passed `npm run build`; `git diff --check` passed.
- New Worker regression coverage: cumulative progress, rejected regressions, round isolation, final immutability and duplicate submission behavior. Relay tests cover missing confirmation without elimination, late cues, stale turns, authorization, offline devices and confirmed timeouts.
- `node classroom/class-actions-test.mjs`: passed with separate teacher, projector and three student contexts. Includes timed live metrics, target progress/completion, fixed final elapsed time, reload, interrupted final delivery/retry, duplicate results, independent activities and Uno234 classroom submission.
- `node classroom/hot-dog-browser-test.mjs`: passed full rehearsal, including pause/resume, assigned/personal ranges, projector, teacher click controls, consecutive players and all 12 standard profiles plus 1366×768 and 1024×600. Active answer controls and full document height fit each viewport.
- `node classroom/hot-dog-browser-test.mjs --smoke`: injected an invisible notehead through a cue timeout and delayed a readiness packet by 900ms; recovery preserved all three participants. Nine further successive handoffs passed using separate clients.
- Counting correction browser workflow passed Chromium and Firefox at widths 320, 390, 1024 and 1440, including existing keyboard R/C and correction workflows. Additional assertions verify visible controls during highlighting, usable Connect for a single-count unit, and touch selection toggling.
- General Chromium responsive checks passed all 12 standard profiles. Separate solo relay geometry checks passed 1920×1080, 1366×768, 1366×650, 1280×720, 1280×600, 1024×600, 390×844, 400×650, 400×550, 320×568, 768×1024 and 844×390, without document or answer-region scrolling.

## Evidence

Generated images are local, ignored artifacts. Builds replace `dist/validation`; preserve evidence before rebuilding.

- `screenshots/classroom-testing-fixes/relay-before-1024x600.png` and `relay-after-1024x600.png`: before/after relay layout.
- `screenshots/classroom-testing-fixes/relay-after-<width>x<height>.png`: solo relay at all 12 target sizes above.
- `screenshots/class-actions/challenge-timed-live.png`, `challenge-results.png`, `challenge-target-live.png`, `challenge-target-final.png`: teacher reporting.
- `dist/validation/counting-corrections-chromium/1024-incorrect.png`: highlighted count entry with Rest and Connect retained.
- `dist/validation/class-hot-dog/active-*.png`: classroom gameplay across profiles; `turn-*.png`: successive players.

## Remaining work and deployment

The intermittent missing-prompt report remains a classroom follow-up item; passing injected failures and repeated turns verifies the safeguards, not every possible browser/rendering failure. An unrecoverable connected client holds its cue until it recovers or the teacher skips it. No physical Chromebook, tablet, phone, Fold8 or classroom-distance review was performed. Fold8 dimensions remain provisional. Real browser zoom, assistive technology and full release verification were not completed. Broader unrelated multiplayer and hardware input modes have not all been re-certified. The expanded solo Hot Dog browser suite was interrupted (exit 143), so it is not recorded as a complete pass; the separate 12-size solo geometry check passed.

Local testing used `http://localhost:8787/`, with the Worker and SQLite Durable Objects; restart the classroom dev server to review locally. A hosted preview has **not** been deployed: Wrangler reports no authenticated Cloudflare account. The feature pull request does not authorize integration or production publication. A coordinated Pages/client and classroom Worker preview is required before classroom acceptance. Feature-only static Pages hosting does not by itself provide the updated classroom Worker. Integration to `dev` and its beta deployment require explicit instruction; production promotion is a separate, unrequested step.
