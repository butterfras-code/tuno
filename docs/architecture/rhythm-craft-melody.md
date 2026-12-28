# Rhythm Craft melodic mode

An optional mode, off by default. Students place the same rhythm pieces at pitches on a staff and hear what they built. This is a prototype for hands-on review. Justin has settled some teaching choices below; the rest stay open, and the [Pedagogical Design Canon](../pedagogy.md) has not been changed for it.

Relevant principles: P01, P02, P03, P06, P10, P11 and P12. Relevant behaviors: B02, B06, B07 and B08.

## Boundaries

- `puzzle.melody` turns the mode on for a puzzle. Without it, the rhythm-only game runs as before, apart from the shared tap behavior below. View code checks the puzzle, never the setting.
- The setting, pitch labels and note sounds live in `tuno:rhythm-craft:melody`. The mode is not part of `CraftConfig`, so activity links and classes cannot carry it.
- The note range is not stored by Rhythm Craft. `melody-range.ts` puts tuNotes' own [Chromatic Tug](chromatic-tug.md), with its presets and store, in a window and reads the result. **Apply** saves the draft, as **Start** does in tuNotes. **Cancel** and Escape drop it. Changing the range here changes it in tuNotes, and the reverse.
- Rhythm level and note range are separate choices.
- Solo play only. Classes, class practice and assigned puzzles hide the mode.
- The picker's styles moved from tuNotes' stylesheet to `tunotes/ui/range-picker.css`, which tuNotes, worksheets and Uno234 load. A page outside tuNotes wraps the picker in `.range-picker-host`.

| File in `src/apps/rhythm-craft/` | Job |
| --- | --- |
| `melody.ts` | Range snapshot, melody generation, spelling, snapping and drag intent. No DOM. |
| `melody-blueprint.ts` | Blueprint geometry, labels and volume |
| `melody-staff.ts` | Five-line staff, ledger lines, accidentals, beams and ties |
| `melody-check.ts` | Pitch feedback on top of the rhythm validator |
| `melody-range.ts`, `melody-settings.ts` | The suite's range, and this mode's own settings |

## Melody

The rhythm engine runs first and does not know about pitch. `generateMelody` then gives one pitch to each attack, so tied notes share it and rests have none. It uses only enabled notes. It favors steps, allows some repeats and skips, turns back after a leap and tends to end on the key note. Each puzzle stays in about an octave of a wide range, and other puzzles visit the rest. Within a puzzle, one sound has one spelling: the key's own, then the plainest.

A range that reads several clefs gets one clef per puzzle, in proportion to the notes each clef carries.

## Blueprint

One half step is one unit and every block is two units tall. A half step overlaps by half, a whole step meets edge to edge, a minor third leaves half a block and a major third leaves a full block. Guides mark the notes of the range; a dashed guide marks the key note.

- **Scale.** One scale serves the whole range, so an interval looks the same in every measure. Up to about two octaves fit in the usual height. A half step never drops below 5.2 drawing units, so a wider range makes a taller blueprint instead of thinner blocks. Displays of at least 1600×900 grow every interval by 35%. The cost: a three-octave blueprint can need scrolling on a Chromebook.
- **Volume.** Height now means pitch, so volume uses shade plus a four-bar meter where the level changes.
- **Pitch labels.** Off by default. The button redraws labels only. Labels use the octave number when the range is wider than an octave, and sit above blocks that are too short to hold them.

## Writing on the staff

- **Placing.** A held piece previews as a real note, snapped to the nearest enabled line or space. The note sounds on release. Pausing during a drag also sounds it. On touch, the note floats above the finger.
- **Moving.** A drag changes time, pitch or both. Each direction locks until the pointer clearly goes that way, so a sideways move keeps its pitch and a vertical move keeps its beat.
- **Changing length.** Dropping another value on or within a step of a note keeps the pitch. Farther away, the preview shows the new pitch.
- **Ties.** A tie needs one pitch. Tied notes then change pitch together.
- **First pitch.** A dashed notehead marks the first pitch until something stands there. It has no stem, flag or fill and is the same for every note value, so it does not give away the length.
- **Tap.** Tapping a placed piece selects it in both modes, and Remove is in the row below the staff. Melodic mode also sounds the note and adds ▼ and ▲.
- **Keyboard.** Arrow keys move the note. Shift with up or down changes its accidental. Delete removes it.

### Accidentals

A plain drop never asks about accidentals. It takes the accidental already in force in the measure, then the key signature, then the nearest enabled spelling. When the range enables more than one spelling on that line or space, the row offers ♭ ♮ ♯ for the selected note, and only the enabled ones. Diatonic ranges never show those buttons. Every enabled spelling can be reached, so no selected note is dropped silently.

Two other designs were rejected. Dragging by half steps makes a line or space mean several things while the hand is moving. Accidental pieces in the palette add a second drag to each altered note and suggest that a sharp has its own duration.

## Feedback

The summary names the kind of difference: pitch with the rhythm right, rhythm with the pitches in order, or where notes start, how long they last, rests and ties. It marks the place and points back to listening. It never names the right note.

## Decided with Justin (December 27, 2026)

- **Enharmonic answers count.** This is an ear-training tool, and F♯ or G♭ is a question of theory. Either spelling matches the block, and a finished puzzle turns the difference into a teaching moment: “Same sound! G♭ and F♯ are two names for one pitch. This blueprint writes F♯.” Note Names keeps its own rule (B02).
- **Tap means the same in both modes.** It selects.
- **Notes snap to the student's own range.** This prevents dead ends and also hides one kind of mistake.
- **The first pitch is marked** without giving away its length.

The optional [Listen First](rhythm-craft-listen-first.md) setting starts the blueprint rolled up and opens it in layers. [Perform](rhythm-craft-perform.md) lets the student play the rhythm at any point.

## Open decisions

1. **Labels and rewards.** Labels do not change what a puzzle earns.
2. **Classes.** Sharing or assigning melodic puzzles needs a new versioned [class format](class-formats.md).

## Checks

```sh
node --test tests/rhythm-craft-melody.test.ts
npm run test:browser -- --check rhythm-craft-melody-browser-check.mjs
```

The browser check solves a puzzle from the drawn blueprint with a real pointer and verifies the sounding pitches for a B♭ trumpet. Physical touchscreens and students remain untested.
