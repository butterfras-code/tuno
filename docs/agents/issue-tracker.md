# Issue tracker: Plane

The backlog and specs for this repo live as work items in the **tUno Development** project in Plane (identifier `TUNODEVELO`, items like `TUNODEVELO-12`). GitHub holds pull requests, implementation details and existing issues.

[AGENTS.md](../../AGENTS.md) takes precedence over this file and over any skill. In particular:

- Get the maintainer's approval before filing. A direct request to file a specific item counts. Search for duplicates first.
- Omit student identifiers, private classroom data and secrets.
- Do not file new GitHub issues unless the maintainer asks. When work affects an existing GitHub issue, keep its status current too.

## Before working on an item

In Plane, read the project page **Agent handoff · How agents work from Plane** and follow it. It defines start comments, agent labels, signing and the handoff format. For the wider plan, read **Start here · tUno roadmap & handoff**.

Agents sign in to Plane as the maintainer, so start every comment with the agent's name in bold.

An agent implementing an assigned item changes only that item. Report separate findings in the handoff instead of creating items.

## Conventions

Use the Plane connector's tools. Tool names carry a connector prefix that varies by session, so search the available tools for `workitem`. Names and identifiers work in place of ids.

- **Create**: `workitem` `create` with `project_id: "TUNODEVELO"`, `name`, `description_html`, `priority`, `labels` and `module_ids`. Use an existing module where one fits; do not create modules.
- **Read**: `workitem` `retrieve_by_identifier`, plus `workitem_comment` `list` and `workitem_relation` `list`.
- **Search**: `workitem` `search` with `query`, or `list` with a `pql` filter such as `stateGroup IN openStates() AND label = "ready-for-agent"`. Include completed items when checking for duplicates.
- **Sub-task**: set `parent` to the parent's identifier. Epics and other work item types are unavailable on the current Plane plan.
- **Blocking**: `workitem_relation` `create` with `relation_type: "blocked_by"`.
- **Comment**: `workitem_comment` `create` with `comment_html`.
- **Labels**: `add_label_id` and `remove_label_id` on `workitem` `update`. Passing `labels` replaces the whole list.
- **Priority**: `urgent`, `high`, `medium`, `low` or `none`.

## States

| State | Use |
| --- | --- |
| Backlog | Default for new and unscheduled items |
| Todo | Planned |
| In Progress | Being worked on, including work awaiting review |
| Done | Verified on `dev`. Only the maintainer or orchestrator sets it. Deployment is tracked separately |
| Cancelled | Will not be done. Requires the maintainer's approval |

Agents leave finished items In Progress with a handoff comment. Do not delete anything in Plane.

## Review panel items

Items labelled `Review panel` are simulated review threads, not backlog work. Skip them when triaging or choosing work.

## Pull requests as a triage surface

**PRs as a request surface: no.** Pull requests stay on GitHub; use `gh pr`.

## When a skill says "publish to the issue tracker"

Show the maintainer the proposed items. After approval, create them in Plane and return their links.

## When a skill says "fetch the relevant ticket"

Read it as in **Read** above, along with its linked GitHub PRs and issues.

## Without Plane access

Give the maintainer a draft of the item or comment and say it has not been posted. Do not file it on GitHub instead.

## Wayfinding operations

Used by `/wayfinder`. The approval rules above apply to the map and its tickets.

- **Map**: one item labelled `wayfinder:map`, holding the Notes / Decisions-so-far / Fog body.
- **Child ticket**: an item whose `parent` is the map, labelled `wayfinder:<type>` (`research`, `prototype`, `grilling` or `task`). Create these labels, with approval, on first use.
- **Blocking**: `blocked_by` relations. A ticket is unblocked when every blocker is Done or Cancelled.
- **Frontier query**: list the map's open children with `pql: childOf("TUNODEVELO-<n>") AND stateGroup IN openStates()`. Drop any that are blocked or In Progress.
- **Claim**: set In Progress, add the agent label and post the start comment.
- **Resolve**: post the answer as a comment and add a pointer to the map's Decisions-so-far. Ask the maintainer or orchestrator to set Done.
