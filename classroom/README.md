# tUno Class Mode

Select **Start class** on the tUno home page or at `/class`. Students can scan the room QR, follow the join link, or enter the code at `/join`. The room menu contains the QR, copy action and remembered lobby warm-up preference. The director can browse the suite while students practice notes for their instruments. **Practice notes while you wait** starts note-name practice with the student’s saved range. If a range is missing, the tuNotes picker opens at the known instrument’s presets or asks for an instrument. Choosing a range starts practice immediately.

With a class open, configure an activity on the teacher’s device. The class toolbar offers **Send to class** for tuNotes Practice, tuNotes Challenge, Uno234, the five tuNotes arcade games, Tuner, Reference tone, and Metronome. For note-reading activities, choose **Keep student ranges** or **Use my range**. Each of those games also has **Share activity** in its header for links and QR codes. Hot Dog starts a pass-and-play relay on each device with the shared player count, tempo, inputs, and ranges. Each device supplies its own player names. **Start round with class** uses the teacher’s range in Practice. Students answer one shared written note, and only the teacher sees individual responses and advances or reveals the note. In Challenge, students play independently and send one range and score summary at the end. Each student’s clock starts after range selection. In Uno234, the same action launches the displayed rhythm. **Send to class** opens independent work with the sent settings in all three activities. Browsing and changing settings are private until the teacher sends. Each send starts a fresh launch. **Eyes up** pauses the students and any round countdown. Resume in place or launch the next activity directly. Use **Live class** for participation and **Prepare next** to work privately. **End round** returns students to the waiting room. **End room** disconnects everyone. Students can finish independent activities in place.

On a separate display, open `/join`, enter the room code and choose **Projector**. **Open projector** still works from the teacher screen. A projector can display an assigned tool or its own demonstration, the current shared note, or the selected anonymous rhythm response. **Join info** brings the code and QR back on the board. The room menu on the teacher device also controls join information.

Open Uno234, choose the exercise to display, and select **Start a class room** below the exercise. Share the join link or have students select **Join room** in Uno234 and enter the six-character code. Use **Open projector** on the classroom display. Keep the host tab on the teacher’s screen.

A student can submit any combination of blanks and allowed count symbols, including incorrect counts. The teacher can preview by nickname or draw randomly from submissions. **Show on projector** copies that private preview, including its rest and duration marks. **Return to rhythm** clears the display and **Reveal expected counts** shows the counting plan. Both actions leave submissions alone.

A new room starts untimed. Later Uno234 rounds reuse the duration selected in that room, including Off. Open **Timer · Off** to choose a duration. **+30 sec** extends a running or expired countdown. At zero, students can still submit until **Close submissions**. Use **Configure next round** to change the vocabulary or preset. **Preview next rhythm** generates a private exercise while submissions remain open. **Launch next round** sends that exercise to everyone. After closure, **Next rhythm** also advances the class. The teacher roster grades each accepted answer using the same count, rest and duration rules as solo practice.

Class Mode uses the existing Worker route, SQLite binding, and room expiry. The Durable Object stores the current launch and pause state alongside the Uno234 data. Its round UUID identifies each launch, including repeated sends of the same game. Each participating page resumes one role-specific WebSocket. Independent practice runs locally. Pausing stores the remaining countdown duration and resuming creates a new deadline.

## Run locally

Use Node 24.22.1 or a newer patched Node 24 release, as pinned by the root `.nvmrc`. Run these commands from the repository root. Stop any `npm run dev` process first: the dev server and production build both own `dist/`.

```sh
node --version
npm ci
npm run build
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

Wrangler watches Worker changes. Client changes require another `npm run build`, then a refresh of the Wrangler-served pages. A rebuild replaces `dist/`, including validation artifacts; preserve screenshots/reports first if needed. Do not leave `npm run dev` rebuilding the same directory alongside this workflow.

### Classroom integration checks

Keep Wrangler running in one terminal. In another, from the root:

```sh
npx playwright install chromium
node classroom/browser-test.mjs
node classroom/suite-browser-test.mjs
node classroom/class-actions-test.mjs
node classroom/refinement-test.mjs
node classroom/hot-dog-browser-test.mjs
```

Run the relevant rehearsals for the changed flow. These scripts use Chromium and an already-running classroom server; they are separate from root `npm run check`, `npm run test:browser` and `npm run verify`. Root browser checks cover solo games and static suite behavior, not the live Worker integration.

| Rehearsal | Coverage | Screenshots |
| --- | --- | --- |
| `browser-test.mjs` | Uno234 rounds, permissions, stale/closed submissions, timer, projection, responsive layouts and offline solo practice | `dist/validation/classroom/` |
| `suite-browser-test.mjs` | Suite launches, student ranges, Yard Guard, pause/resume, reconnects and live projection | `screenshots/class-mode/` |
| `class-actions-test.mjs` | Practice/Challenge and rhythm rounds, independent sends, teacher/student ranges and responsive states | `screenshots/class-actions/` |
| `refinement-test.mjs` | Two-student flow, projector join, presence, private preparation, resubmission and finishing after class | `screenshots/class-refinements/` |
| `hot-dog-browser-test.mjs` | Live Hot Dog relay, turn handoffs, projector, audio controls, pause and rematch | `dist/validation/class-hot-dog/` |

For another local port, start Wrangler with `npm --prefix classroom run dev -- --port 8788`, then prefix each rehearsal command with `CLASSROOM_URL=http://localhost:8788`. Keep participant pages on that origin too. The revision-checked `submission-smoke.mjs` command below is for deployed builds; the local dev command does not set `CLASSROOM_REVISION`.

### Troubleshooting local emulation

- **Room creation or join fails on port 5173:** use the Wrangler origin on 8787. The static dev server has no `/class-api/*` service.
- **Wrangler is missing or assets are missing:** run `npm ci --prefix classroom` and `npm run build` from the root, then start Wrangler again.
- **Client edits are absent:** rebuild and refresh; Wrangler serves the built output, not TypeScript source. Reopening online fetches current assets; keep all test participants on the same origin.
- **Two students appear as one:** use separate profiles or browser contexts, not additional tabs in the same profile.
- **Need a fresh room:** end the room and create a new one. Wrangler persists emulated state under `classroom/.wrangler/state/` by default; restarting the process alone is not a reset. To reset all local rooms, stop Wrangler and remove only that generated local state directory, then restart.

## Implementation map

- `src/shared/classroom/activities.ts`: Arcade routes and supported class activity registry. Rhythm Craft is an Arcade game but is not a class activity.
- `src/shared/classroom/suite.ts`: suite-level teacher/student/projector UI, private preparation and activity launches.
- `src/shared/classroom/connection.ts`: credentials, browser seat recovery, relative API requests, role-specific WebSockets and reconnection.
- `src/apps/tunotes/ui/class-*.ts`: note rounds, range selection, waiting practice and Class Hot Dog UI.
- `src/apps/rhythm-walk/classroom*.ts`: rhythm classroom entry, teacher controls and score presentation.
- `classroom/worker.js`: room protocol, role authorization, durable storage, alarms and live relay. `classroom/wrangler.jsonc`: local bindings, migrations and deployed environments.

## Cloudflare setup for the maintainer

Pages serves the UI. The [deployment workflow](../.github/workflows/classroom-deploy.yml) waits for Pages to serve the triggering commit, deploys the matching Worker, checks both revision identifiers, and runs a live submission using separate teacher and student browsers. The two services can briefly serve different revisions during rollout.

| Branch | GitHub and Wrangler environment | Worker | Route |
| --- | --- | --- | --- |
| `dev` | `beta` | `tuno-classroom-beta` | `beta.tuno.cc/class-api/*` |
| `main` | `production` | `tuno-classroom` | `tuno.cc/class-api/*` |

Before promoting a release, configure the GitHub **production** environment and restrict its deployment branch to `main`. Configure **beta** separately for `dev`. Each environment needs a `CLOUDFLARE_API_TOKEN` secret for its Worker and a `CLOUDFLARE_ACCOUNT_ID` variable for the hosting account.

For routine deployments, grant the token **Editor** on the named Worker, plus **Workers Routes Write** and **Zone Read** on the proxied `tuno.cc` zone. An administrator can create the named Worker beforehand. Creating it during deployment requires Workers product-level **Admin** access. Each Worker has its own SQLite-backed `ROOMS` binding to `Room` and uses the v1 migration in [wrangler.jsonc](wrangler.jsonc). The workflow does not need Pages credentials. [Cloudflare Workers authorization](https://developers.cloudflare.com/workers/authorization/workers/)

After resolving a failed deployment, rerun the workflow for the current branch tip. To repeat the [submission check](submission-smoke.mjs) against beta:

```sh
CLASSROOM_URL=https://beta.tuno.cc EXPECTED_REVISION="$(git rev-parse origin/dev)" node classroom/submission-smoke.mjs
```

The Worker maps each six-character code to one named Durable Object. SQLite stores the validated exercise, round ID, deadline, role credentials, roster, accepted answers, random draw history and separate private/projected snapshots. Room mutations and role-filtered updates run on demand. The hibernatable sockets retain their role across eviction. Clients render the music and count down locally. Student edits stay in tab session storage until explicit submission. A matching round ID and submission revision protect accepted work against stale writes. A student registers at WebSocket upgrade. A returning browser reuses its room credential, including across tabs. The teacher’s joined count comes from distinct connected student identities. Round totals include connected students and any disconnected student whose answer was already accepted. Disconnected seats retain their names for reconnection. Projectors use a separate read-only credential and never occupy a seat.

**Retention and limits.** Ending a room deletes the object's active storage and closes its sockets. An alarm does the same eight hours after creation, including for abandoned rooms. There is a 64-seat limit, a 150-connection limit and a 32 KiB limit for exercise creation and command frames. The score validator also limits exercises to four measures. Keep request-body, credential-header and socket-frame logging disabled. The Worker has no application logging and its configuration disables observability.

**Pilot sizing.** At 30 students, six rounds and two submissions per student per round, one class sends 360 student messages and writes 360 accepted answers, plus roster, round reset and teacher operations. Typing and countdown ticks generate zero network requests. SQLite-backed Durable Objects are supported on Workers Free. Cloudflare currently includes 100,000 DO requests, 5 million SQLite row reads and 100,000 row writes per day across the account. Index updates and deletes count toward writes. Check measured account-wide usage before expanding the pilot. [Cloudflare Durable Objects pricing](https://developers.cloudflare.com/durable-objects/platform/pricing/)

## Local verification

Chromium completed two consecutive rounds with a teacher, projector and three independent students. A fourth student joined the closed round. Checks covered keyboard and touch entry, a partial incorrect answer, resubmission, refresh, disconnect, private preview isolation, role permissions, timer expiry, rejection of invalid and stale writes, and advancement with the same seats. The classroom check also reopened solo practice offline and exercised the three room views across the repository’s 12 viewport profiles.

Separate Wrangler checks recovered the roster, accepted answer and projected snapshot after a local Worker process restart, and exercised automatic deletion with an accelerated alarm deadline. Physical devices, classroom viewing distance and Cloudflare-hosted behavior remain unverified.

### Class Hot Dog

On the teacher’s Hot Dog setup, choose the pace and either **Keep student ranges** or **Use my range**. The shared range uses the first player’s selected notes. Select **Start round with class**, then **Open relay**. Students confirm readiness on their own devices. **Start relay** enrolls the connected, ready students in readiness order and requires at least two. Late arrivals watch until the next round.

The active student has four visible beats to name a written note using touch or the keyboard. Hold Up for a sharp or Down for a flat. The on-deck student sees the same four beats while the active student answers. An early pass ends that count-in, and the new player gets a full answer window. The projector shows the active player, the next player and the surviving roster. For sound from the teacher’s device, select **Live class** and **Play click on this device**. The teacher and projector have separate mute controls. The projector click is on by default. If the browser requires a gesture, select **Tap to enable sound**. **Mute projector click** keeps it quiet for that room in the same tab. A wrong answer or timeout ends that player’s run. A device that misses its cue is marked unavailable. The teacher can skip a player, pause with **Eyes up**, end the round, or start a rematch.

The room persists the turn and its deadline. Students acknowledge the cue before timeouts count. A late cue is issued again, and a turn ID prevents delayed answers from scoring twice. The same Durable Object alarm services the next turn deadline and the eight-hour room expiration. Run the rehearsal against local Wrangler with `node classroom/hot-dog-browser-test.mjs`. The deployment workflow also exercises a muted handoff and projector update with `--smoke`.
