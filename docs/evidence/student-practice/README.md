# Classroom student practice review

These are Chromium captures of an official build against an isolated local Worker. Room codes and nicknames belong to simulated sessions. Classroom observations supplied by the teacher informed this change. These checks do not measure how quickly a student understands the new controls.

## Joining the room

| Sunny Yard · 1366 × 650 | Christmas Blanket · 390 × 844 |
| --- | --- |
| ![The room nickname is the welcome heading above Choose my notes and Appearance](welcome.jpg) | ![The same student after choosing Christmas Blanket](mobile-welcome.jpg) |

## Practicing independently

[Warm-up at 1280 × 600](warmup.jpg) uses the student's selected notes. The student changed the theme and buddy after a miss. The socket, score and current note stayed the same. In Normal mode the next prompt appears immediately, so the correction names the **previous** note.

| Under the Shed · previous note | Under the Shed · correct answer |
| --- | --- |
| ![A correction stays above the notation during warm-up](correction.jpg) | ![The next correct answer replaces the correction with praise](success.jpg) |

The teacher launched practice while the picker was open. In [Classic at 1280 × 600](independent.jpg), the student can turn Note labels off. In Correct Only the note stays until the answer is right.

![Classic with staggered labels between the clef and the held target](retry.jpg)

| Classic · 400 × 650 | Classic · 844 × 390 |
| --- | --- |
| ![Portrait practice controls and correction](portrait.jpg) | ![Landscape practice with answer keys beside the staff](landscape.jpg) |

## Doghouse

| Miss · one correct | Same question answered correctly · two correct |
| --- | --- |
| ![The correction remains above the note and progress stays at one](doghouse-correction.png) | ![Praise appears over the new prompt and the meter advances](doghouse-success.png) |

![Another student at ten correct, queued for the next round after reload](doghouse-queued.png)

## Reproduce

Follow [Run locally](../../../classroom/README.md#run-locally). Run the student-practice, waiting-practice and doghouse browser tests, plus the doghouse-staff browser test for the five-clef fixtures. The student test resizes the same session across all twelve profiles. The Doghouse rehearsal uses nine isolated student contexts and verifies local answers, qualification, return on the next lap and final-three lockout.

For a classroom check, ask students to identify their nickname and choose a buddy without a hint. Check whether they can read crowded accidental groups on actual school displays and distinguish feedback about a previous note from a retry. The 400 × 650 Fold cover size remains provisional.
