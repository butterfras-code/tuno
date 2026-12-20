# tUno Classroom Lab

A local, synthetic Hot Dog Relay study for [#147](https://github.com/butterfras-code/tuno/issues/147). No student data or room connection. Phase 1 stops at the current rules. See [research findings](FINDINGS.md) and [model reference](MODEL.md).

## Run from the repository root

Use Node 24.22.1 from [the repository pin](../.nvmrc).

```sh
npm ci
node lab/serve.mjs
```

Open http://127.0.0.1:4178/ and press Start. The default is 50 seats, Classic, ten minutes, seed 147. The ready roster is prepared automatically. The server bundles the dashboard in memory at startup, binds to loopback and serves just three resources. Restart it after editing. No Wrangler, login, service worker, build directory, remote fonts or network data. Keep this folder out of production entry points, build inputs, archives, routes and navigation.

- Select a chair to pin its inspector. **Follow turn** returns to the active player. Letters identify sections. Hover or focus for the full accessible label. Symbols mark relay roles. A small note or eye on an eliminated seat indicates practice or watching.
- **Event** advances a single scheduled action. Many actions belong to other students. **Turn** runs through the next competitive resolution. **Finish** stops at victory or the observation limit. **Pause** freezes virtual time. Use Configure for a simulated teacher pause.
- **Restart** replays the same class and events. **New class** changes the seed. Change only Trial to keep the roster, characteristics and order but redraw events. The preset selector changes composition and starter range, preserving other edits. Custom size is the sum of the section counts.
- **Save config** exports inputs for the CLI or Import. **Results** pauses and shows the current snapshot. Save results includes sampled histories, event times and the configuration. All names are synthetic. No free-form roster import.
- For a reproducible example, restart seed 147 and advance 56 turns. Select Alto Beagle. The inspector explains when inactivity crossed the personal patience threshold and which probability draw triggered the break.

## Headless experiments

```sh
node lab/batch.ts --runs 1000 --seed 147
node lab/batch.ts --study --runs 100 --seed 147 --out lab/results/study
node lab/batch.ts --config classroom.json --fixed --runs 100 --out lab/results/same-class
```

The last command expects a saved configuration. Use a separate output folder per study. Matching filenames are replaced. Each case writes JSON containing the full synthetic runs, a stats JSON with distributions, a run CSV and a student CSV. The default folder lab/results is ignored. A regular batch increments the seed by one from the supplied or configured seed. Fixed batches increment trial instead. The study uses matching seeds across the six presets and eleven sensitivity cases in [batch.ts](batch.ts). To test another assumption, export a changed configuration and rerun with the same seeds. Cases are aggregated in memory. For large or long sweeps use separate seed blocks and directories.

## Validation

```sh
npx tsc -p lab
node --test lab/lab.test.ts
node classroom/relay-waits.mjs
npx playwright install chromium
node lab/browser.mjs
npm run build:community && node lab/exclusion.mjs
npm run check && node lab/exclusion.mjs
```

Browser checks launch an isolated ephemeral local server and write screenshots to lab/results/screens. The exclusion test scans both filenames and byte content including service workers and ZIP entries. The community archive only includes compiler inputs and explicit files. Lab checks are separate from the student suite. For the optional production client rehearsals, follow [Run locally](../classroom/README.md#run-locally) after the official build and run classroom/doghouse-browser-test.mjs, classroom/waiting-practice-browser-test.mjs and classroom/relay-groups.mjs against local Wrangler. No simulation uses Wrangler.

## Architecture and extension

- [config.ts](config.ts) defines the versioned JSON input and validation. [random.ts](random.ts) derives named streams. [classroom.ts](classroom.ts) builds traits and written ranges. [music.ts](music.ts) supplies a response for a specific pitch.
- [behavior.ts](behavior.ts) owns student activity, voluntary decisions, histories and the production device-local mastery game. [relay.ts](relay.ts) adapts the production Worker. [engine.ts](engine.ts) coordinates virtual clients, cues and scoring. [clock.ts](clock.ts) selects the earliest absolute deadline, scanning at most 100 seats. Ties resolve relay first, then seats in layout order, then behavior sampling. Events on the horizon count.
- [metrics.ts](metrics.ts) summarizes event logs and exposure. [dashboard.ts](dashboard.ts) requests progress from the same engine as the CLI. [view.ts](view.ts) reads state without drawing random values. Frame pacing only determines how many deadlines to process. No external services or wall-clock time enter the simulation.
- Add another activity alongside Simulation with its own controller, reusing the classroom, event clock and musical model. Map activity events to the appropriate student counters and add domain-specific metrics separately. For a different relay ruleset, replace the WorkerRelay adapter inside a separate controller or inject an adapter factory when the second implementation exists. Keep a single clock for simultaneous prompts, explicit group membership and a shared tempo source if testing teams later. Keep admission policy separate from willingness to recover and what the display communicates. Record rule IDs, paired seeds and independent parity fixtures before comparing versions. Future buddy displays and spectator options can consume activity and status independently. There is no experimental team or remediation policy in this baseline.
