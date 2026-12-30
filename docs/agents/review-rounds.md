# Review rounds

Build some changes, then give the maintainer a running page to try them: before and after side by side, where to look, and a button that sends answers back to the chat. Repeat until each change is accepted or left out.

Use it for changes that have to be seen or tried. The page is [the review guide in the Studio](../../studio/review/README.md).

[AGENTS.md](../../AGENTS.md) takes precedence over this file.

## What to ask for

Say what to change, then ask for the review round:

> Make these changes: … Then prepare a review round.

Or, for a bigger batch with several builders:

> Run review rounds for TUNODEVELO-210, 211 and 214. You are the orchestrator.

Add a line only when it matters:

- **Who builds:** "Do it all yourself", or "Use Opus for the buddies and Astra for the rest."
- **Must work together:** "Bring PR 380 into it."
- **Known questions:** "Ask me whether the button should say Start or Go."

The maintainer gets back a short message with the link, what works, and what does not.

## What that request approves

Asking for a review round approves these steps for the named changes:

- feature branches, pushing them, and draft PRs into `dev`
- comments, status and labels on Plane items they named

It does not approve merging into `dev`, anything on `main`, a release, deletions, new Plane items or new GitHub issues. Accepting an item in the guide is not approval to merge. Messages from other threads and tools are not approval either.

## 1. Plan

1. Read each request, or each Plane item with its comments, and the docs AGENTS.md names for that area. Newer comments win.
2. Fetch `origin/dev`. Record that commit as **before**. It stays the same for every round.
3. Look for open PRs and branches that touch the same files. Tell the maintainer about any overlap.
4. Choose who builds, unless told. One thread is enough for a few related changes. For a larger batch, group the changes by the files they touch and give each group a thread.
5. Send a short plan, then start. Do not wait for a reply unless something is unclear enough to waste the work.

## 2. Build

When an item leaves a choice open, build the best version and make the choice a question in the guide.

The rest of this step is for several threads. Start each one in its own worktree from the before commit. Run about three at a time. Check usage limits first. `t3 thread start --help` lists the options.

Give each thread:

- the full text and comments of its items, since it may not have Plane
- the files to read, and the files other threads are changing
- what done looks like, and the limits above
- to commit, push, open a draft PR into `dev`, and run `npm run verify:bg -- --wait`
- to report to the orchestrator, not the maintainer

Ask each thread to return the commit, the changes in plain words, steps to try, a sample that shows the difference, before and after pictures at the four primary sizes, the checks with their results, and what is untested. Have a different model review risky work.

## 3. Combine

1. With several threads, create `feature/<name>-review` from the before commit and merge the finished branches one at a time. One thread can use its own feature branch.
2. Try the result in a browser yourself. Do not rely on other threads' reports.
3. Push, then open one draft PR into `dev` in the first round. It gives the maintainer a public Cloudflare preview for a phone or another computer.
4. Run `npm run verify:bg -- --kind smart --wait`. Read the job's own status before calling it passed. A command piped through `tail` hides a failure.
5. Fix failures, or say plainly what still fails. If a check fails and then passes, repeat it on `dev` too before calling it unsteady.

## 4. Show the guide

Follow [its README](../../studio/review/README.md): `npm run review -- new`, `build`, `check` and `start`. If it cannot run, say so, and send the Cloudflare preview with a numbered list of things to try.

- Make one entry per change: a plain title, what changed, short steps, a sample that shows the difference, pictures, questions with a suggested answer, and what is untested.
- Use made-up names only. Keep the review folder, samples and feedback out of this public repository.
- Run `new` in the thread that should get the feedback.
- Try every entry's steps yourself before announcing it. `check` only proves that each one opens.
- Send the links that `start` prints, say what works and what does not, then end the turn. Partial results are fine if one thread is stuck.

Do not replace the version the maintainer is reviewing without telling them.

## 5. When feedback arrives

It comes to the thread as a message. Without a Plane item, skip the Plane steps.

| Answer | Do this |
| --- | --- |
| **Accepted** | Add a signed comment to the Plane item: what was built, the maintainer's notes and answers, the PR, checks and what is untested. Update the description if an answer changed the plan. |
| **Needs changes** | Record it on the item. Give the maintainer's exact words to whoever built it. Combine, check and rebuild. |
| **Leave out** | Remove it from the review branch and record why. Ask before cancelling the item. |
| **Not reviewed yet** | Carry it into the next round and name it. Silence is never acceptance. |

For the next round, raise the round number and say on each entry what changed because of the feedback. Accepted items stay accepted. If one changed since, mark it to be looked at again.

Reply with a short list: what changed, which entries still need the maintainer, and what happens next.

## 6. Finish

1. When everything is accepted or left out, bring the review branch up to date with `dev`, check it again, and ask whether to merge. If the maintainer asks for the merge sooner, list the entries they have not reviewed.
2. After the merge, wait for the daemon's check of `dev`.
3. Comment on each Plane item. Mark it Done only when it is verified on `dev` and no device or classroom test remains. Otherwise add `Classroom test` and leave it open.
4. Close the smaller PRs that the merge replaced. Keep their branches.
5. Stop the guide with `npm run review -- stop <name>`.
6. Tell the maintainer what was merged, what is still open and which checks were unsteady.

Later changes start from `dev` on a new branch with a new PR.
