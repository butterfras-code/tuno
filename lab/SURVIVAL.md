# Team Survival and the Doghouse · Phase 4

Development rehearsal for [#147](https://github.com/butterfras-code/tuno/issues/147). The director reported that Relay and Hybrid felt similar after right and wrong answers and that shields were hard to understand. That is the reason for this study. The model cannot tell us who enjoyed a round or wants to play tomorrow.

**Teacher version.** “Play for your team. Get it right and score a point. Miss and get five right in the Doghouse to come back. You can come back three times. Last team standing wins. At five minutes, most players in wins. Points break ties.”

## Play locally

Use the Node version in `.nvmrc`. Run `npm ci`, then `node lab/serve.mjs` at the repository root. Open [Studio](http://127.0.0.1:4178/studio). No account or classroom service. The server binds to loopback and disables network connections from its documents. No survey, telemetry or uploads.

- Start with **Team Survival**, **A + C**, **Join**, 49 synthetic players and your tuba. Percy is the initial team, Daisy the personal buddy. Team choice preserves capacity by exchanging seats. **My seat → Survival study** changes the number of returns, queue or winner rule. Confirming creates a new round. The teacher can choose **Automatic** for the random study condition or **Rebalance** for fluency balancing. This can change your team.
- For multiple monitors select **Projector → Open view ↗**, repeat for **Teacher**, then select **Student** in the host. Allow popups, move each to its display and leave the host visible. All Student windows operate one seat. The host owns the only clock and click. Press **Start** with Click checked. Hiding the host pauses play. Teacher can pause, resume, end without a winner, replay or reshuffle. **Restart** restores trial zero. Export before changing setups.
- On seed 147 with the initial seat, the first prompt is B-flat. Try C, then miss one recovery note on purpose. Check the hint, keep your earned notes, finish five and listen through the celebration. **Practice** uses your selected input and pauses at the advance cue. The star marks competition. Production competitive play uses note names. The Doghouse accepts the chosen compatible practice input, including Tuba 3. **Skip wait** cannot skip required recovery, an outstanding return or a personal lead-in.
- **Scene** replaces the round with a paused, scripted example. Try Doghouse entry, Partial recovery, Final question, Celebration, Guaranteed return, Final recovery, Sidelines, Last teammate, Win, Loss and Time limit. Resume to animate time or use Continue/Escape on the reward. Win and Loss search up to ten additional round draws, Last teammate up to fifty. Some combinations have no matching scene, especially when returns are disabled. A failed search restores Join. Scene exports are disabled. Use **Restart** for observed input. Live JSON preserves timestamped inputs, interruptions, returns, scores and outcome. A focus change is an observation, never an inferred cause of a miss.

## Rules and integration

- [survival.ts](survival.ts) adds an optional field to the [parallel engine](parallel.ts). The historical Phase 2.5 Survival configuration has no such field. Its closure, protection and promise behavior remains in the legacy handoff. Relay and Hybrid remain selectable. The research dashboard, calibration and earlier formats remain at [the lab root](http://127.0.0.1:4178/).
- One lane per team on a fixed four-beat shared grid after a one-beat lead-in. Start at 60 BPM. Add 5 after every currently represented lane completes at least one local rotation, up to the inherited 180 BPM ceiling. Empty teams sit out windows without stopping the pulse. The next full window must fit before 300 s. The last fractional gap is available for recovery. A correct competitive response earns exactly one point. No shields, protected openings, stages, score multipliers or collective resources.
- A miss or expiry changes the seat immediately. The current window still belongs to that representative until handoff. Their fourth miss after three returns ends their turns. With zero allowed, the first miss ends them. Voluntary, rate-limited positive buttons give local feedback only. The projector never shows these reactions. Private practice is unavailable on the Sidelines.
- The [production Doghouse](../src/apps/tunotes/engine/doghouse.ts) and tuNotes entry, staff reference labels, feedback placement and existing selected-buddy poses are reused. Wrong answers keep the current question and earlier successes. Correcting a missed note schedules review after three further correct questions if recovery is still in progress. No per-question clock. Five correct freezes input. Record elimination, first attempt, qualification, admission and actual next opening separately. A qualified player counts as eligible immediately, including during the reward.
- The next announced chair is protected. At the handoff, **Alternate** places claims in earning order behind it, separating them with ordinary chairs where possible. **Priority** groups claims there. **Line** appends them to the local queue. All three compress spacing near the bell using the remaining complete windows at the current tempo. A vacant lane can open immediately at a handoff after at least one beat of notice. A later claim waits one more window. Claims persist until served or the game ends. Neither reserved chairs nor full response windows are sacrificed to fit an extra return. In the primary study every earned return with eight seconds or more left opened. This is an observed bound for these seeds, not a universal deadline.
- A team stays in contention with any live, qualified or recovering member. Resolve exits together at handoff. If the last teams exit together they share the win. At the bell compare eligible counts or exact fractions of original rosters by cross multiplication, then competitive points, then share. Students still working on five are in contention but have yet to add to that count. The five-minute stop bounds stalled recovery. A sensitivity run separately withdrew nonresponding recoverers after 45 seconds without an attempt while the lane was empty. It changed no primary ending. Retain the hard stop alone so a student can take time to read.
- Projector positions stay fixed. The large count and filled seats show eligibility, the point total breaks ties and the bar under tempo tracks the shared rotation. A lane with no representative can still say “Still in”. Private teacher checks flag 45 seconds since music or a resolved turn while waiting or recovering, or three wrong recovery attempts in the current visit. They are prompts to look, not diagnoses. Batch trigger counts retain the earlier missed-cue and 10%-away proxies. They do not predict teacher interventions.

### Board celebration replacement

Only the Student mount imports the [local adapter](celebration.ts) for rendering. It accepts a personal buddy, two messages, duration, motion preference and completion callback. A modal blocks accidental input. The engine independently closes the recovery prompt. The host supplies elapsed simulation time from qualification and interrupts on approach, next cue, opening, end or teardown. A paused reward stays paused. The visual pose can settle during a pause. No sound, score mutation, scheduling of turns or new dependency. Replace the adapter body with the future Board surface, retaining its update, interrupt and dispose contract. Test Escape, early dismissal, reduced motion, a short lead-in, a hidden host and multiple displays again. In a second Student mirror early dismissal is local to that display.

### Character follow-up, deferred

**P2 idea for a separate art review.** The Squirrel emblem currently rasterizes the Yard Guard side-view actor into a 160-pixel canvas in [emblems.ts](emblems.ts). The source uses six filled shapes and a separate foreleg stroke in [yard-guard-actors.ts](../src/official/apps/tunotes/ui/yard-guard-actors.ts). A tiny eye, pointed nose, thin foreleg and narrow tail highlight lose definition at badge size. The full body gives the face much less space than the other portraits. An approved vector badge with a tighter optical crop, clearer eye and paw silhouette, scalable viewBox and corresponding community treatment would help. Review at small badge size and across a room. No source art or license changes here.

## Matched study

[Study runner](survival-study.ts) ran 4,800 games. For 50 seats, 11 configurations each use seeds 40001–40300, trial zero. At 9, 15, 24, 35 and 64 seats the three main formats each use 40001–40100. The reference uses balanced sizes and random assignment, with six teams at 50. Smaller classes use the existing preset group counts. The studio opens in student choice to preserve a personally chosen mascot. The preference sensitivity uses synthetic choices with capacity limits. No adult results feed these estimates.

Use the [model reference](MODEL.md), [calibration evidence](EQUITY.md) and [prior rules](WINTER.md) for the unchanged mixed instrumentation, reading, pitch difficulty, confidence, task switching, patience and attention assumptions. Paired seeds hold student profiles and initial streams fixed. Different paths consume different draws. No extra motivation from the celebration was assumed. Estimates describe this model under these settings. Interval estimates capture variation across seeds only.

| 50 seats | Median end | Mean turns | Median completed wait | Mean competitive successes | No success / 15,000 | Median correct notes per student/min |
|---|---:|---:|---:|---:|---:|---:|
| Relay | 300 s | 12.36 | 21.31 s | 8.85 | 29 | 10.89 |
| Hybrid | 284.94 s | 10.59 | 22.65 s | 8.41 | 45 | 11.26 |
| Survival | 300 s | 12.18 | 21.08 s | 9.41 | 66 | 10.82 |

All 15,000 Survival seats opened, median first turn 17 s, 90th percentile 29 s. Completed waits measure previous resolution to opening, including recovery. The 90th percentile was 31.49 s. Per-seat longest musical inactivity had median 26.83 s, 90th percentile 68.61 s and maximum 217.27 s including the final unfinished interval. Relay's 90th percentile was 31.84 s. In Survival 6,160 were permanently out, median 36.43 s on the Sidelines among them. None exited before three opportunities, but 66 exited without a correct competitive answer. A success here is one correct competitive turn. Practice and recovery count only toward musical productivity. Median batch trigger counts were 6, 5 and 6 respectively.

The paired class mean difference in competitive successes per student was +0.55 versus Relay (approximate 95% interval +0.53 to +0.57). Stronger musicians staying in rotation can raise that average while squeezing others out. Among struggling readers, 1,094/1,491 had three or more successes versus 1,268 in Relay and 1,150 in Hybrid. The mean within-class drop from Relay was 11.7 percentage points (9.9 to 13.4). Each interval uses the paired classroom difference ±1.96 standard errors, excluding empty subgroups. Pooled student rates weight classes by subgroup size.

| Survival proficiency | Seats | Mean turns | Mean correct | Zero correct | Eligible at end | Permanently out | Median completed recovery |
|---|---:|---:|---:|---:|---:|---:|---:|
| Struggling | 1,491 | 8.00 | 4.29 | 54 | 83 | 1,169 | 33.0 s |
| Developing | 3,828 | 10.47 | 7.01 | 9 | 599 | 2,486 | 21.7 s |
| Proficient | 5,988 | 12.93 | 10.25 | 3 | 2,454 | 1,975 | 15.7 s |
| Strong | 2,969 | 14.31 | 12.37 | 0 | 1,905 | 466 | 12.1 s |
| Underchallenged | 724 | 14.92 | 13.49 | 0 | 586 | 64 | 9.2 s |

The remainder were working on recovery at the end. Struggling students had 4,098 actual openings from 4,138 qualifications, yet 78.4% eventually reached the Sidelines for a median 58.36 seconds among those out. That distinction is central to the playtest.

| Returns allowed | Games at bell / 300 | Median end | Zero correct | Out before 3 turns | Struggling with ≥3 correct / 1,491 |
|---|---:|---:|---:|---:|---:|
| 0 | 0 | 198.9 s | 1,788 | 3,480 | 560 |
| 1 | 79 | 284.6 s | 342 | 342 | 886 |
| 2 | 298 | 300 s | 116 | 0 | 1,026 |
| 3 | 300 | 300 s | 66 | 0 | 1,094 |

With one return, 212 games ended with one contender and nine shared a final exit. With three, 35,446 Doghouse visits yielded 32,233 qualifications (90.9%), 32,050 admissions and 31,283 openings (97.1% of qualifications). The median completed recovery took 18.25 s. All 950 unserved claims came in the final 7.95 s. Their eligibility still affected standings. In 222/300 games at least one team skipped a window while still in contention (373/1,800 team appearances, median three skipped windows among these, maximum 24). Priority cut median qualification-to-opening to 4.13 s versus Alternate 4.33 s and Line 8.29 s. The corresponding maxima were 12.83, 20.21 and 33.79 s. Keep Alternate as the starting point because it preserves ordinary chairs between claims where possible. Inspect Priority if return delays feel unfair.

**At the bell.** Median margin one player, 90th percentile two. Points decided 89 of 92 tied counts, with three shared victories. Across 600 nine-player and 1,200 eight-player appearances, count winners including co-winners were 143 (23.8%) and 160 (13.3%). Direct rescoring by fraction changed 12/300 winner sets and yielded 131 (21.8%) and 170 (14.2%), one shared victory. The size gap fell from 10.5 percentage points (6.3–14.7) to 7.7 (3.4–11.9). The highest versus lowest mean-fluency team won or shared 120 versus 9 times. Preference assignment retained a gap (140/600 versus 168/1,200). Rebalancing by fluency with raw counts gave 101/600 versus 208/1,200, a gap of −0.5 points (−4.6 to +3.6), and 48 versus 57 wins by highest and lowest mean fluency. This sorting also changes the composition of the larger teams. It does not establish universal fairness. Rebalancing reduced struggling readers with three successes to 1,060. Try **Rebalance + Count** first for teacher-led play, then test the value of personal team choice.

| Seats | Teams | Median end | Median completed wait | Last team / shared exit / bell |
|---|---:|---:|---:|---:|
| 9 | 3 | 143 s | 6.4 s | 99 / 1 / 0 |
| 15 | 5 | 155 s | 6.1 s | 97 / 3 / 0 |
| 24 | 6 | 188 s | 8.6 s | 95 / 5 / 0 |
| 35 | 6 | 262 s | 13.5 s | 95 / 4 / 1 |
| 64 | 6 | 300 s | 30.9 s | 0 / 0 / 100 |

## Reproduction and limits

```sh
npm ci
node_modules/.bin/tsc -p lab
node --test lab/*.test.ts
node lab/survival-study.ts /tmp/yard/study
node lab/survival-browser.mjs /tmp/yard
node lab/replay.ts /tmp/yard/sessions/*.json
node lab/studio-browser.mjs /tmp/phase3
npm run build:community && node lab/exclusion.mjs
npm run check && node lab/exclusion.mjs
```

Browser checks use Playwright Chromium with its video encoder. The ZIP includes matrix.json, one per-game record per line with synthetic seat summaries, waits and cycles, summary.json with distributions and paired.mjs for the additional paired estimates. Run `node paired.mjs` in its study folder. All raw durations are milliseconds. The cap is a game rule. An unfinished wait has no opening timestamp and is excluded from completed-wait quantiles. Immediate final exits are excluded from recovery entries. The new idle-window counter and alternate bell rescoring apply only to Phase 4. Use the original format's winners for controls.

Screens 01–10 and the two silent recordings are an automated real-time round with a brief teacher pause. Other scenes are state shortcuts. The test checks a running host audio context and beat scheduling. Listening, physical reach, contrast at projection distance, whether the return is clear and whether three visits feel rewarding or repetitive require human review. Ask students privately whether they could tell why they left, what got them back, whether they cared about a teammate's turn and whether they would choose another round. Keep #147 open. No production integration.
