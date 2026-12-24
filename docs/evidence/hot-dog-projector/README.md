# Hot Dog Relay projector scoreboard

The existing universal class projector still owns the room, role credential,
routing, join overlay, Eyes up pause and recovery. `classHotDog` dispatches only
its projector role to `class-hot-dog-projector`; student input and readiness use
the established path. No other activity's projector renderer or shared routing
changed.

## Preview deployment

[Open the isolated preview](https://tuno-hotdog-projector-preview.wind-freezer.workers.dev/).
It serves the client assets and the existing classroom Worker/Durable Object code
on one preview origin. It does not update Pages, beta, production, dev or main.

- Validated application revision: `c8677f7`.
- Temporary Cloudflare account/deployment expires **December 11, 2026 at
  13:12 UTC / 7:12 a.m. America/Chicago** unless retained through Cloudflare.
- The complete nine-client rehearsal also passed against this deployed origin,
  including real Doghouse practice, reentry, tempo, projector reload and podium.
  [Hosted test evidence](preview-report.json) records zero projector actions.
- Screenshots below were refreshed from the hosted rehearsal. Generated student
  names and notes differ between test runs.

To review, open the preview, choose Start class, then open the room menu's
**Open projector** link in a second window or display. On the teacher screen,
open Hot Dog, choose Whole-class relay, start a round and join students through
the room link. The projector follows the same room automatically. Reviewing it
requires a live room; there is no separate mock projector route.

## Presentation

- [Active play](active.png): the exact student notation is dominant, with the
  active player, four-beat count and locally animated remaining-time bar.
- [Traditional 4:3](active-4x3.png): 1024 × 768, with all essential bands visible.
- [Championship](championship.png): final-three status, closed reentry and current
  round. Announcements occupy a reserved footer, never the notation region.
- [Reentry](reentry.png): admission is celebrated only when authoritative
  remaining-player state adds the returning student at a round boundary.
- [Podium](podium.png): first in the center, second left, third right. The existing
  placement order supplies the results; this feature does not recalculate scores.

The view keeps tUno's existing themed Arcade artwork, typography, tokens and
projector click control. Event text animates briefly and honors reduced motion.
A paused, disconnected or expired prompt is hidden; a fresh authoritative turn
installs the next note. Reload establishes a fresh timeline without inventing a
reentry or tempo celebration.

## Minimal synchronized additions

`relayView` now gives the **existing projector role** the active `note` during cue
and playing, using the very same object supplied to the active student. No answer
string, response, private feedback or range settings is added. Other students
still receive only their own turn's note.

The projector also receives up to four upcoming names, rounds until the next
tempo increase (null for a held/capped tempo), and an aggregate Doghouse count.
The existing cycle and BPM fields supply the current round and tempo directly. These values are derived at serialization time from
existing queue, cycle, rules and practicing state. No new persisted state,
commands, subscriptions or polling are added. The projector receives empty
`practicing` and `pending` collections; elimination tokens and pending names are
unnecessary for its display. Existing teacher/student views remain unchanged.

A round here is one pass through the competitor queue, not a fresh classroom
launch. The tempo forecast uses the same cycle boundary as the existing pace
rules. Countdown animation is derived from `opens`, BPM, server `now` and the
connection's monotonic receipt time, matching the existing projector click clock.
It cannot confirm readiness, extend a deadline, submit an answer or admit a player.

Doghouse responses and practice scores stay device-local. Only the existing
idempotent reentry request travels to the server after ten practice notes. The
scoreboard displays aggregate counts, reentry availability and returned names;
it never displays incorrect answers or individual practice progress.

## Validation

Node 24.22.1; `npm ci` in root and classroom.

- `npm run check`: typecheck, 708 unit tests and hosted build passed.
- `node classroom/hot-dog-projector-browser-test.mjs` (removed in #213): nine independent browser
  student contexts, teacher and existing projector session. Passed a full correct
  lap with exact SVG/prompt comparisons and synchronized count/open/BPM values;
  tempo increase; pause/resume; genuine timeout; ten real Doghouse button answers;
  queued boundary reentry; projector reload; final-three closure; ordered podium;
  rematch and Doghouse-disabled play. The projector emitted **zero WebSocket
  actions**, including before reload. [Machine-readable evidence](report.json).
- `node classroom/hot-dog-browser-test.mjs`: existing student relay rehearsal
  passed, including its shared-frame continuity and readiness safeguards.
- `node classroom/suite-browser-test.mjs`: existing universal classroom rehearsal
  passed (lobby, personal/assigned ranges, pause, late join, reconnect, frozen
  countdown, private preview, projection, next rhythm and end).
- Chromium and Firefox generic responsive smoke cover all 12 repository profiles.
- The nine-client check additionally verifies projector geometry at 1024 × 768,
  1280 × 960, 1600 × 1200 and 1280 × 600, as well as all primary/stress fixtures.
  Cue-held geometry captures avoid consuming students' timed turns during the
  screenshot sweep. `active.png` is captured during actual confirmed play.
- `git diff --check` passed. Active, 4:3, championship and podium screenshots were
  visually inspected.

To repeat the class checks locally, build, start the documented Wrangler service,
and run the three classroom scripts above. Keep independent browser contexts for
student seats. The new test uses the visible Custom pace fields and real student
answers, not injected game state. Teacher Skip accelerates the final eliminations
using the existing rules.

## Remaining classroom review

Physical projector contrast, viewing distance, audio latency and real-device
browser zoom remain untested. Countdown alignment is bounded by the existing
connection receipt clock and real network latency, rather than a new clock-sync
protocol. Tiny phone landscapes prioritize a usable overflow path; the no-scroll
projection targets are widescreen and 4:3 displays. Whole-suite release verification
was not requested, and no production promotion is authorized.
