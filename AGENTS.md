# Working on tUno

## Production and branching

Cloudflare Pages hosts tUno at https://tuno.cc. The production branch is `main`: pushes and PR merges into `main` automatically trigger a production build and deployment. Treat changes to `main` as publication, including documentation-only changes.

Before starting edits on `main` or `dev`, ask whether to create a feature branch or work locally on the current branch, unless the user has already specified their preference for the task. On any other branch, continue in the same branch and working folder by default. Do not create or switch branches or worktrees, update `dev`, push, or integrate work automatically. Preserve unrelated user changes. `dev` is available for integration and staging when requested, and `main` is for production releases. Permission to work locally on `main` allows uncommitted edits only; committing or publishing still follows the production rules below.

When the user requests a feature pull request, target `dev`. Merge feature work into `dev` only when the user requests integration; integrating a feature does not authorize a production release. Multiple changes may accumulate on `dev` before a release.

Before moving work from a feature branch onto `dev` or another branch, give the user a brief update naming the source and target branches, the intended operation, and whether it affects local branches or a remote. Afterward, report the resulting commit and whether anything was pushed.

Production promotion is a separate step performed only on the user's explicit instruction to publish that release. Completing feature work, merging into `dev`, passing validation, or approving a feature PR does not authorize advancing `main`. A request to promote, including “promote if ready,” authorizes publication once the candidate passes release verification and its Cloudflare preview has been reviewed. Proceed with the fast-forward and production push without asking for a second confirmation. Justin can also publish with [**Promote to main**](docs/verification-daemon.md#promote-to-main) in the daemon's dashboard: confirming it with the release PIN is the explicit instruction, for the one commit it names. Agents never press that button, send its request, or set, read, guess or ask for the PIN. The only PR permitted to target `main` is a release PR from `dev`, when needed for release review.

`main` must only advance by a fast-forward from the validated `dev` commit (`git merge --ff-only dev` or an equivalent fast-forward ref update). Do not commit directly to `main`, merge feature branches into it, or use merge-commit, squash, or rebase PR merges to promote a release. If `main` cannot fast-forward to `dev`, reconcile the branches on `dev` and validate again; do not force-push or discard history. A release PR is for review and does not override the fast-forward requirement.

Do not fast-forward local `main` or push to remote `main` until the user explicitly instructs you to publish that release. Changes to `main`, including documentation-only changes, publish production. If linked documentation describes a conflicting branching or promotion flow, these rules take precedence.

See [hosting setup](docs/hosting.md) for deployment settings and preview behavior.

## Shared backlog and agent handoffs

Use the maintainer’s private deck as the shared backlog across threads and environments. Its tUno tasks have numbers like `TUNODEVELO-12`. Plane is a read-only archive: do not change anything there. GitHub holds pull requests, implementation details and the [existing issues](https://github.com/butterfras-code/tuno/issues). Do not file new GitHub issues unless the maintainer asks. When work affects an existing GitHub issue, keep its status current too. See [the issue tracker guide](docs/agents/issue-tracker.md) for the workflow.

- **Before substantial work**, read the assigned task and search related items (including completed ones), GitHub issues (including closed ones) and open or merged PRs. Check current `dev` and local changes for existing fixes or work in progress. Flag overlap and stay within the requested scope.
- **When you find follow-ups**, group them by area in short numbered batches. Give each a one-line student or teacher outcome and a suggested priority. Recommend what to file or defer. Identify ideas and unverified reports separately from confirmed bugs.
- **Before filing**, get the maintainer’s approval for the proposed items. A direct request to file a specific item counts. Respect exclusions and deferrals. Recheck for duplicates, reuse matching items and return verified links. Approval to file only authorizes backlog work. Follow the branching and release rules above for implementation and publication.
- **In each item**, preserve the instructional reason, scope, acceptance criteria and validation plan. Include reproduction steps for bugs or a test question for experiments. Set the relevant category, labels and priority. Omit student identifiers and private classroom data, including in screenshots.
- **At handoff**, reference the task by number, and related GitHub issues by number, in the PR. Report progress, blockers, checks run and outstanding musician, classroom or device testing. When authorized to update the deck, keep the task’s column current and use `Classroom test` for pending classroom trials. Keep items open while acceptance criteria remain unmet.
- **Without access to the deck**, continue independent work and give the maintainer a concise draft or status update. Do not file on GitHub instead. Say which checks or writes remain pending. Keep durable design and architecture decisions in the relevant repo docs.

## Validation

Use the Node.js 24 version pinned in `.nvmrc` (minimum 24.22.1) and install dependencies with `npm ci`. Run checks appropriate to the change; documentation-only edits need link/content review and `git diff --check`, not an application rebuild. For fast local iteration on a diff, use `npm run check:smart` (supports `--base <ref>`, `--dry-run`, `--fresh`, and `--all-engines`; defaults to Chromium and reuses `Evidence` caches). For full application checks, use `npm run check` and the relevant browser checks. Follow [release instructions](docs/releasing.md) for full candidate verification with `npm run verify`, or the verification daemon's pass on exactly that commit. Physical-device checks are optional unless the user requests them for that release. Record any untested hardware as untested and proceed without device sign-off. This release policy takes precedence over physical acceptance requirements in linked checklists.

On the maintainer's computers, let [the verification daemon](docs/verification-daemon.md) run browser checks and class rehearsals instead of running suites by hand, which competes with it for the same computer.

- **While working:** commit, push if you may, then run `npm run verify:bg -- --wait` as a background command and carry on with the next step. This quick check takes a few minutes and covers only what is closest to your latest changes. It returns as soon as a check fails, with the end of its log.
- **Once, when the branch is ready to merge into `dev`:** run `npm run verify:bg -- --kind smart --wait`, which covers everything the branch affects. Merge only after it passes. Do not run it after every commit.
- **Everything** runs by itself after merges into `dev`, and before a release.

Use `npm run verify:status` to see the queue. If the daemon does not answer, use `npm run check:smart`. Never restart it or cancel another branch's job without the maintainer's OK.

## Teaching and learning

Before changing student input, exercise generation, feedback, rewards or buddy behavior, read the [Pedagogical Design Canon](docs/pedagogy.md). Check the behavior catalog before simplifying an unusual interaction. Preserve productive struggle and cite relevant decision IDs in the PR. If a change would alter documented teaching intent, get explicit maintainer approval and update the canon with the change.

For any new pitched activity, use [B05](docs/pedagogy.md#b05-in-detail) and the [shared target rules](src/apps/tunotes/domain/playability.ts). Check the [activity audit](docs/architecture/musical-model.md#activity-audit) for how to pass the selected input and the preceding target through starts, retries, refills and handoffs.

## Suite, games and Class Mode

The home page `/` links practice tools and **Play Time**, the Arcade at `/arcade/`. Games are registered in `src/shared/classroom/activities.ts`: five run inside tuNotes and Rhythm Craft runs inside Uno234. That file also defines the supported class activities, including all six games; consult the suite UI for each activity’s live, independent and demo support. See the [README route and game map](README.md#games-and-class-mode).

Before working on Class Mode, read [the classroom guide](classroom/README.md), especially **Run locally** and its test map. `npm run dev` on port 5173 serves client files only; it does not emulate `/class-api/*`, WebSockets or Durable Objects. For a working local class, from the root use `npm ci`, `npm run build:official`, `npm ci --prefix classroom`, then `npm --prefix classroom run dev`. Open `http://localhost:8787/` and keep teacher, students and projector on that same origin. Local emulation needs no Cloudflare login or deployment. Stop the ordinary dev server before building; after client edits, stop Wrangler, rebuild, restart Wrangler to refresh its asset manifest, then refresh participant pages.

Use separate browser profiles or Playwright browser contexts for each student; tabs in one context reuse the same seat. Keep the original teacher tab for credential recovery. For classroom changes, run the relevant `classroom/*test.mjs` rehearsals against Wrangler in addition to application checks. Those rehearsals are separate from `npm run check`, `test:browser` and `verify`; see the classroom guide for commands, coverage and artifact locations.

## Artwork and product identity

Read the [branding handoff](docs/architecture/branding.md#design-handoff) alongside the design guide. Community is a minimal, usable foundation that educators can extend and skin. Share engineering, layout, accessibility, musical feedback and game mechanics. Keep new characters, illustrations, animation, dialogue, lore, celebrations and narrative demos in Official by default. Storybook and Classic are the two art directions. Do not create a third generic art track or require Community equivalents for Official creative features.

For shared interfaces, reuse existing neutral assets, text, standard controls or simple shapes to convey essential cues. Preserve extension points for educators. Use the [build and validation instructions](docs/architecture/branding.md#build-and-check) for both editions. Keep display names in the brand configuration. Register shared artwork roles only when needed by shared callers. Never change protocol, URL or persistence identifiers to match display copy. Keep editable local artwork and character choreography together. Let application code own musical behavior, accessible feedback, input, timing and reduced motion. Prefer semantic roles and events at that boundary. Preserve SVG IDs, anchors and regeneration instructions.

For new or substantially revised art, update the [asset inventory](docs/licensing/asset-inventory.md) with sources, derivation, human decisions, AI assistance, third-party references and known permissions. Mark uncertainties explicitly. Flag work intended for separate licensing before committing or publishing it. Keep private evidence out of Git. The [current GPL grant](ASSET-LICENSES.md) remains unchanged. The [proposed terms](ASSET-LICENSES.md#proposed-terms-for-justins-final-approval) and [identity guidance](TRADEMARKS.md) require final maintainer approval before activation. Local previews and builds default to community. Use `npm run dev:official` for official design previews and `npm run build:official` for official rehearsals. Keep unpublished studies and photographs outside the checkout. Technical separation establishes no new rights.

## Responsive UI

Before adding or migrating common controls, read [shared controls and visual baselines](docs/architecture/control-baselines.md). Reuse the semantic role that matches the action. Opt in one control at a time, keep layout local and capture the unchanged consumer before migration. Preserve the persistent lower Tune, Tone and UnoMet controls and simultaneous audio.

For appearance, launcher art or character motion changes, start with [Yard themes and Uno](docs/design/yard-and-uno.md). Keep the design Workshop separate from the student build.

Follow [the responsive design standard](docs/responsive-design.md) for UI changes. Validate affected screens at all four primary profiles from `scripts/viewport-profiles.mjs`, plus applicable secondary/stress profiles, and run the relevant activity checks. Review viewport screenshots; preserve existing regression sizes. Treat the Galaxy Z Fold8 sizes as provisional until physically measured.

## Rhythm activities

Before changing rhythm notation, generation, counting or performance logic, read [the canonical rhythm model](docs/rhythm/music-model.md) and [current rhythm direction](docs/rhythm/README.md). Use the shared written-event model and derived time; keep counting conventions and UI support limits separate from the music domain.

## Agent skills

### Issue tracker

Tasks live in the maintainer’s deck, with numbers like `TUNODEVELO-12`, under the approval rules in “Shared backlog and agent handoffs” above. See `docs/agents/issue-tracker.md`.

### Triage labels

Four triage labels, used alongside the deck’s labels, categories and priorities; `wontfix` is the `Cancelled` label. See `docs/agents/triage-labels.md`.

### Review rounds

When the maintainer asks for a review round, or to try changes before and after, follow `docs/agents/review-rounds.md`. It uses the guide in `studio/review` (`npm run review`), which sends feedback back to the thread.

### Domain docs

Single-context, plus the existing canonical docs. See `docs/agents/domain.md`.
