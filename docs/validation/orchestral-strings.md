# Orchestra director review · first-position strings

Please try the D-string examples below with the instrument at hand. Are these the stops you would accept from a student? Is there a placement you teach under another name? Please give the instrument, string, written note, finger and hand position for any change.

## How to read the controls

Choose a finger and play a string. With the left hand clear, play the string for its open pitch. Each new attack can repeat the same note. Lower fingers can stay down. tUno grades the resulting stop, without assessing posture, intonation, bowing or whether a whole hand frame is physically comfortable.

In the tables, `D:2-` means low second finger on D. A minus lowers the ordinary stop one semitone, a plus raises it one. Adjacent names such as G♯ and A♭ can identify the same stop. The chart uses exact octaves and equal-tempered pitch equivalence. A single-string focus limits the questions. Another string that produces the requested pitch remains a valid answer.

| Instrument | Open strings, low to high, as written | Sounding | Highest written stop |
| --- | --- | --- | --- |
| Violin | G3 D4 A4 E5 | As written | C6 with extended 4 |
| Viola | C3 G3 D4 A4 | As written | F5 with extended 4 |
| Cello | C2 G2 D3 A3 | As written | D♯4 with forward extension |
| Double bass | E2 A2 D3 G3 | E1 A1 D2 G2 | B3 in first position |

Standard four-string orchestral tuning only. The upper notes of the cello A-string Big 5 (E4) and bass G-string Big 5 (written C4 and D4) require shifts beyond these charts. The same pitches remain available for other suitable inputs.

## Violin and viola

| Semitones above open | 0 | 1 | 2 | 3 | 4 | 5 | 6 | 7 | 8 |
| --- | --- | --- | --- | --- | --- | --- | --- | --- | --- |
| Finger | Open | 1− | 1 | 2− | 2 | 3 | 3+ or 4− | 4 | 4+ |
| Written on D | D4 | E♭4 | E4 | F4 | F♯4 | G4 | G♯4 / A♭4 | A4 | B♭4 |

Try A4 both open on A and with 4 on D. Try B♭4 with low 1 on A and extended 4 on D. For F4, try ordinary 2 on D first, then low 2. Some methods call our unmarked 2 “high two”.

**For review** — Is the extra reach of 4+ appropriate to offer at this stage, particularly on viola? Would you teach other same-position substitutes beyond high 3 and low 4? The chart covers common classroom shapes and the extended fourth. It does not model every possible stretch, slide or substitution.

## Cello

| Semitones above open | 0 | 1 | 2 | 3 | 4 | 5 | 6 |
| --- | --- | --- | --- | --- | --- | --- | --- |
| Finger | Open | 1− | 1 | 2 | 3 or 2+ | 4 or 3+ | 4+ |
| Written on D | D3 | E♭3 | E3 | F3 | F♯3 | G3 | G♯3 |

Try F♯3 with ordinary 3, then 2 in a forward extension. A backward extension reaches back with 1. A forward extension moves 2, 3 and 4 together while 1 stays put. Each plus button names the stopping finger in that extended frame. It does not ask the student to stretch one finger in isolation.

**For review** — Would a shared extension cue help students recognize the whole-hand change? Should an introductory range avoid requiring extended 4?

## Double bass

| Position on D | Open | 1 | 2 | 4 |
| --- | --- | --- | --- | --- |
| Half | D3 | E♭3 | E3 | F3 |
| First | D3 | E3 | F3 | F♯3 |

Try written E3 (sounding E2) with `D:2@half` and `D:1@first`. Repeat for written F3 with 4 in half and 2 in first. Open D has the same code in either position. This uses Simandl-style 1–2–4, with 3 supporting 4. The chart has no independent 3 stop.

**For review** — Is a persistent half/first selector easy to check before each attack? Should a supported fourth be illustrated? Do local classes use another bass fingering system?

## Two-hand device trial

Try both a supported grip and a flat desk. Compare the two calibration previews with the first four notes. Check which way the index finger is assigned and use Reverse order if necessary. On bass, place four fingertips even though only 1, 2 and 4 stop notes independently.

1. On the Fold8 cover and inner screen, can the student reach each string while holding two fingers down without bracing the device awkwardly?
2. On a tablet, rest two curved rows like typing. Can the student see the staff and the selected low or high stop past their hands? Try a slight slide along the finger axis as well as landing on the marked edge.
3. On a laptop, try the same passage using the keyboard. Check simultaneous key registration and a repeated attack. Does a correction cue help without revealing the next answer?

The earlier edge-only layout caused discomfort in the maintainer's Fold8 trial. New viewport simulations check layout and events. They cannot measure grip effort, weight, real palm coverage, digitizer limits or keyboard rollover.

## Evidence and limits

* Vienna Symphonic Library documents tuning, range and notation for [violin](https://www.vsl.co.at/academy/strings/violin), [viola](https://www.vsl.co.at/academy/strings/viola), [cello](https://www.vsl.co.at/academy/strings/cello) and [double bass](https://www.vsl.co.at/academy/strings/double-bass).
* [Violin Lounge](https://www.violinlounge.com/blog/all-violin-notes-in-the-first-position-for-beginners) describes ordinary first-position choices and the low-four alternative. [Simon Fischer](https://www.simonfischeronline.com/uploads/5/7/7/9/57796211/198_intonation_-_finger_shapes.pdf) discusses finger shapes. The [University of North Texas dissertation on Herschel, p. 9](https://digital.library.unt.edu/ark%3A/67531/metadc822781/m2/1/high_res_d/dissertation.pdf#page=18) documents the extended fourth to C on the violin E string. Applying this interval across strings and to viola is a teaching choice for review.
* [Audrey Williams](https://audreywilliamsmusic.wordpress.com/2012/12/14/1st-position-cello-fingering-chart/) explains the two cello extensions and the fingers that move.
* [SCMEA’s bass chart](https://www.scmea.org/wp-content/uploads/2021/03/D34-Double-Bass.pdf) compares position systems. [Hal Leonard’s Essential Elements preview](https://www.halleonard.com/bin/CatBandOrchestraEestringbk32025.pdf#page=26) illustrates bass half position.
* The [written tables](../../src/apps/tunotes/domain/string-fingering.ts) contain every supported stop on every string. The [independent interval checks](../../tests/orchestral-charts.test.ts) start from sounding tuning, apply the catalog transposition, and check each stop in both directions. A passing calculation cannot establish teaching suitability or physical reach.
