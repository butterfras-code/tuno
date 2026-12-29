import { add, compare, divide, fraction } from '../../../music/fraction.ts';
import type { Fraction } from '../../../music/fraction.ts';
import { deriveMeasure } from '../../../music/measure.ts';
import { buildCountingPlan } from '../../../music/counting/plan.ts';
import { duration, note, score } from '../../../music/measure.ts';
import type { RhythmEvent, RhythmMeasure } from '../../../music/measure.ts';
import type { RhythmScore, WrittenNote } from '../../../music/score.ts';
import { countingExample } from '../shared/counting-example.ts';
import { exampleChoices, generationIssue, ingredients, reachableSymbols, selectedMeters, sixteenthPatterns } from '../shared/generation.ts';
import type { GenerationSettings } from '../shared/generation.ts';
import { meterPolicy, syncopated } from '../shared/meter.ts';
import type { CountMeter } from '../shared/meter.ts';
import { readableRestPlacement } from '../shared/notation-policy.ts';
import { elementsOf, keyOf, layersOf } from './layers.ts';
import { isOut, settingsOf, toggle } from './choice.ts';
import type { Choice } from './choice.ts';
import type { FindKey } from './layers.ts';

const same = (a: RhythmEvent, b: RhythmEvent) => a.kind === b.kind && a.type === b.type && (a.dots ?? 0) === (b.dots ?? 0) && Boolean(a.timeModification) === Boolean(b.timeModification);
/** Whether the level itself could write this bar. */
function writable(settings: GenerationSettings, { meter, notes }: RhythmMeasure, bar: number): boolean {
  const choices = exampleChoices(settings, meter.join('/') as CountMeter);
  const from = (index: number, position: ReturnType<typeof fraction>, used: number): boolean => index === notes.length ||
    choices(position, used, bar).some(({ events, length, sync }) => events.every((e, i) => notes[index + i] && same(e, notes[index + i]!)) &&
      from(index + events.length, add(position, length), used + sync));
  return from(0, fraction(0), 0);
}
/** The shared worked example. Where the level uses dotted quarters and the example has none, one opens its last bar,
 * because the dotted choice is a common reason to change the counting. */
export function digExample(settings: GenerationSettings): RhythmScore {
  const { source } = countingExample(settings), bars = source.measures;
  if (!settings.ingredients.includes('dotted-quarter') || bars.some(b => b.meter[1] === 8 || b.notes.some(n => n.dots && n.type === 'quarter'))) return source;
  const last = bars.at(-1)!, half = fraction(1, 2);
  const free = last.notes.filter((n, i) => n.kind !== 'rest' && !n.dots && !n.timeModification && !n.tieNext && !last.notes[i - 1]?.tieNext && ['quarter', 'eighth', 'half'].includes(n.type));
  for (const order of [['quarter', 'eighth'], ['eighth', 'quarter'], ['half']]) {
    const spare = new Set<RhythmEvent>(); let sum = fraction(0);
    for (const n of order.flatMap(type => free.filter(f => f.type === type))) {
      const next = add(sum, duration(n));
      if (compare(next, half) <= 0) { spare.add(n); sum = next; }
    }
    if (compare(sum, half)) continue;
    const bar = { meter: last.meter, notes: [note('quarter', { dots: 1 }), note('eighth'), ...last.notes.filter(n => !spare.has(n))] };
    if (writable(settings, bar, 1)) return score([...bars.slice(0, -1), bar]);
  }
  return source;
}

/** Where something is drawn in the example. Positions are within the measure, in whole notes. */
export interface Mark { measure: number; from: number; to: number; meter?: true }
export interface Featured {
  source: RhythmScore;
  marks: readonly Mark[];
  /** Whether everything asked for can turn up in an exercise. `measures` says how many would make room. */
  fits: true | false | { measures: number };
}
const idOf = (key: FindKey) => key.slice(key.indexOf(':') + 1);
const onBeat = (position: Fraction, pulse: Fraction) => divide(position, pulse)[1] === 1;
const meterOf = (bar: RhythmMeasure) => bar.meter.join('/') as CountMeter;
/** Whether notes starting here show this. A tie or a time signature is not about one place. */
function holds(key: FindKey, events: readonly RhythmEvent[], position: Fraction, meter: CountMeter): number {
  const { pulse } = meterPolicy(meter), first = events[0]!, id = idOf(key);
  if (key.startsWith('ingredient:')) {
    const event: RhythmEvent = ingredients.find(i => i.id === id)!.event;
    return same(first, event) ? first.timeModification ? onBeat(position, pulse) ? 3 : 0 : 1 : 0;
  }
  if (key.startsWith('pattern:')) {
    const pattern = sixteenthPatterns.find(p => p.id === id)!.events;
    return onBeat(position, pulse) && pattern.every((e, i) => events[i] && same(events[i]!, e)) ? pattern.length : 0;
  }
  if (first.timeModification) return 0;
  if (key === 'rule:syncopation') return first.kind !== 'rest' && syncopated(position, duration(first), pulse) ? 1 : 0;
  return key === 'rule:allowUnintuitiveNotation' && first.kind === 'rest' && !readableRestPlacement(first, position, meter) ? 1 : 0;
}
function markIn(key: FindKey, bar: RhythmMeasure, measure: number): Mark | null {
  const meter = meterOf(bar);
  if (key.startsWith('meter:')) return idOf(key) === meter ? { measure: 0, from: 0, to: 0, meter: true } : null;
  const starts = deriveMeasure(bar).events.map(e => e.start), at = (i: number) => starts[i]![0] / starts[i]![1];
  for (let i = 0; i < bar.notes.length; i++) {
    // A written continuation cannot demonstrate an offbeat attack.
    if (key === 'rule:syncopation' && bar.notes[i - 1]?.tieNext) continue;
    const count = key === 'rule:ties' ? bar.notes[i]!.tieNext && bar.notes[i + 1] ? 2 : 0 : holds(key, bar.notes.slice(i), starts[i]!, meter);
    if (count) return { measure, from: at(i), to: at(i + count - 1) };
  }
  return null;
}
const shows = (key: FindKey, bar: RhythmMeasure) => markIn(key, bar, 0) !== null;

/** What can turn up in an exercise, by the generator's own rules. */
function reachable(settings: GenerationSettings, asked: readonly FindKey[]): ReadonlySet<FindKey> {
  const found = new Set<FindKey>();
  for (const meter of selectedMeters(settings)) {
    if (generationIssue({ ...settings, meters: [meter] })) continue;
    found.add(`meter:${meter}`);
    // A tie needs four attacks left, so four quarters alone have none to spare.
    if (settings.ties && (settings.measures > 1 || settings.sixteenthPatterns?.length || settings.ingredients.includes('eighth'))) found.add('rule:ties');
    for (const id of reachableSymbols(settings, meter, ({ events, position }) => asked.filter(key => {
      let at = position;
      return events.some((e, i) => { const here = holds(key, events.slice(i), at, meter); at = add(at, duration(e)); return here; });
    }))) if (id.includes(':')) found.add(id as FindKey);
  }
  return found;
}
/** Try only changes a student can actually make, including any automatic meter dependencies. */
export function helpfulAddition(choice: Choice, key: FindKey): string | undefined {
  const asked = elementsOf(key);
  for (const find of layersOf(choice.track, choice.scope).flatMap(layer => layer.lines.flat())) {
    const candidate = keyOf(find);
    if (isOut(choice, candidate)) continue;
    const next = toggle(choice, candidate);
    if (next.refused) continue;
    const settings = settingsOf(next.choice);
    if (generationIssue(settings)) continue;
    const possible = reachable(settings, asked);
    if (asked.every(part => possible.has(part))) return find.name.toLowerCase();
  }
}

/** One bar the level could write, showing as much of what is wanted as possible. It walks every place a note can go and
 * keeps the plainest way to show each combination. The extra one gives way only to the last thing wanted. */
function barWith(settings: GenerationSettings, meter: CountMeter, wanted: readonly FindKey[], extra: FindKey | undefined): { meter: RhythmMeasure['meter']; notes: readonly WrittenNote[] } | null {
  const policy = meterPolicy(meter), choices = exampleChoices(settings, meter), keys = extra ? [...wanted, extra] : wanted;
  const tie = keys.indexOf('rule:ties'), needAttack = keys.includes('rule:syncopation');
  interface Way { at: Fraction; used: number; mask: number; cost: number; notes: readonly RhythmEvent[]; last: Fraction | null }
  const open: Map<string, Way>[] = [], order: Fraction[] = [], done: Way[] = [];
  const put = (way: Way) => {
    if (compare(way.at, policy.length) >= 0) { done.push(way); return; }
    let i = order.findIndex(at => !compare(at, way.at));
    if (i < 0) { i = order.push(way.at) - 1; open.push(new Map()); }
    const id = `${way.used}:${way.mask}:${tie >= 0 && way.last ? way.last.join('/') : ''}`, known = open[i]!.get(id);
    if (!known || way.cost < known.cost) open[i]!.set(id, way);
  };
  put({ at: fraction(0), used: 0, mask: 0, cost: 0, notes: [], last: null });
  while (order.length) {
    const next = order.reduce((best, at, i) => compare(at, order[best]!) < 0 ? i : best, 0), [ways] = open.splice(next, 1); order.splice(next, 1);
    for (const way of ways!.values()) for (const { events, length, sync } of choices(way.at, way.used, 1)) {
      let { mask } = way, notes = [...way.notes], at = way.at, cost = way.cost, last = way.last;
      for (const [i, event] of events.entries()) {
        keys.forEach((key, k) => { if (holds(key, events.slice(i), at, meter)) mask |= 1 << k; });
        const before = notes.at(-1), tied = tie >= 0 && !(mask >> tie & 1) && before && last && before.kind !== 'rest' && event.kind !== 'rest' && !before.timeModification && !event.timeModification
          && !(needAttack && syncopated(at, duration(event), policy.pulse))
          && !syncopated(last, add(duration(before), duration(event)), policy.pulse);
        if (tied) { mask |= 1 << tie; notes = [...notes.slice(0, -1), { ...before, tieNext: true }]; }
        notes.push(event); last = at; at = add(at, duration(event));
        cost += .35 + (event.kind === 'rest' ? .2 + 6 * duration(event)[0] / duration(event)[1] + Number(notes.length === 1) + 2 * Number(before?.kind === 'rest') : 0);
      }
      put({ at: add(way.at, length), used: way.used + sync, mask, cost, notes, last });
    }
  }
  const worth = (way: Way) => keys.reduce((sum, _, k) => sum + (way.mask >> k & 1 ? k < wanted.length ? 4 : 4 * wanted.length - 1.5 : 0), -way.cost);
  const best = done.filter(way => way.mask).sort((a, b) => worth(b) - worth(a))[0];
  return best ? { meter: policy.meter, notes: best.notes.map(event => note(event.type, event)) } : null;
}
const without = (settings: GenerationSettings, keys: ReadonlySet<FindKey>): GenerationSettings =>
  ({ ...settings, ingredients: settings.ingredients.filter(id => !keys.has(`ingredient:${id}`)) });

/** The example with something new in it. The shared example stays when it already shows it. Otherwise one bar makes way
 * for a bar that does, and a bar with a tie is kept. */
export function featuredExample(settings: GenerationSettings, finds: readonly FindKey[]): Featured {
  const asked = [...new Set(finds.flatMap(elementsOf))];
  const all = settings.ingredients.filter(id => !['sixteenth', 'dotted-eighth'].includes(id)).map((id): FindKey => `ingredient:${id}`);
  const can = reachable(settings, [...new Set([...asked, ...all])]), never = new Set(all.filter(key => !can.has(key)));
  // A level keeps its own example. A mix shows only what can turn up.
  const usable = settings.teachingPreset?.customized === false ? settings : without(settings, never);
  const base = digExample(usable), wanted = asked.filter(key => can.has(key));
  let fits: Featured['fits'] = wanted.length === asked.length;
  if (!fits) {
    const measures = [1, 2, 3, 4].find(measures => { const more = { ...settings, measures }; const room = reachable(more, asked); return measures > settings.measures && asked.every(key => room.has(key)); });
    if (measures) fits = { measures };
  }
  const home = meterOf(base.measures[0]!), only = wanted.length === 1 && wanted[0]!.startsWith('meter:') ? idOf(wanted[0]!) as CountMeter : undefined;
  const notes = wanted.filter(key => !key.startsWith('meter:')), count = (source: RhythmScore) => notes.filter(key => source.measures.some(bar => shows(key, bar))).length;
  let source = base, most = only && only !== home ? -1 : count(base);
  // When the worked example already has the right rhythm under a tie, expose
  // that attack in place. Keep both bars in order and leave other ties alone.
  if (!most && notes.length === 1 && notes[0] === 'rule:syncopation') {
    const bars = base.measures.map(bar => {
      const events = deriveMeasure(bar).events;
      return { ...bar, notes: bar.notes.map((n, i) => {
        const next = events[i + 1];
        return n.tieNext && next && holds('rule:syncopation', [next.written], next.start, meterOf(bar))
          ? { ...n, tieNext: false } : n;
      }) };
    });
    source = score(bars); most = count(source);
  }
  for (const meter of only ? [only] : [home, ...selectedMeters(usable).filter(m => m !== home)]) {
    if (most === notes.length) break;
    try {
      const start = meter === home ? base : digExample({ ...usable, meters: [meter] });
      const bars = start.measures, kept = bars.find(bar => bar.notes.some(n => n.tieNext)) ?? bars[0]!;
      const dot: FindKey = 'ingredient:dotted-quarter', keepsDot = base.measures.some(bar => shows(dot, bar)) && !shows(dot, kept) && !notes.includes(dot);
      const made = count(start) < notes.length ? barWith(settings.figureProfile ? settings : without(settings, never), meter, notes.filter(key => !shows(key, kept)), keepsDot ? dot : undefined) : null;
      const next = made ? score([kept, made]) : start;
      buildCountingPlan(next);
      if (count(next) > most) { source = next; most = count(next); }
    } catch { /* This time signature cannot be written with these notes. */ }
  }
  const marks = wanted.flatMap(key => {
    for (let i = source.measures.length - 1; i >= 0; i--) { const mark = markIn(key, source.measures[i]!, i); if (mark) return [mark]; }
    return [];
  });
  return { source, marks, fits };
}
