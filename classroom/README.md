# tUno Class Mode

Open **Class** and choose **Start class**. Wide Home screens show the two class actions directly. Home, tools, games and resources start a lobby. Uno234 starts with the current exercise. On smaller screens, open the activity name to switch tools. The footer offers **Appearance**, **Accessibility**, **Help** and **More**. See the [application shell](../docs/architecture/application-shell.md). Students can scan the room QR, follow the join link, or enter the code at `/join`. The room menu contains the QR, copy action and remembered lobby warm-up preference. The teacher can browse the suite while students practice notes for their instruments. The activity navigation stays above the panel in live and preparation views. Browsing is private: students keep their current activity until the teacher chooses **Start with class** or **Send to class**. When lobby practice is enabled, the illustrated **Choose my notes** card opens the instrument and range picker. With a saved range, the same card shows **Practice my notes** and the saved notes. **Change instrument or range** opens the picker. The teacher’s launch replaces warm-up automatically. If a range is missing, the tuNotes picker opens at the known instrument’s presets or asks for an instrument. Choosing a range starts practice immediately.

With a class open, configure an activity on the teacher’s device. Its teaching panel offers **Live together**, **Independent practice**, and **Demo on my screen** where supported. The room strip identifies what students are doing, what the projector shows, and what the teacher is preparing. In tuNotes Practice, **Input** stands alone for live and independent delivery. Demo keeps the local Start button beside it. Unsupported views explain that they run locally while the room stays connected.

**Live together** collects answers or scores. In Practice, everyone sees one note from the teacher’s selected range; the range policy selector is hidden because that range always applies. Challenge collects one final score per student using the selected challenge rules. Interim scores refresh at most every five seconds per active page. Timed rounds skip unchanged counts. Final scores send immediately. Uno234 collects written counts. Rhythm Craft sends the displayed puzzle, blueprint and pieces, and collects completion and accuracy scores; independent practice shares its puzzle settings. Hot Dog uses **Whole-class relay**. **Independent practice** opens the selected activity on student devices without collecting responses. Its **Send to class** action creates a fresh launch. Note activities can retain student ranges or use the range selected by the teacher. Independent Hot Dog preserves local pass-and-play configuration; those player controls are hidden for the whole-class relay.

**Demo on my screen** preserves local activity controls and changes no student screens. **Show demo on projector** sends a validated snapshot of the configured activity to the connected projector. This is an independent copy, not a mirror of the teacher’s subsequent taps or audio. Students keep their current round and accepted answers. Use **Return projector to class** in the room menu to restore the current activity. A new class launch also clears the demo. Demo payloads are sent only to the teacher and projector; students cannot control them. Sharing links and QR codes remains available under **Share link outside class**.

**Eyes up** pauses student screens, the projector, and round countdowns. A teacher banner remains visible until **Resume class**. **Live class** opens response controls and filters; **Change exercise** keeps the current activity mounted while preparing another. The roster distinguishes loading, choosing a range, ready, working, received responses, and offline states. Connected means the device has a socket; it does not mean the student has finished setup. Readiness is scoped to the current round, resumes after reconnect, and is visible only to the teacher. Empty roster filters stay hidden. **End round** confirms the return to the waiting room. A check marks the selected view. **End class** sits beside those views and asks before disconnecting everyone. Students may finish independent activities in place.

On the projector waiting screen, select **Appearance** in the lower right to change the theme without leaving the room. This choice is shared with other tabs in the same browser profile.

On a separate display, open `/join`, enter the room code and choose **Projector**. **Open projector** still works from the teacher screen. A projector can display an assigned tool or its own demonstration, the current shared note, or the selected anonymous rhythm response. **Join info** brings the code and QR back on the board. The room menu on the teacher device also controls join information.

Open Uno234, choose the exercise to display, and choose **Class** → **Start class** in the header. Share the join link or have students choose **Class** → **Join class** in Uno234 and enter the six-character code. Use **Open projector** on the classroom display. Keep the host tab on the teacher’s screen.

In **Live class**, teachers can select **Remove** beside a connected or offline nickname. Confirming clears that seat, its response and any preview or projection of that response. All connected tabs for the seat return to **Join class**. An offline tab does so when it reconnects. The student can enter the same code to join again. The projector shows a connected count in the lobby and join information without exposing the teacher roster.

Students can choose **Leave Class** in the lobby or beside their class name and confirm to return to the launcher. This releases their seat across connected tabs, clears their current submission and draft, and removes them from a running relay. An active turn passes immediately. Rejoining with the room code creates a fresh seat. A dropped connection still keeps the seat for recovery.

When every count box is filled, entering the last count moves focus to the submission control. Press Left Arrow or select a box to revise. Submission still requires an explicit action.

A student can submit any combination of blanks and allowed count symbols, including incorrect counts. The teacher can preview by nickname or draw randomly from submissions. **Show on projector** copies that private preview, including its rest and duration marks. **Return to rhythm** clears the display and **Reveal expected counts** shows the counting plan. Both actions leave submissions alone.

Teacher Uno234 controls are grouped into **Responses**, **Projector**, and **Next exercise**. **Generate preview** changes only the private preview; **Start with class** sends that preview. Live note practice uses **Next note** to advance and omits solo pacing choices. Assigned independent note practice opens a compact summary with **Begin**.

A new room starts untimed. Later Uno234 rounds reuse the duration selected in that room, including Off. Open **Timer · Off** to choose a duration. **+30 sec** extends a running or expired countdown. At zero, students can still submit until **Close submissions**. Use **Change exercise** to change the vocabulary or preset (**Configure next round** in older standalone rooms). **Generate preview** generates a private exercise while submissions remain open. **Start with class** sends that exercise to everyone. Starting a new rhythm closes submissions and clears responses, including the private and projected previews. Review answers before advancing. After explicit closure, **Start next round** also advances the class. The teacher roster grades each accepted answer using the same count, rest and duration rules as solo practice.

### Uno234 receipts and round changes

In live Uno234, **Ready** means the current rhythm is open and the student can edit it. The editor reports each round after binding the score and controls, even when the page stays mounted. The first edit or a restored unsent draft shows **Working**. An accepted answer takes precedence in the roster. Another tab for the same seat cannot replace Working with Ready. During **Eyes up**, starting a generated preview keeps the class paused. **Resume class** releases the new rhythm and starts its full selected timer.

**Received by teacher** means the current counts and markings match the answer stored for this seat in this round. An incorrect or partial answer gets the same receipt. Only the teacher sees the roster and can open the work. Select a student again to see a resubmission. Private previews and projected answers are separate snapshots and stay as selected until changed or cleared.

| On the student device | What happens |
| --- | --- |
| Ready to submit | Submit sends one answer, including blanks. Editing alone sends no counts. |
| Sending… | Keep working. A timer or pause update does not confirm receipt. Newer edits need another send. |
| Received by teacher | Sent is inactive. Returning to the accepted answer restores the receipt. |
| Changes not sent | The teacher still has the accepted version. Send changes replaces it on acceptance. |
| Offline or receipt unconfirmed | Keep this tab open. Reconnection checks the seat again. Retry while open if needed. The ten-second wait is a UI limit and does not cancel a request already in transit. |
| Submissions closed | The screen distinguishes this answer, an earlier answer and no answer. The last local draft can still be visible. The teacher can only review accepted work. |

**Close submissions** locks answers for review in one step. It cannot be undone. **Start next round** asks before replacing an open rhythm or clearing received work, even after closure. **End round** clears the round and keeps the class connected in the lobby. **End class** disconnects the class and deletes the room. In confirmations, Cancel has initial focus and Escape cancels. Counts use the same participating seats as the roster, including disconnected students with accepted answers. A student who disconnects without submitting drops out of the denominator.

Class Mode uses the existing Worker route, SQLite binding, and room expiry. The Durable Object stores the current launch and pause state alongside the Uno234 data. Its round UUID identifies each launch, including repeated sends of the same game. Each participating page resumes one role-specific WebSocket. Independent practice runs locally. Pausing stores the remaining countdown duration and resuming creates a new deadline.

## Run locally

For community builds and source ZIPs, pair `npm run build:community` with `npm --prefix classroom run dev:community`. The rehearsal below uses the official edition.

Use Node 24.22.1 or a newer patched Node 24 release, as pinned by the root `.nvmrc`. Run these commands from the repository root. Stop any `npm run dev` process first: the dev server and production build both own `dist/`.

```sh
node --version
npm ci
npm run build:official
npm ci --prefix classroom
npm --prefix classroom run dev
```

Open <http://localhost:8787/> and select **Start class**, or open <http://localhost:8787/class/> directly. Students and projectors enter at <http://localhost:8787/join/>. For the rhythm-specific room flow, start at <http://localhost:8787/rhythm/>. Play Time is at <http://localhost:8787/arcade/>.

Wrangler serves `dist/hosted/` and emulates `classroom/worker.js`, its WebSockets and SQLite-backed `ROOMS` Durable Objects on one origin. The separate `classroom/package-lock.json` pins Wrangler; root `npm ci` alone does not install it. Local emulation needs no Cloudflare login, API token, remote database or deployment. `npm run dev` on port 5173 serves only client files and cannot create or join working rooms.

Keep every participant on the same hostname and port. In particular, do not mix `localhost:8787` with `127.0.0.1:8787` or the client-only port 5173: API calls are relative to the page origin, and browser credentials/storage belong to that origin.

### Teacher, students and projector

1. Create a room in the teacher browser and keep that tab open. Refresh the original tab to recover teacher controls.
2. Join with the code or student join link in a separate browser profile or Playwright `browser.newContext()` for each student. Tabs in one profile/context share local storage and reuse a student seat; opening more tabs does not emulate more students.
3. In another context, open `/join/`, enter the code and choose **Projector**, or use **Open projector** on the teacher device. A projector link carries a read-only credential in its fragment; give students the student join link.
4. Configure an activity privately, then send or start it with the class. Exercise **Eyes up**, resume, reconnect and end-round behavior when changing classroom flows. For a Class Hot Dog relay, join at least two students and confirm readiness before starting.

Wrangler watches Worker changes. For client changes, stop Wrangler, run `npm run build:official`, restart `npm --prefix classroom run dev` so its asset manifest matches the new build, then refresh all participant pages. A rebuild replaces `dist/`, including validation artifacts; preserve screenshots/reports first if needed. Do not leave `npm run dev` rebuilding the same directory alongside this workflow.

### Classroom integration checks

To run all of them, use one command. It starts its own class servers on dynamically assigned loopback ports, runs up to four browser rehearsals side by side and stops the servers afterwards. With ten or more logical processors, the five-minute bell rehearsal can wait on its own server alongside them. Set `TUNO_SCREENSHOTS=1` to keep every review picture. Logs go to `dist/validation/rehearsals/`.

```sh
npm run build:official
node classroom/rehearse.mjs
node classroom/rehearse.mjs roster leave
```

The last line runs only the rehearsals with those words in their names. To run one by hand, keep Wrangler running in one terminal. In another, from the root:

```sh
npx playwright install chromium
node classroom/browser-test.mjs
node classroom/receipt-browser-test.mjs --layouts
node classroom/round-readiness-browser-test.mjs
node classroom/teacher-input-browser-test.mjs
node classroom/suite-browser-test.mjs
node classroom/hot-dog-browser-test.mjs --band
node classroom/class-actions-test.mjs
node classroom/refinement-test.mjs
node classroom/entry-browser-test.mjs
node classroom/board-browser-test.mjs
node classroom/leave-browser-test.mjs
node classroom/roster-browser-test.mjs
node classroom/hot-dog-browser-test.mjs
node classroom/rhythm-craft-browser-test.mjs
node classroom/teacher-ux-browser-test.mjs
node classroom/projector-lobby-browser-test.mjs
node classroom/teacher-clarity-browser-test.mjs
node classroom/teacher-back-browser-test.mjs
node classroom/time-signature-browser-test.mjs
node classroom/shared-shell-browser-test.mjs
node classroom/survival-lifecycle-test.mjs
node classroom/survival-bell-test.mjs
node classroom/waiting-practice-browser-test.mjs
node classroom/continued-practice-browser-test.mjs
node classroom/student-practice-browser-test.mjs
node classroom/practice-invitation-browser-test.mjs
node classroom/hand-browser-test.mjs
node classroom/collection-range-browser-test.mjs
node classroom/uncommon-range-browser-test.mjs
node classroom/update-recovery-browser-test.mjs
node classroom/seasonal-contrast-browser-test.mjs
```

The readiness, teacher Input, teacher UX, clarity and Back checks also support Firefox.

```sh
npx playwright install firefox
TUNO_BROWSER=firefox node classroom/round-readiness-browser-test.mjs
TUNO_BROWSER=firefox node classroom/teacher-input-browser-test.mjs
TUNO_BROWSER=firefox node classroom/teacher-ux-browser-test.mjs
TUNO_BROWSER=firefox node classroom/teacher-clarity-browser-test.mjs
TUNO_BROWSER=firefox node classroom/teacher-back-browser-test.mjs
TUNO_BROWSER=firefox node classroom/time-signature-browser-test.mjs
TUNO_BROWSER=firefox node classroom/shared-shell-browser-test.mjs
```

Run the relevant rehearsals for the changed flow. These scripts default to Chromium and use an already-running classroom server; they are separate from root `npm run check`, `npm run test:browser` and `npm run verify`. Root browser checks cover solo games and static suite behavior, not the live Worker integration.

| Rehearsal | Coverage | Screenshots |
| --- | --- | --- |
| `round-readiness-browser-test.mjs` | Local teacher, projector and seven independent editors. Empty, submitted, timed and paused rounds, private previews, stale readiness, draft recovery, reconnects and shared tabs. Set `TUNO_STUDENTS=40` for a larger local run. | None |
| `update-recovery-browser-test.mjs` | Pages too old for the activity. One automatic load, rejoining with the same seat, practice while waiting, projector, teacher status and a second teacher tab. Four primary viewports. Supports Firefox. See [class formats](../docs/architecture/class-formats.md). | `dist/validation/update-recovery/` |
| `seasonal-contrast-browser-test.mjs` | WCAG AA contrast of the words on view, measured against the pixels behind them, for teacher, student and projector in every class activity. Four primary viewports, Christmas Blanket. Set `TUNO_THEMES=sunny,under,classic` for the other themes. Add part of a group's name to run one group. Supports Firefox. | `dist/validation/seasonal-contrast-<engine>/` |
| `mixed-version-rehearsal.mjs` | Mixes the candidate with a named release. Checks accepted answers or safe waiting according to that release’s formats. Starts its own servers. The group runner pins the baseline. For a release, run both browsers with explicit `--previous <SHA>` for the baseline and verified production commit. See [releasing](../docs/releasing.md#classes-with-mixed-releases). | None. Results in `dist/validation/mixed-version/` |
| `practice-invitation-browser-test.mjs` | Strong rounds in lobby and assigned practice end without an invitation to change the input. Supports Firefox. | None |
| `hand-browser-test.mjs` | A student rests a hand on three phone sizes. Assigned Yard Guard, Uno Says, Challenge and Practice then play with exactly those pads, below the class bar. All but Uno Says also go through Eyes up. Supports Firefox. | `dist/validation/class-hand/` |
| `teacher-input-browser-test.mjs` | Live, independent and demo split controls across four themes and 12 profiles, including keyboard and touch selection. | `dist/validation/teacher-input-<engine>/` or `TUNO_EVIDENCE_DIR` |
| `receipt-browser-test.mjs` | Local only. Teacher, projector, seven students, held sends and replies, retry, closure, preview isolation, focus and cancellation. Add `--layouts` for four themes across the 12 profiles and enlarged text. Supports Firefox. | `dist/validation/receipts/` or `TUNO_EVIDENCE_DIR` |
| `browser-test.mjs` | Uno234 rounds, permissions, stale/closed submissions, timer, projection, responsive layouts and offline solo practice | `dist/validation/classroom/` |
| `suite-browser-test.mjs` | Suite launches, student ranges, Yard Guard, pause/resume, reconnects and live projection | `screenshots/class-mode/` |
| `class-actions-test.mjs` | Practice/Challenge and rhythm rounds, independent sends, teacher/student ranges and responsive states | `screenshots/class-actions/` |
| `entry-browser-test.mjs` | Static host without a classroom service, offline guidance, solo recovery and cached game | `dist/validation/class-entry/` |
| `refinement-test.mjs` | Two-student flow, projector join, presence, private preparation, resubmission and finishing after class | `screenshots/class-refinements/` |
| `hot-dog-browser-test.mjs` | Live Hot Dog relay, turn handoffs, projector, audio controls, pause and rematch | `dist/validation/class-hot-dog/` |
| `hot-dog-browser-test.mjs --band` | 50 seats, public standings, private practice, projector reconnect and pause | `dist/validation/class-hot-dog/` |
| `rhythm-craft-browser-test.mjs` | Live and independent Rhythm Craft launches, assigned entry, scores and viewport profiles | `dist/validation/rhythm-craft-classroom/` |
| `teacher-ux-browser-test.mjs` | Teaching intent, local/projector demos, permissions, pause, 24 seats and layouts | `screenshots/teacher-ux-<engine>/` |
| `projector-lobby-browser-test.mjs` | Projector Appearance, room continuity, code clearance and all themes across 12 profiles | `dist/validation/projector-lobby-<engine>/` |
| `shared-shell-browser-test.mjs` | Live rhythm to independent Mutt Merge, appearance, same-room navigation and launch visibility across 12 profiles and a zoom-equivalent viewport | `dist/validation/shared-shell/` |
| `teacher-back-browser-test.mjs` | Setup Back, browser history, home and live controls through an open and closed Uno234 round, student work, projector continuity and explicit room end | None |
| `time-signature-browser-test.mjs` | A UIL level kept to 3/4 by the teacher: names in the launch panel and confirmation, nine live rounds and independent practice. Supports Firefox. | None |
| `teacher-clarity-browser-test.mjs` | Navigation, delayed range loading, launch readiness, reconnect and private preview | `screenshots/teacher-clarity-<engine>/` (or `TUNO_EVIDENCE_DIR`) |
| `roster-browser-test.mjs` | Teacher removal, cancellation, shared tabs, offline recovery, stale credentials, projection privacy and rejoin | `dist/validation/class-roster/` |
| `leave-browser-test.mjs` | Student exit, shared tabs, fresh rejoin, relay handoff and Uno234 Submit focus in Holiday Max | `dist/validation/class-leave/` |
| `student-practice-browser-test.mjs` | Student welcome, theme and buddy continuity, label toggle, pacing, teacher handoff, reconnect and independent completion after closure | `dist/validation/student-practice/` |
| `collection-range-browser-test.mjs` | Ranges with individual note choices: sent whole from the teacher's screen to students and projector, explained on a page that cannot read one, exact on a page that can, and a student's own range in the relay. Reads version 2 too. Supports Firefox. | `dist/validation/collection-ranges/` |
| `tug-class-browser-test.mjs` | With Chromatic Tug open, a range with note choices goes out whole, from the teacher and as a student's own. Practice accepts double accidentals and the relay asks for a different range. Four primary viewports. Supports Firefox. | `dist/validation/tug-class/` |
| `uncommon-range-browser-test.mjs` | E♯, B♯, C♭ and F♭: sent whole with F♯ and C♭ major, complete in a student’s own range, answerable in the relay. F for E♯ is reinforced after a scored turn, in the Doghouse and when the teacher reveals a note, never before | `dist/validation/uncommon-range/` |
| `waiting-practice-browser-test.mjs` | Lobby range selection, private relay practice, network isolation, on-deck handoff and final three | `dist/validation/waiting-practice/` |
| `continued-practice-browser-test.mjs` | Private relay practice for a whole round: the student’s choice, the last miss, the Doghouse, lessons such as “E♯ sounds like F”, stale presses, note names for every student whatever they last used alone (fingering, solfège, piano or mic), eight instruments, every name in reach on phones held either way, and zero server traffic. Name parts to run them side by side | `dist/validation/continued-practice/` |
| `survival-lifecycle-test.mjs` and `survival-bell-test.mjs` | Reconnection, duplicate answers, recoveries, departures and hard stop | Terminal |

The lobby greets the student with the room nickname. The existing room bar keeps it visible during activities. The lobby and independent practice open the shared Appearance picker. Theme and buddy choices stay on the device. A teacher launch still replaces the warm-up while the picker is open.

Private note practice starts with **Note labels** on. Toggling the labels keeps the current prompt. Warm-up and Normal practice move on after a miss, so “That was …” describes the previous note. Correct Only and relay practice keep the same prompt and say “Try … again.” Auto Every offers a retry until the beat advances, then identifies the previous note. Challenge and live class scoring keep their existing rules. See the [student practice review sheet](https://github.com/butterfras-code/tuno/blob/8964e7890caf3bb097877291f0117f83db3b5d01/docs/evidence/student-practice/README.md).

For live layout, recovery and sleep checks run `node classroom/hot-dog-browser-test.mjs --devices`. For the five-clef reference charts run `node classroom/doghouse-staff-browser-test.mjs` after building. See [the Doghouse guide](../docs/doghouse.md).

For another local port, start Wrangler with `npm --prefix classroom run dev -- --port 8788`, then prefix each rehearsal command with `CLASSROOM_URL=http://localhost:8788`. Keep participant pages on that origin too. The revision-checked `submission-smoke.mjs` command below is for deployed builds; the local dev command does not set `CLASSROOM_REVISION`.

### Troubleshooting local emulation

- **Room creation or join fails on port 5173:** use the Wrangler origin on 8787. The static dev server has no `/class-api/*` service.
- **Wrangler is missing or assets are missing:** run `npm ci --prefix classroom` and `npm run build:official` from the root, then start Wrangler again.
- **Client edits are absent:** stop Wrangler, rebuild, restart Wrangler and refresh; Wrangler serves the built output, not TypeScript source. Reopening online fetches current assets; keep all test participants on the same origin.
- **Two students appear as one:** use separate profiles or browser contexts, not additional tabs in the same profile.
- **Need a fresh class:** end the class and create a new one. Wrangler persists emulated state under `classroom/.wrangler/state/` by default; restarting the process alone is not a reset. To reset all local rooms, stop Wrangler and remove only that generated local state directory, then restart.

## Implementation map

- `src/shared/classroom/activities.ts`: Arcade routes and supported class activity registry. All six Arcade games have class activity entries; supported teaching modes are defined by the suite UI.
- `src/shared/classroom/suite.ts`: suite-level teacher/student/projector UI, private preparation and activity launches.
- `src/shared/classroom/formats.ts` and `format-needs.ts`: which data formats each page can read, and which ones a payload uses. See [class formats](../docs/architecture/class-formats.md).
- `src/shared/classroom/connection.ts`: credentials, browser seat recovery, relative API requests, role-specific WebSockets and reconnection.
- `src/apps/tunotes/ui/class-*.ts`: note rounds, range selection, waiting practice and Class Hot Dog UI.
- `src/apps/rhythm-walk/classroom*.ts`: rhythm classroom entry, teacher controls and score presentation.
- `src/apps/rhythm-craft/entry.ts` and `sharing.ts`: Rhythm Craft entry/configuration and validated share/class payloads.
- `src/shared/classroom/projector-demo.ts` and `teacher-roster.ts`: projector demo validation and teacher-only response/readiness summaries.
- `src/apps/tunotes/engine/doghouse.ts` and `engine/waiting-practice.ts`: local practice and when a relay student gets it. `relayInput` in `ui/class-hot-dog.ts` is the one answer method for turns, the Doghouse and practice. `classroom/hot-dog.js` owns competitive relay and reentry state.
- `classroom/worker.js`: room protocol, role authorization, durable storage, alarms and live relay. `classroom/wrangler.jsonc`: local bindings, migrations and deployed environments.

## Cloudflare setup for the maintainer

Pages serves the UI. The [deployment workflow](../.github/workflows/classroom-deploy.yml) waits for Pages to serve the triggering commit, deploys the matching Worker, checks both revision identifiers, and runs a live submission using separate teacher and student browsers. The two services can briefly serve different revisions during rollout.

| Branch | GitHub and Wrangler environment | Worker | Route |
| --- | --- | --- | --- |
| `dev` | `beta` | `tuno-classroom-beta` | `beta.tuno.cc/class-api/*` |
| `main` | `production` | `tuno-classroom` | `tuno.cc/class-api/*` |

Before promoting a release, configure the GitHub **production** environment and restrict its deployment branch to `main`. Configure **beta** separately for `dev`. Each environment needs a `CLOUDFLARE_API_TOKEN` secret for its Worker and a `CLOUDFLARE_ACCOUNT_ID` variable for the hosting account.

For routine deployments, grant the token **Editor** on the named Worker, plus **Workers Routes Write** and **Zone Read** on the proxied `tuno.cc` zone. An administrator can create the named Worker beforehand. Creating it during deployment requires Workers product-level **Admin** access. Each Worker has its own SQLite-backed `ROOMS` binding to `Room` and uses the v1 migration in [wrangler.jsonc](wrangler.jsonc). The workflow does not need Pages credentials. [Cloudflare Workers authorization](https://developers.cloudflare.com/workers/authorization/workers/)

The two revisions work together during a rollout, and a class carries on when its server restarts. Before a release, run the [mixed-release rehearsal](../docs/releasing.md#classes-with-mixed-releases). It also says how to go back safely.

After resolving a failed deployment, rerun the workflow for the current branch tip. To repeat the [submission check](submission-smoke.mjs) against beta:

```sh
CLASSROOM_URL=https://beta.tuno.cc EXPECTED_REVISION="$(git rev-parse origin/dev)" node classroom/submission-smoke.mjs
```

The Worker maps each six-character code to one named Durable Object. SQLite stores the validated exercise, round ID, deadline, role credentials, roster, accepted answers, random draw history and separate private/projected snapshots. Room mutations and role-filtered updates run on demand. The hibernatable sockets retain their role across eviction. Clients render the music and count down locally. Student edits stay in tab session storage until explicit submission. A matching round ID and submission revision protect accepted work against stale writes. A student registers at WebSocket upgrade. A returning browser reuses its room credential, including across tabs. The teacher’s joined count comes from distinct connected student identities. Round totals include connected students and any disconnected student whose answer was already accepted. Disconnected seats retain their names for reconnection. Released credentials are retired until room deletion. Only the teacher receives the non-secret seat IDs used for removal, so a stale confirmation cannot select a new seat with the same nickname. Projectors use a separate read-only credential and never occupy a seat.

**Retention and limits.** Ending a room deletes the object's active storage and closes its sockets. An alarm does the same eight hours after creation, including for abandoned rooms. There is a 64-seat limit, a 150-connection limit and a 32 KiB limit for exercise creation and command frames. The score validator also limits exercises to four measures. Keep request-body, credential-header and socket-frame logging disabled. The Worker has no application logging and its configuration disables observability.

**Cost of a change.** Run `node classroom/scale-check.mjs` and compare with [what a class costs](../docs/architecture/class-scale.md).

**Pilot sizing.** See the [December rehearsal matrix](https://github.com/butterfras-code/tuno/blob/8964e7890caf3bb097877291f0117f83db3b5d01/docs/evidence/classroom-december/README.md) and [capacity assessment](https://github.com/butterfras-code/tuno/blob/8964e7890caf3bb097877291f0117f83db3b5d01/docs/evidence/classroom-december/capacity.md) for the local five-room test, daily budget estimates, limits and assumptions. Six rounds with two submissions from 30 students generate 360 answer messages plus readiness, teacher and session traffic. Every accepted answer can trigger a full roster read.

## Local verification

Chromium completed two consecutive rounds with a teacher, projector and three independent students. A fourth student joined the closed round. Checks covered keyboard and touch entry, a partial incorrect answer, resubmission, refresh, disconnect, private preview isolation, role permissions, timer expiry, rejection of invalid and stale writes, and advancement with the same seats. The classroom check also reopened solo practice offline and exercised the three room views across the repository’s 12 viewport profiles.

Separate Wrangler checks recovered the roster, accepted answer and projected snapshot after a local Worker process restart, and exercised automatic deletion with an accelerated alarm deadline. Physical devices, classroom viewing distance and Cloudflare-hosted behavior remain unverified.

### Class Hot Dog

Pick **Whole-class relay**, leave **Keep each student’s range** selected and choose **Open class relay**. Confirm, wait for ready players and choose **Start relay**. The teacher can allow zero to three returns, with three as the default. Students keep their own buddies. On the projector, enable sound once if prompted. Leave the teacher click off when the projector is audible. See [Team Survival rules, local band and architecture](../docs/doghouse.md).

### Teacher Mode review

The teacher UX check uses separate teacher, student and projector sessions plus 22 additional socket seats (24 students total, including three disconnected). It checks local demo continuity, projector snapshot authorization and privacy, pause/resume, native Uno234 controls across application routes, retained preparation settings, and unsupported activities across all 12 viewport profiles. Screenshots and the JSON report go to `screenshots/teacher-ux-<engine>/`. The four primary profiles are captured for every reviewed state. Fold8 sizes remain provisional; physical devices and classroom viewing distance require separate observation.
