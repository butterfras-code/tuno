# tUno Classroom Lab

The Original control still calls the [archived relay](original-relay.js) from before Phase 5. For the live Worker, see [Team Survival](../docs/doghouse.md). Use `node lab/team-size.ts` for the paired fairness study.

A local Hot Dog Relay study for [#147](https://github.com/butterfras-code/tuno/issues/147). No student data or room connection. Phase 2 adds [playable competition formats](COMPETITION.md) and [matched classroom findings](PHASE2.md). Phase 1.6 adds [playable rehearsals and replay](REHEARSAL.md) under the current rules. See [calibration findings](EQUITY.md), [model reference](MODEL.md), [personal exercise](CALIBRATION.md) and [Phase 1 findings](FINDINGS.md).

## Phase 4 · Team Survival and the Doghouse

Run `npm ci` then `node lab/serve.mjs` and open [Studio](http://127.0.0.1:4178/studio). Team Survival opens with your tuba and 49 synthetic players. [Playtest, rules, evidence and reproduction](SURVIVAL.md).

## Phase 3 · Playable design studio

Run `node lab/serve.mjs` after installation and open [Design studio](http://127.0.0.1:4178/studio). Compare three student and projector designs on the same Team Relay or Hybrid turn. See [multi-window setup, scene shortcuts and review notes](STUDIO.md).

## Phase 2.5 · Would you play again tomorrow?

Open **Formats**. The top three cards launch Team Relay, Team Survival and Hybrid. Use **Play** for the same chair or **Watch** for the projector. The reference controls below the cards still run the earlier experiments. See [winter rules and reproduction](WINTER.md) and [losing students, comebacks and repeat games](WINTER-FINDINGS.md).

## Run from the repository root

Use Node 24.22.1 from [the repository pin](../.nvmrc).

```sh
npm ci
node lab/serve.mjs
```

Open http://127.0.0.1:4178/ and choose **Join simulation** to play or **Start** to observe synthetic students. The default is 50 seats, Classic, ten minutes, seed 147. The ready roster is prepared automatically. The server bundles the dashboard in memory at startup, binds to loopback and serves the lab and its local student frame. Restart it after editing. No Wrangler, login, service worker, build directory, remote fonts or network data. Keep this folder out of production entry points, build inputs, archives, routes and navigation.

- Choose **Formats → Compare this seed** for four matched rounds. Use **Watch** for a synthetic round or **Take a seat** to play. Try Team Relay with **Increase BPM** set to 5. The study default is 10. For a fair personal comparison, keep the same chair, seed and waiting mode.
- Select a chair to pin its inspector. **Follow turn** returns to the active player. Letters identify sections. Hover or focus for the full accessible label. Symbols mark relay roles. A small note or eye on an eliminated seat indicates practice or watching.
- **Event** advances a single scheduled action. Many actions belong to other students. **Turn** runs through the next competitive resolution. **Finish** stops at victory or the observation limit. **Pause** freezes virtual time. Use Model for a simulated teacher pause.
- **Restart** replays the same class and events. **New class** changes the seed. Change only Trial to keep the roster, characteristics and order but redraw events. The preset selector changes composition and starter range, preserving other edits. Custom size is the sum of the section counts.
- **Save config** exports inputs for the CLI or Import. **Results** pauses and shows the current snapshot. Save results includes sampled histories, event times and the configuration. All names are synthetic. No free-form roster import.
- For a reproducible example, restart seed 147 and advance 56 turns. Select Alto Beagle. The inspector explains when inactivity crossed the personal patience threshold and which probability draw triggered the break.

## Phase 1.5 controls

**Model → Competitive timing** selects the legacy reference or changes prepared medians and spread. **Switching** sets latency ranges and the scale. **Results** opens participation, five minutes, waits and full results. The first tab separates submitted accuracy from success per opportunity. Scroll to compare each musician’s private and relay work. **Experiments** plots prepared response times and runs ten fully local matched classes per condition with a pooled outcome selector. **Calibration** starts the separate, optional adult interface exercise. No adult data enter the simulator.

## Headless experiments

```sh
node lab/batch.ts --runs 1000 --seed 147
node lab/batch.ts --matrix --runs 100 --seed 147 --out lab/results/matrix
node lab/study-report.ts lab/results/matrix
node lab/batch.ts --study --runs 100 --seed 147 --out lab/results/phase1
node lab/batch.ts --config classroom.json --fixed --runs 100 --out lab/results/same-class
```

The last command expects a saved configuration. Use a separate output folder per study. Matching filenames are replaced. Each case writes JSON containing the full synthetic runs, a stats JSON with distributions, a run CSV and a student CSV. The default folder lab/results is ignored. A regular batch increments the seed by one from the supplied or configured seed. Fixed batches increment trial instead. The legacy --study command retains Phase 1 and uses matching seeds across the six presets and eleven sensitivity cases in [batch.ts](batch.ts). To test another assumption, export a changed configuration and rerun with the same seeds. Cases are aggregated in memory. For large or long sweeps use separate seed blocks and directories.

The --matrix command runs all five conditions at each size with Classic and Steady, Doghouse on and off, ten minutes everywhere and thirty minutes at 50. The next command builds Study.html in the same folder from trusted lab output. Open it directly to browse pooled outcomes and deadline charts. Read the five-part case name as condition, seats, minutes, tempo and Doghouse. The 100-run grid takes about 1.3 GB before compression. To reproduce the larger replication, run the following once per condition A through E, changing both occurrences of C.

```sh
node lab/batch.ts --config lab/results/matrix/C-50-10-Classic-on.config.json --runs 500 --seed 247 --out lab/results/replication/C
```

## Validation

```sh
npx tsc -p lab
node --test lab/*.test.ts
node classroom/relay-waits.mjs
npx playwright install chromium
node lab/browser.mjs
node lab/play-browser.mjs
node lab/competition-browser.mjs
node lab/replay.ts lab/results/competition/sessions/*.json
node lab/replay.ts lab/results/sessions/*.json
npm run build:community && node lab/exclusion.mjs
npm run check && node lab/exclusion.mjs
```

Browser checks launch an isolated ephemeral local server and write screenshots to lab/results/screens. The exclusion test scans both filenames and byte content including service workers and ZIP entries. The community archive only includes compiler inputs and explicit files. Lab checks are separate from the student suite. For the optional production client rehearsals, follow [Run locally](../classroom/README.md#run-locally) after the official build and run classroom/hot-dog-browser-test.mjs, classroom/waiting-practice-browser-test.mjs and classroom/relay-groups.mjs against local Wrangler. No simulation uses Wrangler.

## Architecture and extension

[Switching](switching.ts) captures the prior task at notification. [Observation](observation.ts) records minute checkpoints and classifies participation and incomplete transitions. [Experiments](experiments.ts) defines the paired matrix and deadline probes. [Reports](reports.ts) renders the same summaries in the dashboard and offline reader. The personal exercise has its own [trial measurements](trials.ts) and [browser controller](calibration.ts). Joined sessions use a separate [external input log](session.ts) and [local student adapter](student.ts).

- [config.ts](config.ts) defines the versioned JSON input and validation. [random.ts](random.ts) derives named streams. [classroom.ts](classroom.ts) builds traits and written ranges. [music.ts](music.ts) supplies a response for a specific pitch.
- [behavior.ts](behavior.ts) owns student activity, voluntary decisions, histories and the production device-local mastery game. [relay.ts](relay.ts) adapts the archived Worker. [engine.ts](engine.ts) coordinates virtual clients, cues and scoring. [clock.ts](clock.ts) selects the earliest absolute deadline, scanning at most 100 seats. Ties resolve relay first, then seats in layout order, then behavior sampling. Events on the horizon count.
- [metrics.ts](metrics.ts) summarizes event logs and exposure. [dashboard.ts](dashboard.ts) requests progress from the same engine as the CLI. [view.ts](view.ts) reads state without drawing random values. Frame pacing only determines how many deadlines to process. The headless model consumes only simulated timestamps and seeded draws.
- Add another activity alongside Simulation with its own controller, reusing the classroom, event clock and musical model. Map activity events to the appropriate student counters and add domain-specific metrics separately. For another simultaneous format, reuse the [group controller](parallel.ts) and keep enrollment, admission, the musical clock and participation measurement separate. Keep the Original control on the actual Worker adapter.
