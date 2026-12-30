# Trombone slide positions

Slide positions are offered wherever other instruments offer fingerings: Practice, Challenge, Uno Says, Yard Guard, Hot Dog Relay, shared links and the class versions of those activities. All four trombone presets use them. Activities that answer by name only, such as Multi Player and class Hot Dog, do so for every instrument.

Open **Practice → Presets / Custom → Band instruments → Trombone** and any size. Choose **Input → Fingering → Try slide positions** for an unscored four-note introduction or **Input → Fingering → Trombone** to play with the selected practice settings. The ordinary round uses the same staff, feedback, rewards, pacing, records and pause behavior as other instruments. In a class, game payloads that ask for slide positions carry the [`slide-positions-1`](../architecture/class-formats.md) format, so an older page is held instead of misreading them.

## What students are answering

[Canon P10, P11, B03–B05](../pedagogy.md) inform this mapping. Identify a position for the written pitch. A correct answer says nothing about producing the right partial or playing in tune. First is a deliberate close-in position. Trombone has no Open action. Lifting a finger cannot play first. Valve release and common-finger transitions remain specific to their instruments.

Straight B♭ tenor trombone, concert pitch in bass clef. Numbers in parentheses are partials, counting the fundamental as 1. [Matt Waters’ position chart](https://basstrombone.co.uk/resources/trombone-slide-position-chart/) lists the positions by octave. See also the [University of Mississippi chart](https://olemiss.edu/lowbrass/lowbrassmethods/charts/tromboneposition.pdf).

| Note | Primary (partial) | Also accepted (partial) |
| --- | --- | --- |
| B♭2 | 1 (2) | |
| C3 | 6 (3) | |
| D3 | 4 (3) | |
| E♭3 | 3 (3) | |
| F3 | 1 (3) | 6 (4) |
| G3 | 4 (4) | |
| A3 | 2 (4) | 6 (5) |
| B♭3 | 1 (4) | 5 (5) |

These rows cover Big 5 and 1 octave. The [chart](../../src/apps/tunotes/domain/fingering.ts) continues chromatically from E2 to B♭4 on partials 2–9 for the 1½ and 2 octave presets, with alternates from the same source. Playable partials that are too far out of tune or impractical are left out: D4 in 7, F♯4 in 7, G4 in 6 and A♭4 in 1. [Online Trombone Journal](https://www.trombone.org/articles/view.php?id=346) explains F on two partials. The [fifth partial alternates](https://basstrombone.co.uk/resources/trombone-alternate-positions/) often need a slightly shorter position. [Weidner](https://human.libretexts.org/Bookshelves/Music/Music_Performance/Brass_Techniques_and_Pedagogy_%28Weidner%29/02%3A_Instrument_Specific_Techniques_and_Pedagogies/2.03%3A_The_Trombone) explains why physical intervals increase outward and why players adjust by ear. Equal screen steps show order only. No attachment, tuning, pitch detection, treble transposition or arm-length assessment.

The [chart](../../src/apps/tunotes/domain/fingering.ts) indexes written chromatic pitch including octave, so enharmonic equivalents use the same answer (B08). The existing fingering format carries one mutually exclusive position ID in the right index control field. No other fingers or string are encoded. All seven numbers can be tried, although seventh is a first choice only for E2 and B2. An unsupported note or a range without two notes that share no position disables the choice with a reason. Keep the notes and use another method, or choose another set. Adaptive additions must be answerable. No octave folding or replacement pool.

The four-note introduction, shuffled bag and adaptive picker compare all accepted positions, including alternates. D3 and G3 share fourth position. C3 and F3 share sixth position even though F3 also takes first. Neither pair can be neighbors. Correct Only can retry the same unanswered prompt. An unchanged hold still cannot answer again.

## Rehearsal

1. In Practice and Challenge, hold 1–7 for the shared 350 ms settle. Games are timed, so a fresh correct tap or key scores on contact and anything else settles in 200 ms. Sweeping through a correct position never scores it. In Yard Guard the numbers are positions, and **Shift** with 1–6 buys upgrades. Change numbers before the delay, overlap two keys, hold through feedback, then lift. Expect a single response from the stable selection. The most recent key wins. Releasing it can reveal a held key without submitting it.
2. On touch, swipe from first toward seventh on the placement screen, or use the default. Use **Fit my hand** to repeat. Try a short swipe, diagonal, reversed direction and either side. A short stroke leaves the last usable placement. The rail fits within a reserved strip so music stays visible. Portrait and landscape layouts live separately, are shared by every activity, and last until the page reloads.
3. Slide continuously to three answers without lifting. Small jitter should not restart settling. Cross intermediate numbers, move off the rail, cancel contact, pause and rotate during an attempt. Check that stale input cannot score. The SVG follows selection immediately with interpolation disabled under reduced motion.
4. Run `npm run check` then `node scripts/notes-slide-browser-check.mjs` and `TUNO_BROWSER=firefox node scripts/notes-slide-browser-check.mjs`. `node scripts/notes-slide-games-browser-check.mjs` plays Challenge and the three games at every viewport profile. Screenshots go to `screenshots/notes-slide/`. Chromium uses emulated touch. Also rehearse the shared fingering, Open lift and warm-up checks. These are simulations.

Before adoption ask a trombonist whether to credit these alternates at each level, including the wider ranges, and how to coach sixth-position reach. Ask beginners to explain why B♭2 and F3 share first, play both at the stand, and show where the spacing differs from the screen. Observe accidental settles during a slow drag, comfort with the default reach and whether rotation needs a persistent personal layout.
