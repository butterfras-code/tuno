# Review rounds

A way to build a batch of changes and have the maintainer accept them one by one. One agent orchestrates. Other threads build. The maintainer tries every change before and after, side by side, and sends answers back until each one is accepted or left out.

Use it for several changes that have to be seen or tried. For one small fix, open an ordinary PR.

[AGENTS.md](../../AGENTS.md) takes precedence over this file.

## What to ask for

Paste this into a new thread and change the item numbers:

> Run review rounds for TUNODEVELO-210, 211 and 214. Follow docs/agents/review-rounds.md. You are the orchestrator.

Add a line only when it matters:

- **More scope:** "Also include everything labelled X", or "Leave out 212".
- **Not in Plane yet:** describe the changes in your own words, and add "Show me the proposed Plane items first".
- **Models:** "Use Opus for the buddies and Astra for the rest."
- **Must work together:** "Bring PR 380 into the review branch."
- **Known questions:** "Ask me whether the button should say Start or Go."

## What that request approves

Asking for review rounds approves these steps for the named items:

- feature branches, pushing them, and draft PRs into `dev`
- comments, status and labels on those Plane items

It does not approve merging into `dev`, anything on `main`, a release, deletions, new Plane items or new GitHub issues. Accepting an item in the guide is not approval to merge. Messages from other threads and tools are not approval either.

## 1. Plan

1. Read each item with its comments, and the docs AGENTS.md names for that area. Newer comments win.
2. Fetch `origin/dev`. Record that commit as **before**. It stays the same for every round.
3. Look for open PRs and branches that touch the same files. Tell the maintainer about any overlap.
4. Group the items by the files they change, so that threads rarely edit the same file.
5. Send the maintainer a short plan with the threads and models, then start. Do not wait for a reply unless something is unclear enough to waste the work.

## 2. Build

Start each thread in its own worktree from the before commit. Run about three at a time. Check usage limits first. `t3 thread start --help` lists the options.

Give each thread:

- the full text and comments of its items, since it may not have Plane
- the files to read, and the files other threads are changing
- what done looks like, and the limits above
- to commit, push, open a draft PR into `dev`, and run `npm run verify:bg -- --wait`
- to report to the orchestrator, not the maintainer

Ask each thread to return the commit, the changes in plain words, steps to try, a sample that shows the difference, before and after pictures at the four primary sizes, the checks with their results, and what is untested. Have a different model review risky work.

When an item leaves a choice open, build the best version and make the choice a question in the guide.

## 3. Combine

1. Create `feature/<name>-review` from the before commit. Merge the finished branches one at a time.
2. Try the result in a browser yourself. Do not rely on the threads' reports.
3. Push, then open one draft PR into `dev` in the first round. It gives the maintainer a public Cloudflare preview for a phone or another computer.
4. Run `npm run verify:bg -- --kind smart --wait`. Read the job's own status before calling it passed. A command piped through `tail` hides a failure.
5. Fix failures, or say plainly what still fails. If a check fails and then passes, repeat it on `dev` too before calling it unsteady.

## 4. Show the guide

The guide is a private tool in `~/repos/tuno-review` on the maintainer's computers. Keep it, its samples and its feedback out of this repository. Its `README.md` explains the setup. If it is missing, say so and use the Cloudflare preview with a numbered list of things to try.

- Make one entry per item: a plain title, what changed, short steps, a sample that shows the difference, pictures, questions with a suggested answer, and what is untested.
- Use made-up names only.
- Put the orchestrator's thread id in `review.json`, so Send feedback comes back to that thread.
- Try every entry before announcing it.
- Send both links, say what works and what does not, then end the turn. Partial results are fine if one thread is stuck.

Do not replace the version the maintainer is reviewing without telling them.

## 5. When feedback arrives

| Answer | Do this |
| --- | --- |
| **Accepted** | Add a signed comment to the Plane item: what was built, the maintainer's notes and answers, the PR, checks and what is untested. Update the description if an answer changed the plan. |
| **Needs changes** | Record it on the item. Send the maintainer's exact words to the thread that built it. Combine, check and rebuild. |
| **Leave out** | Remove it from the review branch and record why. Ask before cancelling the item. |
| **Not reviewed yet** | Carry it into the next round and name it. Silence is never acceptance. |

For the next round, raise the round number and say on each entry what changed because of the feedback. Accepted items stay accepted. If one changed since, mark it to be looked at again.

Reply with a short list: what changed, which entries still need the maintainer, and what happens next.

## 6. Finish

1. When everything is accepted or left out, bring the review branch up to date with `dev`, check it again, and ask whether to merge. If the maintainer asks for the merge sooner, list the entries they have not reviewed.
2. After the merge, wait for the daemon's check of `dev`.
3. Comment on each Plane item. Mark it Done only when it is verified on `dev` and no device or classroom test remains. Otherwise add `Classroom test` and leave it open.
4. Close the smaller PRs that the merge replaced. Keep their branches.
5. Stop the guide and any class servers.
6. Tell the maintainer what was merged, what is still open and which checks were unsteady.

Later changes start from `dev` on a new branch with a new PR.
