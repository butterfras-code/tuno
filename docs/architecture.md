# Distribution architecture

## PWA distribution

Serve the tools from the official HTTPS site. Standalone HTML downloads are retired: the build produces no `dist/portable/`, versioned HTML downloads, download metadata or portable checksums. Previously saved copies cannot be revoked. Historical specs and validation reports describe the former delivery format; this decision supersedes those distribution requirements.

Tuner, Tone and Tempo share the tUno PWA (manifest identity `/`, start URL `/tune/`, scope `/`). tuNotes and Uno234 have independent manifests, identities, icons and workers under `/notes/` and `/rhythm/`. The launcher links the tUno manifest. All tools use the same underlined footer Install control and shared modal. The control opens the captured browser install prompt directly from a user click when available; cancellation or failure returns to the shared modal. Without a native prompt, the modal opens immediately with menu guidance and an address-bar icon example. Installation never switches the active practice view to Options. Installed-window detection suppresses redundant install actions. A simulated prompt is not evidence of an OS installation.

## Offline use and updates

An initial online visit is required. Each tool reports **Offline ready** only when its controlling worker confirms the expected app identity, content version and complete essential cache. Installation alone is not an offline-readiness guarantee. If the first copy finishes while the page is reloading, the new page arrives too late to be claimed; it asks its active worker to claim it, then waits for the same confirmation. Cache removal or device policy can require another online visit. Core practice, fonts and artwork need no remote runtime assets.

Workers atomically cache resources against generated SHA-256 integrity values. Cache names include application ID, registration scope and version. Each worker deletes only its own obsolete caches. The text fonts are the one shared file; see [shared text fonts](hosting.md#shared-text-fonts). Updates activate in the background using `skipWaiting` and `clients.claim` without forcing active pages to reload. Online requests use network-first serving with a verified cached fallback; see [hosting](hosting.md#offline-updates). Missing or failed cache preparation remains explicit. Development builds disable offline preparation.

The suite worker caches the launcher, Tone/Tempo aliases and rhythm resources so the launcher remains useful offline. Directory workers retain their own caches and verification. The old root worker remains as a retirement path for older installations. Legacy rhythm URLs still load the canonical assets. See [hosting](hosting.md) for migration details.

## Shared implementation and local data

One build pipeline packages all three applications, with per-app entry/template, identity, directory and resource checksums. `dist/release.json.apps` records `tuno`, `tunotes` and `rhythm`; legacy top-level tUno metadata remains available. Deploy the complete hosted directory atomically.

Shared Uno artwork, fonts, DOM controls and cleanup live in `src/shared/ui/`. Each app owns its practice state; tuNotes does not import tuner audio or policy. Tuner/Tone/Tempo share a mounted store and use History API navigation. Musical rules and timing remain independent of distribution.

`src/shared/audio/` contains the pitch detector and a microphone-only capture adapter. tuNotes uses that adapter for raw 4,096-sample evidence at 70 ms intervals, without importing the tUno store, display smoothing, tone or metronome controller. Its own microphone hold policy determines answers. Capture cancellation releases late permission grants, disconnected tracks and interrupted contexts; pause, input changes, visibility loss and disposal stop capture. tUno retains its existing audio controller and imports the same detector through `src/audio/detector.ts`.

Preferences and student records stay in browser storage. tuNotes JSON export/import remains available online and offline, with validation before replacement. Clearing site data can remove both records and offline caches; a PWA installation is not a data backup.

One application-owned AudioContext serves capture, tone, and metronome. A 70 ms foreground analysis timer feeds 4,096-sample frames to the adapted detector. The metronome runs on the audio rendering thread in an AudioWorklet, using the shared beat timeline and samples rendered from the existing click synthesizer at the context's sample rate. Tempo/subdivision changes apply at beat boundaries, and meter changes begin a new bar there. The UI reads a bounded history of audio pulses for beat identity and animation; rendering never schedules sound. Hidden pages keep the metronome and sustained reference tones running while microphone capture stops. Unsustained piano keys release on focus or visibility loss so a missed keyup cannot leave a note sounding; timed Play-button tones retain their normal release. Visuals pause while hidden and synchronize with current audio on return, without replaying missed beats. Stop, Stop all audio, page departure and actual audio-context/processor interruption still stop playback and require an explicit restart. Browser/OS suspension, especially mobile app switching or screen locking, can still interrupt audio; an AudioWorklet does not guarantee background playback on every device.

The bundled `/tune/metronome-worklet.js` is included in build identity, integrity checks and offline caches, including the Tone/Tempo aliases. Modern AudioWorklet support is required; engine loading failures leave playback stopped with an error and can be retried.

## Theme and character rendering

The launcher, Arcade and tUno share a decorative page canvas. Theme changes and resizing repaint the landscape independently of the mounted tools. The pitch feedback state machine drives the tuner SVG. Metronome gestures affect separate head and gaze groups while the audio controller supplies beat phase to the tail. The [design handoff](design/yard-and-uno.md) maps source files, storage compatibility and browser checks.

## Validation

Check artifact checksums and manifest identities/icons; assert that no standalone HTML artifacts or download controls remain. Exercise native-prompt acceptance, dismissal and failure, menu fallback, installed-window behavior, accessible focus and narrow layouts. Run core practice and backup round trips after online preparation with networking disabled. Retain silent background update, cache failure and cross-app isolation checks. Physical browser installation, managed-school policies, microphones and device reopening still require manual acceptance. See [release instructions](releasing.md).

## tuNotes Practice foundation

Written pitch, deliberate input-aware rules and the tests that protect them are described in the [musical model](architecture/musical-model.md).

The following records the Stage 1 foundation. Current presets, benchmarks and persistence are described below. [How tuNotes Practice and Challenge work](architecture/notes-practice.md) has the current rules for a round.

`src/apps/tunotes/domain/` owns explicitly spelled pitches, diatonic staff coordinates, clefs, C-major key identity and finite preset normalization. It does not use the tuner’s preferred chromatic names. Six frozen pools cover treble/bass staff Lines, Spaces and Lines + Spaces; all four planned clefs have tested natural-position anchors. Original vector clefs and whole-note geometry are bundled directly by `ui/staff.ts`, with exterior ledger geometry derived from diatonic position. Rendering never decides an answer.

`engine/practice.ts` owns session/prompt IDs, shuffled bags, answer locking, response records and pause-aware active time. The clock and randomness are injected. Each accepted answer locks its prompt. Normal moves on at once. [Answering](architecture/notes-practice.md#answering) covers the other choices. Older shared links can still use timed feedback or wait for Continue. Pausing preserves prompt/feedback time and requires explicit Resume. Finish freezes statistics. No storage or audio controller is imported.

`ui/practice-view.ts` keeps A–G buttons mounted across prompts, consumes physical key presses, captures pointer prompt tokens, and rejects queued events from before a new prompt or Resume. Global shortcuts leave editable controls alone. Visibility loss pauses play. Removing the view disposes its interval, document listeners and shared Uno renderer. `engine/progress.ts` supplies positive, once-per-run milestones against the frozen default benchmark of 10; tuner feedback remains separate. Stage 2 subsequently added history-dependent benchmarks and full key/accidental rendering, described below.

The staff’s accessible description identifies clef, C major and position without naming the target before feedback. This offers a positional alternative, not equivalent nonvisual music reading. Browser automation covers focus, 44-pixel controls, responsive layouts, 200% zoom and reduced motion; screen-reader and physical-device acceptance remain manual.

### Auto Every count-in and tempo

[AutoEveryClock](../src/apps/tunotes/ui/auto-every-clock.ts) supplies the clock only for Auto Every. The Start or Resume gesture requests audio activation. Practice can draw the pitch and count-in immediately, but time stays still and no beat is marked current until the opening pulse. The first scheduler tick after rendering checks for a running context. It queues the entire count-in and the entry accent starting 100 ms ahead on the Web Audio clock. This lead gives the browser time to render sound. Setup, a slow first task and time spent waiting for activation consume none of the count-in.

While audible, elapsed practice time comes from `AudioContext.currentTime` relative to that first pulse. Each click uses the same origin plus an integer number of quarter-note periods. The 25 ms timer updates the display and queues the next beat up to one pulse ahead. It skips live clicks more than 100 ms late. A delayed display catches up to the current beat. Practice still owns missed notes, early answers and credit. For a dotted half at 80 BPM the count falls at 0, 750 and 1,500 ms, early input opens at 1,875 ms and the first prompt begins at 2,250 ms.

Pausing, hiding, leaving or finishing cancels queued sound. Resume gives the current pitch a fresh count-in. An interrupted audio clock pauses play. Muting during play transfers elapsed time to `performance.now()` and unmuting rejoins the grid. With sound off or unavailable, the same visual count and response windows run on that clock. A rejected activation falls back immediately. A pending activation has a maximum wait of one pulse at the slowest supported tempo (2 seconds), after which late activation cannot join halfway through the count-in.

The registered range-picker check includes the 170 ms opening regression. After an official build, run `TUNO_BROWSER=chromium node scripts/notes-auto-timing-scenarios.mjs` for the [extended timing scenarios](../scripts/notes-auto-timing-scenarios.mjs). Repeat with `firefox` and, where installed, `webkit`. The JSON lines record oscillator scheduling, DOM beat and input transitions, cancellation and recovery. DOM times describe updates before paint. Neither DOM nor scheduling measures speaker latency.

## tuNotes presets and local progress (Stage 2)

`domain/presets.ts` expands explicit written positions, content, key and accidental policies into finite unique pools. Built-in clef presets and teacher-reviewed instrument Big 5 ranges share this normalization with Custom. Instrument transposition metadata is independent of letter-answer spelling. `ui/staff.ts` uses original vector accidental glyphs and clef-specific signature placement tables; note accidentals cancel or alter the signature independently on every prompt.

`persistence/store.ts` owns in-memory progress and strict schema-7 backup validation/migration. Guest has no persisted observations or results. Named profiles retain bounded pitch observations and results; comparison fingerprints include preset ID/version, clef, key, policy, exact spelled pool, activity, adaptive toggle and input method. Uno freezes its benchmark at session start using the last five uninterrupted comparable sessions reaching 20 answers.

### tuNotes writer ownership

Saving is off until someone turns on **Remember progress**. A browser holds up to 32 profiles.

There is no tab-wide writer owner. `persistence/database.ts` stores metadata and individual profile records in the `tunotes-progress` IndexedDB database. Each short read/write transaction applies field edits, appended observations and round-result upserts to the latest saved records. Saving one profile does not read, validate or write other profiles' histories. The browser serializes overlapping transactions across tabs.

Answers update only bounded in-memory learning and queue small operations. Finish saves the result and pending learning together. A checkpoint runs after 20 answers (in a later task), after 30 seconds with unsaved answers, and on visibility loss, pagehide/freeze, activity changes and disposal. Checkpoints save an interrupted partial result; Finish replaces that same round ID with its final result. Partial checkpoints do not enter uninterrupted benchmarks. Transaction receipts and stable round IDs prevent duplicate results when a save is retried. Each profile retains at most 100 results, 128 learning contexts, 10 observations per pitch and 1,024 recent operation receipts.

Setup changes save independently. Tabs refresh saved profiles between rounds and when opening Options, preserving their own selected profile and setup. Active rounds keep their original learning context and benchmark. Page restoration keeps saving without an export/reload workflow. Closing or killing a page can lose work since the last committed checkpoint; lifecycle saves are best-effort and no active game is restored.

**Saved work this version cannot read.** One range, result or history context that fails validation is set aside. Everything else opens and saves. `persistence/unread.ts` holds the rules:

- The raw row stays in its place in `customPresets`, `results` or `contexts`, in the database and in backups. There is no new stored field, and the format stays schema 7. `Snapshot.unread` and `Profile.unread` exist in memory only. `stored()` puts the rows back before anything is written.
- Reading saved data is lenient (`readSnapshot`, `parseBackup`). Data the app creates is checked strictly (`validateSnapshot`), so the app still cannot save an invalid row.
- A set-aside range keeps its ID. A default or selection that points to it is not replaced. The setup screen names it and uses the first built-in range until the player chooses another. A new range never takes its ID (`freeId`). If a readable and an unreadable range share an ID, in either order, edits go to the readable one and both rows stay. A repeated history entry stays after the entry in use, so the two never trade places.
- An unknown field or editor version counts as **newer**. Anything else is **damaged**. The messages differ, and both rows are kept.
- Size limits remove the oldest readable history first and never remove a set-aside row. Set-aside ranges count toward the limit of 100. Deleting a profile deletes its set-aside history.
- Still refused whole: a file with a newer `schemaVersion`, unknown fields on a profile or on the file, and damage in a file older than schema 7, because those files are rewritten when they open.
- Links and class messages do not set anything aside. They refuse, as before. The last guest range in `tunotes:class-personal-range` is skipped if it cannot be read, and the next explicit choice replaces it.

**Which range opens.** A saved profile opens its own default. A guest gets their last choice. A teacher's range applies to that activity only and never replaces either one. **Forget my note choices** keeps profiles, scores and saved ranges.

[Personal range restoration](../src/apps/tunotes/persistence/class-range.ts) uses the active profile’s default preset ID before consulting guest storage. The guest snapshot in `tunotes:class-personal-range` remains portable. For custom ranges, `tunotes:class-personal-preset-id` holds the local ID separately so classroom messages and shared links never carry a private preset ID or title. Restoration checks both the ID and the normalized portable definition. An older snapshot without an ID can recover a named preset only if exactly one definition matches. A missing or changed target, or an ambiguous legacy match, opens the snapshot as an unnamed current range. It never transfers progress between named presets. Forgetting choices clears both keys without deleting profile history.

Import and clear replace data in one transaction and change a storage generation. Operations from earlier generations cannot restore replaced data, even if imported profile IDs are identical. Deleted profiles are not recreated by stale results or settings edits. Failed transactions leave saved data unchanged and preserve exportable memory. Storage failures show a short notice with backup/reload tools under **Progress recovery**. Explicit deletion can recover corrupt legacy data. Import and delete controls remain unavailable while their transaction is committing.

`persistence/session.ts` automatically migrates the legacy `tunotes:data:v1` snapshot only when the database is uninitialized. Supported backups still import/export as schema 7; internal generations, round IDs and receipts are not backup fields. The migration uses the former Web Lock briefly when available to avoid copying while an older build writes. Close already-open older builds when adopting this update: they use the legacy store, and later changes there are not synchronized into the new database. The legacy copy remains untouched on migration failure; successful explicit import/clear removes it. Other tUno preferences are unaffected.

Backups stay within 5 MiB. Database writes prune oldest contexts/results in the affected profiles when needed; if they cannot make sufficient room, the transaction fails safely. Export bounds a detached copy, including when storage is unavailable. Full snapshot validation happens at load/import/export boundaries; saving validates only affected profiles. Reading and saving treat unreadable rows differently: see the list above. `fake-indexeddb` is a test-only dependency; browsers use native IndexedDB.

Regression checks: `tests/tunotes-storage.test.ts` and `scripts/notes-storage-browser-check.mjs` (Chromium and Firefox, included in `verify`). See [multi-tab storage validation](https://github.com/butterfras-code/tuno/blob/8964e7890caf3bb097877291f0117f83db3b5d01/docs/validation/tunotes-storage.md). Synthetic lifecycle events do not establish physical mobile suspension or BFCache support.

### Graphical preset configuration

`ui/preset-picker.ts` owns the modal Clef/Instrument → selection → level flow. `ui/range-editor.ts` maps SVG coordinates and keyboard steps to explicit written endpoints; `ui/custom-configurator.ts` coordinates linked endpoint clefs, explicit available clefs, independent modifiers and derived ledger descriptions. Moving one end of a range never moves the other. These controls use the existing staff renderer and theme tokens.

New Custom definitions use `editorVersion: 2`. Normalization unions enabled modifier spellings, intersects inclusive chromatic endpoints and written positions, assigns each pitch to the enabled clef with the fewest ledger lines, then applies Lines/Spaces. `clefForPitch` is shared by normalization, summaries and practice rendering. Disabling Key removes its signature but retains the saved key choice. This editor originally introduced backup schema 2 under `tunotes:data:v1`. Current backups use schema 7 and transactional storage as described above; supported older backups migrate on a copy, preserving legacy range policies. New comparison fingerprints append versioned clef/modifier identity. Older custom definitions retain their semantics until opened in the graphical editor, which converts their effective clipped extent to endpoints.

## Arcade and Class Mode

The launcher and `/arcade/` are built by `scripts/suite-build.mjs` from `src/site/`. The six game routes in `src/shared/classroom/activities.ts` select views in the existing tuNotes and Uno234 bundles; games have no separate installation or Worker. See the [game map](../README.md#games-and-class-mode) for URLs and browser checks.

Class Mode adds a networked teacher/student/projector session across the suite. `src/shared/classroom/suite.ts` coordinates activity launches and role views, while `connection.ts` owns browser credentials, seat recovery and WebSockets. App-specific class views remain with tuNotes and Uno234. The activity registry includes all six Arcade games as class activities. Rhythm Craft supports live score collection and independent launches; Hot Dog adds a competitive class relay with local [Doghouse practice](doghouse.md) and server-authorized reentry.

Pages serves the UI; `classroom/worker.js` handles `/class-api/*` using the SQLite-backed `ROOMS` Durable Object binding. Rooms retain launch/round state, role credentials, roster, responses, pause state and relay deadlines until ended or expired. Solo activity execution remains local; live coordination requires connectivity and is not an offline feature. See the [classroom guide](../classroom/README.md) for retention, limits and protocol details.

For local integration, build the site and run Wrangler from `classroom/` to serve both assets and the emulated backend on port 8787. Restart Wrangler after rebuilding client assets so its asset manifest matches the build. The ordinary port-5173 dev server serves only client files. Separate browser contexts model separate student identities. Classroom rehearsals are additional to the root static-app verification matrix; the [local guide](../classroom/README.md#run-locally) is the canonical setup and test recipe.

## Activity sharing

The suite uses a common versioned link transport and share control with app-owned activity adapters. Links open a validated activity in an isolated session and preserve legacy counting-only links. See the [activity sharing specification](https://github.com/butterfras-code/tuno/blob/8964e7890caf3bb097877291f0117f83db3b5d01/docs/activity-sharing-spec.md) and [wire format and integration contract](activity-sharing-format.md).
