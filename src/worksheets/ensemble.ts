import type { instruments } from '../apps/tunotes/domain/presets.ts';
import { chromatic, parsePitch, pitchLabel, type SpelledPitch } from '../apps/tunotes/domain/notation.ts';

export type Instrument = typeof instruments[number];
export function shiftOctaves(pitches: readonly SpelledPitch[], shift: number) {
  return pitches.map(pitch=>({...pitch, octave:pitch.octave+shift}));
}

function bounds([first,last]: readonly [string,string]) {
  const low=chromatic(parsePitch(first)), high=chromatic(parsePitch(last));
  return {low,high,width:high-low,center:(low+high)/2};
}

// Use written pitch throughout. Prefer a matching teaching range, otherwise
// center the phrase in the smallest level wide enough for the whole contour.
export function registers(pitches: readonly SpelledPitch[], instrument: Instrument) {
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
