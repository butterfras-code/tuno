# Playing from the edge

A student should be able to rest a hand, read the prompt and play without adjusting the browser. Give the hand a stable edge, the eyes an unobstructed staff and the shell ownership of navigation and appearance. Judge success by reach, readable musical marks, stability and finally composition. Empty illustrated space can help.

## Ownership and integration

The original note entry combined method selection with chart setup, layout preferences, resizing, pointer and keyboard routing and the settling policy. Games already reused it. A second geometry decision in the Practice stage reserved space independently of the actual bottom hand. A saved arrangement could survive rotation while the method was inactive. The dock now resolves the current context on layout and returns the reservation for that same placement.

1. Prefer the existing tuNotes `noteEntry` with fingering enabled for a written-note activity. The domain's `FingeringConfiguration` supplies the shared `HandChart` including control kind, labelled fingers, positions, keys, handedness and thumb. Keep pitch ranges, primary and alternate fingerings and correctness in the domain.
2. For another host call `createFingeringPanel(node, options)` from `src/shared/input/fingering-panel.ts` with the entry root, enabled flag, active/paused/locked and instrument getters, token-aware submit and optional timing. Mount its node. Import `hand-dock.css` and `hand-stage.css` from the app entry, plus the existing tuNotes panel and valve presentation rules. Extract those remaining skin rules when the first other app adopts the panel.
3. Configure the chart on selection. Call sync on activation and update with prompt identity, lock and open-answer information. Forward keydown and keyup. The panel owns pointer capture, held sources, visual states, explicit Open where applicable and recognition. Never grade directly on pointerup. Reset on interruption and dispose on teardown. Leave game timing, available notes, score and feedback with the activity.
4. Provide beforeFit to hold the activity while a hand is placed and return the way back. It must restore exactly what was there, including a pause. A `class-pause` closes the hand screen before the activity pauses itself. For edge placement, call dock(bounds, invalidate) from layout with CSS viewport dimensions, measured top obstruction, safe insets, touch capability and minimum reading size. Keep the containing block untransformed. Reserve the returned depth once on the returned edge and allow for the additional right inset on upright string layouts. Recompute on viewport, shell and method changes. Call dock() on exit. See `ui/play-surface.ts` with `music-stand.css` for Practice and Challenge, and `ui/game-stand.ts` with `game-stand.css` for the games. Lay the activity out first, then call `placeFirst(begin)` before any clock starts. It returns false when there is nothing to ask, and otherwise calls `begin` when the student plays or skips.

## Orchestral strings

The [director review guide](../validation/orchestral-strings.md) describes the instrument tables. Each chart supplies its low-to-high string order and supported stopping placements. These stay fixed across questions and string focus changes. The hand panel switches to `string-surface.ts` when the chart supplies placements.

- The left hand prepares a stop. Lower fingers can remain down. The right hand plays one string per attack. An open string is an attack with no stopping finger held (B03). A second attack can repeat the same pitch (B05).
- Touch and keyboard share `string-input.ts`. Hold F, D, S or A for fingers 1 through 4. Use the key below for a low placement or above for a high placement when the chart supports one. J, K, L and semicolon play strings from lowest to highest. Bass uses 1, 2 and 4 with a visible position selector. Sticky fingers lets a mouse or one pointer prepare a stop for one attack.
- **Fit my hand** accepts four left fingertips, then four right fingertips anywhere below its toolbar, together or one at a time. A silent preview appears at the fourth contact. Lift to accept the print into the draft. A cancelled contact abandons that print. The three-dot menu contains Reverse order, Reset and the optional size, spacing and position sliders. Tap four fingertips again to reposition without opening the menu. Play or Done saves both drafts. Cancel or Skip discards them.
- The editor and activities use the same [geometry](../../src/shared/input/string-geometry.ts) and [space calculation](../../src/shared/input/string-space.ts). The shared hand reader infers an order from the four contacts (B04). Keep the individual centers and spacing in CSS pixels, including stagger. On resize, move the center of the print proportionally, cancel outstanding input and use the appropriate orientation. Saved edge fits and uncalibrated hands retain the old layout.
- Keep 48 px targets and a 4 px gap. Test candidate rectangles outside the pads and an estimated 100 px of palm coverage. Give up the palm buffer first, then shrink touch areas and finally try small displacements if necessary. The preview reports compromises. Reserve a 48 px toolbar beside the remaining music region. Test short and wide music regions independently of device orientation.
- After the last fingertip lifts, the preview offers Reverse order for eight seconds, with Undo in place. Reversing changes assignments without moving the measured points. The same action stays in the adjustment menu.
- The first exercise on an instrument that needs an altered stop offers one skippable, untimed try before scoring. An ordinary or open option within the focus makes a stop optional. The animated dot follows the fitted axis, with a stationary edge mark for reduced motion. The silent surface shares the gesture engine and accepts the corresponding key or accessible button. Continue and Skip remember the introduction locally. Interrupting it leaves it available next time. Free exploration has no round or introduction.
- The axis from index to little finger runs from low to high. An outer tap gives immediate access while a short slide lets students start at the forgiving center and adjust without lifting. Project movement onto this axis, ignore transverse motion and allow 4 px of jitter on return. Movement never starts another attack. The marks on a pad reflect altered placements across the chosen pool and focused string. Every supported placement stays available at all times, including via keyboard and switch access.
- In the skippable warm-up the prompt changes from preparing the stop to plucking when the held shape is ready. Only a new attack advances. The coach checks all equivalents first and separates string, anatomical finger and placement errors. The first placement cue and its immediate successful retry count separately from scored observations. Recurring patterns appear in the round details. No calibration data or reminders enter adaptive learning.
- The two groups reuse the hand fit store, with `-fingers` and `-strings` appended to the instrument in the local key. Each orientation and device context keeps its own settings. Earlier one-hand layouts remain intact and their introduction status still counts. The new geometry needs two reaches, so it starts with its own defaults.
- The [geometry tests](../../tests/string-geometry.test.ts) cover the calibration limits. The [Practice check](../../scripts/notes-move-hand-browser-check.mjs) compares preview and play, cancel and reload. The [games check](../../scripts/notes-games-hand-browser-check.mjs) verifies the same controls while clocks wait. Real hand reach, keyboard rollover, sticky input and the bass position selector await musician and hardware trials.

## Valve fit and stability

Short landscape windows with a coarse pointer use a side grip below 500 CSS px in height. The right-hand brass index starts low, and the horn uses the left edge with a separate thumb. Other contexts start at the bottom. This is a posture hypothesis. A hybrid can report touch even while typing. Reverse order leaves the musical assignments intact.

**Fit my hand** is the one way to place fingering controls, for every instrument and every host. The student rests a hand on the screen, lifts, tries the pads and chooses Done. On setup, choose Input → Fingering and an available instrument. During play, the hand icon travels with the pads. `hand-actions.ts` fits Open and the hand icon around the existing pad centers, including the horn thumb. It can reserve extra room without resizing the hand. If both controls cannot fit safely, they return to the input row. The trombone uses the same icon with its own swipe and default reach. `hand-mover.ts` runs the screen and `hand-stage.ts` is the same full-screen stage the warm-up uses. Nothing on it is sent to the activity, so nothing can be scored. Cancel and Escape change nothing.

- The newest hand wins, wherever it was placed: warm-up, Practice, Challenge, a game or a class. A target size someone chose outlives a new hand.
- **Place them for me**, one tap at a time, one finger, a mouse and the keyboard all reach the same result. **Adjust** (a small second step on the same screen) holds side, Reverse order, target size (48 to 124 px), spacing, distance from the edge, position along it and Reset to automatic. It is there for anyone who cannot rest every finger at once.
- **What the hand screen shows is what the student plays.** Every activity puts each pad at the same center and size, within 2 px. Both use the activity's real bounds. Practice, Challenge and the games ask for the same room, so one hand has one place everywhere.
- The game arranges itself around the hand, never the other way round. Beside or above the pads it keeps the notes, yard, clock and feedback, gives up its header, footer and spare art first, and never scrolls. On phones Yard Guard keeps Range, Sound and Return behind Pause.
- When a spot leaves too little room, the pads move on the hand screen, before Play or Done, and the screen says so. This happens to a hand near the top of an upright screen and to a hand along the bottom of a sideways phone. Nothing moves afterward unless the screen turns or changes size.
- **One introduction.** The first time an instrument is played one way up, and no hand is saved for it, `placeFirst` opens the same screen as "Rest your hand" before the clock starts. Its ways on are Play and Skip. Placing, Place them for me and skipping all count (`tunotes:hand-step:<instrument>:<fingers>:<way>`), and so does having dismissed the older text tip. Turning the phone in the middle of a round never opens it. It says that lifting plays Open. With a keyboard or mouse it opens with the pads already placed, and Play is one key away.

The solver reserves gesture margins, checks square hit boxes for separation and protects the reading minimum. For a resting hand, shrink pads to 48 CSS px and spend the usual 4 px gap before moving centers. At 48 px apart adjacent pads can touch at their boundaries. On wide enough screens the shell and Practice controls can occupy the space alongside a high grip. Hosts advertise this capability through sideNavigation and supply the remaining width they need. Old saved shapes retain their original coordinate basis. It can shift, compress or decline a fit. The hand screen explains adjustments. If necessary the dock tries automatic, another edge and finally the original in-flow panel. Reflow waits for release or cancellation during contact. Fit changes never edit the pitch chart.

The local key `tunotes:hand-fit:v1` includes instrument, finger count, orientation, touch capability and short-landscape context. Store edge distances and spacing in CSS pixels. `at` keeps the exact place along the edge in pixels for a screen of about the same length, and `along` is the percentage used otherwise. `from` records the side a hand came from when a sideways phone holds the same spot from another edge. Classroom messages, links and musical backups carry no hand geometry.

Fits saved by the earlier editor still load. So do layouts from the earlier Move Panel, Flip and resize tools (`tunotes:grip`, `tunotes:arrangement-v2`, `tunotes:finger-scale`, `tunotes:finger-position`, `tunotes:finger-spacing`). They stay in use until the student places a hand or chooses Reset to automatic. Those tools are gone.

## Fingering warm-up

The first time a student uses fingerings in solo Practice, four notes come before the round. Strings use the same two hands as the round, including a fresh attack for each open note. Valves use a hold, a change with a shared finger, a lift to Open and another hold. Nothing is scored, saved or timed. The last screen has one main button, Start Practice, and a quiet Play again.

- `engine/fingering-warm-up.ts` holds the four notes for each instrument and the rules. Every open note follows a held one, so there is always something to lift. The first note is never open and two never come in a row.
- For valves, held notes use the shared `FingeringPolicy` with its Practice timing. Open has its own rule here: the note has been on screen for 700 ms and every finger has been up for 120 ms, however that happened. Scored Open is unchanged.
- `persistence/fingering-warm-up.ts` decides who sees it. It opens by itself once per browser and skipping counts. A dismissed tip, a saved hand fit or arrangement, or an earlier fingering answer also counts as having used fingerings.
- It never opens by itself in a class, shared activity, demo, Challenge or game. Those open the hand step alone, without the lesson. **Input → Fingering → Try fingerings** on setup replays it.
- When the rope's result screen starts a round with fingerings for the first time, the rope closes and the warm-up comes before that round. A short run of tricky notes opens the hand step alone, and the warm-up waits for the next ordinary round. `scripts/round-outro-rehearsal.mjs` covers both.
- Input, notes and presets are saved only when the student goes on to practice. When the notes don't fit the instrument, the last screen offers a set that does beside Keep my notes.

### Starting from a resting valve hand

The maintainer tried the three-valve and horn version on a phone on December 26, 2026 and chose it as the main way to set up input everywhere. The four-valve layout follows the same screen and has not had a phone trial.

| Chart | Hand | Fingers resting |
| --- | --- | --- |
| B♭ trumpet, 3-valve euphonium and tuba | Right | 1 index, 2 middle, 3 ring |
| 4-valve euphonium and tuba | Right | The same, 4 little finger |
| Horn in F (double) | Left | 1 index, 2 middle, 3 ring, T thumb |

- `shared/input/hand-reading.ts` turns fingertips into finger order, hand and screen edge. `hand-sensor.ts` collects touches that land together, in turn or as single taps, and gives every surprise a next step: too few or many fingers, a palm, or a phone that takes over. `hand-space.ts` settles the valves (48 px, clear of edges) and chooses the space for the words, staff and Uno. None of the three knows about the DOM's layout or the lesson.
- The stage is a full-screen modal dialog, so page controls cannot catch a resting hand. That covers the footer tools until it closes. Escape leaves. A cancel that arrives with fingers down, or right after a touch, is a phone's back gesture and is ignored.
- Raw fingertips stay where they work. Valves move only for target size, a screen edge or music the hand would cover, and the screen says so. Each way up keeps its own spot.
- With a mouse or One finger, a valve stays down until the next note does not need it. Open therefore never needs a press.
- Leaving the warm-up saves each hand the student placed through `rememberHand`. Practice measures it again with its own bounds the next time it lays out (`acceptHand`). "Place them for me" there saves nothing. On a sideways phone a hand near the bottom is held from the nearer side, because a strip along the bottom would clip the music. A tall hand on a small upright phone slides toward its edge to keep the staff readable. A hand at the top of the screen plays the same shape from the bottom.
- `/notes/?touches` adds a readout for testing hands on real phones. It stores and sends nothing.

Add an instrument by giving it four notes that follow the open-note rule. `tests/fingering-warm-up.test.ts` checks every instrument.

## Hosts

Wherever fingering controls show, Fit my hand shows with them. A student is never left with controls in a bad spot and no way to move them.

| Host | Where a hand can go | While a hand is placed |
| --- | --- | --- |
| Solo and linked Practice | Docked | Held. A paused round stays paused. |
| Challenge | Docked | Fit pauses the clock, including during retry feedback. As with Pause, an interrupted round is unranked. |
| Uno Says, Yard Guard, Hot Dog Relay (solo, pass and play) | Docked. In the relay each instrument gets its own fit before the first beat. | Playback, game and beat are held. |
| Class Practice and Challenge | As in solo | As in solo. Eyes up closes the hand screen first and keeps the hand. |
| Independent class games | Docked, above the student bar | As in solo. |
| Class Hot Dog Relay: turns, Doghouse and private practice | Note names only (maintainer's decision, December 26, 2026) | |
| Class warm-up, class round, Multiplayer and Pass and Play lanes, Mutt Merge, Yard Sweeper | No fingering input | |
| Chromatic Tug | No fingering input. Its result screen starts a Practice round, which opens the warm-up or Practice's own button. | |

Each activity lays itself out in plain CSS from the reserved edges. There is no general layout engine.

See [browser evidence and hardware checklist](https://github.com/butterfras-code/tuno/blob/8964e7890caf3bb097877291f0117f83db3b5d01/docs/evidence/music-stand/README.md) and [musical behavior](../validation/tunotes-fingering.md).

## Fingering Explorer

The [solo Arcade sandbox](../../src/apps/tunotes/ui/fingering-explorer.ts) mounts before the student store. It has no round, target or score. Open strings show their written pitch once. Stopped notes add the string name below the pitch. Holding a string previews the individual stops on that string, following the most recent contact if strings overlap. On desktop, the regular shortcut stays beneath each finger, with high and low keys in the upper and lower corners. Touch offsets still follow the fingerboard. The shared gesture engine supplies this code from the same effective stop, sticky selection and bass position it uses when playing. A new attack settles as in tuNotes. Until then, hand changes update only the buttons. The staff keeps the last played note, even after lifting or clearing a sticky finger.

The chart builds its written reverse lookup from the original spellings. This preserves different names for the same pitch, such as high 3 and low 4 on violin. The selected part supplies the clef and transposition. Playback converts to concert pitch once and lets different strings ring independently. Fit my hand reads and saves the same two placements as Practice. The single-note lookup is specific to stopped strings.

Brass pairs the shared valve panel or slide with a [partial axis](../../src/apps/tunotes/ui/partial-axis.ts) (1–6, initially 2). The partial is the air. Holding one, by touch, mouse or key, sounds a steady note until it is let go. Valves are silent alone. A slide position held with no partial sounds by itself, on the partial last chosen, so the first thing a beginner touches makes a note. It starts at once, bends as the slide moves and stops when the slide is let go, before the slide returns to 1st. Taking a partial continues that note without a new attack and takes over the air. Letting the partial go is then silence, even with the slide still held, until the slide moves again. So a student can hold a position and tap the partial. While a partial is held, valves and the slide change the pitch of the same voice, so a student can blow and move the slide. Valves wait 65 ms to land together, and the slide follows at once. With no position held the slide returns to 1st, after the same 65 ms if a note is sounding, so moving from one key to another does not sound 1st in between. The newest partial held decides, and lifting it returns to one still held. The staff follows every change, with or without air. Losing focus, hiding the page, changing instrument or opening Fit my hand stops the air.

Only Explorer opts into live hand changes. The panel never arms a scoring prompt here. The slide accepts a second touch beside the partial rail and shares its per-orientation fit for the Explorer session. Valves use the same saved hand fit as Practice.

**Fit my hand** asks for both hands, as strings do: first the valves or slide, then a swipe for the partials. Hosts opt in with `otherHand` on the valve panel or `trombone()`. Every other host keeps the one-step screen. The partial reach is saved for each instrument and orientation, apart from the hand fit, and [`fitPartials`](../../src/apps/tunotes/engine/partial-fit.ts) keeps it clear of the first hand and the music. The axis knows nothing about pitch or sound, so another activity can pair it with its own.

[Brass series](../../src/apps/tunotes/domain/brass-series.ts) starts with the concert fundamental (B♭2 trumpet, F1/B♭1 double horn, B♭1 trombone and euphonium, B♭0 tuba). Each slide step lowers one semitone. Valves lower 2, 1, 3 and 5 semitones respectively. The harmonic interval is rounded to the nearest tempered note. Written pitch uses the selected part’s transposition on both horn sides. These are nominal pitches, including theoretical pedals and combinations outside the answer charts. Real instruments vary in response and tuning. No generated targets, scoring rules or chart entries change.
