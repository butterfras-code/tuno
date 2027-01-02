# tUno

Free, local-first music practice tools for students and teachers.

tUno aims to make a dependable tuner, metronome, and reference tones available without purchases or accounts, including offline use. The name honors Uno, the founder's departed dog. The capital **U** will be drawn as a tuning fork; the accessible text name remains **tUno**.

tUno is a hosted, installable PWA with verified offline caching. Standalone HTML downloads are retired; open or install the tools from https://tuno.cc.

The app provides a responsive tuner, reference-note keyboard, and metronome with shared session state. Microphone capture, live pitch detection, reference-tone playback, tap tempo, meter, subdivisions, accents, and click volume/sound work. Hosted builds prepare their essential resources for offline use and verify readiness. Installation controls open the browser’s native prompt when available and provide menu guidance otherwise. The suite also includes tuNotes, Uno234, seven Arcade games, Fingering Explorer, and optional live Class Mode for teacher, student and projector devices. Physical-device acceptance remains separate from browser automation.

## Project documents and info

- [Rehearsal board](docs/architecture/board.md) at `/board/` combines timers, music tools, messages, drawing, name picking and QR cards on one local surface.

- [Uno234: current direction](docs/rhythm/README.md) and [shared activity contract](docs/rhythm/unified-activity.md): one exercise with Counts and Perform panels.
- [Class Mode and local Wrangler emulation](classroom/README.md): teacher/student/projector workflows, local setup, integration rehearsals and Worker deployment.
- [How tuNotes Practice and Challenge work](docs/architecture/notes-practice.md): answering, Adaptive, Challenge, Multi Player, treats and results. Start here before changing a tuNotes round.

- [Hosting setup](docs/hosting.md): Cloudflare Pages, tuno.cc, automatic production deployments, and the feature-branch/PR workflow.
- [Release validation](https://github.com/butterfras-code/tuno/blob/8964e7890caf3bb097877291f0117f83db3b5d01/docs/release-validation.md): candidate thresholds, automated results, and remaining device checks.
- [Release instructions](docs/releasing.md): verification, artifacts, and deployment handoff.
- [Project charter](docs/charter.md): why tUno exists, who it serves, and the principles that guide scope.
- [Distribution architecture](docs/architecture.md): PWA installation, shared core, and offline guarantees.
- [Prototype plan](https://github.com/butterfras-code/tuno/blob/8964e7890caf3bb097877291f0117f83db3b5d01/docs/prototype-plan.md): what to build first and how to decide whether it works well enough.

Read these in order. Keep commitments in the charter, distribution decisions in the architecture, and implementation milestones and validation results in the prototype plan. Add architecture decisions as implementation establishes them, rather than documenting an imagined finished system.

Copyright © 2026 Justin Butterfras. tUno’s code, documentation, and original artwork are licensed under the [GNU General Public License, version 3 only](LICENSE.txt) (`GPL-3.0-only`), without warranty. You may redistribute and modify them under those terms. Bundled fonts retain SIL Open Font License 1.1; design-reference photographs and third-party reference screenshots retain their existing rights and are not covered by this grant. See [dependency provenance](docs/dependencies.md) for scope and third-party notices. The apps include the complete GPLv3 text and a source-code link in About.

**Building your own edition**

Local development and standard builds use the community names, icons and companion. Please choose a distinct identity for independent releases so students can recognize who operates each service. For independent hosting, use `npm ci` and `npm run build` on the pinned Node version. Serve `dist/hosted/` at the origin root, including its source ZIP. See [both builds and local Class Mode](docs/architecture/branding.md#build-and-check), the [asset terms and proposed transition](ASSET-LICENSES.md) and [brand guidance](TRADEMARKS.md). No separately restricted assets are included in either edition.

## Development

Use Node.js 24.22.1, pinned in `.nvmrc`, or a newer patched Node 24 release. Select it with your Node version manager before running the commands below; `node --version` must report at least `v24.22.1`.

```sh
npm ci
npm run dev
```

Open <http://127.0.0.1:5173/> for the launcher. One dev server serves the complete site, including `/notes/`, `/rhythm/` and `/arcade/`; `dev:notes`, `dev:counts` and `dev:walk` are aliases for that same server. For working Class Mode, use the [Wrangler setup](classroom/README.md#run-locally) on port 8787 instead: port 5173 has no classroom backend.

Open <http://127.0.0.1:5173/tune/>. Source changes rebuild automatically; refresh the page to see them. Open **Explore a sample pitch** in the tuner to enter a frequency. **Settings** adjusts A4 calibration, written pitch, and companion visibility. Focus buttons switch views without clearing selections. On mobile, the top navigation switches the main view, while independent Tune/Tone/Tempo tabs switch the shared quick-access card below it. Preferences are saved in browser storage when available; clearing site data removes them. Reloading never starts the microphone or audio. Use **Start listening** for microphone input, hold a piano key to play it when sustain is off, and use **Stop all audio** to release capture and stop output. Start the metronome from any view; in 6/8, BPM counts dotted quarters and **3 per beat** adds eighth-note pulses. Tempo, meter, and subdivision changes take effect at the next unscheduled beat.

```sh
npm run check
npx playwright install chromium firefox
npm run verify
```

`check` runs TypeScript checking, Node's built-in unit tests, and the official PWA builds for regression testing. `test:browser` rebuilds and runs the registered browser checks in Chromium and Firefox (use `-- --engine chromium` for one-engine iteration). It also checks hosted offline reopening, background updates across tabs, failed/incomplete cache preparation, synthetic audio coexistence, scheduler interruption, and rendered click timing. `verify` runs the full release matrix, including rendered reference-tone/CPU measurements, HTTPS/install checks, and release integrity checks; it writes reports into `dist/validation/`. Classroom Worker rehearsals run separately against Wrangler; see the [classroom test map](classroom/README.md#classroom-integration-checks). These checks do not establish physical-device or microphone support.

## Build outputs

`npm run build` clears `dist/` once and builds the three applications and suite entry pages:

- `dist/hosted/`: serve this directory at the origin root over HTTPS; `/` serves the launcher and `/arcade/` serves Play Time; `/class/` and `/join/` provide classroom entry pages; the first visit requires connectivity. Wait for **Offline ready** before closing and reopening without networking. Updates prepare and activate in the background without reloading an active practice session; see [offline updates](docs/hosting.md#offline-updates).
- `dist/hosted/rhythm/`: Uno234 with its own manifest, worker and verified offline cache.
- `dist/hosted/notes/`: tuNotes Practice and Challenge preview with its own manifest, worker and cache; available from the Tools launcher.

**Install** opens the browser’s PWA prompt when available, or instructions for browser menus, Add to Home Screen and the address-bar install icon. Tuner/Tone/Tempo share the tUno installation; tuNotes and Uno234 have separate installations. Wait for **Offline ready** in each tool before disconnecting. Data backup exports remain available. `dist/release.json` records build IDs, checksums and source revision; see the release instructions before distribution.

Build outputs are ignored by Git. The build script owns and replaces `dist/`; stop the development server before running a production build or browser checks. Its ES2022 output target is a tooling choice, not a minimum-browser support claim.

Musical calculations live in `src/music/pitch.ts` and written spelling in `src/music/spelling.ts` ([musical model](docs/architecture/musical-model.md)); `src/main.ts` mounts the application. The build pipeline is in `scripts/build.mjs`. Runtime packages are bundled and assets are local; no remote assets are required for solo practice. See [dependency provenance](docs/dependencies.md) before adding upstream code or assets.

See [responsive design standards](docs/responsive-design.md) for classroom, Chromebook, phone, and Galaxy Z Fold8 targets. Run `npm run test:responsive` for the shared viewport smoke check.

## UI structure

- `src/tokens.css`: global colors, typography, spacing and radii. Keep responsive layout in each application.
- [Shared controls](docs/architecture/control-baselines.md) are the default for new actions. Use `actionButton` with an explicit role, scope the palette to its group and capture existing controls before migrating them. See the [B2 comparison sheet](docs/architecture/control-adoption-b2.png).
- `src/practice/state.ts`: one application-owned store, typed actions, validation limits, tool/meter definitions, and derived pitch/frequency values. Views do not own duplicate practice state.
- `src/ui/components.ts`: shared semantic DOM controls, labels, artwork, and pitch formatting. `src/ui/app.ts` owns the header, focus navigation, tool strip, and settings dialog. The shared suite footer and information dialogs live in `src/shared/ui/app-footer.ts` and `src/shared/ui/information.ts`.
- `src/ui/views/`: focused presentations mounted once and updated in place. Editing a control preserves DOM focus; switching views preserves session values.
- `src/assets/`: shared controls, instrument icons and local font files/notices. The build embeds these assets as data URLs in the hosted bundles and includes complete font notices in the About dialog.

`src/audio/controller.ts` owns microphone, reference tone, and metronome resources. `src/music/rhythm.ts` defines beat/subdivision timing and tap tempo; `src/audio/click.ts` synthesizes click envelopes. `src/distribution/` handles hosted caching and readiness, and installation guidance.

Keep audio resources outside the view modules. Extend shared actions and selectors so focused views and compact tool controls stay synchronized. Keep musical rules independent of the DOM. Add global tokens or shared components for recurring patterns; leave view-specific composition in its view module.

Browser checks cover state persistence, settings Save/Cancel, invalid input, keyboard focus, all views at 1120/768/390/320px, reduced-motion preference, and asset decoding in the hosted builds. For review screenshots, run `TUNO_SCREENSHOT_DIR=/tmp/tuno-review npm run test:browser`.

## Offline behavior and timing

Production builds emit scope-specific service workers with content versions and integrity checks. Online requests use network-first serving; offline requests fall back to verified cached resources. Updates activate in the background without forcing an active page to reload. Browser storage eviction or policy can remove offline resources later. Development builds disable worker registration to avoid caching edits. See [hosting](docs/hosting.md#offline-updates) for the update and migration contract.

The metronome runs in an AudioWorklet. Hidden pages keep the metronome and sustained reference tones running while microphone capture stops; visuals resume from current audio time on return. Audio-context or processor interruption still requires an explicit restart. See [architecture](docs/architecture.md#shared-implementation-and-local-data) for timing and audio ownership.

The shared presentation boundary is `src/shared/ui/`: Uno renderer/poses, fonts, Uno styles, generic DOM controls, the responsive suite footer and information dialogs, and unmount cleanup. Assets and `src/tokens.css` remain shared in place. Tuner feedback, pitch display, stores, and audio controller stay tUno-specific. `verify` includes cross-app cached offline, nested hosting, worker/cache isolation, installation and Uno cleanup checks.

## tUno family URLs

`tuno.cc/` is the Practice Tools launcher. `/tune/`, `/tone/` and `/tempo/` share the tUno application. `/notes/` serves tuNotes with its own manifest, worker, and offline cache. `/rhythm/` serves Uno234 with its own PWA installation. The Arcade is at `/arcade/`; Class Mode starts at `/class/` and students/projectors enter at `/join/`. See [hosting and migration](docs/hosting.md) for installed tUno migration and staging checks.

## Teacher Resources

Open [Show & Tail](https://tuno.cc/board/), the **Classroom Display**, from **Class** or **Teacher Resources**. Mix a tuner, metronome, timers, announcements, name pickers, QR cards and a staff whiteboard. No room or account is required. Boards stay in this browser profile. [Using and backing up boards](docs/architecture/board.md).

Open [Teacher Resources](https://tuno.cc/resources/) from the homepage or shared footer. Wide screens also have direct shortcuts to [Note Worksheets](https://tuno.cc/resources/worksheets/?type=notes), [Rhythm Worksheets](https://tuno.cc/resources/worksheets/?type=rhythm), [Staff Paper](https://tuno.cc/resources/worksheets/?type=staff) and [Coloring Pages](https://tuno.cc/resources/coloring/). Bookmark any of these links. Community builds include the three worksheet modes with neutral artwork.

[Down With Dogs](https://tuno.cc/learn/) is the tutorial library: a first lesson that you do yourself, in the real app, and the demonstrations of [Watch](docs/watch.md) one at a time. It opens from Teacher Resources and from Play Time, needs a connection and leaves saved work alone. Community builds call it **Lessons**.

On Coloring Pages, choose **Download all pages** for the complete packet, select a picture to preview it, or use **Print** or **PDF** on a single coloring page. Check the corner of each page you want and choose **Print selected** or **Download selected**. A custom PDF keeps gallery order. It is assembled in the browser without uploading selections. The worksheets are black and white on US Letter. No sign-in is required. Coloring pages need a connection and are excluded from offline practice downloads and community builds. See [catalog and print checks](docs/architecture/branding.md#teacher-resources).

[Printable worksheets](docs/worksheets.md) at `/resources/worksheets/` offer note identification, rhythm counting, separate answer keys and configurable staff paper.

## Games and Class Mode

**Play Time** at `/arcade/` links seven games and a free-play string sandbox. Game query parameters select views inside the existing apps; games do not have separate bundles or PWA installations.

| Game | URL | Browser check in `scripts/` |
| --- | --- | --- |
| Uno Says | `/notes/?game=memory` | `notes-memory-browser-check.mjs` |
| Zoomies | `/notes/?game=zoomies` | `tests/zoomies.test.ts` and `notes-challenge-browser-check.mjs` |
| Hot Dog | `/notes/?game=hot-dog` | `hot-dog-browser-check.mjs` |
| Yard Guard | `/notes/?game=yard-guard` | `yard-guard-browser-check.mjs` |
| Mutt Merge | `/notes/?game=mutt-merge` | `double-whole-browser-check.mjs` |
| Yard Sweeper | `/notes/?game=yard-sweeper` | `yard-sweeper-browser-check.mjs` |
| Paw-sition Practice (solo) | `/notes/?game=fingering-explorer` | `notes-explorer-browser-check.mjs` |
| Rhythm Craft | `/rhythm/?game=rhythm-craft` | `rhythm-craft-browser-check.mjs`, `rhythm-craft-melody-browser-check.mjs`, `rhythm-craft-listen-browser-check.mjs`, `rhythm-craft-perform-browser-check.mjs` |

`src/shared/classroom/activities.ts` owns the game URLs and supported class activities. `src/site/main.ts` renders the launcher and Arcade; `scripts/suite-build.mjs` emits their entry pages. tuNotes game views live under `src/apps/tunotes/ui/`; Rhythm Craft lives under `src/apps/rhythm-craft/`. Run a focused registered check with, for example, `npm run test:browser -- --check hot-dog-browser-check.mjs --engine chromium`.

**Class Mode** connects teacher, student and projector devices through `/class-api/*`, a separate Cloudflare Worker with SQLite-backed Durable Objects and WebSockets. Solo activities remain local and work offline after preparation; live rooms require connectivity. Six Arcade games support class launches. Zoomies is solo only. Rhythm Craft offers live puzzles with completion/accuracy scores and independent practice; Hot Dog also has a live class relay distinct from its local pass-and-play game. In [Team Survival](docs/doghouse.md), teams answer on the same pulse and five correct Doghouse notes earn a return.

For local classroom work, follow [Run locally](classroom/README.md#run-locally): build the site, install the separate `classroom/` dependencies, and run Wrangler on port 8787. Restart Wrangler after each client rebuild to refresh its asset manifest. The guide includes browser identity rules, troubleshooting and the separate teacher/student/projector integration checks.
