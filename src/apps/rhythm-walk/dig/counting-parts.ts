import type { Fraction } from '../../../music/fraction.ts';
import { buildCountingPlan } from '../../../music/counting/plan.ts';
import type { CountPosition } from '../../../music/counting/plan.ts';
import { defaultCountingPreferences } from '../../../music/counting/preferences.ts';
import type { CountingPreferences } from '../../../music/counting/preferences.ts';
import type { RhythmScore } from '../../../music/score.ts';
import { sameCounting } from './choice.ts';

/** The parts of a counting style a student can point at, and the choices for each. The counts always come from the
 * shared counting plan. Nothing here decides how a rhythm is counted. */
export type Part = 'style' | 'syllable' | 'rest' | 'long' | 'line' | 'dotted';
interface Option { label: string; name?: string; set: Partial<CountingPreferences>; is: (p: CountingPreferences) => boolean }
const whole = (label: string, name: string, change: Partial<CountingPreferences>): Option => {
  const set = { ...defaultCountingPreferences, ...change };
  return { label, name, set, is: p => sameCounting(p, set) };
};
export const parts: Record<Part, { title: string; options: readonly Option[] }> = {
  style: { title: 'Quick styles', options: [
    whole('1 +', 'Numbers and plus', {}), whole('1 &', 'Numbers and ampersand', { offbeat: '&' }), whole('1 te', 'Numbers and te', { vocabulary: 'syllables' }),
    whole('Starts', 'Only where notes start', { longNotes: false, includeRests: false, showDurationLine: false }),
  ] },
  syllable: { title: 'Between the beats', options: [
    { label: '+', name: 'Plus', set: { vocabulary: 'numbers', offbeat: '+' }, is: p => p.vocabulary === 'numbers' && p.offbeat === '+' },
    { label: '&', name: 'Ampersand', set: { vocabulary: 'numbers', offbeat: '&' }, is: p => p.vocabulary === 'numbers' && p.offbeat === '&' },
    { label: 'te', set: { vocabulary: 'syllables' }, is: p => p.vocabulary === 'syllables' },
  ] },
  rest: { title: 'Rests', options: [
    { label: '(1)', name: 'In parentheses', set: { includeRests: true, restAppearance: 'parentheses' }, is: p => p.includeRests && p.restAppearance === 'parentheses' },
    { label: '1̸', name: 'With a slash', set: { includeRests: true, restAppearance: 'slashes' }, is: p => p.includeRests && p.restAppearance === 'slashes' },
    { label: 'Blank', set: { includeRests: false }, is: p => !p.includeRests },
  ] },
  long: { title: 'Held beats', options: [
    { label: 'Above', set: { longNotes: true, internalAppearance: 'raised' }, is: p => p.longNotes && p.internalAppearance === 'raised' },
    { label: 'Below', set: { longNotes: true, internalAppearance: 'lowered' }, is: p => p.longNotes && p.internalAppearance === 'lowered' },
    { label: 'Level', set: { longNotes: true, internalAppearance: 'unchanged' }, is: p => p.longNotes && p.internalAppearance === 'unchanged' },
    { label: 'Off', set: { longNotes: false }, is: p => !p.longNotes },
  ] },
  line: { title: 'Connector', options: [
    { label: 'Beside', set: { showDurationLine: true, linePlacement: 'beside' }, is: p => p.showDurationLine && p.linePlacement === 'beside' },
    { label: 'Above', set: { showDurationLine: true, linePlacement: 'above' }, is: p => p.showDurationLine && p.linePlacement === 'above' },
    { label: 'Below', set: { showDurationLine: true, linePlacement: 'below' }, is: p => p.showDurationLine && p.linePlacement === 'below' },
    { label: 'Off', set: { showDurationLine: false }, is: p => !p.showDurationLine },
  ] },
  dotted: { title: 'Dotted notes', options: [
    { label: 'Start only', set: { dotted: false }, is: p => !p.dotted },
    { label: 'Every part', set: { dotted: true }, is: p => p.dotted },
  ] },
};
export function nextOption(part: Part, preferences: CountingPreferences): CountingPreferences {
  const choices = parts[part].options;
  const next = (choices.findIndex(choice => choice.is(preferences)) + 1) % choices.length;
  return { ...preferences, ...choices[next]!.set };
}

/** A place in the example that can be tapped. Positions are within the measure, in whole notes. */
export interface Spot {
  part: Part;
  measure: number;
  from: number;
  /** Set for the space between two counts. */
  to?: number;
  /** Switched off, so there is nothing drawn here. A faint mark keeps the way back. */
  off: boolean;
  /** Another part shown by the same count. */
  shows?: Part;
}
const value = (f: Fraction) => f[0] / f[1];
const near = (a: number, b: number) => Math.abs(a - b) < 1e-6;
const isBeat = (c: CountPosition) => /^\d$/.test(c.expectedToken);

export function spotsIn(source: RhythmScore, preferences: CountingPreferences) {
  const plan = buildCountingPlan(source, preferences);
  // Rests and split notes are found with those choices on, so a place stays put when its choice is off.
  const full = buildCountingPlan(source, { ...preferences, includeRests: true });
  const split = buildCountingPlan(source, { ...preferences, includeRests: true, dotted: true });
  const joined = buildCountingPlan(source, { ...preferences, includeRests: true, dotted: false });
  const spots: Spot[] = [];
  const byUnit = new Map<string, Part>();
  let holds = false;
  source.measures.forEach((bar, measure) => {
    const length = bar.meter[0] / bar.meter[1], pulse = bar.meter[1] === 8 ? 3 / 8 : 1 / 4;
    const taken: number[] = [];
    const add = (spot: Omit<Spot, 'measure' | 'off'> & { off?: boolean }) => { spots.push({ off: false, ...spot, measure }); if (spot.to === undefined) taken.push(spot.from); };
    let before = 0;
    for (const m of source.measures.slice(0, measure)) before += m.meter[0] / m.meter[1];
    for (const unit of full.units) {
      const from = value(unit.start) - before, to = value(unit.end) - before;
      if (to <= 1e-6 || from >= length - 1e-6) continue;
      if (unit.expectedRest) { byUnit.set(unit.id, 'rest'); if (from >= 0) add({ part: 'rest', from }); continue; }
      const drawn = plan.units.find(u => u.id === unit.id);
      const splits = split.units.find(u => u.id === unit.id)!.counts.length !== joined.units.find(u => u.id === unit.id)!.counts.length;
      const held: number[] = [];
      if (to - from >= pulse * 2 - 1e-6) for (let p = from + pulse; p < to - 1e-6; p += pulse) if (p >= -1e-6 && p < length - 1e-6) held.push(p);
      holds ||= held.length > 0;
      if (splits) byUnit.set(unit.id, 'dotted');
      else if (held.length) byUnit.set(unit.id, 'long');
      if (held.length && preferences.longNotes && (drawn?.durationApplicable || !preferences.showDurationLine) && held[0]! - pulse >= -1e-6) {
        add({ part: 'line', from: held[0]! - pulse, to: held[0]!, off: !preferences.showDurationLine });
      }
      const inside = splits && from >= 0 ? drawn?.counts.slice(1).filter(c => c.measure === measure) ?? [] : [];
      for (const from of held) if (!inside.some(c => near(value(c.localPosition), from))) add({ part: 'long', from, off: !preferences.longNotes });
      if (!splits || from < 0) continue;
      // The first count decides whether the note is split. The counts after it are about how they connect.
      add({ part: 'dotted', from });
      for (const count of inside) add({ part: 'line', from: value(count.localPosition), ...(isBeat(count) ? {} : { shows: 'syllable' as const }) });
    }
    for (const count of plan.counts.filter(c => c.measure === measure)) {
      const from = value(count.localPosition);
      if (isBeat(count) || ['la', 'li'].includes(count.expectedToken) || taken.some(t => near(t, from))) continue;
      add({ part: count.reasons.some(r => r === 'written-dot' || r === 'tied-eighths' || r === 'tied-sixteenth') ? 'dotted' : 'syllable', from });
    }
  });
  const available = new Set<Part>(['style', ...spots.map(s => s.part), ...spots.flatMap(s => s.shows ?? [])]);
  if (holds) available.add('long');
  if (buildCountingPlan(source, { ...preferences, showDurationLine: true }).units.some(u => u.durationApplicable)) available.add('line');
  // Map the written symbols to the same settings as their counts. Look at the
  // whole unit so a held note still works when its internal counts are off.
  const symbols: Spot[] = [];
  for (const symbol of full.symbols) {
    const measure = symbol.measure, from = value(symbol.localStart);
    const part = byUnit.get(symbol.unitId!) ?? spots.find(s =>
      s.measure === measure && near(s.from, from) && s.to === undefined)?.part;
    if (part) symbols.push({ measure, from, part, off: false });
  }
  return { spots, symbols, available };
}
