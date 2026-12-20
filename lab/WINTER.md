# Phase 2.5 · Winter playbook

Try to give someone who loses a reason to play again. A stretch of watching, a close finish or a chance to recover can all be worth keeping. This local study keeps the decision about enjoyment with the players. [Results and January questions](WINTER-FINDINGS.md) accompany the [Phase 2 architecture](COMPETITION.md) and [behavioral model](MODEL.md).

## Play

Use Node 24.22.1, run `npm ci` and then `node lab/serve.mjs` at the repository root. Visit http://127.0.0.1:4178/ and choose **Formats**. Try **Play Relay**, **Play Survival**, then **Play Hybrid**. For a first-turn tuba example use 50 seats, seed 147, Coda Boxer, group as assigned. The next finalist reuses the last chair, group preference, instrument, private input, range and buddy at the same size during that page visit. The three cards use the same draw and override the Model Doghouse switch and short observation horizons to permit a complete game. For the earlier Original, Heats and Phase 2 formats use the controls below the cards. Their setup and Compare this seed remain separate.

Keep Authentic for evaluating a wait. Rapid and skip process intervening events silently but reserve the human response and required recovery. The selected buddy, practice controls, clock, Student, Split, Observer and Projector follow the Phase 2 adapter. Watch launches an all-synthetic class. End & review offers six optional reflection items and an optional note for a personal session. Leave all blank to skip. Saved JSON separates answers, observations and replay inputs. No survey transmission, automatic calibration or tracking. CSV lists turns only. Restart retains setup. Replay with `node lab/replay.ts path/to/group-session.json`. Use the same code revision. A manual early stop keeps snapshots without a post hoc claim of mathematical certainty.

## What changes

The optional series in [finalists.ts](finalists.ts) is absent from earlier configurations and archived recordings. [Parallel](parallel.ts) still owns the roster, one event queue and one projector pulse. All finalists use four complete beats starting one beat after start, 60 BPM +5 per shared rotation, maximum 180. Every active lane completes a lap before the next increase. No individual easing. Stages and scoring are set by the opening timestamp, never halfway through a response. A live window at a boundary finishes on its existing beat grid. The independent qualification cutoff is absolute and wins exact timestamp ties. Only full windows open before the limit. Time left on elimination displays is the maximum. Natural endings can be earlier.

Six groups at 50, otherwise floor(size/3) bounded to 2–6. Random capacity-balanced assignment by default. Existing independent student streams, note models, seating and ready order. No new assumptions that players try harder because of teams, points or a promise.

### A · Team Relay

One point per correct competitive response. No elimination. At 300 s share ties. Test one scoring change at a time in Finalist settings.

- Streak adds one on each fifth consecutive team success with five bonus points maximum. A miss resets the run.
- Double 30 or 60 announces the interval, then doubles openings starting at 270 or 240 s through the finish. Both keep earlier points.
- Practice adds one per shared lap when half the team rounded up, minimum two distinct players, each make one correct private response. Only one credit per musician toward that goal. The meter resets each shared lap. No list of participants or noncontributors is shown. Singleton teams cannot earn this bonus. We chose one proportional goal to avoid a separate five-person rule in small groups.

### B · Team Survival

Last surviving team wins. Start without protection. Two admissions per person, ten correct to qualify, Priority and Either closure. The existing priority insertion preserves the announced player and spaces mid-lap returns. Compare Tail and priority, one to three admissions, five or ten correct, Final three locally, Four minutes and Either. An unguaranteed place can close. Optional Sidelines replace further required exercises after permanent elimination.

Protection for one or two shared rotations or 60 seconds keeps everyone in play. Six and twelve correct group responses during protection each bank one shared shield. A shield saves the next unsuccessful representative and is consumed automatically. The small-team variant gives groups below the mean size one extra starting shield. This simple adjustment and the surviving-fraction limit variant test size effects without requiring shared lives accounting. No negative points.

### C · Hybrid

Build starts on the first opening. Everyone rotates. The 15th and 30th team successes bank a shield each, with a maximum of two. These thresholds aim for one attainable and one harder milestone in about 34 windows. Alternatives use the same milestones for tiebreak credits only or discard Build progress. Survive begins on the first opening at or after 120 seconds. Individual elimination begins and shields apply before recovery. Default one promised return per person after five correct. Local final three or 240 seconds closes new qualifications. Showdown starts at the first opening from 240 seconds if the competition is still alive. Remaining members rotate, eliminated teammates can cheer and the projector highlights contenders. No stage is synthesized after a winner emerges.

Both elimination games end at one surviving team or six minutes. Simultaneous loss of every remaining team shares the win among the final exiting teams. A pending non-guaranteed recovery alone cannot keep a lane alive. At a limit compare live counts, then shields, then credits, then share. Proportion uses live fractions first. Two laps ends Hybrid when the shared rotation counter has advanced twice from Showdown, after honoring promises. Partial progress toward the first lap carries in. The study also checks a 300-second ceiling. No representative playoff or extra lives layer was added.

**Guarantee.** Queue at qualification. At the next handoff, admit in order behind the announced player and prior claims, even across local closure. An empty queue can take a return immediately. The competition cannot declare a lone winner or enforce a short lap ending before all admitted promises have opened. Reserve a conservative time buffer before the hard limit equal to the larger of 30 seconds and (largest roster + 2) starting windows. Close earlier if the chosen rule requires. The last 20 seconds before time closure carry a warning. Four live players give a recovering player a local warning when final three applies. Guarantee overrides ordinary placement. Compare these variants as a policy bundle. All guarantees in the study are checked against actual openings.

## Reproduce

Run from the root. Use a fresh directory. The analysis needs Python 3.10+ with the standard library. A full run writes several hundred MB. Outputs include gzip JSON lines per condition, matrix.json, summary.json, repeated.json, pairs.json, early.json and a standalone Compare.html one level above the study folder.

```sh
node lab/winter-study.ts lab/results/winter
python3 lab/winter-analysis.py lab/results/winter
node_modules/.bin/tsc -p lab
node --test lab/*.test.ts
node classroom/relay-waits.mjs
npx playwright install chromium
node lab/winter-browser.mjs lab/results
node lab/winter-review-test.mjs lab/results
node lab/replay.ts lab/results/sessions/*.json
```

Run the [existing validation](README.md#validation) too. The optional second and third CLI arguments to winter-study.ts are zero-based partition index and total partition count. Run all partitions before analysis. Replay is deterministic with matching version, configuration and external actions.

- [Matrix and capture](winter-study.ts) write the setup with base seed, run count, actual starting seed and rounds. Trial advances only for repeat series. Each finalist record contains five-minute or earlier checkpoints, full-game students, teams, dynamics and turn tuples (window, chair index, opening ms, resolution ms, BPM, result +1 correct, 0 wrong, −1 expired). Original keeps its historical runCase schema. The ten matched 50-seat seeds 147–156 additionally save timestamped practice and activity logs for offline review. No collected human files are needed.
- [Standings](dynamics.ts) sample after each handoff. Build and protection use cumulative correct, Relay uses points, survival uses live members plus 0.01 per shield and 0.001 per credit for sorting. Stage changes can change leadership mechanically. Sole lead changes ignore intervening ties and require a different sole leader. Ties break uninterrupted tenure. Lead time integrates until the next observation. Count every co-winner in winner denominators. Recovery deficits exclude Build units. For survival, last means first team eliminated, top half uses the number surviving the team's exit. Simultaneous finishers can share rank. At halfway, exclude all-equal fields from last-to-top.
- For fixed Relay the opening sequence is independent of answers. Count who can tie the leader by getting every available future point while the leader gets none. Include double intervals exactly. For practice or streak use a generous remaining bonus bound, so certainty may appear late. Survival counts live groups, with certainty at the last standing team. No probabilities or sampled futures are substituted. A dash can mean a shared outcome. Stage boundary and shrinking field can amplify rank changes.
- [Analysis](winter-analysis.py) pools student seats within condition. Proficiency, low patience (below 60 s), early permanent exit (before 180 s), successful return and unfulfilled qualification are overlapping filters. First/last success and permanent exit means condition on reaching the event. Gap includes opening and trailing intervals, or whole exposure with no success. Spectator time is time after permanent exit including optional practice. Early-only means all successes before the earlier of two minutes and halfway. Final participation uses openings in the actual final minute, final success uses resolutions. A correct response helped a lead if that handoff joined the leaders or broke a tie in its favor. This is temporal association. No student gets credit for an inferred feeling.
- Summary time distributions use seconds and nearest rank p10/median/p90. Raw and student-mean times are ms. back, success3, bonus, topShare and activity shares are fractions. Student percentages, win rates and changes use 0–100. The offline review embeds local data only, with no server or external libraries.
