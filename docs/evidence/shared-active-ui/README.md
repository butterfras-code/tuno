# Shared active UI: class Hot Dog

Feature base: origin/dev `0a00c2e`. No production promotion or integration.

## Baseline and entry

Local Wrangler, Node 24.22.1, Chromium, normal text. Start class at `/`, copy the
student join link, open `/notes/?game=hot-dog` on the teacher, select assigned or
personal ranges, Open class relay → Start round. Students choose I’m ready;
teacher chooses Start relay. Class Hot Dog uses `ui/class-hot-dog.ts`, independently
of local Hot Dog.

Baseline rehearsal observed ready → cue → four-beat play → successful keyboard
answer → next player's cue. Its hidden-notehead and late-readiness checks exercised
the existing server re-cue protection. Both Chromebook cases fitted. The reported
classroom displacement was **not reproduced**. The baseline full rehearsal stopped
at the 320 × 568 no-document-scroll assertion (576px document). The precise
classroom entry route, text scaling, shell content and effective viewport remain
unknown; this PR does not establish that the reported failure is resolved.

| Viewport | Before | After |
| --- | --- | --- |
| 1366 × 650 | [Before](before-1366x650.png) | [After](after-1366x650.png) |
| 1280 × 600 | [Before](before-1280x600.png) | [After](after-1280x600.png) |

Screenshots are independent generated classroom seats/notes, not identical turns.
The after 1366 capture retains visible keyboard focus on an answer target.

## Implementation boundary

`shared/ui/activity-frame` supplies intrinsic context/task/prompt/response/feedback
regions, native details disclosure, available-height measurement below the actual
shell, a fit result and an overflow notice. It observes region/container changes,
font readiness and viewport resizing, and cleans up its observers. The prompt/input
composition prefers a vertical stack. It uses a bounded
side-by-side fallback only when the measured stack exceeds the height budget and
the task region itself has enough width. On wide student screens an optional
context rail places status, readiness and Help to the left, using spare width
without separating the note and keyboard horizontally. The beat cue stays above
the note, on the same centerline as the keyboard. Content minimums and the
measured height budget determine notation height. No transforms or nested vertical
scroll areas are introduced. Help uses normal page flow, Enter/Space and Escape;
room identity and existing room controls remain available through the class shell.

The Hot Dog adapter owns placeholders, turn and beat text, input availability,
focus recovery, range, Doghouse and all timing. Its controls stay mounted through
layout changes. Prompt and placeholder reserve the same height. Answer controls
are inert and invisible off-turn, and locked answers stay out of the tab order.
The adapter consolidates the former student short-height relay rules. Both
Chromebook sizes assert that the response is below the prompt and shares its
centerline. [Previous side-by-side iteration](previous-side-by-side.png) records
the review change that motivated the context rail. [Ready-state capture](ready-1366x650.png)
shows the reserved regions. Projector and Doghouse retain their distinct content requirements.

## Timed play decision

The user selected: keep the server deadline after confirmation, allow document
scrolling and show a warning when the response loop no longer fits. No client-only
pause or deadline extension. Inputs remain usable after confirmation even if
resize moves the note offscreen. Before confirmation, both the notehead and
available answer buttons must be visible before relayCue/relaySeen. A viewport
that cannot show them together waits for more usable space; it does not silently
start a four-beat turn. Existing late-ack re-cue, turn identity, elapsed-time checks,
visibility-away protection and server deadlines are preserved.

## Validation and limits

- `npm run check`: typecheck, 706 tests, hosted PWA build passed.
- Chromium and Firefox responsive smoke: all 12 shared viewport profiles passed.
- `node classroom/hot-dog-browser-test.mjs`: full Chromium classroom rehearsal
  passed against the local Worker, including the geometry and continuity checks.
- `git diff --check`: passed.
- Screenshots reviewed at Chromebook sizes, Fold8 cover and extreme short height;
  the warning appears above the task in the overflow fallback.
- [Measured ready/active geometry](continuity.json),
  [confirmed-turn overflow](confirmed-overflow.png), and
  [enlarged-text/long-name fixture](enlarged-text-long-name-ready.png).


The class rehearsal imports all 12 repository primary/secondary profiles and keeps
1366 × 768 and 1024 × 600 regressions. Assertions cover horizontal overflow,
required-answer visibility, stable ready/active region rectangles, retained control
nodes and focus, unchanged server schedule during confirmed short-height resize,
keyboard Help opening/Escape closing, hidden-response readiness, late ack,
successful early answer handoff, pause/resume, ready-state reconnect, timeout,
Doghouse display, winner reload, rematch and saved personal ranges.

The enlarged-text/long-name capture is a synthetic ready-state content fixture
with 200% root text size. It is **not real browser zoom**. Fresh personal-range
onboarding, active-turn reconnect, live long-name assignment, Doghouse completion
and reentry (the three-seat championship prohibits reentry), screen-reader use,
real 200% browser zoom, managed Chromebook behavior and physical viewing distance
remain untested. Fold8 dimensions remain provisional. The classroom pilot must
capture the original failing route and effective viewport/text settings.

## Next contrasting checks

Rhythm Craft should first test a blueprint plus editable notation, keyboard piece
placement and Submit, keeping the build/upgrade brief visible while disclosing the
material ledger. Check that palette growth and reward feedback preserve the
workspace and focused piece. Counts should test a long passage, selected written
unit, count palette and Check together; pan only the score and preserve selection,
entered counts and exercise identity. Their existing editor/palette and score/input
structures can live inside these task/response regions. Do not extract shared
selection, scrolling, rewards or scoring behavior before those integrations prove
what they need.
