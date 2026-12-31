# The Tuner's Dial and Trail

The Tuner has one stage with two views. **Dial** is the default. **Trail** is beside it in the strip, and the choice is remembered on this device. Both show the same pitch, target and accuracy, and the words sit in the same place, so switching moves only the gauge.

It should feel like using a tuner first. The needle, the numbers and the scale are exact and immediate. Only the buddy moves gently.

| Part | File |
| --- | --- |
| Layout for every size, shared helpers | [room.ts](../../src/ui/tuner/room.ts) |
| Curved scale, needle and paw marker | [dial.ts](../../src/ui/tuner/dial.ts) |
| Street, leash, pace, paw prints and the memory of the last notes | [trail.ts](../../src/ui/tuner/trail.ts) |
| Words, buddy, treat bar, target handle and the clock | [stage.ts](../../src/ui/tuner/stage.ts) |
| Colors for the four themes and high contrast | [tuner.css](../../src/ui/tuner/tuner.css) |
| Houses, blue house, buddy from above, glove, print and treat | [tuner-art.ts](../../src/official/ui/tuner-art.ts), with a [neutral version](../../src/shared/brand/community/tuner-art.ts) |

A gauge redraws its fixed parts only when the size, target, accuracy, buddy or view changes. On other frames it moves the needle, marker, leash and street. Colors come from CSS properties, so a theme change needs no redraw.

## Accuracy

Each preset has two limits in [tool-options.ts](../../src/music/tool-options.ts). The solid green band on the dial and the light middle of the sidewalk are where a note gets in tune. The paler green beside it and the tan border of the sidewalk are where a note already in tune is lost. Words, check mark, lit windows and treat all read `result.inTune` from the shared clock in [tuner-animation.ts](../../src/practice/tuner-animation.ts). Never compare cents again in a view.

## The target

The blue house marks the target. Drag it up to 40 cents either way to tune somewhere other than the center of a note, such as a sharp F♯ on a clarinet mouthpiece and barrel, or a lowered third in a chord.

- The scale stays true. Hints, head tilt, note choice and treat follow the target.
- Once the house is moved, words measure from it in both views: “15 cents below target”, “4 cents above target”, or “On target” only when the note rounds to the house itself. `fromTarget` in [state.ts](../../src/practice/state.ts) is the one source for the big reading, the hint, the Pitch box and the sample summary. Within 5 cents the hint says to hold steady; farther off it says which way to go, even inside the green band or on the sidewalk. With the house at 0 the usual sharp and flat return.
- A tap does nothing. Within 2.5 cents of the center it settles on the center. **Reset** appears only while it is moved.
- The handle is a slider for the keyboard: arrows move 1 cent, Page Up and Page Down 5, Home and End go to the limits.
- It survives stopping the microphone and changing views. It returns to the center when someone leaves the Tuner, and it is never saved or shared.

## Steady notes

`steadyPitch` in [pitch.ts](../../src/music/pitch.ts) keeps the note already showing until the pitch is more than 62 cents from it, measured from the target. Halfway to the next note is 50, so a pitch on the line does not flip between two names. The held note lives in the shared store, so the tool strip and Show & Tail agree. Silence lets go of it. tuNotes uses its own microphone rules and is unchanged.

## Buddies

The dial uses the same performer as before, so naps, sitting pretty, the catch and the smile are the existing drawings. `lean` on that performer tips the head with the pitch. Storybook Uno has a listening pose that faces the player. Ollie's rig bends his neck and chest with his head. The other drawings have a stiff neck, so their head turns about the middle of the skull and tucks in slightly to keep the top of the neck covered. `seat` says how to frame each drawing. Measure it again when a buddy is redrawn.

The trail draws a small dog from above. Its colors and tail markings are separate from its shape, so Uno, Percy, Trooper and Daisy share it. The nose is the tip of the needle: the buddy turns and bobs around it, so it stays on the exact pitch. The feet swing a little as the street moves. With reduced motion the buddy neither turns nor steps. Ollie has his own drawing, with upright ears, stripes, whiskers and a ringed tail that goes up in tune. He is orange in Classic. The paw prints are small and faint on purpose: the buddy and the leash are the reading, and the trail is only its memory.

**In silence the walk pauses.** While the microphone listens, the same small dog stands on the path where the last note left them, with no steps, no arrow and no reading. Before the first note they stand at the target. A gap under a quarter of a second does not stop them, and is not a new note. After a rest, the next note moves the arrow at once, and the buddy walks over to it in about a third of a second. A note in tune is the exception: they are there at once, so they never look sharp or flat while the words say it is in tune. On the way they only ever get closer to the reading. If they stood on the other side of the target, they set off from the target, so they never look sharp while the reading is flat. The last note counts whichever view heard it, and each start of the microphone puts them back at the target. The nap beside the house is only for a microphone that is off.

**Hiding the buddy takes away only the buddy.** The leash, the pitch history, the paw prints, the moving street, the check mark and the arrow stay, and follow the same rules in sound and in silence. A gold paw marker with a red point is on the leash, with its point where the nose would be. In tune the paw becomes the check mark. The Dial keeps its needle and marker too. The maintainer decided this on December 31, 2026.

**A steady note hurries them home.** While a note stays in tune, the pace builds from an ordinary walk to four and a half times that over four seconds. A new note starts from an ordinary walk. Drifting out lets the pace go within a second, and an out-of-tune buddy still walks happily: speed is a bonus and never a penalty. With reduced motion the pace never builds. The maintainer asked for this on December 30, 2026, and for more speed on December 31.

**The pitch history keeps its own time.** Trace, paw prints and sidewalk slabs pass at one rate, so the path always shows the same eight seconds or so of playing. Only the yards (houses, bushes, lawn) and the buddy's feet speed up. The slabs belong to the history because the prints lie on them: they would skate over the pavement otherwise. The grass border hides that the yards go by faster. The feet quicken less than the yards, as a dog also takes longer strides at speed. `createWalk` in trail.ts keeps the three apart as `t`, `ground` and `feet`.

## The street

Houses, mailboxes, trees, bushes and a fence are flat planes with one softer brown outline, lighter than the buddy's ink, so the pitch is seen first. No two houses match, and what stands between them changes. Leaves, tufts and light on the lawn take their colors from the `--s-*` values for each theme in [tuner.css](../../src/ui/tuner/tuner.css); winter's are frosted. Slabs vary in color and their joints bow a little. The sidewalk's long edges are the accuracy and are always straight and exact. Its width does not change when the target moves. The maintainer decided this on December 26, 2026.

## The strip in Tone

The small tuner beside the reference tone is Dial's scale laid flat, in [strip.ts](../../src/ui/tuner/strip.ts). It shares the colors, marker, house, accuracy bands and `result.inTune` with the Tuner. The house stands above the middle and never moves, because the target returns to the center when someone leaves the Tuner. There is no Trail, dragging or treat here. The buddy's portrait sits beside the strip: at the right on phones and computers, and small on the top line where the card is narrow. **Show Uno** hides it.

## Show & Tail

Show & Tail's tuner panel runs this same stage, mounted by [board/tuner.ts](../../src/board/tuner.ts), so every change to Dial, Trail, the words, the target or a buddy reaches it. The panel adds only its settings and what the Tuner's toolbar does elsewhere:

- **View**, buddy, accuracy, transposition and A4 sit in the panel's header and are saved with the board. The target is not.
- **Start mic** stands where Wake is, with or without a buddy. **Stop** sits beside the treat bar. A microphone problem is explained on the stage.
- `stageScale` in [room.ts](../../src/ui/tuner/room.ts) enlarges the whole stage for a projector and reduces it slightly in the smallest panel. Do not add board sizes to the gauges.
- Hiding or removing the panel counts as leaving the Tuner: the microphone stops and the target returns to the center. Enlarging it does not.

## Checks

`node scripts/board-tuner-browser-check.mjs` measures both views in Show & Tail from the smallest panel to a 4K projector, with the house moved and not, and exercises dragging, saved choices, every buddy and a refused microphone. It shares its measuring code with the Tuner's check below.

`node scripts/tuner-gauge-browser-check.mjs` reads the marker, needle, bands and house against the drawn ticks at every supported size, and exercises dragging, keys, reset, leaving, steady notes, overlaps, the words measured from a moved house, and the nose staying on the pitch as the buddy turns and walks. Repeat with `TUNO_BROWSER=firefox`. Run the animation, tuner control and practice visibility checks too. `node scripts/tone-strip-browser-check.mjs` does the same for Tone's strip: marker, bands, words, and nothing covering anything else.
