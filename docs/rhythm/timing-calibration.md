# Uno234 session timing correction

This policy belongs to Tap Rhythms within the [unified Uno234 activity](unified-activity.md). Mode switches preserve the saved offset; active calibration/capture is canceled safely. Shared preferences use a separate store.

Tap / Tap + Hold does not change calibration. Every new attempt snapshots its play style and evaluation policy alongside the one input-specific offset it was judged with. Corrected down/up edges subtract the same constant, so `correctedUp − correctedDown = rawUp − rawDown`; changing the play style cannot refit or stretch an attempt. Completed results retain their original style and correction. Tap still records both edges even though release/sustain are not graded; Tap + Hold uses corrected actual durations for evaluation and timeline bars. [Policy/geometry tests](../../tests/rhythm-play-style.test.ts) cover retained raw evidence, duration invariance, input isolation and detached snapshots. A finished take is judged with the offset that fits it; see [Every take is judged](#every-take-is-judged). Assessment v2 may fit a separate analytical starting displacement to interpret musical spacing and rests; it does not move either received edge or attribute that displacement to learner/device delay. See [assessment policy](assessment.md).

The owner requested automatic normalization of a consistent timing offset, with tap-along calibration as a fallback. It was first measured once per session; since December 26, 2026 it is judged on every take. This extends the first performance prototype; it does not introduce mastery scores or stretch a performance to match the score.

## Learner behavior

In Tap Rhythms or Both, **Calibrate** beneath the performance pad opens the Timing setup dialog. Escape, Close timing setup or backdrop dismissal cancels active calibration and preserves the previous offset. Timing setup defaults to automatic estimation. After a completed performance with enough consistent attacks, the app estimates one constant offset, displays it, corrects that review, and saves it for this tab's session (including reloads). Every subsequent attempt starts with the saved value, and is measured again only if that value cannot explain it. Reset timing clears it and what the visit has learned; turn automatic estimation off to continue without automatic correction. The automatic-estimation checkbox is page-local and defaults on again after reload; the measured offset persists for the tab session. Tap-along calibration can replace it explicitly.

The value belongs to the input method used to measure it: keyboard or touch/mouse. Other input methods remain uncorrected. Use the same audio output and input setup; explicitly recalibrate when changing headphones, speakers, or input method. Browser device-change detection is not relied on. Session storage failures fall back to memory. Stored values are validated before use.

The label is **estimated timing offset**, not measured hardware latency. Performance evidence cannot distinguish output/input delay from a learner's consistent anticipation or lateness. An estimate includes both. No correction is silently inferred from sparse, interrupted, inconsistent, mixed-input, or ambiguously aligned evidence.

## Automatic estimation

`offset.ts` uses the same ordered one-to-one attack association as grading, extracted into `alignment.ts`. Candidate offsets lie within ±400 ms. Each is refined using the median matched attack difference. Acceptance requires at least six attacks, at least 80% coverage of the larger expected/observed sequence, residual matching within 80 ms, and first-half versus last-half median difference no greater than 60 ms. A competing candidate more than 100 ms away with almost as many matches and similar mean error rejects the estimate. These are provisional engineering thresholds. Dense, repetitive eighth-note patterns can be ambiguous; Quarter steps or manual calibration is the fallback.

Only downs are used to estimate timing. Releases do not influence attack association. One constant is subtracted from both edges, retaining intervals, hold lengths, tempo drift, mistakes, and raw evidence. No time scaling or per-note correction occurs. Signed offsets support both anticipation and delay. A take that still fits the saved offset never replaces it.

## Every take is judged

**Why this changed.** The offset used to be measured once per visit and never refitted, so that lateness could not be hidden by moving the goalposts. On a real phone the delay moves between takes. A saved value wrong by more than assessment v2's starting displacement limit (150 ms, or 30% of a beat) made every later take unscored, however well it was played, until the student found Reset timing. An unscored take teaches nothing. The rule now is narrower: **a take the saved offset explains is never refitted.**

[`take-offset.ts`](../../src/apps/rhythm-walk/take-offset.ts) judges a completed pad take in this order.

1. **It fits the offset it started with.** Keep the offset and the score. The visit remembers what the take measured, but the saved offset does not move.
2. **It would go unscored, or the correction pushed a note played after the first beat back into the count-in.** Measure the take itself. All notes must be played once with no extras (or pass the original six-attack rules above), and one constant shift must explain them. Use that offset for this take. With six or more notes, save it for later takes.
3. **It cannot be measured.** Try the visit's last three measurements, newest first. One must line up at least 80% of the take and give a performed tempo. Missing and extra notes still count against it.
4. **Nothing fits.** Leave the take unscored. On the first unaligned pad take, invite the student to listen to the count-in and retry with that beat. From the second unaligned take in the same visit, mention possible sound delay on phones or headphones and point to **Check timing**. Both **Try again** and **Check timing** remain available (P04, P12). Only completed unaligned takes count. The in-memory count spans exercises and resets on reload.

For scored pad takes, Feedback mentions an applied shift only when it exceeds the scorer’s full-credit attack window. That window is 10% of the performed beat (target beat when performed tempo is unavailable), bounded to 30–60 ms under the current policy. A shift inside it could move an otherwise exact attack without costing any credit. This is a threshold for what to mention, not a second assessment or a claim that the point total changed.

A positive correction means the recorded taps or held notes arrived late relative to the beat. A negative correction means early. Say “steady” only with a measured tempo and a steady-beat rating in the top tier. Use the correction actually applied to this input, including a reused offset. Keep the exact milliseconds in Timing evidence. Neither message assigns a cause.

| Case | Rule |
| --- | --- |
| Four or five notes | Every note played once, at least 90% within 50 ms of the shift, and the shift between 0 and 350 ms late. It explains that take only and is never saved. |
| Two to three notes, or under three beats | Unchanged: scored at the target tempo with the saved offset. Too little evidence to measure a delay. |
| Change over 250 ms from the last known offset | Two takes in a row must agree within 80 ms. One such take is as likely to be playing off the beat. |
| Repeated notes with two possible alignments | A complete alignment wins over one that leaves out a note only when it is at least 60 ms nearer the last known offset. |
| Tap-along calibration | Never replaced or cleared for the student. A take it cannot explain uses its own timing, and Timing setup says so and suggests calibrating again. |
| Automatic measurement off, interrupted takes, Mic | Never measured again. |

**What this cannot tell apart.** A sound delay and a student who is late by the same amount on every note look identical. After the delay is known, a student who plays a whole take evenly 150 to 250 ms late (or early) used to get no score and now gets a rhythm score, because their rhythm is even. The same applies to a whole take played half a beat late when half a beat is under 250 ms. Lateness inside the old limit is scored exactly as before. At fast tempos a large change remains ambiguous and stays unscored.

**Compatibility.** Assessment and hold policies are unchanged, so their versions are too. Each record keeps the offset it was judged with, and replays to the same result. The saved session value keeps its version-1 shape. Timing never leaves the browser except in a file the student downloads; Class Mode and shared links do not carry it.

## Late endings

Recording normally closes 300 ms after the written ending, plus the saved offset. A take that is then corrected by a larger offset needs its ending recorded for longer. Until December 26, 2026 it wasn't: a five-note take 350 ms late, with every note held correctly, lost its last release and scored 80% for holds instead of 100%.

At the usual end, recording now stays open in two cases only.

| Still missing | Stays open until | Longest extra wait |
| --- | --- | --- |
| The release of a held note, in Tap + Hold | The release, or 300 ms after the written ending plus the delay these presses measure (or a recent offset that lines them up) | The measured delay minus the saved offset: never over 480 ms, and at most 350 ms when four or five notes measure themselves |
| An attack, when the last note is so short that a late press could come after the usual end | The attack, or 480 ms after the last note's written start | Under 180 ms |

Everything else closes at the usual time. That includes a last note already released, a note held too long with no measured delay, rhythms with fewer than four notes, automatic measurement off and Mic.

- **The delay is a measured constant.** It comes from the offset estimators above, never from the tempo fit, so slow playing still can't extend recording.
- **Scoring standards don't move.** A take is scored only on what it would have recorded had it started with the offset it is judged with. A release after that cutoff still counts as no release. A take that keeps its offset ignores anything after the usual end. A press after the usual end counts only if it can be the last note, so extra taps there still cost nothing.
- **Stop, lost focus or an interruption during the wait** finishes the take, as it was already over at that point before this change. The held note counts as not released.
- **Records keep their format.** `plan.captureEnd` is still the usual end; `endedAt` is later when recording waited.

## Following the audio clock

Presses are timed on the performance clock and clicks on the audio clock. A take used to pair the two once, at its start. If audio then stalled for 200 ms, every later press looked 200 ms later than it was. In the first take of a visit that error was saved as the sound delay, and later takes without a stall were corrected by the wrong amount.

`createClockFollower` now reads both clocks every 20 ms. It pairs them again when every reading over 160 ms differs from the pairing by more than 40 ms on the same side. Audio clocks that move in jumps of up to 85 ms keep one pairing. A press during the moment a slip is being detected can still be misplaced. Downloads record `clock.slips` and the latest pairing when this happens.

## Tap-along fallback

Listen to four warm-up clicks, then tap once with each of twelve clicks at 80 quarter-note BPM. Clicks are scheduled on the same audio clock with the same click sound as performance. Input uses the same performance-to-audio timestamp mapping. If a busy device stalls the audio so that the two clocks slip by more than 40 ms, calibration pairs them again at the next tap, so taps that stay with the clicks still count. Performance takes [follow the clock](#following-the-audio-clock) as well. Warm-up taps are ignored. At least nine distinct taps are required; duplicate taps for one click are discarded, and offsets outside ±350 ms are excluded. Median residual and drift checks reject inconsistent sessions. Cancellation, focus/background changes, audio interruption, and pointer cancellation stop playback and preserve the previous correction. Practice controls lock during calibration.

This is a tap-along estimate of perceived timing, not an instrument-grade measurement of separate input and output latency. Delays beyond the bounded search and beat-phase ambiguities are outside the reliable range. It does not compensate for changing or unstable Bluetooth latency.

## Evidence and boundaries

Raw `InputEvent.time`, original DOM timestamps, accepted/rejected flags and capture regions remain unchanged. `AttemptRecord.timingOffset` snapshots the applied value, input kind, estimation method, sample count, spread, and version. The evaluator accepts an explicit null offset to reproduce raw grading; the review exposes raw results and downloads retain all original events. Corrected hold coordinates exist only in derived evaluation.

For the calibrated input, an attack whose corrected time falls within the first attack's early matching window can associate with it, even if its raw capture region was count-in. Earlier held count-in input still creates no synthetic attack. Capture now includes the bounded slower-tempo tail described in [musical assessment](assessment.md), plus an additional positive saved offset so the final release retains the same grace period after correction. [Late endings](#late-endings) do the same for an offset found afterwards. Rest-overlap calculations use corrected edges, including correction of an unreleased hold's end bound. Uncalibrated input retains the original count-in policy.

## Validation

Deterministic tests reproduce the owner's eight taps at 80 BPM (0.287, 0.999, 1.754, 2.525, 3.271, 4.000, 4.696, 5.476 seconds): raw association finds no matches, while a median offset of about 252 ms recovers all eight. Coverage includes ambiguous rhythms, sparse/noisy/drifting patterns, signed offsets, fixed correction on later attempts, raw-data retention, source isolation, releases/rest overlaps, session validation, and manual duplicates/misses.

[Take tests](../../tests/rhythm-take-offset.test.ts), [ending tests](../../tests/rhythm-final-release.test.ts) and the [changing-delay browser check](../../scripts/rhythm-delay-browser-check.mjs) cover the rules above. `scripts/rhythm-walk-offset-browser-scenarios.js` provides native-browser scenarios for automatic correction, fixed reuse, manual calibration and cancellation. Synthetic browser timestamps and audio-clock waits verify the UI/lifecycle, not physical-device timing accuracy. Hardware output/input testing remains a separate acceptance step.

Original calibration-slice validation on 2026-10-11 (177 tests at that commit; see [unified validation](unified-activity.md#validation-and-remaining-limits) for the later 220-test baseline): `npm run check` passed all **177 tests**, type checking, and hosted/portable builds. Native browser checks passed automatic estimation of a simulated 250 ms delay, unchanged correction on a later 320 ms-delay attempt, manual keyboard and synthetic touch calibration, cancellation preserving the prior value, restoration after page navigation/reinitialization, raw review/evidence, and existing keyboard/tie/boundary/interruption scenarios. Layout had no horizontal overflow at 375 CSS pixels. Local-server access was unavailable to the remote browser, so the actual built JS/CSS were loaded into a native preview document for these checks; deployment routing is checked separately. Synthetic touch capture was stubbed as documented in the scenario file. Real hardware timing remains unverified.
