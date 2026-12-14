# Classroom Hot Dog Relay: The Doghouse

Doghouse is enabled by default for classroom Hot Dog Relay. The teacher sets it in Relay settings before launching the class relay. Shared-device multiplayer retains its existing behavior, as requested.

## Practice between turns

With more than three players still in, students waiting behind the next player automatically see an untimed practice staff and the number of players ahead. They can practice or watch the projector. The staff uses the relay range and the same reference letters and correct-to-advance behavior as Doghouse. Personal ranges use compatible saved input preferences. Microphone input falls back to note names during waits.

Practice answers stay on the device. They have no score, progress target or reentry credit. The screen returns to the relay when the student is next or the final three begin. The teacher’s Doghouse switch applies only to eliminated players.

## Practice after elimination

An eliminated student receives an independent, untimed activity using their selected preset, clef, pitches, accidentals and input method. The existing staff renderer and note-entry controls provide the notation and touch, mouse, keyboard, instrument and microphone surfaces. The same staff used for independent classroom practice places the selected note labels between the clef (and any key signature) and the target accidental or note. Line and space labels occupy staggered columns. Alternate accidentals share a slash-separated label. Ledger positions are included. Mixed-clef pools show the pitches assigned to the displayed clef.

Incorrect answers retain the question and progress. The staff keeps a short correction above the music until a correct answer replaces it with praise. Repeated misses leave that message in place without replaying an animation. The relay status and reentry meter remain separate. A missed pitch returns after three other completed questions. Ten correct questions earn reentry; practice continues while waiting and after the championship begins. The local completed-question count survives a tab reload through session storage. A reload starts a fresh question and review schedule. Each later elimination starts a new ten-question attempt.

## Multiplayer authority

The Durable Object owns the competitive roster, round queue, championship latch, elimination tokens, pending requests and placement order. Students send one `relayReenter` request after earning ten correct questions. Questions, answers, feedback and practice counts stay on the device. Teacher visibility derives from roster transitions; no progress updates are sent.

A request must belong to an eliminated student and match their current elimination token. Duplicate requests cannot add duplicate queue entries. Existing room UUID validation rejects requests from earlier games. Reconnection restores the authoritative pending state and permits retry after a connection loss. Disconnected queued seats wait for a later round boundary. Admission happens only when the existing round queue is exhausted, retaining the normal tempo and cycle progression. Previous placement records are removed when a student returns.

An elimination that reduces the competitive roster to three immediately latches championship mode and clears pending requests **before** round-boundary admission. Serialized commands and turn validation prevent simultaneous answers from eliminating multiple seats on the same turn. The championship latch never resets during a game; games starting with at most three students close reentry from the start. Final placements use the last elimination order, with the surviving winner first.

The existing Eyes up, reconnect, round replacement and room termination flows remain in use. Practice is disabled during teacher pause or connection loss; completed progress remains local. Ending a room returns collective relay students to the notes activity chooser.

Mastery completion is trusted to the client, consistent with keeping practice local. The server validates eligibility and roster transitions; it cannot attest to individual practice answers without transmitting them.

## Verification

- Node 24.22.1; dependencies installed with `npm ci` in the root and classroom package.
- `npm run check`: typecheck, all 706 tests and hosted build passed.
- `node classroom/doghouse-browser-test.mjs`: teacher plus nine independent student browser contexts against the local Worker and the deployed HTTPS preview. Covers incorrect-answer retention, concurrent local practice, ten-question qualification, simultaneous pending requests, round-boundary admission, a second elimination, reload recovery, permanent championship closure, post-game practice, disabled Doghouse and host termination. WebSocket instrumentation verifies no practice-answer messages and one initial reentry request per qualifying student.
- `node classroom/doghouse-layout-browser-test.mjs` and its `TUNO_BROWSER=firefox` variant passed across 13 profiles, including the reported tall layout. They verify keyboard hints occupy a separate column, align with their answer rows, and reserve no space when hidden. Screenshots are under `dist/validation/doghouse-layout-<engine>/`.
- Practice layouts checked at all 12 repository viewport profiles. All four primary profiles and both Chromebook profiles keep notation and answer controls in the viewport; widths have no page overflow. Screenshots, test logs and a JSON report are under `dist/validation/doghouse/`.
- Existing shared-device Hot Dog browser regression passed across all 12 profiles in Chromium. Existing classroom relay deployment smoke and full classroom rehearsal passed.
- `node classroom/doghouse-staff-browser-test.mjs` checks all five clefs with ledger notes, grouped accidentals and key signatures, and captures reference charts.
- Automated mastery tests cover delayed reinforcement, unlimited wrong attempts and accidentals. Server tests cover stale/missing tokens, duplicates, repeated elimination, offline admission, pending cancellation and finalist placement.

Real hardware, classroom viewing distance, real browser zoom, and live instrument/microphone practice in Doghouse have not been tested. Existing shared input components are reused. Extreme short/landscape profiles are checked for horizontal overflow, not guaranteed to fit vertically. No production deployment or branch integration was performed.

## Preview

The complete client and Durable Object Worker are deployed together at:

https://tuno-doghouse-preview.mercurial-joggers-315.workers.dev/notes/?game=hot-dog

This is a temporary Cloudflare preview, expiring December 10, 2026 at 6:14 p.m. America/Chicago (December 11 at 00:14 UTC). Start a class there and open its join link in separate browser profiles to try Doghouse. Production and staging are unchanged. A persistent preview needs an authenticated Cloudflare deployment or the normal authorized staging workflow.

## PR 118 integration

The Doghouse feature is combined with the classroom testing fixes on `t3/classroom-testing-fixes`. The integration retains rendered-prompt acknowledgement, connected-client re-cue behavior, challenge reporting and rhythm-marking changes. Competitive championship messaging uses a compact Final three label so it preserves the existing short-screen layout. Doghouse continues to state explicitly that reentry is closed.
