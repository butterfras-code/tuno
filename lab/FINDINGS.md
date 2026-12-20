# Relay baseline · Phase 1

**For review with the director.** These are synthetic outcomes from the [model](MODEL.md). No classroom observations were collected. Do not close [#147](https://github.com/butterfras-code/tuno/issues/147) on this evidence.

## Timing before behavior

We ran [the existing experiment](../classroom/relay-waits.mjs) and independently scripted the lab to answer correctly on beats 1, 2, 3, 2 repeating, five Steady laps at 60 BPM. Every published median and maximum matched. The extra sizes match the issue's extrapolations. Local Wrangler rehearsals separately checked real client handoffs and wraparound for the four published sizes, private practice, Doghouse, reconnect and final-three closure. Wall-clock rehearsals are not timing benchmarks.

| Seats | Published or extrapolated median / max (s) | Lab (s) |
|---:|---:|---:|
| 9 | 25 / 25 | 25 / 25 |
| 15 | 43 / 44 | 43 / 44 |
| 24 | 70 / 71 | 70 / 71 |
| 35 | 103 / 104 | 103 / 104 |
| 50 | 148 / 149 | 148 / 149 |
| 64 | 190 / 191 | 190 / 191 |

## Behavioral study

Run the study command in [README](README.md). Each of 17 cases uses seeds 147–246 and trial 0 (1,700 games). Matching students across cases of the same composition share trait draws and ready order. Comparisons change one setting from Classic with Doghouse and a ten-minute horizon unless noted. A separate 1,000-run baseline smoke test checks throughput. Its first 100 overlap the study. No hypothesis tests or measured classroom probabilities are implied.

| Seats | Completed waits median / p90 / max (s) | Finished by 5 min | Unfinished at 10 min | Correct per seat/min | Time away |
|---:|---:|---:|---:|---:|---:|
| 9 | 20 / 31 / 120 | 100% | 0% | 11.2 | <0.1% |
| 15 | 38 / 79 / 173 | 78% | 0% | 12.1 | <0.1% |
| 24 | 67 / 113 / 231 | 0% | 6% | 12.5 | 0.1% |
| 35 | 101 / 171 / 293 | 0% | 100% | 12.6 | 0.5% |
| 50 | 154 / 229 / 404 | 0% | 100% | 12.9 | 1.6% |
| 64 | 204 / 233 / 484 | 0% | 100% | 12.9 | 2.7% |

Median natural duration was 139 seconds for nine, 280 for fifteen, and 539 among the 94 finishes at 24. For larger classes the ten-minute study has no observed finish times. Fifteen uses beginner clarinets. Size comparisons include differing ranges, roster composition and exposure to late-game tempo. Completed waits exclude students who never get another opening. This can hide long waits near the limit. The maximum is the largest observed across 100 runs.

### What happened in the concert band

- **Music and attention.** About 149 competitive submissions, 6,028 private attempts and 874 Doghouse attempts per game. 3,985 of 5,000 seats submitted at least one private answer. Student time averaged 69.6% practice, 27.5% watching, 1.3% competitive answering and 1.6% away. Engagement at five minutes averaged 97.6%. The median of each game's longest musical gap was 237 seconds. These results depend on assumed willingness to practice, automatic presentation of practice, and a model that protects active readers from distraction.
- **Equity.** All seats received a turn, with 175 openings per class on average. From least to most fluent, mean openings were 2.54, 3.30, 3.69, 3.77 and 3.81. Corresponding mean within-run submitted accuracies were 87%, 89%, 91%, 93% and 95%. The least fluent have fewer opportunities even though practice is common. Timeouts are excluded from accuracy. No durable learning is modeled.
- **Recovery.** Of 3,997 open recovery cycles, 84% started immediately, 91% qualified and 66% were readmitted by the cutoff. Of those qualifying, 64% practiced again before admission or cutoff. There were about 450 extra attempts per class. At ten minutes about ten seats were queued and 36 in competition. Typical completed timings were 42 seconds to qualify, 75 more to be admitted, **215 seconds from qualification to next opening** and 263 from elimination to next opening. These are medians of run medians from different subsets. Do not add them. A long second wait remains after the student rejoins the roster.
- **Intervention proxies.** Mean 6.62 flags per ten minutes. Median of per-run median gaps was 64 seconds. A flag marks an inferred missed turn or a crossing into at least 10% away. Watching alone never triggers a flag. An actual teacher might ignore or respond to several together. This cannot establish circulation time.
- **Mismatch.** 1,383 wrong answers, 1,974 late responses and 640 inferred missed cues give 35%, 49%, 16%, respectively. The approximately equal split did not emerge. The Worker sees just wrong or expired. Misses cluster among simulated spectators (462 of 640) because private attempts reset attention, and on-deck cues often recover it. The model may understate switching costs for active readers. The observed cause split could also reflect another tempo or observation interval. No adjustment was made to force a match.

### Sensitivity at 50 seats

Run means except pooled median wait. Each row is 100 games. All but the Doghouse-off row had zero ten-minute finishes. Seven finished with Doghouse off. No row finished by five minutes.

| Change | Correct/seat/min | Away | Median wait (s) | Late / missed per game | Admissions |
|---|---:|---:|---:|---:|---:|
| Default | 12.86 | 1.6% | 154 | 19.7 / 6.4 | 26.4 |
| Waiting weights 20/20/60 | 6.95 | 4.6% | 160 | 20.6 / 14.7 | 32.6 |
| Patience thresholds ×1.5 | 12.78 | 0.6% | 152 | 19.4 / 4.0 | 24.5 |
| Latency factor 0.45 | 12.89 | 1.1% | 133 | 6.7 / 6.8 | 26.6 |
| Latency factor 1.00 | 12.82 | 2.0% | 182 | 58.6 / 5.4 | 56.8 |
| Accuracy center 0.97 | 13.54 | 1.7% | 157 | 19.6 / 6.4 | 21.5 |
| Recovery start 0.15 | 11.58 | 3.3% | 144 | 20.6 / 5.9 | 21.6 |
| Doghouse off | 9.33 | 9.0% | 120 | 19.1 / 5.0 | 0 |
| Steady | 12.85 | 1.9% | 165 | 7.0 / 6.6 | 21.2 |

Practice participation matters most here for note volume and missing cues. More patience lowers distraction without materially shortening the queue. Latency changes late responses nearly ninefold between the endpoints. Both include a 0.30-second cue cost. Increasing base accuracy reduces wrong submissions from 13.8 to 6.9 per game. Reducing recovery uptake reduces immediate starts from 33.6 to 5.1 but students get later chances. The teacher toggle also removes post-elimination practice, so its productivity cost cannot be attributed to queueing alone.

### Longer observation

At a 30-minute horizon all 100 Classic games finished with a median of **23:45** (p10–p90 21:49–25:40). Turning Doghouse off yielded **11:09** (10:10–12:18) with all 100 finishing. Steady with Doghouse still had **100 unfinished**, averaging 44 active seats and 75 admissions by 30 minutes. Classic averaged 196 admissions before victory. Frequent returns and long queues are credible mechanisms for overrunning a five-minute activity. Even without returns the serial queue is slow. No finite test establishes endless play.

## Limits and decisions for the owner

Practice preference, eligibility persistence and inactivity effects are inputs or consequences of model structure. They cannot independently confirm student motivation, discoverability, feedback comprehension, boredom or absence of contagion. Current UI encourages continued practice after ten. Ask whether students recognized success and chose to continue. Real note familiarity, interface switching time, network conditions, classroom interruptions, instructional effects and fatigue remain unmeasured. Desktop and responsive checks used Chromium emulation. No physical device sign-off or new musician playtest.

1. **P1 · Cue handoff.** Students can notice their next turn while practicing. Use #147 to tally prior activity, advance notice and first response timing anonymously at nine and full class. Distinguish a missed cue from a noticed but slow answer.
2. **P1 · Return clarity.** Students know when they have earned eligibility. Ask what they understood at ten correct and when they expected another turn. Record qualification, admission and opening separately.
3. **P2 · Teacher attention.** The director can circulate while students stay productively occupied. Compare the proposed flags with actual reasons to intervene, confirm the written range proxies and decide how much engaged watching is useful.

Keep these in the existing playtest discussion. Defer new issues and all alternative mechanics until owner review.
