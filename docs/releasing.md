# Building and reviewing a release

Use Node 24.22.1 from `.nvmrc` and the pinned lockfile. Confirm `node --version` before validation. Install dependencies with `npm ci`, and install test browsers with `npx playwright install chromium firefox`. Browser system libraries, OpenSSL (for the local TLS fixture), and util-linux `flock` on PATH are required. The shared verification scheduler runs on Linux (including WSL); native Windows verification is not supported by this scheduler. Ordinary application builds do not use `flock`. No runtime package, account, or remote asset service is needed.

Run `npm run verify` from the repository root. It type-checks, runs unit tests, builds once [as tuno.cc does, with Chromatic Tug open](architecture/chromatic-tug.md#where-it-is-open), verifies checksums/manifest/icon dimensions, and runs Chromium and Firefox integration, offline/update, audio-render, performance, HTTPS and installation-lifecycle checks. For local iteration, `npm test` and `npm run check` exercise 18 representative ingredient subsets in the meter-generation sweep. Every meter, measure count, notation option and pattern mode still runs. Release verification sets `TUNO_EXHAUSTIVE_GENERATION=1` to exercise all 256 subsets of the original eight ingredients. Use `TUNO_EXHAUSTIVE_GENERATION=1 npm test` to run the same sweep locally. A preflight failure stops before browser work. Once the browser matrix starts, all selected checks run and all failures are collected; any failed, timed-out, or cancelled check makes the command fail. Results are updated incrementally in `dist/validation/summary.json`. Physical acceptance is always recorded separately. See [release validation](https://github.com/butterfras-code/tuno/blob/8964e7890caf3bb097877291f0117f83db3b5d01/docs/release-validation.md) for thresholds, measurements and gaps.

On the maintainer's computers, [the verification daemon](verification-daemon.md) runs the same `npm run verify` checks and every class rehearsal on `dev` after each merge. If the "Last green dev" commit in `npm run verify:status` is exactly the candidate commit, that pass counts as `npm run verify`, so do not run it again. A pass on any other commit does not count, however small the difference. A later full run of the same commit that fails takes the pass back. Look into the checks that run lists as unsteady before release. This covers automated verification only: the Cloudflare preview review, [classes with mixed releases](#classes-with-mixed-releases) when they apply, and the maintainer's instruction to publish are still needed.

## Responsive acceptance

Follow [the responsive design standard](responsive-design.md). For visual review, run `TUNO_SCREENSHOTS=1 npm run verify` or use the focused browser commands below. Review the shared viewport screenshots and affected activity states. Physical checks are optional unless requested for the release. When they are run, record Chromebook, phone, Galaxy Z Fold8 cover/inner transition, and classroom viewing-distance results against the candidate build. List untested hardware as untested. Automated viewport passes do not complete physical acceptance; unmeasured Fold8 dimensions remain provisional.

## Outputs

| Path | Purpose |
| --- | --- |
| `dist/hosted/` | Complete directory to serve over HTTPS, including service worker, manifest, icons |
| `dist/hosted/fonts/` | The one text-font stylesheet that every page and worker uses |
| `dist/hosted/rhythm/` | Uno234, independently scoped worker/manifest and offline cache |
| `dist/hosted/notes/` | tuNotes technical preview, independently scoped worker/manifest |
| `dist/release.json` | Release/build identifiers, source revision/dirty flag, and SHA-256 checksums |
| `dist/validation/` | Machine-readable test results and measured timing/accuracy data |

Each app shows its build identifier and the common release version in its installation controls. Install opens the browser prompt when available, otherwise it shows menu guidance and an example address-bar icon. Simulated prompt tests do not establish native OS installation support. Standalone HTML downloads are no longer built or distributed; existing saved copies are not revoked. JSON backup exports remain supported.

`npm run build:official` builds the official site locally. Ordinary local `npm run build` selects the community edition. Either command replaces `dist/`, including its previous validation reports. Stop the development server before a release build. Save the candidate's reports with its artifacts before building again. `npm run release:check` rechecks an existing build without replacing it. The source revision is captured at build time; use a clean committed tree for a distributable candidate, or retain the explicit dirty flag when reviewing work in progress.

## Classes with mixed releases

A class can have pages from the last release and this one in the same room. Before a release that changes Class Mode or any setting a class can send, run:

```sh
npm ci --prefix classroom
npm run build:official
# Replace the second SHA with the verified live production commit for the release.
for previous in 82e9a5ab3a625404ace68cc2cfcba1c9fe3af023 81ce5cad2840a948a6f3b630c97d7d0d03f322d0
do
  for browser in chromium firefox
  do
    TUNO_BROWSER="$browser" node classroom/mixed-version-rehearsal.mjs --previous "$previous" || exit 1
  done
done
```

Confirm the production SHA from the live deployment. A local `origin/main` can be stale. The first SHA checks the [baseline](architecture/class-formats.md). For one build and run, use `npm run test:class-releases -- --previous <SHA>`.

The [rehearsal](../classroom/mixed-version-rehearsal.mjs) builds the named release in the system temporary folder and mixes its pages and class server with the candidate's. It needs Wrangler and Git history and runs separately from `npm run verify`. Reports in `dist/validation/mixed-version/` include the browser and previous SHA.

The verification daemon runs this by itself for each good `dev`, against every release the rehearsal knows, and [Promote to main](verification-daemon.md#promote-to-main) waits for it. The live release has to be one of them.

An unknown release stops the run. So after each release, add the one that is now live before the next. Inspect that commit's `src/shared/classroom/formats.ts` and the page and server behavior before adding its full SHA, formats and evidence to the rehearsal's `releases` table. From `5fbe8726` on, releases have `sending.ts` and also belong in `sendWhole`. A supported page must score a Team Survival point, repeat C♭ in Uno Says or submit a count in each UIL III round in 3/4. Unsupported pages must explain how to rejoin and protect the student's place. The cases also cover ordinary activities, late arrivals, reconnects, projectors, a teacher page left open and class server updates and rollbacks mid-round.

**Going back: the site.** Never go back to a site from before `81ce5ca`, released on 2026-12-26, once people can save ranges from Chromatic Tug. That release is the first on tuno.cc that opens and keeps them. The one before it, `82e9a5a`, opens none of a student's saved work when one such range is on the device. The data stays there and opens again after an update, but rounds played meanwhile are lost.

- **tuno.cc:** this applies from the first release with `production` set to `true` in [the Tug switch](architecture/chromatic-tug.md#where-it-is-open). That is the first release after December 26, 2026. Before it, a site rollback is safe.
- **beta:** it applies now, because saving is on there.
- **A problem with Tug itself:** close the switch in a new release instead of going back. Ranges that were already saved stay on the device and can still be played. While it is closed, rounds on version 2 ranges are not recorded.

Before a rollback, run `node scripts/tug-releases-rehearsal.mjs <hosted folder of the target release>` on a build of this version. It opens saved work with old and new ranges in that release, returns to this one, and fails if anything stored was lost. A pass is not enough: `82e9a5a` passes. Also read what it prints about the older page, and do not go back if that page cannot open the saved work. [Earlier results](validation/tunotes-collections.md#earlier-releases) cover both releases above.

**Going back: the class server.** This has its own rule. Once a release can send a new format, its rooms can hold that data for eight hours, and a class server from before the format check would send it to every page. So go back by turning the *sending* off in a new commit: set the switch in [`sending.ts`](architecture/range-collections.md#sending) to `false`, and keep `format-needs.ts` and `Room.view()` as they are. Do not redeploy an older class server. The deployment workflow deploys the class server with every push, so reverting the branch to an old commit counts as redeploying one.

## Deployment handoff

Local build and verification commands prepare artifacts without publishing them. Cloudflare Pages automatically builds and deploys pushes to `main` at https://tuno.cc; see [hosting setup](hosting.md) for project settings and the feature-branch/PR workflow. Physical-device checks are optional unless requested for that release; record untested hardware as untested (see [AGENTS.md](../AGENTS.md#validation)). The project uses GPLv3; retain the embedded license, copyright, and font notices. Publish from a clean committed revision and make that revision publicly available in the source repository before distributing its build. About links to that exact source revision, which includes the TypeScript/SVG sources, lockfile, build scripts, and build instructions. When redistributing elsewhere, keep corresponding source available alongside the download or through an equivalent clearly identified source location; do not rely on an unpublished commit or a moving branch.

Serve `dist/hosted/` at the origin root, keeping its `/tune/`, `/notes/` and `/rhythm/` directories and Pages routing files together. Serve `sw.js`/`app.js` as JavaScript, `.webmanifest` as `application/manifest+json`, PNGs as `image/png`, CSS as `text/css`, and HTML as `text/html`. Avoid immutable caching for `index.html`, `sw.js`, the manifest, and unversioned JS/CSS; revalidate them on deployment. Deploy the directory atomically so integrity checks do not see mixed revisions. New deployments no longer serve standalone download URLs; older cached pages may retain downloads until their normal update activates. Returning users should reopen the official site online. Existing installed PWAs update through their normal worker lifecycle.

Keep each worker at its application scope. Do not rewrite unknown resource requests to the HTML entry point. tUno keeps its `/` manifest identity and canonical `/tune/` launch with `/` manifest scope; tuNotes uses relative URLs under `/notes/`. Keep the legacy root manifest and retirement worker; see [migration and staging checks](hosting.md#pwa-migration-and-isolation). Offline preparation includes installation metadata, and only reports readiness after verifying all required files. Online loads use network-first delivery with verified offline fallback, and updated workers verify and activate silently without interrupting active practice sessions; see [offline updates](hosting.md#offline-updates). Readiness checks require the correct worker URL, app identity, and build. Installation uses the browser's normal facilities; no device-security changes should be required.

After deployment, repeat production-HTTPS, offline-reopening and installation checks using the exact published build. Publish measured limitations with the release, retain failures/untested cases, and do not infer hardware support from synthetic browser results.

`release.json.apps.tuno`, `.tunotes` and `.rhythm` contain per-app build IDs, hosted-relative checksums, hosted directory, and common revision/dirty metadata. Legacy top-level tUno fields remain available. Release checks validate all three entries; cross-app browser checks cover separate workers and caches under root and nested test prefixes. Physical-device acceptance is not required before publication unless requested for that release.

Uno234 uses `/rhythm/manifest.webmanifest` and `/rhythm/sw.js`, with its own relative manifest identity, directory scope and integrity cache. Tuner/Tone/Tempo retain the shared tUno installation. The launcher links the root tUno manifest. Verify each installation and offline reopening separately.

## Test playback volume

The Chromium and Firefox verification jobs start with speaker playback muted. Audio rendering, timing and microphone checks still run. To hear Firefox at a low level, use `TUNO_TEST_VOLUME=10 npm run verify`. The setting accepts whole percentages from 0 to 100 and also applies to focused Firefox runs and active check scripts launched directly. Headless Chromium stays muted at every setting.

## Browser check registration

[`scripts/browser-checks.mjs`](../scripts/browser-checks.mjs) is the shared inventory for `npm run test:browser` and `npm run verify`. Both run every active check in Chromium and Firefox; `TUNO_BROWSER=firefox npm run test:browser` selects one engine for local iteration. `verify` always uses both engines. `node scripts/browser-suite.mjs` runs the browser matrix against an existing build without rebuilding. Browser-only results are written to `dist/validation/browser-summary.json`; release verification retains `dist/validation/summary.json`. Both use the shared scheduler described below and collect every browser failure.

Reserve `*-check.mjs` under `scripts/` for executable checks. Discovery includes nested directories and all check families, including [Rhythm Craft audio](../scripts/rhythm-craft-audio-check.mjs), which uses offline rendering in both engines. Only the top-level [release integrity check](../scripts/release-check.mjs) runs separately in preflight. For browser checks, import the browser types from [the test browser launcher](../scripts/test-browsers.mjs) for suite playback settings and register the filename, active/retired status, supported engines and the [parts of tUno](#parts-of-tuno) it tests. Unit validation rejects unclassified files, active checks without a part, missing files, duplicates, unknown engines and unexplained retirement or engine limitations. Registration is explicit so a new file cannot silently disappear from release verification. The registry classifies executable check entry points, not helper/scenario modules. A new scenario must be called by an active registered runner to enter verification. The [rhythm scenario inventory](https://github.com/butterfras-code/tuno/blob/8964e7890caf3bb097877291f0117f83db3b5d01/docs/validation/rhythm-scenario-inventory.md) maps scenario cases to active checks and manual workflows.

Four `count-writing-*` endpoint-editor runners are historical; the current editor is covered by counting-plan and counting-corrections. `ui-refinements-browser-check.mjs` is a historical before/after visual audit tied to removed setup tabs and previous layouts. Current note entry, practice/mobile layouts and responsive rhythm workflows supersede it. These files stay in the inventory with retirement reasons; failures in an active workflow are repaired rather than retired.

## Parts of tUno

[`scripts/parts.mjs`](../scripts/parts.mjs) divides tUno into parts a teacher or student would name, such as Chromatic Tug or the Show & Tail timer, and lists the files of each. Every active check in the inventory names the parts it tests, the most important one first. The [quick and smart checks](verification-daemon.md#everyday-use) use this to choose what to run.

- **New check**: give it `parts`. It is refused without one.
- **New code file**: if no pattern covers it, add it to its part, or add a part. Until then a quick check only mentions it.
- **Renamed or removed file**: a pattern that finds no file is refused.
- **`own` files** are used by one part alone. A change to them runs only that part's checks in `smart`, so list a file there only when nothing else uses it.
- **Shared pieces**, such as buttons, are marked `shared`. They get a direct check of their own instead of a few screens that happen to use them. [The shared controls check](../scripts/shared-controls-browser-check.mjs) is the first. A shared piece without one is named in the result.

## Verification scheduling and focused checks

Verification shares runner slots across processes and worktrees for the current OS user. Browser-only invocations use at most three of the first six slots. A release can use up to 14 slots. It allows one slot per physical core, not counting Intel's efficiency cores, and per 2 GiB of installed memory, leaves two logical CPUs free, and uses at least one. The scheduler starts long checks early and distributes fingering layouts by instrument and tuNotes viewports by mode. The classroom display and introduction checks have their own job. Four instruments, one for each arrangement of pads, run in both engines at the primary sizes, the narrowest phone and a sideways phone. Pads follow the student's hand, so the tightest screens stand for the rest. A runner is one check command, not each browser page or subprocess that command creates. Five other long checks are split into parts that each take every second or third scene; `releaseShards` in [verification-browser.mjs](../scripts/verification-browser.mjs) lists them. Browser-only runs use the same parts. Locks live in `/tmp`, outside the checkout and regardless of `TMPDIR`, so every checkout uses the same numbered slots and exclusive lock. Different users or machines have separate pools. Directly executing an individual check script bypasses this scheduler; use the commands below when sharing the machine.

`verify` and `test:browser` use the same runner. Performance, animation, and integrated real-time audio suites take an exclusive lock across the entire pool. Within a suite, independent cases use separate browser contexts, with up to one case per four logical CPUs per engine and a minimum of one. Hosted and offline cases have separate servers. On machines with at least 14 logical CPUs and 24 GiB of memory, Chromium and Firefox can share one exclusive lock for the same integrated, animation, audio-render or playback-following suite. Each engine has its own results and log. The performance benchmark still runs one engine at a time. Preflight builds, unit tests and pitch benchmarks also run exclusively. Exclusive work runs before parallel browser work; an exclusive waiter reserves admission so existing jobs can finish without being replaced by new shared jobs. It starts only when other managed jobs have released their locks. Unrelated applications and development servers are not controlled by this pool.

A second verification in the same checkout is rejected before it builds or writes reports. Concurrent tasks must use separate worktrees. Stop that checkout's development server before building, as before; the checkout lock does not lock out manually launched builds or dev servers. The scheduler never stops other worktrees' servers.

Every invocation creates a unique ignored `.verification-runs/<timestamp>-<kind>-<id>/` directory. It retains individual stdout/stderr logs, timings (execution and slot-wait time), and an atomic incremental/final summary even if a later build replaces `dist/`. The conventional `dist/validation/summary.json` or `browser-summary.json` contains the same summary and links to that retained run. Detailed fixture measurements live in `dist/validation/`. Archive them with the build before rebuilding. Failed checks are not automatically retried.

### Results that count again

`npm run verify` does not rerun a browser check that already passed on exactly the same code. The type check, unit tests, build, pitch benchmark and release integrity check always run.

While a check runs, [a recorder](../scripts/verification-trace.mjs) writes down every project file it opens: its own script and helpers, fixtures, imported sources and each built page it is served. [The saved result](../scripts/verification-evidence.mjs) holds a hash of each file with the commit, time and log. A pass counts again only when all of those files, the Node version and `package-lock.json` are unchanged, for up to 14 days. The commit and the version stamps made from it are left out of the comparison, because they change in every build. An installed app downloads its whole suite for offline use, so a check that loads it also depends on those pages.

- A check that starts another program, such as esbuild, depends on every source file and built page. Documentation is left out.
- Nothing is saved when a file changed during the check, when it timed out, when one of its processes ended without writing its record, or when a local override such as `TUNO_HOSTED` was set.
- Browser-only runs save results that a release can use, but always run what they were asked to run.
- `npm run verify -- --fresh` runs everything. So does `TUNO_SCREENSHOTS=1`, which needs real runs for its images.
- The recorder sees files, not the network, the clock or the machine. Use `--fresh` after changing browsers' system libraries or the computer itself.

The summary marks each such result with `reused`: when it passed, on which commit, and where its log is. `unsteady` lists checks that have also failed on exactly this code. A later pass does not explain that failure, so look into it before release. Records are in `~/.cache/tuno-verification-evidence`; `TUNO_EVIDENCE` names another folder.

By default, `npm run verify` saves screenshots on failure. Browser checks try to capture each open page before cleanup. Look in `dist/validation/failures/` or the retained run’s `failures/` directory. A crashed browser, a closed page or a process killed by the scheduler may leave only logs. Tests that check image or PDF data still generate their inputs. Set `TUNO_SCREENSHOTS=1` for all review images. Browser-only and direct checks keep their usual screenshots. Use `reviewScreenshot` from [verification-screenshots.mjs](../scripts/verification-screenshots.mjs) for new review images and `captureFailure` before closing pages on error. Use Playwright directly for assertions that read screenshot data.

Use focused runs during repairs, then run one complete `npm run verify` against the final release candidate:

```sh
# Build once, then run only the named check in both browsers.
npm run test:browser -- --check notes-fingering-browser-check.mjs

# Reuse an existing build; run one browser and one check.
node scripts/browser-suite.mjs --engine firefox --check notes-mobile-layout-browser-check.mjs

# Repeat --check or --engine to select more than one.
node scripts/browser-suite.mjs --engine chromium --check notes-entry-browser-check.mjs --check notes-results-browser-check.mjs

# Full release verification always covers both engines and rejects filters.
npm run verify

# The same, without counting earlier passes.
npm run verify -- --fresh
```

After source changes, rebuild before using the direct `node scripts/browser-suite.mjs` command; it deliberately reuses existing artifacts and does not certify that they match current source.

`TUNO_BROWSER=firefox npm run test:browser` remains supported. Explicit `--engine` options override that environment selection. Names must match active registered filenames; unknown or unsupported selections fail rather than silently skipping coverage. Focused summaries are marked `focused: true`. The local overrides `COUNT_WRITING_URL`, `TUNO_FINGERING_FIXTURE_ONLY` and `TUNO_FINGERING_INSTRUMENTS` also mark a browser-only run as focused. Unset all three before running `npm run verify`, which rejects them before creating artifacts.

Each check has a ten-minute execution timeout (time waiting for a pool slot does not count). Ctrl-C/SIGTERM cancels pending checks and terminates active command process groups, with SIGKILL escalation after one second. Kernel locks release when their holders exit; killing just the scheduler does not prematurely release the slots held by still-running check wrappers. Do not delete pool lock files while verification is running: replacing a locked inode would create a second independent lock. A killed scheduler may leave its last incremental summary incomplete; only a final passing summary establishes success. Pool coordination uses OS locks, not PID files or stale-lock time guesses.

### Local benchmark

On the development Linux host with Node 24.22.1, the full 92-check Chromium/Firefox matrix plus preflight completed in **18.7 minutes** with three task runners, compared with **44.9 minutes** for the preceding sequential release run (about 58% less elapsed time). All checks passed without retries; the new run also included the scheduler unit tests. This is one local measurement, not a guaranteed runtime. Concurrent verification tasks share the six slots and exclusive checks, so contention increases queue time; reports record that separately from execution time.

### November 2026 verification baseline

On 2026-11-28, a single uninterrupted `npm run verify` finished in **21 min 36 s** on a Ryzen 7 9800X3D with Node 24.22.1. All 594 Node tests and 96 browser jobs passed on the first run of the matrix. The local checkout was based on `b5c1f31` with the verification fixes in the working tree. Chromium 153.0.8010.12 and Firefox 155.0 each ran all 48 checks. Type checking, unit tests and build together took 38.2 s, followed by the 6.2 s pitch benchmark and the release integrity check. Physical acceptance remained pending.

| Longest checks by combined execution time | Chromium | Firefox |
| --- | ---: | ---: |
| tuNotes fingering | 359 s | 492 s |
| tuNotes viewport | 157 s | 219 s |
| tuNotes multiplayer | 103 s | 155 s |
| Rhythm UIL | 72 s | 139 s |
| Counting plan | 68 s | 83 s |

The browser jobs consumed 54.6 minutes of summed execution time across parallel runners. Fingering accounted for 26% of that total. The longest wait for a shared pool slot after dispatch was 0.16 s. For the first performance experiment, time the instrument/profile loop inside the fingering check and measure setup, interactions and screenshot capture individually. Compare changes against the same set of instruments, viewports, assertions and engines.

### December 2026 verification benchmark

On the Ryzen 7 9800X3D with Node 24.22.1, full verification on the same application revision took **11 min 11 s** with eight release runners, down from **22 min 36 s** with three. The passing run included 654 unit tests and 122 browser jobs covering the same 53 checks in both engines. The extra jobs divide the fingering check by instrument. The elapsed time includes 18 s waiting for two diagnostic runs on the shared machine. Preflight and the isolated browser checks took 3 min 48 s of execution time.
