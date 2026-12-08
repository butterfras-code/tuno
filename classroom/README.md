# tUno Class Mode

Select **Start class** on the tUno home page or at `/class`. Students can scan the room QR, follow the join link, or enter the code at `/join`. The room menu contains the QR, copy action and remembered lobby warm-up preference. The director can browse the suite while students practice notes for their instruments. **Practice notes while you wait** starts note-name practice with the student’s saved range. If a range is missing, the tuNotes picker opens at the known instrument’s presets or asks for an instrument. Choosing a range starts practice immediately.

With a class open, configure an activity on the teacher’s device. The class toolbar offers **Send to Class** for tuNotes Practice, tuNotes Challenge, all five Play Time games, Tuner, Reference tone, and Metronome. For note-reading activities, choose **Keep student ranges** or **Use my range**. Each game also has **Share activity** in its header for links and QR codes. Hot Dog starts a pass-and-play relay on each device with the shared player count, tempo, inputs, and ranges. Each device supplies its own player names. In Uno234, **Start Class Round** launches the displayed rhythm. Browsing and changing settings are private until the teacher sends. Each send starts a fresh launch. **Eyes up** pauses the students and any round countdown. Resume in place or launch the next activity directly. Use **Open projector** for the public display.

Open Uno234, choose the exercise to display, and select **Start a class room** below the exercise. Share the join link or have students select **Join room** in Uno234 and enter the six-character code. Use **Open projector** on the classroom display. Keep the host tab on the teacher’s screen.

A student can submit any combination of blanks and allowed count symbols, including incorrect counts. The teacher can preview by nickname or draw randomly from submissions. **Show on projector** copies that private preview, including its rest and duration marks. **Return to rhythm** clears the display and **Reveal expected counts** shows the counting plan. Both actions leave submissions alone.

A new room starts untimed. Later Uno234 rounds reuse the duration selected in that room, including Off. Open **Timer · Off** to choose a duration. **+30 sec** extends a running or expired countdown. At zero, students can still submit until **Close submissions**. To change the next round, choose **Configure next round** from **Round options**, adjust the counting settings or choose a rhythm preset, then select **Use settings for next round**. After closure, **Next rhythm** starts a fresh round for every connected device.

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
```

The suite rehearsal checks independent browser profiles, the three range launches, Eyes up, reconnects, and live projection. Its screenshots are written to `screenshots/class-mode/`.

Set `CLASSROOM_URL` to test another local port. The check exercises two rounds, role permissions, closed and stale submissions, draft recovery, display snapshots, the timer, responsive layouts and cached solo practice. Screenshots go under `dist/validation/classroom/`.

## Cloudflare setup for the maintainer

Keep the Pages build and its output directory as configured. Install the separate Worker dependencies with `npm ci --prefix classroom`. The configuration in [wrangler.jsonc](wrangler.jsonc) declares the `ROOMS` binding and the initial SQLite class migration. On an explicitly authorized deployment, authenticate Wrangler to the intended Cloudflare account, run `npx wrangler deploy` from this directory and attach the Worker to the **route** `tuno.cc/class-api/*` in the existing proxied zone. The local `--assets` flag is only for development. The Pages site serves the UI. For a staging pilot, use a separate Worker and the same path on a staging hostname in a zone you control. [Cloudflare route setup](https://developers.cloudflare.com/workers/configuration/routing/routes/)

### Beta deployments

The beta frontend follows `dev` through the existing Pages Git integration. The [beta deployment workflow](../.github/workflows/classroom-beta.yml) checks out the triggering commit on every push to `dev`, waits for the public beta rhythm page to advertise that SHA, and deploys `tuno-classroom-beta` from the same checkout. The `beta` Wrangler environment binds `ROOMS` to its own local `Room` class and inherits the v1 SQLite migration. Its route is `beta.tuno.cc/class-api/*`. Pages and Workers deploy separately, so there can be a short transition while the Worker rolls out.

Under GitHub **Settings → Environments → beta**, set the deployment branch to `dev` and configure:

| Setting | Type | Value |
| --- | --- | --- |
| `CLOUDFLARE_API_TOKEN` | Environment secret | Cloudflare deployment token for the account hosting the Worker |
| `CLOUDFLARE_ACCOUNT_ID` | Environment variable | That account’s ID |

For the first deployment, creating a new Worker requires the Workers product-level **Admin** permission. Alternatively, an account administrator can create the named beta Worker first. For routine deployments, grant the CI token **Editor** on `tuno-classroom-beta`, **Workers Routes Write** on the `tuno.cc` zone, and **Zone Read** there for Wrangler’s `zone_name` lookup. The SQLite namespace is created by the Worker migration. The workflow reads the public Pages revision and uses GitHub’s built-in read-only repository token for checkout. [Cloudflare Workers authorization](https://developers.cloudflare.com/workers/authorization/workers/)

The workflow waits for `/class-api/revision` to report the same SHA, then checks the live Pages SHA in Chromium. Its [submission check](submission-smoke.mjs) opens separate teacher and student sessions, submits one count, checks the teacher’s tally and private preview in the original document, and ends the test room. A failed run is visible in GitHub Actions. Once credentials or routing are corrected, rerun the workflow for the current `dev` commit. For a manual check against an already deployed beta revision:

```sh
CLASSROOM_URL=https://beta.tuno.cc EXPECTED_REVISION="$(git rev-parse origin/dev)" node classroom/submission-smoke.mjs
```

The Worker maps each six-character code to one named Durable Object. SQLite stores the validated exercise, round ID, deadline, role credentials, roster, accepted answers, random draw history and separate private/projected snapshots. Room mutations and role-filtered updates run on demand. The hibernatable sockets retain their role across eviction. Clients render the music and count down locally. Student edits stay in tab session storage until explicit submission. A matching round ID and submission revision protect accepted work against stale writes. The host and projector resume in their original tabs.

**Retention and limits.** Ending a room deletes the object's active storage and closes its sockets. An alarm does the same eight hours after creation, including for abandoned rooms. There is a 64-seat limit, a 150-connection limit and a 32 KiB limit for exercise creation and command frames. The score validator also limits exercises to four measures. Keep request-body, credential-header and socket-frame logging disabled. The Worker has no application logging and its configuration disables observability.

**Pilot sizing.** At 30 students, six rounds and two submissions per student per round, one class sends 360 student messages and writes 360 accepted answers, plus roster, round reset and teacher operations. Typing and countdown ticks generate zero network requests. SQLite-backed Durable Objects are supported on Workers Free. Cloudflare currently includes 100,000 DO requests, 5 million SQLite row reads and 100,000 row writes per day across the account. Index updates and deletes count toward writes. Check measured account-wide usage before expanding the pilot. [Cloudflare Durable Objects pricing](https://developers.cloudflare.com/durable-objects/platform/pricing/)

## Local verification

Chromium completed two consecutive rounds with a teacher, projector and three independent students. A fourth student joined the closed round. Checks covered keyboard and touch entry, a partial incorrect answer, resubmission, refresh, disconnect, private preview isolation, role permissions, timer expiry, rejection of invalid and stale writes, and advancement with the same seats. The classroom check also reopened solo practice offline and exercised the three room views across the repository’s 12 viewport profiles.

Separate Wrangler checks recovered the roster, accepted answer and projected snapshot after a local Worker process restart, and exercised automatic deletion with an accelerated alarm deadline. Physical devices, classroom viewing distance and Cloudflare-hosted behavior remain unverified.
