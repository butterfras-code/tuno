# Verification Daemon (`tuno-verifyd`)

`tuno-verifyd` is an always-on background verification daemon and multi-port live preview hub for tUno. It runs builds, checks, and classroom rehearsals in an isolated detached git worktree under `~/.cache/tuno-verifyd/worktree/`, keeps root-relative branch previews live on dedicated ports (`7801–7820`), serves a real-time SSE dashboard at `/`, and shares `Evidence` cache records with laptops over Tailscale.

## Quick start (local)

```sh
# Start daemon on safe loopback default (127.0.0.1:7777)
npm run verifyd

# Enqueue a preview build from any worktree (<100ms return)
npm run verify:bg -- --kind preview

# Queue a quick check of the current commit and wait for the answer (exit code 1 if it fails)
npm run verify:bg -- --wait

# Once, before merging: everything the branch affects
npm run verify:bg -- --kind smart --wait

# Check daemon status, last green dev, and active previews
npm run verify:status
```

Open `http://127.0.0.1:7777/` for the live dashboard.

Since January 1, 2027 the hub is a computer of its own, `wjbdt3-t3os`, on the home network ([Another computer as the hub](#another-computer-as-the-hub)). The desktop and the laptop stand by for it with `--standby 15`. The sections about the desktop hub below describe the setup before that, which still works and is the fallback.

## Desktop setup (`wjbdt2-cachey` / `100.125.52.13`, `systemd --user` + Tailscale)

1. Copy the unit template and adjust `WorkingDirectory` / `ExecStart` if your repo checkout is not at `~/repos/tuno`. If you manage Node 24 with `fnm`, uncomment the `Environment=PATH=%h/.local/share/fnm/node-versions/v24.22.1/installation/bin:/usr/local/bin:/usr/bin:/bin` line because `systemd --user` does not load shell init files:

   ```sh
   mkdir -p ~/.config/systemd/user
   cp scripts/verifyd/tuno-verifyd.service ~/.config/systemd/user/tuno-verifyd.service
   systemctl --user daemon-reload
   systemctl --user enable --now tuno-verifyd.service
   ```

2. Keep the user service alive after logout (optional, recommended for an always-on desktop):

   ```sh
   loginctl enable-linger "$USER"
   ```

3. Inspect logs and status:

   ```sh
   systemctl --user status tuno-verifyd.service
   journalctl --user -u tuno-verifyd.service -f
   ```

Optional environment overrides can go in `~/.config/tuno-verifyd.env` (uncomment `EnvironmentFile` in the unit file):

- `TUNO_VERIFYD_TOKEN=<secret>` — requires `Authorization: Bearer <secret>` on `POST /api/jobs`, `POST /api/jobs/:id/cancel`, and `PUT /api/evidence/record/:check/:file`.
- `TUNO_VERIFYD_GH_STATUS=1` — posts optional commit statuses via `gh api` (`context=tuno-verifyd`).
- `TUNO_VERIFYD_HOST` / `TUNO_VERIFYD_PORT` — explicit bind override (never defaults to `0.0.0.0`).
- `TUNO_VERIFYD_HOME` — overrides `~/.cache/tuno-verifyd`.
- `TUNO_EVIDENCE` — overrides `~/.cache/tuno-verification-evidence`.
- `TUNO_VERIFYD_PAGES=/name=/absolute/file.mjs` — serves extra pages beside the dashboard, separated by commas, so a personal tool needs no process of its own. The file's default export gets `{ prefix, repoPath }` and returns `{ handle(req, res, pathname), title?, close? }`. With at least one page, a strip at the top of the dashboard goes between them. A page gets the same strip by loading `/switcher.js` in its body. Its code runs inside the hub, so name only files you trust. A page that cannot load answers 503 and leaves the hub running.

### Another computer as the hub

Any Linux computer that is always on can be the hub, with the same unit file. Without Tailscale, replace `--tailscale` in `ExecStart` with `--host <its LAN address>`; the previews use the same address. Three things to know:

- **Set `TUNO_VERIFYD_TOKEN`** on the hub, its workers and the computers that queue jobs. A queued job runs the scripts of the commit it names, so without a token every device that reaches the port can run code on the hub.
- **Push before you queue.** The hub finds a commit on GitHub or in its own repository. It cannot see a commit that exists only on the computer you work on.
- **If the hub is down**, nothing takes over by itself. Start `tuno-verifyd.service` on the earlier hub and point `TUNO_VERIFYD_URL` at it, or use `npm run check:smart`. Keep that service stopped otherwise: two hubs would both test `dev`.

## Laptop setup over Tailscale (`wjbzb-cachy` / `100.89.149.71`)

Point the CLI client at the desktop hub's Tailscale IPv4 directly (`http://100.125.52.13:7777` is required when MagicDNS is inactive on `wjbzb-cachy`):

```sh
export TUNO_VERIFYD_URL="http://100.125.52.13:7777"
# Optional if the desktop daemon sets TUNO_VERIFYD_TOKEN:
# export TUNO_VERIFYD_TOKEN="<secret>"

npm run verify:bg
npm run verify:status
npm run verify:sync-cache
```

For maximum `Evidence` cache hit rate between laptop and desktop, keep `TZ` and `LANG` aligned (along with Node 24.22.1 and `package-lock.json`). `verify:sync-cache` supports `--direction both|pull|push` and `--dry-run`.

## Opportunistic multi-machine workers

The desktop hub (`wjbdt2-cachey`, `100.125.52.13`) always runs everything on its own when alone. When the ZBook laptop (`wjbzb-cachy`, `100.89.149.71`) or another secondary Linux machine is awake on Tailscale, it can join as a pull-based `--ac-only` remote worker:

```sh
# Foreground on wjbzb-cachy (pauses automatically on battery):
npm run verifyd:worker -- --hub http://100.125.52.13:7777 --ac-only --name wjbzb-cachy
```

Or enable the `systemd --user` template on the laptop (uncomment the `fnm` Node 24 `Environment=PATH=...` line in the unit file if using `fnm`, and use the IP `100.125.52.13:7777` directly when MagicDNS is off):

```sh
mkdir -p ~/.config/systemd/user
cp scripts/verifyd/tuno-verifyd-worker.service ~/.config/systemd/user/tuno-verifyd-worker.service
systemctl --user daemon-reload
systemctl --user enable --now tuno-verifyd-worker.service
```

How opportunistic execution works:

- **Pinned vs remote-eligible jobs**: `preview` stays pinned to the hub so preview ports (`7801–7820`) always serve from the desktop's Tailscale IP. Independent `smart`, `browser`, and `classroom` jobs can be claimed by either machine in parallel.
- **Opportunistic `full` / `dev-train` splitting**: when at least one online, unpaused remote worker is connected, `full` and `dev-train` split into two linked legs sharing a `groupId`: `verify-only` (desktop local + preview publish) and `classroom-only` (claimed by the laptop in parallel, or run locally if the laptop goes offline/pauses). `lastGreenDev` stamps only after **both** legs pass.
- **Battery awareness (`--ac-only`)**: reads Linux `/sys/class/power_supply/*` (`type`, `online`, `status`). When on battery, the worker heartbeats `paused (battery)` and skips claiming; when plugged back in, it resumes automatically.
- **Shared `Evidence` store**: each remote job pulls cached records from the hub before running (into `~/.cache/tuno-verification-evidence`) and pushes new passes back to the hub on completion.
- **Lease timeout & automatic failover**: remote workers renew their lease (`--lease-ms`, default `30000`) via heartbeats and progress updates. If a worker stops responding past `leaseMs`, the hub marks it `offline`, re-queues its in-flight job pinned to the desktop local worker (up to `maxAttempts = 2`), and executes it automatically.

- **Standby (`--standby <minutes>`)**: for a computer that should stay out of the way. It takes a job only when the hub is busy and the job has waited that long; 15 is a good start. Until then the hub works as if it were alone: it splits no `full` run for it and holds no job back. The hub must know this option, so update the hub first. An older one treats the computer as an ordinary worker.

Worker options: `--hub <url>`, `--ac-only`, `--standby <minutes>`, `--name <label>`, `--poll-ms <ms>` (default `2000`), `--home <path>` (default `~/.cache/tuno-verifyd-worker`), `--token <secret>` (or `TUNO_VERIFYD_TOKEN`).

- **Which commit**: a job without a commit gets the newest pushed one of its branch when it is queued, so that every computer tests the same. A job that names a commit tests exactly that or fails, and a result about another commit does not count.
- **Commits that are not on GitHub**: the hub hands them to the other computer itself, as a git pack of what `origin/dev` does not have (`handover.mjs`). A `full` job for such a commit is not split. If a remote worker cannot get a commit, the hub takes the job back instead of failing it.

## Speed, turns and failure logs

- **Runners**: every job uses as many runners as a release (`--whole-machine` on `browser-suite.mjs` and `smart-check.mjs`). For a commit from before that option, `more-runners.mjs` raises its limits in memory. Without that option, checks run by hand stay at three at a time so that worktrees can share a computer.
- **Reuse**: a saved pass counts until a file that check used changes. Opening a page saves the whole suite for offline use, which would tie every check to every app. Only the checks in `offlineCopyChecks` (`scripts/test-browsers.mjs`) get an offline copy; in the others, saving never finishes, as on a first visit. Add a check there when it tests offline use or updates. A unit test catches the usual signs of one that is missing.
- **After a failure**: a pass from before the latest failure on the same code no longer counts, so a second try really runs.
- **Closest checks first**: a `smart` job starts with up to eight checks: those that test the changed parts, then the most specific of the rest, before the timing checks that must run alone (`firstChecks` in `smart-check.mjs`).
- **Turns**: a job's turn is when it was queued plus how long it should take (`turns.mjs`). Small jobs pass big ones, but only when queued that soon after, so nothing waits forever.
- **A free computer**: while a second computer is online, big jobs run one at a time, so quick checks do not wait for them. A big job is held for ten minutes at most, so that a slow computer does not hold up the rest.
- **Passing lane**: when the hub is busy with a longer job, one `quick` at a time runs beside it, in `~/.cache/tuno-verifyd/worktree-passing/`. A free second computer gets five seconds to take it first. It waits for a check that must run alone to end, and then goes through in one turn; the longer job's next such check waits for it. It runs three browser checks at a time, and its typecheck, unit tests and build at low priority. After 40 minutes it is stopped and says that it ran out of time. No check runs beside the class test with old and new pages, which takes about five minutes.
- **Restarts**: the queue survives a restart of the hub. A job it was running starts again and reuses the checks that passed; a job on another computer carries on. A job that was running during three unexpected stops is given up as failed.
- **`dev`**: `--watch-dev` looks for new commits even while other jobs run, and queues one `dev-train` in turn. Merges that land meanwhile are covered by the next one.
- **Failure logs**: the full log of each failed check is kept in `~/.cache/tuno-verifyd/artifacts/<job>/logs/` on the computer that ran it, and served by the hub for its own jobs. The last 60 lines of each failed browser check also appear in the job's log as soon as the check fails.

## Everyday use

Three levels, so that working stays fast and nothing reaches tuno.cc unchecked:

| When | Kind | What it covers |
| --- | --- | --- |
| Every commit | `quick` (the default) | Typecheck, related unit tests, build, preview and up to eight Chromium checks that test the [parts](releasing.md#parts-of-tuno) the branch changed since it last passed. No class rehearsals and none of the checks that must run alone. |
| Once, before merging into `dev` | `smart` | Everything the whole branch can affect, with class rehearsals. In Chromium; a change to `src/board` or any stylesheet also runs its closest checks in Firefox. |
| After merges into `dev`, and before a release | `dev-train` / `full` | Everything, in both engines. `dev-train` is automatic. |

A quick pass can miss a break in a distant part of the app. It is not enough for a merge. Its last line names what it did not test: a changed piece without a check of its own, files that belong to no part, and checks that must run alone or had no room. Only a change that no part covers gets a small general sample.

Commit first, because the daemon tests commits. Then queue with `--wait` as a background command and keep working. It returns at the first failed check with the end of that check's log, while the job goes on. Start fixing it: a newer commit replaces the job. If the failure is not yours, `npm run verify:status -- <job>` waits for the rest. Queueing a newer commit of the same branch replaces the older job. Bring your branch up to date with `dev` now and then: a job runs the check scripts of the commit it tests, so an older branch misses later speedups. The client reads `TUNO_VERIFYD_URL` and `TUNO_VERIFYD_TOKEN` from the environment, then from `~/.config/tuno-verifyd.env`. It sends the token in that file only to the address in that file.

## The dashboard

The panel at the top says whether `dev` needs a fix; only full runs of `dev` count for it. Below it is what each computer is doing, then every branch with its runs in order, newest on the right: a circle passed, a diamond failed, a small dot was stopped or replaced, and the large ones are `smart` and full checks. Press one for its failures, logs and actions. A branch whose newest result failed also has **See what failed**. Once `dev` contains that branch, also after a squash merge, the row says so and no longer counts under **Needs a fix**. Each branch also says whether `smart` has passed on its newest version that the daemon has seen, which a merge into `dev` needs.

Search takes a branch, commit or check name. Filters, sorting and **Every run** are remembered in that browser. Branches without a run in the last day are folded away until a filter finds them.

## Promote to main

When `dev` is good and everything below is true, the panel at the top shows **Promote to main**. Otherwise it says what is missing. The dialog lists what changed since the last release, links to beta, and asks for a tick that you looked at it and for the release PIN. Confirming moves `main` to exactly that commit, which publishes it. The panel then says when tuno.cc shows it.

It needs, checked again at the moment of confirming (`standing` in `release.mjs`):

- `dev` on GitHub is still the commit that passed, and every part of that pass tested exactly that commit.
- `main` can move straight to it. The push never uses force, so GitHub refuses anything else as well.
- The [class test with old and new pages](releasing.md#classes-with-mixed-releases) passed for this commit against the release that tuno.cc shows. The daemon queues it by itself (`releases`, about three minutes) once `dev` is good. If it fails, the last good `dev` stays good and only the release waits. A release that the rehearsal does not know yet fails it at once.
- beta.tuno.cc shows this commit. The dashboard cannot tell whether the class servers have finished deploying; their workflow on GitHub does.

**The PIN.** Set it yourself, in a terminal on the hub's computer. It applies at once:

```sh
npm run verifyd:pin
```

Only a hash is kept, in `~/.config/tuno-verifyd-release-pin`. After five wrong tries the button rests for 15 minutes. The PIN keeps other devices, other programs and agents from publishing through the daemon by accident. It cannot stop a program that already runs as you on that computer, which could replace the file or push to GitHub itself. Agents must leave the button and the PIN alone.

It moves `main` on GitHub only. Your local `main` stays where it was until you pull.

## When a check fails

- **On a branch**: the agent that queued the job fixes it. `--wait` gives it the end of the failed check's log.
- **On `dev`**: the failed checks run once more by themselves, reusing the passes. A check that passes the second time is listed as unsteady and does not fail the job. One that needed a second try more than once in two weeks is named on the dashboard and in `verify:status`, because that can be a real fault that shows now and then. More than 20 failures are reported straight away.
- **What still fails** has two buttons in the dashboard. **Start fix thread** starts a T3 thread on a new `fix/dev-…` branch from `dev`, with the failures, the merges since `dev` last passed and the commands that repeat them. It may open a draft pull request and must not merge. **Copy prompt** copies the same text, for a thread that already knows the work.
- **In the nightly check**: the same two buttons. Its commit is `dev` with changed check scripts, on no branch, so the thread starts from `dev` on a `fix/nightly-…` branch and the prompt says how to see the difference. Only a nightly pass ends that thread's claim, because daytime runs leave out what the nightly check adds.
- **One thread per problem**: a started thread's link replaces its button, also on later `dev` runs with the same failures, until `dev` passes.

Starting a thread needs T3 running on the hub's computer, with this repository as a project. `TUNO_VERIFYD_T3` and `TUNO_VERIFYD_T3_PROJECT` override where to find them. The thread uses the model in `TUNO_VERIFYD_T3_MODEL` (`provider/model`), or T3's default for the project, or else the one that most of the project's latest 20 threads used. Without a daemon token, any device that can open the dashboard can start one.

## Multi-port live previews

tUno pages use root-relative paths (`/fonts/text-*.css`, `/notes/app.js`, `/rhythm/app.js`, `/tune/app.js`, `/suite-sw.js`), so path-prefixing would break assets. Each active branch preview therefore receives its own port in `7801–7820` bound to the same host/Tailscale IP and serves `dist/hosted` directly at `/` with `_redirects` and `_headers` support and LRU eviction (preferring non-`dev` branches before `dev`).

**The preview lane.** The hub builds the preview of each commit as soon as it is queued, beside whatever else runs and whichever computer gets the checks (`preview-lane.mjs`, in `~/.cache/tuno-verifyd/worktree-preview/`). It builds one at a time, and only the newest commit of a branch. A build takes seconds; after a change of the lockfile it installs first. It runs at the lowest priority on four processors, so that checks that measure time keep the rest. The checks still make their own build, and publish it only when the lane's is missing. `--kind preview` jobs use the same lane.

**What a preview shows.** Until a new commit is built, the one before stays up. The dashboard names the commit that each link shows, what its checks say, and whether a newer one is being built or did not build. A page whose checks failed stays up, so that you can look at it. A check of an older commit never puts that one back.

**Cloudflare's link** stands beside the local one for pushed branches. The hub asks GitHub for it with `gh`, for up to 15 minutes after a commit is queued (`cloudflare.mjs`).

| Use | For |
| --- | --- |
| Preview | A quick look, also at commits that are not on GitHub |
| Cloudflare | The microphone and offline use, which browsers allow on `https` only |
| Neither | Class Mode, which needs a [matching class server](../classroom/README.md#run-locally) |

## Job kinds

| Kind | Behavior |
| --- | --- |
| `preview` | `npm run build:official` + publish live preview |
| `quick` | `scripts/verifyd/quick.mjs` from the daemon's own checkout, so it works for any commit; publishes the preview once built |
| `smart` | `scripts/smart-check.mjs` when present (fallback: `typecheck` + `build:official` + `release:check`) + publish preview |
| `browser` | `npm run build:official` + publish preview + `scripts/browser-suite.mjs` |
| `classroom` | `npm run build:official` + publish preview + `classroom/rehearse.mjs` |
| `full` | `scripts/verify.mjs` + publish preview + `classroom/rehearse.mjs` |
| `dev-train` | Same as `full`; stamps `lastGreenDev` when passing |
| `releases` | `class-releases.mjs`: `npm run build:official` + `classroom/mixed-version-rehearsal.mjs` for every release it knows, in both browsers. Runs on the hub. Builds of earlier releases are kept in `~/.cache/tuno-verifyd/class-releases/` |

## HTTP & SSE API

| Method | Path | Purpose |
| --- | --- | --- |
| `GET` | `/` | Live zero-dependency web dashboard |
| `GET` | `/api/health` | Liveness probe |
| `GET` | `/api/state` | `daemon`, `lastGreenDev`, `activeJob`, `queuedJobs`, `recentJobs`, `previews`, `cloudflare` |
| `GET` | `/api/previews/<slug>/log` | Log of that branch's newest build in the preview lane |
| `GET` | `/api/events` | Server-Sent Events stream (`snapshot`, `job:*`, `preview:*`, `cloudflare:updated`, `green-dev:updated`, `release:updated`) |
| `POST` | `/api/jobs` | Enqueue `{ ref?, sha?, branch?, repoPath?, kind, fresh?, pr? }` (auth if token set) |
| `GET` | `/api/jobs` | List jobs (`?status=&branch=&limit=`) |
| `GET` | `/api/jobs/:id` | Single job details |
| `POST` | `/api/jobs/:id/cancel` | Cancel queued or running job (auth if token set) |
| `GET` | `/api/jobs/:id/fix-prompt` | A failed run as a prompt for an agent |
| `POST` | `/api/jobs/:id/fix-thread` | Start a T3 thread on a failed `dev` or nightly run; same-origin JSON requests only (auth if token set) |
| `POST` | `/api/release/promote` | Move `main` to `{ sha, pin, seen }` when [everything it needs](#promote-to-main) is true; from the dashboard only (auth if token set) |
| `GET` | `/api/jobs/:id/commit` | A commit that is not on GitHub, as a git pack, while another computer checks it (auth if token set) |
| `GET` | `/api/jobs/:id/log` | Log tail (`?tail=<bytes>`) |
| `GET` | `/api/jobs/:id/artifacts/*` | Serve validation JSON & failure screenshots (traversal-guarded) |
| `GET` | `/api/workers` | List desktop local + remote workers and `leaseMs` |
| `POST` | `/api/workers/heartbeat` | Register/update worker state & renew active lease (auth if token set) |
| `POST` | `/api/workers/claim` | Atomically claim next remote-eligible queued job (auth if token set) |
| `POST` | `/api/workers/jobs/:id/progress` | Report progress + log chunk & renew lease (auth if token set) |
| `POST` | `/api/workers/jobs/:id/complete` | Finalize remote job & evaluate `lastGreenDev` (auth if token set) |
| `GET` | `/api/evidence/index` | List cached `Evidence` records (`?setup=&result=`) |
| `GET` | `/api/evidence/record/:check/:file` | Download `.json` or `.log` record |
| `PUT` | `/api/evidence/record/:check/:file` | Upload `.json` or `.log` record (auth if token set, 5 MiB limit) |

## Security defaults

- Binds `127.0.0.1:7777` by default; `--tailscale` binds only the `100.64.0.0/10` Tailscale interface. Never binds `0.0.0.0` unless explicitly requested.
- Requests from other websites are refused, token or not, and the daemon answers only to an IP address, a plain computer name or a `.ts.net` name (`guard.mjs`). The command line and other computers send no `Origin` and are not affected.
- A job's branch, ref and commit must be plain names, never git options or refspecs. Its `repoPath` must be a worktree of the hub's repository; a path that does not exist on the hub is ignored.
- Without a token, any device or program that can reach the port can still queue a job, which runs the scripts of the commit it names.
- Mutating endpoints require `Authorization: Bearer <token>` (constant-time check) whenever `TUNO_VERIFYD_TOKEN` is configured.
- Extra pages are behind the same check for other websites. They get no token check, so a page that changes anything must do its own.
- Preview, artifact, and evidence routes block raw/encoded traversal (`..`, `%2e%2e`, `%2f`, `%5c`, `\0`) and enforce `realpath` containment.
