# Issue tracker: the maintainer's deck

The backlog and specs for this repo live as tasks in the maintainer's private deck, a BotDeck that agents reach over MCP. tUno tasks have numbers like `TUNODEVELO-12`. GitHub holds pull requests, implementation details and existing issues.

The backlog used to be in Plane. Plane is now an archive: read it only for history, and never change it. Numbers are the same in both.

[AGENTS.md](../../AGENTS.md) takes precedence over this file and over any skill. In particular:

- Get the maintainer's approval before filing. A direct request to file a specific item counts. Search for duplicates first.
- Omit student identifiers, private classroom data and secrets.
- The deck also holds personal and work things. Use only what is in the `code` area, and never copy anything else from it. Keep its address out of this public repository.
- Do not file new GitHub issues unless the maintainer asks. When work affects an existing GitHub issue, keep its status current too.

## Before working on a task

In the deck, read the note **Agent handoff · How agents work from the deck** and follow it. It defines start comments, agent labels, signing and the handoff format. For the wider plan, read **Start here · tUno roadmap & handoff**.

Agents sign in as the maintainer, so start every comment with the agent's name on its own line.

An agent implementing an assigned task changes only that task. Report separate findings in the handoff instead of creating tasks.

## Conventions

Use the deck connector's tools. Tool names carry a connector prefix that varies by session, so search the available tools for `tasks_list`.

- **Find**: `tasks_list` with `area: "code"` and `limit: 500`. Match the number in `ref`, or the words in `title` and `notes`. Use `status: "all"` to include completed tasks when checking for duplicates. Tasks cancelled before the move from Plane are in the trash: see `trash_list`.
- **Read**: `record_read` with `type: "task"` and the task's `id`. It returns the comments too. `Blocks:` and `Waiting for:` lines in `notes` name related tasks.
- **Create**: `tasks_add` with `title`, `notes` in Markdown, `priority`, `labels`, `category`, `area: "code"` and `ref: "TUNODEVELO"`, which gives it the next number. Use an existing category where one fits; do not create categories.
- **Change**: `tasks_update` with the task's `id` and the `version` you last read. Send only what changes. If it is refused because the version is old, read the task again.
- **Labels**: `labels` replaces the whole list, so send the ones to keep as well.
- **Steps**: `subtasks` for small steps in one task. Like `labels`, it replaces the whole list. For a separate task that belongs to another, write `Part of: TUNODEVELO-<n>` in its `notes`.
- **Blocking**: write `Blocked by: TUNODEVELO-<n>` in `notes`.
- **Comment**: `comment_edit` with `action: "add"`, `type: "task"`, `id` and `text`. Comments are plain text and cannot be edited afterwards. When it deals with a comment the maintainer left, put that comment's id in `answers`.
- **Priority**: `high`, `medium`, `low` or `none`.

## Columns

| Column | Use |
| --- | --- |
| Ideas | Default for new and unscheduled tasks |
| To do | Planned |
| Doing | Being worked on |
| Ready for your OK | Finished and checked, with a handoff comment. Waiting for the maintainer |
| Done | Verified on `dev`. Only the maintainer or orchestrator sets it. Deployment is tracked separately |

A task that will not be done goes to Done with the label `Cancelled`, and only with the maintainer's approval.

Agents move finished tasks to Ready for your OK with a handoff comment. That does not authorize merging or publishing. Do not delete anything in the deck.

## Review panel

Simulated reviews of pushes are chats in the Faculty Lounge (`lounge_read`), not tasks. They are not backlog work.

## Pull requests as a triage surface

**PRs as a request surface: no.** Pull requests stay on GitHub; use `gh pr`.

## When a skill says "publish to the issue tracker"

Show the maintainer the proposed tasks. After approval, create them in the deck and return their numbers.

## When a skill says "fetch the relevant ticket"

Find and read it as above, along with its linked GitHub PRs and issues.

## Without access to the deck

Give the maintainer a draft of the task or comment and say it has not been posted. Do not file it on GitHub or in Plane instead.

## Wayfinding operations

Used by `/wayfinder`. The approval rules above apply to the map and its tickets.

- **Map**: one task labelled `wayfinder:map`, holding the Notes / Decisions-so-far / Fog body.
- **Child ticket**: a task with `Part of: <the map's number>` in its `notes`, labelled `wayfinder:<type>` (`research`, `prototype`, `grilling` or `task`).
- **Blocking**: `Blocked by:` lines. A ticket is unblocked when every blocker is in Done.
- **Frontier query**: from the open tasks, take the map's children. Drop any that are blocked or in Doing.
- **Claim**: move it to Doing, add the agent label and post the start comment.
- **Resolve**: post the answer as a comment and add a pointer to the map's Decisions-so-far. Ask the maintainer or orchestrator to set Done.
