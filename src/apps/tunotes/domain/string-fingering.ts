import type { FingerName } from '../../../shared/input/fingering-code.ts';
import type { FingeringConfiguration } from './fingering.ts';
import { chromatic, parsePitch, type WrittenPitch } from './notation.ts';

// One row per stop, written pitches from lowest string to highest. The open
// row also names the four strings. Sources and limits in docs/validation/orchestral-strings.md.
type Notes = [string, string, string, string];
type Stop = `${1 | 2 | 3 | 4}${'' | '-' | '+'}`;
type BassStop = `${1 | 2 | 4}@${'half' | 'first'}`;
type Table<T extends string = Stop> = readonly [['0', ...Notes], ...[T, ...Notes][]];
const violin: Table = [
  ['0',  'G3',  'D4',  'A4',  'E5'],
  ['1-', 'Ab3', 'Eb4', 'Bb4', 'F5'],
  ['1',  'A3',  'E4',  'B4',  'F#5'],
  ['2-', 'Bb3', 'F4',  'C5',  'G5'],
  ['2',  'B3',  'F#4', 'C#5', 'G#5'],
  ['3',  'C4',  'G4',  'D5',  'A5'],
  ['3+', 'C#4', 'G#4', 'D#5', 'A#5'],
  ['4-', 'Db4', 'Ab4', 'Eb5', 'Bb5'],
  ['4',  'D4',  'A4',  'E5',  'B5'],
  ['4+', 'Eb4', 'Bb4', 'F5',  'C6'],
];
const viola: Table = [
  ['0',  'C3',  'G3',  'D4',  'A4'],
  ['1-', 'Db3', 'Ab3', 'Eb4', 'Bb4'],
  ['1',  'D3',  'A3',  'E4',  'B4'],
  ['2-', 'Eb3', 'Bb3', 'F4',  'C5'],
  ['2',  'E3',  'B3',  'F#4', 'C#5'],
  ['3',  'F3',  'C4',  'G4',  'D5'],
  ['3+', 'F#3', 'C#4', 'G#4', 'D#5'],
  ['4-', 'Gb3', 'Db4', 'Ab4', 'Eb5'],
  ['4',  'G3',  'D4',  'A4',  'E5'],
  ['4+', 'Ab3', 'Eb4', 'Bb4', 'F5'],
];
// Back extension moves 1. Forward extension moves 2, 3 and 4 as a group.
const cello: Table = [
  ['0',  'C2',  'G2',  'D3',  'A3'],
  ['1-', 'Db2', 'Ab2', 'Eb3', 'Bb3'],
  ['1',  'D2',  'A2',  'E3',  'B3'],
  ['2',  'Eb2', 'Bb2', 'F3',  'C4'],
  ['2+', 'E2',  'B2',  'F#3', 'C#4'],
  ['3',  'E2',  'B2',  'F#3', 'C#4'],
  ['3+', 'F2',  'C3',  'G3',  'D4'],
  ['4',  'F2',  'C3',  'G3',  'D4'],
  ['4+', 'F#2', 'C#3', 'G#3', 'D#4'],
];
// Simandl 1–2–4. Open strings sound an octave below this written row.
const bass: Table<BassStop> = [
  ['0',       'E2',  'A2',  'D3',  'G3'],
  ['1@first', 'F#2', 'B2',  'E3',  'A3'],
  ['2@first', 'G2',  'C3',  'F3',  'Bb3'],
  ['4@first', 'G#2', 'C#3', 'F#3', 'B3'],
  ['1@half',  'F2',  'Bb2', 'Eb3', 'Ab3'],
  ['2@half',  'F#2', 'B2',  'E3',  'A3'],
  ['4@half',  'G2',  'C3',  'F3',  'Bb3'],
];

const positions: readonly FingerName[] = ['leftIndex', 'leftMiddle', 'leftRing', 'leftLittle'];
const fingers = ['f','d','s','a'].map((key, position) => ({
  position: positions[position]!, key, label: String(position + 1), accessibleLabel: `Finger ${position + 1}`,
}));

// Preserve the authored spelling of each stop, including enharmonic alternatives.
const written = new WeakMap<FingeringConfiguration, Map<string, WrittenPitch>>();

function chart(instrument: string, table: Table<Stop | BassStop>): FingeringConfiguration {
  const strings = table[0].slice(1).map(note => parsePitch(note).letter);
  const placements = new Set<string>();
  const notes = new Map<string, WrittenPitch>();
  const pitches: Record<number, string[]> = {};
  for (const [stop, ...row] of table) {
    if (stop !== '0') placements.add(stop.split('@')[0]!);
    row.forEach((name, i) => {
      const pitch = parsePitch(name), code = `${strings[i]}:${stop}`;
      (pitches[chromatic(pitch)] ??= []).push(code);
      notes.set(code, pitch);
    });
  }
  const result: FingeringConfiguration = { instrument, strings, placements: [...placements], fingers, pitches, hand: 'left', control: 'finger' };
  written.set(result, notes);
  return result;
}

export const stringFingerings = [
  chart('violin', violin), chart('viola', viola), chart('cello', cello), chart('double-bass', bass),
] as const;

export function writtenStringPitch(chart: FingeringConfiguration, code: string) {
  return written.get(chart)?.get(code);
}

/** Written MIDI for one complete attack, or undefined outside this chart. */
export function stringPitch(chart: FingeringConfiguration, code: string): number | undefined {
  if (!chart.placements) return;
  const note = writtenStringPitch(chart, code);
  if (note) return chromatic(note);
  if (written.has(chart)) return;
  // An externally supplied chart can carry MIDI entries without authored spellings.
  for (const [midi, choices] of Object.entries(chart.pitches)) {
    if (choices.includes(code)) return Number(midi);
  }
}
