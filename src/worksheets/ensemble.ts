import { bandInstruments, stringInstruments } from '../apps/tunotes/domain/presets.ts';
import { chromatic, parsePitch, pitchLabel, type SpelledPitch } from '../apps/tunotes/domain/notation.ts';
import { concertToWritten, writtenToConcert } from '../music/pitch.ts';
import { fifths, transpose, type Spelling } from '../music/spelling.ts';

// Worksheet destinations only. Reuse the corresponding family's written levels.
const alto = bandInstruments.find(i=>i.id==='alto-sax')!;
const flute = bandInstruments.find(i=>i.id==='flute')!;
export const worksheetBand = [...bandInstruments,
  {...alto,id:'tenor-sax',name:'B♭ Tenor saxophone',transpose:14},
  {...flute,id:'piccolo',name:'Piccolo',transpose:-12,ranges:{...flute.ranges,full:['D4','C7']}},
] as const;
export const worksheetInstruments = [...worksheetBand,...stringInstruments];
export type Instrument = typeof worksheetInstruments[number];
export type PartKey = { tonic: Spelling; fifths: number };

// The catalog supplies semitones from sounding to written. Staff steps preserve
// diatonic spelling, including the ninth for tenor sax and the octave for bass.
type Transposing = { readonly transpose: keyof typeof steps };
type Ranged = { readonly range: readonly [string, string] };
/** What placing music in a register needs to know about a part. */
export type Registers = { readonly ranges: { readonly start: Ranged; readonly levels: readonly Ranged[]; readonly full: readonly [string, string] } };
const steps = {[-12]:-7, 0:0, 2:1, 7:4, 9:5, 12:7, 14:8} as const;
export function concertPart(pitches:readonly SpelledPitch[], key:PartKey, source:Transposing, target:Transposing) {
  // Compose the two intervals before spelling. No intermediate enharmonic
  // respelling, even when the concert key has more than seven signs.
  const interval = {
    steps: steps[target.transpose]-steps[source.transpose],
    semitones: concertToWritten(writtenToConcert(0,source.transpose),target.transpose),
  };
  const tonic = transpose({...key.tonic,octave:4},interval);
  return {key:{tonic,fifths:fifths(tonic)},pitches:pitches.map(pitch=>transpose(pitch,interval))};
}

export function octaveLabel(shift:number) {
  if (!shift) return 'Unison';
  const count=Math.abs(shift);
  return 'Sounds '+(count===1?'1 octave':count+' octaves')+(shift>0?' higher':' lower');
}

export function shiftOctaves(pitches: readonly SpelledPitch[], shift: number) {
  return pitches.map(pitch=>({...pitch, octave:pitch.octave+shift}));
}

function bounds([first,last]: readonly [string,string]) {
  const low=chromatic(parsePitch(first)), high=chromatic(parsePitch(last));
  return {low,high,width:high-low,center:(low+high)/2};
}

// Use written pitch throughout. Prefer a matching teaching range, otherwise
// center the phrase in the smallest level wide enough for the whole contour.
export function registers(pitches: readonly SpelledPitch[], instrument: Registers) {
  const ordered = [...pitches].sort((a,b)=>chromatic(a)-chromatic(b));
  const low = ordered[0]!, high = ordered.at(-1)!;
  const bottom = chromatic(low), top = chromatic(high);
  const { start, levels, full } = instrument.ranges;
  const limits = bounds(full);
  const min = Math.ceil((limits.low-bottom)/12);
  const max = Math.floor((limits.high-top)/12);
  const ranges = [start,...levels].map(level=>bounds(level.range)).sort((a,b)=>a.width-b.width);
  const reference = ranges.find(r=>r.width===top-bottom && (r.low-bottom)%12===0)
    ?? ranges.find(r=>r.width>=top-bottom) ?? limits;
  const options = [];
  for (let shift=min;shift<=max;shift++) {
    const [first,last] = shiftOctaves([low,high],shift);
    const distance = Math.abs((bottom+top)/2+12*shift-reference.center);
    // Flag the outer two semitones or a stretch beyond a major third outside the level.
    const edge = bottom+12*shift<=limits.low+1 || top+12*shift>=limits.high-1;
    const stretch = bottom+12*shift<reference.low-4 || top+12*shift>reference.high+4;
    const warning = edge ? 'Near the limit of the written range.' :
      stretch ? 'Well outside the usual practice register.' : '';
    options.push({shift, distance, label:pitchLabel(first!)+'–'+pitchLabel(last!),warning});
  }
  return options.sort((a,b)=>a.distance-b.distance || Math.abs(a.shift)-Math.abs(b.shift));
}
