# Tests on GitHub

GitHub runs tUno's tests on its own machines. Nobody has to say that the tests passed. The result is on the pull request.

## What runs

[`tests.yml`](../.github/workflows/tests.yml) runs for every pull request into `dev` or `main`, drafts included, and for every commit that lands on `dev`.

| Name on the pull request | What it does |
| --- | --- |
| Types, unit tests and build | `npm run check` |
| Browser checks 1–12 | Every active check in [`browser-checks.mjs`](../scripts/browser-checks.mjs), in Chromium (1–6) and Firefox (7–12) |
| Class rehearsals / Local class server 1–3 | [`classroom/rehearse.mjs`](../classroom/rehearse.mjs): the class rehearsals against class servers inside the GitHub machine |
| **All tests** | Passes only if every part above passed. A part that failed, was cancelled or was skipped makes it fail |

**All tests** is the only name to require in the GitHub settings. The others may change.

A result takes 10 to 11 minutes. Types and unit tests answer in about 1.5 minutes, class rehearsals in 5 to 10, and browser parts in 5 to 11. The longest single jobs set the pace: the Firefox fingering check, 7 to 8 minutes, and one class rehearsal that plays a real five-minute round. One run uses 16 machines and GitHub allows 20 at once, so a second pull request may wait. This is free for a public repository.

A new push to a pull request cancels its older run. Commits on `dev` are never cancelled this way. `main` only moves forward to a commit that is already on `dev`, so that commit needs its own result.

### Not included

- Real devices, microphones, speakers and projectors, and Safari.
- `classroom/capacity-test.mjs` and `classroom/scale-check.mjs`. They measure load and cost.
- The extra release work in [`npm run verify`](releasing.md): the exhaustive generation sweep, the pitch benchmark and the release integrity check. Run it before a release as before.

## Before the class server deploys

[`classroom-deploy.yml`](../.github/workflows/classroom-deploy.yml) runs when `dev` or `main` moves.

1. The class rehearsals run on the GitHub machine. This part has no Cloudflare access. If one fails, the deploy never starts and the class server stays as it was.
   This adds 5 to 10 minutes. If a newer commit lands meanwhile, the older run stops with a red mark and the newer one deploys.
2. The workflow waits for Pages to serve the commit, deploys the class server and runs the live smoke tests, as before.

Cloudflare Pages does not wait for this. After a failed rehearsal the site can be newer than the class server. [Classes keep working across one release](releasing.md#classes-with-mixed-releases), but fix it soon.

## Reading a failure

1. On the pull request, open **Details** beside **All tests**. It lists each part and its result.
2. Open the part that failed. The end of its log names each check that did not pass and shows its last lines. Browser checks also list them on the run's **Summary** page.
3. The run's **Summary** page has an **Artifacts** section with complete logs and browser screenshots. If several checks fail in one part, a later screenshot can replace an earlier one. They are deleted after seven days. Anyone signed in to GitHub can download them, so tests must only use made-up names.

Repeat the part on your own computer. The log prints the names.

```sh
npm run check
npm run test:browser -- --engine firefox --check notes-entry-browser-check.mjs
node scripts/browser-shard.mjs --part 3 --parts 12
npm run build:official && node classroom/rehearse.mjs roster
```

## Running it again

Open the run and choose **Re-run jobs** → **Re-run failed jobs**. It uses the same commit. Nothing is retried automatically. A check that passes the second time is still fragile, so write down its name and the run.

To rerun a class server deploy, do the same in **Deploy and verify classroom**, and only for the newest commit on the branch. The workflow refuses an older one.

If **All tests** never appears, the commit message may contain `[skip ci]`, or the pull request may conflict with its base. A first pull request from someone new waits for a maintainer to choose **Approve and run**. Read its changes first.

## Changing it

- **A new browser check** joins by being registered in `browser-checks.mjs`. Nothing else is needed. [`browser-shard-times.json`](../scripts/browser-shard-times.json) only helps to share the work evenly.
- **More or fewer browser parts:** change the `part` list in `tests.yml`. Keep an even number.
- **A new class rehearsal** goes in the list in `classroom/rehearse.mjs`. A unit test fails if one is forgotten.
- **Actions** are pinned to the full commit of a release, with the version beside it. Only GitHub's own actions are used.
- Never use `pull_request_target`, add a secret to `tests.yml` or `class-rehearsals.yml`, or put a title or branch name into a shell command. A pull request can come from anyone.

## GitHub settings

**Proposed. Only Justin switches these on.** Do it after this workflow is on `dev` and **All tests** has passed there once. Until then the setting would block every merge and every release.

Open **Settings → Rules → Rulesets → New ruleset → New branch ruleset** and make two.

| Setting | Ruleset `dev` | Ruleset `main` |
| --- | --- | --- |
| Enforcement status | Active | Active |
| Bypass list | Empty | Empty |
| Target branches → Include by pattern | `dev` | `main` |
| Restrict deletions | On | On |
| Block force pushes | On | On |
| Require status checks to pass | On, add **All tests**, source **GitHub Actions** | The same |
| Require branches to be up to date before merging | Off | Off |
| Do not require status checks on creation | Off | Off |
| Require a pull request before merging | Off | **Off** |
| Require linear history | Off | **Off** |
| Everything else | Off | Off |

What changes:

- **Merging into `dev`:** the merge button stays closed until **All tests** passes on the pull request's newest commit. A merge made on your own computer and pushed to `dev` is refused, because GitHub has not tested that new commit. Use the merge button.
- **Publishing:** `git push origin dev:main` still works as a direct fast-forward. GitHub accepts it once **All tests** has passed on that exact commit of `dev`. Right after a merge, wait for the run on `dev`. Requiring a pull request or linear history on `main` would break this way of publishing.
- **The merge button on a release pull request** would still work, and it would make a merge commit. The rule in [AGENTS.md](../AGENTS.md) against it stays a rule for people and agents.
- **Everyone is included.** Agents use the owner's GitHub login, so an exception for the owner would also be an exception for them.
- **Emergency:** open the ruleset, set **Enforcement status** to **Disabled**, push the fix, and set it back to **Active**. The class rehearsals still run before the class server deploys.
- **Open pull requests** need one new push, or to be closed and reopened, before **All tests** appears.

Separately, under **Settings → Environments**, set **Deployment branches and tags** to **Selected branches and tags**: only `dev` for `beta`, and only `main` for `production`. Both are open to every branch today. The [class server guide](../classroom/README.md#cloudflare-setup-for-the-maintainer) already asks for this.
