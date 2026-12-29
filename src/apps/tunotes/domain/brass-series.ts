import { concertToWritten, noteName } from '../../../music/pitch.ts';
import { parseSpelledPitch, type SpelledPitch } from './notation.ts';
import { parseFingering } from '../../../shared/input/fingering-code.ts';
import { fingeringFor, slideCodes, validInstrumentFingering } from './fingering.ts';
import { bandInstruments } from './presets.ts';

// Concert MIDI fundamentals, including the resting F side of a double horn.
const roots = { 'trumpet-bb':46, 'horn-f':29, trombone:34, euphonium:34, tuba:22 };
// BB♭0 is MIDI 22. Tenor brass is B♭1, trumpet is B♭2.
export const brassInstruments = bandInstruments.filter(i => i.id in roots);

function spell(midi: number): SpelledPitch {
  // The lowest four-valve pedal reaches B−1, outside stored exercise ranges.
  return { ...parseSpelledPitch(noteName(60 + midi % 12)), octave:Math.floor(midi/12)-1 };
}

/** Ideal valve intervals, without compensation or tuning adjustments. Round
 * the harmonic to the nearest tempered note only at the pitch boundary. */
export function brassPitch(id: string, code: string, partial: number) {
  const part = brassInstruments.find(i => i.id === id);
  const chart = fingeringFor(id,4);
  if (!part || !chart || !validInstrumentFingering(chart,code) || !Number.isSafeInteger(partial) || partial < 1)
    throw new RangeError('Invalid brass instrument, fingering or partial');
  const fingers = parseFingering(code).fingers;
  const triggered = !!fingers.leftThumb.length;
  const root = triggered ? roots.trombone : roots[id as keyof typeof roots];
  const valves = chart.fingers.filter(f => f.position !== 'leftThumb' && fingers[f.position].length).map(f => f.label);
  const position = id === 'trombone' ? slideCodes.indexOf(code)+1 : 0;
  const drop = position ? position-1 : valves.reduce((sum,v) => sum + [0,2,1,3,5][Number(v)]!,0);
  const concert = root - drop + Math.round(12*Math.log2(partial));
  return { written:spell(concertToWritten(concert,part.transpose)), sounding:spell(concert),
    side:id === 'horn-f' ? triggered ? 'B♭' : 'F' : undefined, valves, position, clef:part.clef, transpose:part.transpose };
}
