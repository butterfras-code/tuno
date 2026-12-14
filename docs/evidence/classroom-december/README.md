# Christmas week classroom rehearsal

14 December 2026 · [#138](https://github.com/butterfras-code/tuno/issues/138) and [#137](https://github.com/butterfras-code/tuno/issues/137) · [Capacity and operating recommendation](capacity.md)

## What teachers need to know

Keep the original teacher tab open. Browse privately, then send the next activity. In Uno234, select **Generate preview**, inspect the new rhythm, then **Start with class** and confirm. Teachers can skip **Close submissions**. Close explicitly to freeze answers for discussion or reveal expected counts. Review work before advancing. The room keeps only the current round.

If a connection drops, keep the room open while it retries. A student can reopen the join link in the same browser profile to recover their seat. Remove abandoned seats individually. If service is unavailable, open solo practice in a fresh tab. Prepare the desired tools online before class for offline use. A live class, QR join and projector synchronization all need connectivity.

## Lifecycle matrix

Playwright Chromium against local Wrangler, official build, synthetic identities. [The continuous rehearsal](../../../classroom/refinement-test.mjs) used one teacher, two students and a projector in separate contexts in the same room throughout, plus a temporary second room to check isolation. Timers ran at real speed. This was an accelerated sequence of activities, not a full bell-period soak.

| Step | Expected result and observation | Evidence |
| --- | --- | --- |
| 1–2. Create and join | Teacher link, manual student code and manual projector join worked. Two distinct seats, zero in the other room. Preflight alone created no seat. | refinement |
| 3. Practice while waiting | Saved ranges opened practice. A teacher launch replaced warm-up automatically. Disabling practice removed the card for both students. | refinement, suite, waiting-practice |
| 4. tuNotes | Independent setup and shared note worked. Two answers, reveal, next note, disconnect and rejoin kept the original identities. | refinement |
| 5. Timed challenge | Both 15-second results acknowledged. A separate 60-second run interrupted a final send, resumed and received all three scores. Reload and duplicate finals preserved completed work. | refinement, class-actions |
| 6. Independent arcade | Teacher sent Yard Sweeper. Both students and projector loaded the board. | refinement |
| 7–8. Uno234 | Independent then live rhythm. Teacher inspected an incorrect submission, projected it anonymously and received a correction. Projector had no roster. | refinement, browser |
| 9. Second rhythm | Private preview left the old round open. Confirming changed the round ID, cleared preview, projected answer, accepted answers and revisions. Explicit closure and stale writes were tested separately. | refinement, browser |
| 10. Switch again | Teacher opened the live roster while preparing a different board size, then sent the configured game. | refinement |
| 11. End during play | The same board and cleared cells remained. A nonblocking notice disappeared and the student finished the game. | refinement |
| End collective work | Live rhythm students saw a next step in solo mode. The projector and host saw that the room ended. Rhythm Craft allows local completion after submission collection stops. | browser, rhythm-craft |
| Roster and Back | Connected and offline removals retired credentials across tabs. Intentional rejoin created a fresh seat. Back through setup, live work and results preserved the same room, submissions and projector. | roster, teacher-back |
| Service unavailable | A saved room on a static host retried. A new solo tab opened without copying the room. A practice answer and a game move worked, including a cached game reload offline. | entry |

[PR #168](https://github.com/butterfras-code/tuno/pull/168) already addressed [#134](https://github.com/butterfras-code/tuno/issues/134) and [#136](https://github.com/butterfras-code/tuno/issues/136). The reported lost teacher context, duplicate seats and indefinite “Still working” after accepted work did not recur. Rhythm Craft distinguishes partial and solved submissions and retries after a disconnect. A device that never sends its final result cannot be counted as finished.

## Lobby and entry review

Automated observations only. The old first-use card asked students to choose notes without mentioning practice. Returning students saw a saved range but the dominant action reopened setup. The new card names practice, explains automatic launch, shows saved notes when present and offers a separate range change. The connection label follows disconnect and recovery. Teachers retain the warm-up switch.

On /class/ and /join/ the launcher tried to verify a suite version absent from those pages and repeatedly advised reopening online. These entry pages are outside the solo precache. They now explain the connection requirement and still prepare solo assets in the background.

| View | Before | After |
| --- | --- | --- |
| New student | [Card](new-before.png) | [Practice invitation](new-after.png) |
| Returning student | [Two choices](saved-before.png) | [Saved range and change link](saved-after.png) |
| Teacher entry | [Cache retry](class-before.png) | [Offline guidance](class-after.png) |
| Join dialog | [Code only](join-before.png) | [Connectivity cue](join-after.png) |
| Teacher preview | [Previous hint](rhythm-before.png) | [Response clearing explained](rhythm-after.png) |

Captures use synthetic test rooms. Lobby and entry examples use 1280 × 600 CSS pixels. The teacher preview uses 1366 × 768. See the [12 layout profiles](../../../scripts/viewport-profiles.mjs), including the four primary sizes and provisional Fold8 cases.

**Playtest still needed for #137.** On a school Chromebook, ask a new student to find something to practice without a hint. Ask a returning student to start with their instrument, then change range. Ask both what happens when the teacher starts. Record unaided success, hesitations, scrolling and any prompts, without names. Repeat with warm-up disabled. Physical devices, real school networks, classroom viewing distance and musician feedback remain untested.

## Regression results

- Node 24.22.1, clean lockfile installs at root and classroom. `npm run check` passed type checking, all 737 tests and the official hosted build. The SQLite regression failed against the old room reset and passed with the fix.
- Chromium passed browser, suite-browser, refinement, class-actions, roster-browser, teacher-back-browser, teacher-clarity-browser, rhythm-craft-browser, waiting-practice-browser and entry-browser tests. Firefox also passed teacher-back-browser. See the [command map](../../../classroom/README.md#classroom-integration-checks).
- Both [practice visibility](../../../scripts/practice-visibility-browser-check.mjs) and [note viewport](../../../scripts/notes-viewport-browser-check.mjs) checks passed. Reviewed entry and lobby captures across all 12 profiles.
- [Five-room simulation](capacity.md#repeat-locally) passed. No production or shared beta load tests, deployment or release verification.
