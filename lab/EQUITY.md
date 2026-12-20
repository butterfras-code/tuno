# Classroom Lab · Phase 1.5 evidence

**The timing revision changes the equity finding. The long queue survives it.** These are synthetic comparisons for [#147](https://github.com/butterfras-code/tuno/issues/147). The only new classroom evidence is the director's report that many 10–15/min readers can respond at 60 BPM. The following percentages are model outputs, not prevalence estimates. See [assumptions](MODEL.md), [reproduction](README.md) and [personal calibration](CALIBRATION.md).

## Independent baseline check

Before editing the simulator, counted scores.play.correct and scores.play.attempts in the original Phase 1 ZIP. Each denominator is a student-seat across the same 100 concert bands. Zero correct by group was 210/480 (43.75%), 71/1,272 (5.58%), 29/2,028 (1.43%), 11/980 (1.12%) and 3/240 (exactly 1.25%, rounded to 1.3% half-up or 1.2% ties-to-even). Of the 480 struggling readers, 186 never submitted (38.75%). In the archived fast and continuous cases, 47 and 470 had zero correct (9.79% and 97.92%). The new legacy path reproduced all original 50-seat student fields and outcomes at seeds 147–246.

## Prepared response probe

50,000 synthetic musicians, one representative pitch each, prepared, attentive, no handoff cost. Each cell gives **timely / correct before deadline**, both percentages of all trials in the row. The last row is a subset. Windows are exactly four beats. The charts in Experiments use 100 classes and those in the offline study use 1,000.

| Group (n) | 60 | 80 | 100 | 120 | 140 | 160 | 180 BPM |
|---|---|---|---|---|---|---|---|
| Struggling (5,078) | 92.2 / 80.8 | 60.4 / 51.9 | 26.8 / 22.7 | 8.6 / 7.1 | 2.5 / 2.0 | 0.7 / 0.6 | 0.2 / 0.1 |
| Developing (12,362) | 98.6 / 88.2 | 85.8 / 75.2 | 56.7 / 48.7 | 28.7 / 24.2 | 11.5 / 9.6 | 4.0 / 3.2 | 1.4 / 1.1 |
| Proficient (20,165) | 99.9 / 91.3 | 98.0 / 87.9 | 87.9 / 77.2 | 66.5 / 57.1 | 42.3 / 35.8 | 22.6 / 18.6 | 11.0 / 8.9 |
| Strong (9,913) | 100 / 92.9 | 99.8 / 91.0 | 98.4 / 88.3 | 92.1 / 81.2 | 79.5 / 68.9 | 61.1 / 52.0 | 42.1 / 35.0 |
| Underchallenged (2,482) | 100 / 94.0 | 100 / 92.4 | 99.9 / 90.4 | 99.2 / 88.7 | 97.0 / 84.9 | 89.8 / 77.5 | 79.3 / 67.2 |
| 10–15/min (8,060) | 96.9 / 86.0 | 75.4 / 65.5 | 40.3 / 34.5 | 15.6 / 13.3 | 4.9 / 4.0 | 1.3 / 1.1 | 0.4 / 0.3 |

At 60 BPM, 7,814 of 8,060 in the owner’s range were timely and 6,930 correct. This is directionally consistent with the observation. It does not establish 97% as the right figure. At 100 BPM a 2.4-second window already excludes most of these readers. Prepared p10/median/p90 for the struggling group was 2.04/2.81/3.86 seconds, overlapping developing at 1.68/2.30/3.18.

## Matched study

140 settings × 100 classes, seeds 147–246. Five models, six sizes, two tempos and two Doghouse settings at ten minutes, with all 20 settings repeated to thirty minutes at 50 seats. Repeated horizons share the same beginning. An independent seed block 247–746 adds 500 runs for each model at 50, ten minutes, Classic with Doghouse. The effective sampling unit is a class. Students sharing a game are dependent. Results below describe simulations without claims of statistical significance.

### Concert Band · Classic with Doghouse

All 500 primary games remained unfinished at ten minutes. For each row the denominator for struggling success is 480. Wait is the pooled median of completed resolution-to-opening intervals. Productivity, causes, admissions and flags are per-game means. Thirty-minute finishes are out of 100.

| Model | Struggling successes by 5 / 10 min (seats with ≥1) | Wait (s) | Correct/seat/min | Away | Wrong / late / missed | Admissions | Flags | Finished by 30 |
|---|---|---:|---:|---:|---|---:|---:|---:|
| A · Phase 1 | 239 / 270 | 154 | 12.86 | 1.6% | 13.8 / 19.7 / 6.4 | 26.4 | 6.6 | 100 |
| B · Revised, no switch delay | 389 / 434 | 139 | 12.90 | 1.3% | 17.2 / 12.8 / 7.6 | 29.2 | 7.7 | 79 |
| C · Revised, standard | 374 / 424 | 145 | 12.86 | 1.4% | 16.0 / 15.6 / 7.5 | 27.1 | 7.6 | 90 |
| D · Half cost | 383 / 430 | 142 | 12.87 | 1.3% | 16.6 / 13.9 / 7.4 | 27.6 | 7.5 | 91 |
| E · Double cost | 351 / 405 | 148 | 12.81 | 1.5% | 14.6 / 23.0 / 7.2 | 27.8 | 7.3 | 88 |

With the larger replication, zero success among 2,578 struggling seats per condition was 50.5%, 10.3%, 13.1%, 11.6% and 16.5% respectively. Wait medians were 153, 139, 144, 142 and 148 seconds. None finished by ten minutes. The direction and scale of the revision hold, but a single set of 100 rooms is a noisy estimate.

The B-to-C shift cost 10 struggling musicians a success on net (2.1 percentage points), while doubling rather than disabling the penalty cost 29 (6.0 points). B–E retain the same recognition model. Different deadlines change future rosters and exposure. A-to-C also changes how announcements restore attention. No model was selected using elimination shares.

**Mismatch remains.** Of 3,909 C eliminations, 1,595 were wrong, 1,560 late and 754 missed (40.8%, 39.9%, 19.3%). The owner described roughly thirds. Of 13,297 handoffs classified as private or recent practice, 9,421 were recognized ahead of time. All of those had enough lead to clear standard cost. Only 145 of those 13,297 handoffs were missed. The model lets someone miss early notice but still notice the opening. Private work restores attention and precludes much of the distraction hazard. Longer transition time primarily creates late responses. The underlying causes cannot be identified from a Worker expiry alone. No direct Doghouse-to-turn transition occurred in C because admission usually leads to another long wait. The recovery switching range was therefore not tested by these games.

### What students experienced in C

All 5,000 received a turn. Counts below are pooled. Sent accuracy and opportunity success have different denominators. Open windows at cutoff are opportunities and may have no result yet. First success medians describe successful seats only. Everyone else was observed without success for the full ten minutes.

| Group | n | No submission / submitted without success / succeeded | Turns / sent / right | Right per sent / turn | Late / missed | First success (s) | Admitted / played again |
|---|---:|---|---|---|---|---:|---|
| Struggling | 480 | 29 / 27 / 424 | 1613 / 1087 / 941 | 86.6% / 58.3% | 459 / 58 | 91 | 434 / 318 |
| Developing | 1272 | 15 / 28 / 1229 | 4663 / 3719 / 3287 | 88.4% / 70.5% | 734 / 193 | 95 | 881 / 633 |
| Proficient | 2028 | 7 / 20 / 2001 | 7847 / 7155 / 6483 | 90.6% / 82.6% | 336 / 320 | 94 | 955 / 707 |
| Strong | 980 | 3 / 2 / 975 | 3869 / 3692 / 3403 | 92.2% / 88.0% | 31 / 139 | 87 | 356 / 272 |
| Underchallenged | 240 | 0 / 1 / 239 | 950 / 904 / 848 | 93.8% / 89.3% | 0 / 44 | 94 | 84 / 61 |

Among 423 struggling readers eliminated at least once, the median was one competitive success before first loss. The remaining 57 had no first loss. The detailed tables include both groups. Two students across the 100 rooms made at least 100 correct private submissions yet never answered correctly in competition. Aggregate accuracy conceals them.

| Minute | Active | Queued | Admitted awaiting turn | Practicing | Watching | Away | Had success | Flags so far |
|---:|---:|---:|---:|---:|---:|---:|---:|---:|
| 1 | 48.05 | 0.61 | 0 | 34.32 | 14.98 | 0.04 | 15.90 | 0.13 |
| 2 | 45.76 | 2.68 | 0 | 34.04 | 14.64 | 0.61 | 31.74 | 0.50 |
| 3 | 47.36 | 0.59 | 4.39 | 34.28 | 14.00 | 1.14 | 43.67 | 1.21 |
| 4 | 43.78 | 3.60 | 4.45 | 35.21 | 13.38 | 0.85 | 43.68 | 2.47 |
| 5 | 40.39 | 7.17 | 3.85 | 35.32 | 13.02 | 1.07 | 44.06 | 3.41 |

All 100 rooms reached five minutes. Mean correct / attempted totals were 76.87 / 84.38 competitive, 2,868.29 / 3,139.57 private and 257.22 / 287.76 recovery. Median class medians for musical and competitive inactivity were 2.1 and 80.9 seconds. Median class maxima were 141 and 280 seconds. Typical flag gap was 54 seconds, an unverified proxy. The number experiencing a first success barely rose between minutes three and five despite continued practice.

**Waiting at ten minutes.** Initial wait median 82 seconds across 5,000 first openings. There were 13,942 completed repeat waits and 4,929 still running (median 75 seconds elapsed, maximum 304). Completed stage medians were 39 seconds to qualify, 69 to admission and another 130 to the opening. Still waiting were 491, 708 and 719 seats respectively. Among 1,991 completed recovery-to-opening cycles, median total was 246 seconds. Another 1,918 had not reached that opening after a median 98 seconds so far. Stage medians cover different subsets. Adding them is misleading.

## What holds and what depends on settings

- C median completed waits in size order 9/15/24/35/50/64 were 19/35/62/94/145/198 seconds. With Classic and Doghouse every nine-seat game finished within five minutes, versus 59% of beginner sectionals and none of the larger groups. Size 15 uses beginner clarinets. At 24 the ten-minute finish rate varied from 33% to 94% across A–E. No 35-, 50- or 64-seat Classic game with Doghouse finished by ten minutes in any model.
- For C at 50, the 50th observed Classic victory with recovery occurred at 27:22, versus 23:44 for A. The median among C's 90 observed finishes was 27:09. Ten were still going at thirty minutes. Steady with recovery had zero finishes by thirty. Without Doghouse, Classic finished 6% by ten and 100% by thirty (median 11:04). Steady without it finished 53% by thirty. The ten-minute C Classic toggle reduced practice time from 69.3% to 46.8%, correct/seat/min from 12.86 to 9.20 and struggling success from 88.3% to 77.1%. It changes both practice access and re-entry.
- The strongest finding is an opportunity gap despite a busy room. The exact size of that gap, causes of missed turns, timing tails, first-life performance and late-game convergence remain uncertain. We did not measure learning, classroom attention or teacher workload.

## Director review before Phase 2

1. **P1 · First success.** Are 374/480 struggling readers succeeding by five minutes and 424/480 by ten plausible? Observe anonymous counts of turns, timely submissions and correct submissions at 60 and 80 BPM.
2. **P1 · Handoffs.** When private work disappears, do students notice the announcement, the opening, both or neither? Use the [personal exercise](CALIBRATION.md) to form interface hypotheses. Review them separately with students.
3. **P2 · Classroom time.** Is a five-minute session useful when most are practicing but few additional students experience a first success after minute three? Compare actual interruptions with the proxy flags.

Keep these questions with #147. Defer alternative mechanics until review. No adult session, real musician playtest or physical hardware measurement was performed as part of this study.
