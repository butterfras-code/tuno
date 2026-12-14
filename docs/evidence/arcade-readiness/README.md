# Arcade readiness for Christmas week

[Chromebook audit #149](https://github.com/butterfras-code/tuno/issues/149) · [Hot Dog Relay #147](https://github.com/butterfras-code/tuno/issues/147)

## What fits

Playwright with the official edition, December 2026. Dimensions below are browser content in CSS pixels. The checks used the default game configuration, note names, the small yard and the introductory Rhythm Craft level. “Fits” means the active task is in view without scrolling the page. Setup, optional help, long settings, results and the site footer can extend below it.

| Game | 1366 × 650 | 1280 × 600 | 1366 × 768 | 1920 × 1080 | 390 × 844 | 844 × 390 |
| --- | --- | --- | --- | --- | --- | --- |
| Uno Says | Fits | Fits | Fits | Fits | Fits | Fits |
| Hot Dog (pass and play) | Fits | Fits | Fits | Fits | Fits | Fits |
| Yard Guard | Fits | Fits | Fits | Fits | Fits | Fits |
| Mutt Merge | Fits | Fits | Fits | Fits | Fits | Fits |
| Yard Sweeper | Fits | Fits | Fits | Fits | Fits | Fits |
| Rhythm Craft | Fits | Fits | Fits | Fits | Pan score | Fits |

At phone width the two measures pan together inside the score. Playback, the action row and palette stay available. The provisional 400 × 650 cover fixture also uses this arrangement. Very small windows, larger custom palettes, large yards, alternative instrument controls and zoomed layouts can still require scrolling. The table does not certify every possible configuration.

## Screenshot gallery

Open a screenshot for the full viewport. The baseline is `80abd17`. Puzzles, starting positions and timer frames vary between runs.

| Game and viewport | Before | After |
| --- | --- | --- |
| Rhythm Craft 1280 × 600 | ![Rhythm Craft 1280x600 before](craft-1280x600-before.jpg) | ![Rhythm Craft 1280x600 after](craft-1280x600-after.jpg) |
| Rhythm Craft 1366 × 650 | ![Rhythm Craft 1366x650 before](craft-1366x650-before.jpg) | ![Rhythm Craft 1366x650 after](craft-1366x650-after.jpg) |
| Rhythm Craft 390 × 844 | ![Rhythm Craft 390x844 before](craft-390x844-before.jpg) | ![Rhythm Craft 390x844 after](craft-390x844-after.jpg) |
| Rhythm Craft 844 × 390 | ![Rhythm Craft 844x390 before](craft-844x390-before.jpg) | ![Rhythm Craft 844x390 after](craft-844x390-after.jpg) |
| Uno Says 1366 × 650 | ![Uno Says 1366x650 before](memory-1366x650-before.jpg) | ![Uno Says 1366x650 after](memory-1366x650-after.jpg) |
| Uno Says 844 × 390 | ![Uno Says 844x390 before](memory-844x390-before.jpg) | ![Uno Says 844x390 after](memory-844x390-after.jpg) |
| Yard Guard 844 × 390 | ![Yard Guard 844x390 before](guard-844x390-before.jpg) | ![Yard Guard 844x390 after](guard-844x390-after.jpg) |
| Hot Dog 1366 × 650 | ![Hot Dog 1366x650 before](relay-1366x650-before.jpg) | ![Hot Dog 1366x650 after](relay-1366x650-after.jpg) |
| Mutt Merge 1366 × 650 | ![Mutt Merge 1366x650 before](merge-1366x650-before.jpg) | ![Mutt Merge 1366x650 after](merge-1366x650-after.jpg) |
| Yard Sweeper 1366 × 650 | ![Yard Sweeper 1366x650 before](sweeper-1366x650-before.jpg) | ![Yard Sweeper 1366x650 after](sweeper-1366x650-after.jpg) |
| Waiting practice 1366 × 650 | ![Waiting before](practice-before.png) | ![Waiting after](practice-after.png) |
| Live Hot Dog 844 × 390 | ![Live before](live-before.png) | ![Live after](live-after.png) |

### Reproduction and play coverage

1. **Rhythm Craft** — Select Start building at 1280 × 600. Previously Submit started at y=691 and the pieces at y=782. At 1366 × 650 the notation, Submit and palette also ran below the fold. The new layout places the palette beside the score on laptops. Checked playback, selection, placement, drag, undo, partial credit, correction, successful submission, building and the next puzzle.
2. **Uno Says** — Start a game, wait for Your turn and repeat the sequence. The stacked layout put End run below short laptop screens and cut off answers at 844 × 390. The prompt and timer now sit beside the keyboard. Checked partial recall, wrong notes, timeout, replay and ending a run.
3. **Yard Guard** — Start a game at 844 × 390. The upgrade and pause rows crossed the lower edge. Reduced outer spacing keeps the staff and existing controls intact. Checked wrong and right answers, upgrades, pause, range changes, loss and Play again.
4. **Hot Dog** — Checked local setup, countdown, keyboard and touch handoffs, elimination, results, replay and canceling an exit. Local turn layout already fit. In a live class, long nicknames could push the answers below a 360 × 640 screen. The status now uses the space freed by the ready button. At 844 × 390 a single status row leaves room for the note and answers side by side.
5. **Mutt Merge** — Checked arrows, swipe, rest use, canceling a restart, a double whole and replay. The existing board and directional controls fit.
6. **Yard Sweeper** — Checked reveal, mark, keyboard movement, Rhythm Key, loss, retry, clearing the yard and offline replay. The default yard fit. The landscape cells are close together, so confirm touch accuracy on a phone.

Used pause, resume or the existing interruption dialog where offered. The untimed puzzles do not need a new pause mode.

## Hot Dog Relay

### Waiting time

A local Wrangler room for each size completed a full lap and the first handoff of lap two with independent socket seats. Every announced next player matched the following active seat, all stayed in, and the teacher default **Steady** held at 60 BPM. The accelerated clients answered after 200 ms. They verify handoffs, not human timing.

The table uses the same Worker relay logic with an injected clock. Each run has five laps, four waits per seat, all correct answers, immediate cue acknowledgements and no pauses. A wait starts when a player answers and ends when their next answer window opens. The main scenario repeats responses after 1, 2, 3 and 2 beats. The last column uses 3.75 beats every turn at Steady. Values are seconds, rounded to one decimal. Maxima are observed within these scenarios. A disconnect or pause can extend a wait further.

| Seats | Steady median / max | Classic median / max | Late responses max |
| ---: | ---: | ---: | ---: |
| 9 | 25 / 25 | 21.4 / 25 | 41.3 |
| 15 | 43 / 44 | 36.4 / 44 | 71.3 |
| 24 | 70 / 71 | 59.3 / 71 | 116.3 |
| 35 | 103 / 104 | 87 / 104 | 171.3 |

For a mixed class, start with Steady and a familiar range. Classic rose from 60 to 100 BPM over five laps at every tested size. Four beats went from 4 seconds to 2.4 seconds. The selected range stayed fixed. Classic can shorten waits but asks for faster reading and has no teacher-selected ceiling. Choose Custom for a cap. The teacher forecast now explains how the ready roster controls increases, since a hidden two-player setting previously predicted round five for Classic even with nine ready.

### Student and display checks

- **Active and on deck** — The active seat alone answers. The next seat gets a countdown and an explicit handoff instruction. Held practice keys did not submit a competitive answer.
- **Waiting** — Private practice starts automatically while others play. The invitation offers a choice between trying a note and watching. The active and next names and number ahead remain visible. Eleven local answers produced no additional room messages. Practice closes on deck and for the final three competitors.
- **Eliminated and Doghouse** — A wrong answer keeps the same prompt. Ten correct answers queue re-entry at the next lap boundary. A reload preserved progress. The last three close re-entry and clear the queue. Practice remains available, and the winner is visible when the game ends. Disabling Doghouse removed re-entry while waiting practice remained available. Correctness is counted on the client. The Worker accepts the elimination token, without receiving practice answers.
- **Scaffolding** — The chart uses the selected pitches and clef. These captures predate the [in-staff labels](../student-practice/README.md). Checked five clefs, ledger positions and grouped accidentals. Check legibility of dense chromatic ranges on school hardware.
- **Teacher and projector** — Checked readiness, skip, pause and resume, the active note, countdown, upcoming players and results. The projector receives no private answers.

## What still needs students

Keep #147 open for an unaided nine-student session and a full class. Time several waits, record missed handoffs, and observe whether students choose to watch or practice without prompting. Ask returning Doghouse players when they expect to play again. Compare the default tempo with a capped increase only after everyone knows the range. Check the projector from the back row, audio sync, keyboard focus and touch accuracy on actual devices. Record aggregate observations only. This rehearsal did not measure engagement, learning or classroom network performance.

## Validation record

The [projector capture](projector.png) and practice screens use synthetic names and local room codes. No students participated.

- Node 24.22.1, official build, `npm run check` passed with 736 tests. Chromium passed the existing activity checks for all six games.
- Run `node scripts/arcade-fit-browser-check.mjs` after a build. Repeat with `TUNO_BROWSER=firefox`. Both passed all six games at the six requested sizes and the provisional cover size, with reduced motion. The community build also passed the Chromium fit check. The check records viewport JPEGs under `dist/validation/arcade-fit-<engine>/`. It checks introductory Rhythm Craft selection, cancellation and incorrect submission as well as the initial workspace.
- A separate Chromium check used the browser's 200% tab zoom on 1366 × 650. All six reported 683 × 325 and a keyboard-visible focus target after Tab, with no page-wide horizontal overflow. Scrolling is needed at this magnification.
- Run `node classroom/relay-waits.mjs` for the clock experiment. For the socket rehearsal follow [Run locally](../../../classroom/README.md#run-locally) and run `node classroom/relay-groups.mjs` on port 8787.
- Chromium passed the classroom Hot Dog, projector, waiting practice, Doghouse, Doghouse layout, five-clef reference and Rhythm Craft rehearsals. The projector check initially read adjacent beats across two pages. It now samples concurrently, allows one 80 ms repaint interval on mismatch, and still requires matching counts on the same turn, prompt, opening and tempo. Real classroom latency remains unmeasured.
