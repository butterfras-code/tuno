# Playing from the edge

A student should be able to rest a hand, read the prompt and play without adjusting the browser. Give the hand a stable edge, the eyes an unobstructed staff and the shell ownership of navigation and appearance. Judge success by reach, readable musical marks, stability and finally composition. Empty illustrated space can help.

## Ownership and integration

The original note entry combined method selection with chart setup, layout preferences, resizing, pointer and keyboard routing and the settling policy. Games already reused it. A second geometry decision in the Practice stage reserved space independently of the actual bottom hand. A saved arrangement could survive rotation while the method was inactive. The dock now resolves the current context on layout and returns the reservation for that same placement.

1. Prefer the existing tuNotes `noteEntry` with fingering enabled for a written-note activity. The domain's `FingeringConfiguration` supplies the shared `HandChart` including control kind, labelled fingers, positions, keys, handedness and thumb. Keep pitch ranges, primary and alternate fingerings and correctness in the domain.
2. For another host call `createFingeringPanel(node, interaction, options)` from `src/shared/input/fingering-panel.ts` with the entry root, interaction region, enabled flag, active/paused/locked and instrument getters, token-aware submit and optional timing. Mount its node. Include the shared hand editor CSS and the existing tuNotes panel and valve presentation rules. Extract those remaining skin rules when the first other app adopts the panel.
3. Configure the chart on selection. Call sync on activation and update with prompt identity, lock and open-answer information. Forward keydown and keyup. The panel owns pointer capture, held sources, visual states, explicit Open and recognition. Never grade directly on pointerup. Reset on interruption and dispose on teardown. Leave game timing, available notes, score and feedback with the activity.
4. For edge placement, provide beforeFit to suspend play and return a resume callback. Call dock(bounds, invalidate) from layout with CSS viewport dimensions, measured top obstruction, safe insets, touch capability and minimum reading size. Keep the containing block untransformed. Reserve the returned depth once on the returned edge. Recompute on viewport, shell and method changes. Call dock() on exit. See `ui/play-surface.ts` and `music-stand.css`. An existing panel can omit this contract and continue to resize within its own rectangle.

## Fit and stability

Short landscape windows with a coarse pointer use a side grip below 500 CSS px in height. The right-hand brass index starts low, the horn uses the left edge with a separate thumb and strings retain their own order. Other contexts start at the bottom. This is a posture hypothesis. A hybrid can report touch even while typing. Reverse order leaves the musical assignments intact.

Fit to my hand supports independent diameter, pitch, nearest center and along-edge position. The editor listens for a handprint immediately. Each pointer gets a marker. A valid set of simultaneous contacts enables Apply and a new placement replaces the preview. Contacts are ordered anatomically and retain individual offsets in units of pitch. The preview and actual pads share one CSS-pixel solver. Optional Test lights pads without changing the print or submitting an answer. Apply saves and Cancel discards. Reset to automatic takes effect on Apply. Resizing closes an unfinished fit. Use fine adjustments and keyboard Test when multitouch is limited.

The solver reserves gesture margins, checks square hit boxes for separation and protects the reading minimum. For a handprint, shrink pads to 48 CSS px and spend the usual 4 px gap before moving centers. At 48 px apart adjacent pads can touch at their boundaries. On wide enough screens the shell and Practice controls can occupy the space alongside a high grip. Hosts advertise this capability through sideNavigation and supply the remaining width they need. Old saved shapes retain their original coordinate basis. It can shift, compress or decline a fit. The editor explains adjustments. If necessary the dock tries automatic, another edge and finally the original in-flow panel. Reflow waits for release or cancellation during contact. Fit changes never edit the pitch chart.

The local key `tunotes:hand-fit:v1` includes instrument, finger count, orientation, touch capability and short-landscape context. Only explicit application changes the preference. Store edge distances and spacing in CSS pixels and position along the edge as a percentage. Classroom messages, links and musical backups carry no hand geometry. Legacy panel adjustments retain their original storage. They cannot reliably distinguish a saved automatic size from a deliberate choice.

## Fingering warm-up

The first time a student uses fingerings in solo Practice, four notes come before the round: hold, change with a shared finger, lift to Open, hold again. Then the same four without the lights. Nothing is scored, saved or timed.

- `engine/fingering-warm-up.ts` holds the four notes for each instrument and the rules. Every open note follows a held one, so there is always something to lift. The first note is never open and two never come in a row.
- Held notes use the shared `FingeringPolicy` with its Practice timing. Open has its own rule here: the note has been on screen for 700 ms and every finger has been up for 120 ms, however that happened. Scored Open is unchanged.
- `persistence/fingering-warm-up.ts` decides who sees it. It opens by itself once per browser and skipping counts. A dismissed tip, a saved hand fit or arrangement, or an earlier fingering answer also counts as having used fingerings.
- It never opens by itself in a class, shared activity, demo, Challenge or game. Those keep the text tip. Try fingerings on setup replays it.
- When the rope's result screen starts a round with fingerings for the first time, the rope closes and the warm-up comes before that round. A short run of tricky notes keeps the text tip instead, and the warm-up waits for the next ordinary round. `scripts/round-outro-rehearsal.mjs` covers both.
- Input, notes and presets are saved only when the student goes on to practice. When the notes don't fit the instrument, the last screen offers a set that does beside Keep my notes.
- For four valves and strings, the hand under the pads is decoration. Short screens and a flipped arrangement leave it out, and the pad numbers and hand label carry the same information.

### Starting from the student's hand

Three-valve instruments and horn start from a resting hand (design and wording await the maintainer's approval). Four valves, strings and their drawn hand are unchanged. The lesson, its rules and its timing are the same for both.

- `shared/input/hand-reading.ts` turns fingertips into finger order, hand and screen edge. `hand-sensor.ts` collects touches that land together, in turn or as single taps, and gives every surprise a next step: too few or many fingers, a palm, or a phone that takes over. `hand-space.ts` settles the valves (48 px, clear of edges) and chooses the space for the words, staff and Uno. None of the three knows about the DOM's layout or the lesson.
- `ui/hand-first-warm-up.ts` is a full-screen modal dialog, so page controls cannot catch a resting hand. That covers the footer tools until the warm-up closes. Escape is Skip. A cancel that arrives with fingers down is a phone's back gesture and is ignored.
- Raw fingertips stay where they work. Valves move only for target size, a screen edge or music the hand would cover, and the screen says so. Each way up keeps its own spot.
- With a mouse or One finger, a valve stays down until the next note does not need it. Open therefore never needs a press.
- After at least one note, the spot goes to Practice through `offerHand`. The dock converts it with its own bounds the next time it lays out (`acceptHand`) and saves it as an ordinary fit marked `from: 'warm-up'`. It never replaces a fit the student applied, applying a fit removes the mark, and games ignore marked fits. On a sideways phone a hand near the bottom is held from the nearer side, because a strip along the bottom would clip the music. A tall hand on a small upright phone slides toward its edge to keep the staff readable. A hand at the top of the screen is not offered, because Practice has no top edge.
- `/notes/?touches` adds a readout for testing hands on real phones. It stores and sends nothing.

Add an instrument by giving it four notes that follow the open-note rule. `tests/fingering-warm-up.test.ts` checks every instrument.

## Migration inventory

| Host | Current boundary and next independent slice |
| --- | --- |
| Solo and linked Practice | Measured Music Stand. Tools gathers footer utilities and, on constrained screens, input selection. Preserve immediate answers and feedback. |
| Challenge | Same Practice view with existing timed stage. Adopt the dock separately after testing countdown, pause and restart. |
| Uno Says (memory), Yard Guard, Hot Dog Relay | Shared panel in game-owned rectangles. Migrate one at a time around sequence playback, aiming and relay timing respectively. |
| Doghouse and assigned independent games | Reuse the relevant entry and local fits. Check assignment transitions and returning to the lobby before changing reservations. |
| Classroom Practice | Shared Practice entry in the classroom frame. Reserve teacher controls and test reconnect and simultaneous teacher changes separately. Warmup explicitly requests names only. |
| Multiplayer and Pass and Play | Lane entries do not enable fingering. Decide shared-device ownership and focus before adding it. |
| Mutt Merge and Yard Sweeper | No shared fingering entry. No migration required. |

Existing game panels read a compatible personal fit and constrain it to their own bounds. They retain Move Panel and Adjust Input and may fall back to their previous layout if the fit cannot work there. Exact screen-edge placement requires adopting the dock. Avoid a general layout engine until a second activity establishes common reservation needs.

See [browser evidence and hardware checklist](../evidence/music-stand/README.md) and [musical behavior](../validation/tunotes-fingering.md).
