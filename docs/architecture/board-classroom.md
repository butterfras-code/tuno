# Classroom on Show & Tail

## Teaching from a board

Add **Classroom** in the dock or in **All tools** when the dock has no room for it. **Start class** opens the waiting room in place. **End class** asks before disconnecting everyone and deleting responses. Cancel keeps the class running. Ending leaves the board and its pins in place. Students can enter the code at `/join/` or scan **Show QR**. The count represents connected student seats, regardless of readiness.

**Launch activity** opens the suite in another tab. Select a tool, adjust settings and use the usual class action. Keep that tab on a private display. **Teacher controls** opens live controls and available results. Review results before ending a round or replacing it. The server clears them on transition. **Projector** opens the read-only display. After class, choose **Close this tab** to keep working in the original board tab. Use the link to reopen the board only if that tab is closed. If the board shows **Ending class…** without receiving a reply, it offers another attempt after five seconds. The separate **Class setup** shortcut follows the existing header route and leaves the board after flushing edits.

### Prepare at home

1. Choose **Prepare**, select a tool and configure it in its usual interface. Choose delivery and range policy where offered. Give the favorite a public name and save it. No room or students are required.
2. Return to the board tab. Under **Favorites**, choose **Pin to board**. Each widget can hold 24 independent snapshots. Editing a local favorite changes a pin only after **Update pin**. Use **Pinned** to reorder or remove snapshots. A pin imported on another machine can be copied to Favorites for editing.
3. Use **Board menu → Files & backup → Download board** and transfer the JSON. At school choose **Open file** in the same place. Review the contents, import and tap a pin to start a new class and launch, or start the lobby separately to gather students first. Importing, opening or switching boards never launches a lesson.
4. **Recent** holds up to 12 configurations. Favorite any of them. **Run again** requests a fresh round. **Same exercise** explicitly reuses saved written material where offered. Neither action restores answers or game progress.

## Boundaries and privacy

[Connection](../../src/shared/classroom/connection.ts) retains the existing session-storage ownership, HTTP create/resume and authenticated socket lifecycle. [Classroom](../../src/board/classroom.ts) shares one subscription across widget copies. Removing a view unregisters its renderer. A pending create is shared, a pending launch is tied to the current round, and confirmation checks the round again before replacement. The production Worker owns all transitions and expiry. An interrupted launch is never queued for automatic replay. Wait for reconnection and check the displayed activity before retrying.

The board runs in the teacher tab. The browser receives private teacher state, so screen sharing must be limited to the board tab or the projector. The widget renders public join information, connected count, activity name and status. Teacher controls use same-origin tab credential inheritance, then detach the opener. The projector and preparation tabs open with no opener. The join QR contains only the student route and room code. No teacher or projector credential goes into a link on the board.

[Lessons](../../src/shared/classroom/lessons.ts) projects each newly observed teacher round onto its activity adapter. It accepts only validated instructional fields. Projector demos, lobby updates, rejected sends, roster, timers in progress, responses, prompts and relay state are excluded. A resumed active round can move to the top. Canonical equality ignores generated scores and puzzles. A normal replay invokes the existing generators. The class timer remains a live room preference. Device-wide recent and favorite lists live in local storage under `tuno.lessons.v1.*`. Room credentials stay in session storage. Pinned settings and user-written names travel with board content regardless of the optional name-list checkbox. Check all free text before sharing.

The version 1 board keeps its existing geometry and roster rules. Older clients may reject a file containing Classroom. Current readers skip invalid pins with a visible recovery message and never carry unvalidated settings forward. Keep the original file if upgrading. Unsupported local favorites can be removed and recreated through **Prepare**. History writes are best effort when storage is blocked or full. Offline board use depends on cached assets. Starting and running classes requires a connection.

## Compatibility inventory

The envelope stores schema and adapter versions, activity ID, collective delivery, optional personal or assigned range policy and validated settings. The [registry](../../src/shared/classroom/activities.ts) and [adapter mapping](../../src/shared/classroom/projector-demo.ts) define the available IDs. Personal delivery preserves the student choice even when a reference range is present.

| Activity ID | Delivery | Saved settings |
| --- | --- | --- |
| practice | Live assigned, independent either policy | Instrument, clef, bounds, pitch pool, accidentals, key and signature, adaptive expansion, solfège, pace, automatic timing and introduction |
| challenge | Live and independent, either policy | Note setup plus goal, duration or target, timeout, accuracy and correct-only rules as supported |
| memory | Independent, either policy | Note selection, input, signature and microphone transposition |
| hot-dog | Live and independent, either policy | Live Team Survival uses the range policy, first instructional range and key signature. Independent play keeps its local roster, inputs and pace. |
| mutt-merge | Independent | Grid layout |
| yard-sweeper | Independent | Size, difficulty and key option |
| yard-guard | Independent, either policy | Timer mode, input, mute, range and expansion model |
| rhythm, rhythm-practice | Live, independent respectively | Teaching preset, vocabulary, meter choices, figures, measures, restrictions, counting, mode, tempo, metronome, count visibility, wrapping, play style and written score |
| rhythm-craft | Live and independent | Craft configuration, materials, elements, generation, tempo, sound and live puzzle with expressions |
| tuner, tone, metronome | Independent | Tool focus, A4, transposition, accuracy, companion visibility, reference frequency, pitch, octave, sustain, sound, tempo, meter, numbering, subdivision, accents and click |

## Integration and rehearsal

The Resources work can register its own widget beside Classroom. Reconcile adjacent additions in model, windows, icons and dock tests. Keep resource URLs separate from class launches. No student resource transport is added. Live Hot Dog favorites, pins and recent lessons use the existing version 1 adapter. New live captures store one reference range with the adapter’s minimum placeholder roster. The room always creates fresh teams from the ready roster and controls tempo. Older lessons with Doghouse disabled initially select zero returns. Otherwise the default is three. Teachers can change it before starting each round. No progress, teams, per-round overrides or student data travel with a lesson. See [Team Survival](../doghouse.md).

Follow [Run locally](../../classroom/README.md#run-locally) with Node 24.22.1. Stop other builders before running these commands from the root.

```sh
npm ci
npm ci --prefix classroom
npm run check
npm --prefix classroom run dev
```

Open <http://localhost:8787/board/>. Join from two independent browser profiles at <http://localhost:8787/join/>. Keep the teacher tab open. Exercise QR, teacher and projector tabs, pin launch, replacement cancellation, replay, End round and End class. For automated checks, run in another terminal from the same root.

```sh
node classroom/lesson-browser-test.mjs
node classroom/lesson-matrix-test.mjs
node classroom/lesson-survival-test.mjs
node classroom/board-browser-test.mjs
node classroom/suite-browser-test.mjs
node classroom/teacher-ux-browser-test.mjs
```

The lesson rehearsal writes local screenshots under `screenshots/class-review/` and temporary recordings under `screenshots/raw/`. Use synthetic classes. The matrix checks default captures and edit round trips for each registered ID. Physical scan distance, school network policies and musician review remain separate checks.
