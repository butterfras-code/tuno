# tUno Class Mode

Select **Start class** on the tUno home page or at `/class`. Students can scan the room QR, follow the join link, or enter the code at `/join`. The room menu contains the QR, copy action and remembered lobby warm-up preference. The director can browse the suite while students practice notes for their instruments. **Practice notes while you wait** starts note-name practice with the student’s saved range. If a range is missing, the tuNotes picker opens at the known instrument’s presets or asks for an instrument. Choosing a range starts practice immediately.

With a class open, configure an activity on the teacher’s device. The class toolbar offers **Send to class** for tuNotes Practice, tuNotes Challenge, Uno234, Rhythm Craft, the five tuNotes arcade games, Tuner, Reference tone, and Metronome. For note-reading activities, choose **Keep student ranges** or **Use my range**. Each of those games also has **Share activity** in its header for links and QR codes. Hot Dog starts a pass-and-play relay on each device with the shared player count, tempo, inputs, and ranges. Each device supplies its own player names. **Start round with class** uses the teacher’s range in Practice. Students answer one shared written note, and only the teacher sees individual responses and advances or reveals the note. In Challenge, students play independently and send one range and score summary at the end. Each student’s clock starts after range selection. In Uno234, the same action launches the displayed rhythm. In Rhythm Craft, **Start round with class** sends the displayed rhythm puzzle (including its blueprint and pieces) so students reconstruct it individually while reporting lightweight completion and accuracy scores, and **Send to class** shares the puzzle settings for independent practice. **Send to class** opens independent work with the sent settings in all three activities. Browsing and changing settings are private until the teacher sends. Each send starts a fresh launch. **Eyes up** pauses the students and any round countdown. Resume in place or launch the next activity directly. Use **Live class** for participation and **Prepare next** to work privately. **End round** returns students to the waiting room. **End room** disconnects everyone. Students can finish independent activities and active Rhythm Craft puzzles in place.

On a separate display, open `/join`, enter the room code and choose **Projector**. **Open projector** still works from the teacher screen. A projector can display an assigned tool or its own demonstration, the current shared note, or the selected anonymous rhythm response. **Join info** brings the code and QR back on the board. The room menu on the teacher device also controls join information.

Open Uno234, choose the exercise to display, and select **Start a class room** below the exercise. Share the join link or have students select **Join room** in Uno234 and enter the six-character code. Use **Open projector** on the classroom display. Keep the host tab on the teacher’s screen.

A student can submit any combination of blanks and allowed count symbols, including incorrect counts. The teacher can preview by nickname or draw randomly from submissions. **Show on projector** copies that private preview, including its rest and duration marks. **Return to rhythm** clears the display and **Reveal expected counts** shows the counting plan. Both actions leave submissions alone.

A new room starts untimed. Later Uno234 rounds reuse the duration selected in that room, including Off. Open **Timer · Off** to choose a duration. **+30 sec** extends a running or expired countdown. At zero, students can still submit until **Close submissions**. Use **Configure next round** to change the vocabulary or preset. **Preview next rhythm** generates a private exercise while submissions remain open. **Launch next round** sends that exercise to everyone. After closure, **Next rhythm** also advances the class. The teacher roster grades each accepted answer using the same count, rest and duration rules as solo practice.

Class Mode uses the existing Worker route, SQLite binding, and room expiry. The Durable Object stores the current launch and pause state alongside the Uno234 data. Its round UUID identifies each launch, including repeated sends of the same game. Each participating page resumes one role-specific WebSocket. Independent practice runs locally. Pausing stores the remaining countdown duration and resuming creates a new deadline.

## Run locally

Use the repository’s pinned Node 24 version. From the repository root:

```sh
npm ci
npm run build
npm ci --prefix classroom
npm --prefix classroom run dev
```

Open `http://localhost:8787/rhythm/`. Wrangler serves the built Pages files and emulates the Worker and SQLite Durable Objects on the same origin. Rebuild after changing client code. Use independent browser profiles to represent different students. Tabs in one profile share a student seat. Refresh the original host tab to recover controls. A projector link carries a read-only credential in its fragment. Give students the join link.

With Wrangler running, execute the integration check from the root:

```sh
npx playwright install chromium
node classroom/browser-test.mjs
node classroom/suite-browser-test.mjs
node classroom/class-actions-test.mjs
node classroom/refinement-test.mjs
node classroom/rhythm-craft-browser-test.mjs
```

The suite rehearsal checks independent browser profiles, the three range launches, Eyes up, reconnects, and live projection. Its screenshots are written to `screenshots/class-mode/`.

Set `CLASSROOM_URL` to test another local port. The check exercises two rounds, role permissions, closed and stale submissions, draft recovery, display snapshots, the timer, responsive layouts and cached solo practice. Screenshots go under `dist/validation/classroom/`.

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
