import { fingeringFor } from './fingering.ts';
import { onString } from './string-practice.ts';
import {
  chromatic,
  diatonic,
  keyAccidental,
  keyNames,
  conventionalKey,
  keySignature,
  majorKey,
  parsePitch,
  parseSpelledPitch,
  pitchCode,
  spelling,
  storable,
  theoretical,
  type SpelledPitch,
  type WrittenPitch,
  type KeySignature,
} from './notation.ts';
import { step, type Collection } from './collection.ts';
import { blank, naturalAt } from './tug-edits.ts';
import {
  instrumentPresets,
  vocalPresets,
  presets,
  beyondStorage,
  doubled,
  normalizePreset,
  runningPreset,
  workingRange,
  type PresetSource,
  type Preset,
} from './presets.ts';
import { instrumentAvailability, practiceInstruments } from './input.ts';
import { movableReady } from './solfege.ts';
import { commonName } from './answer-layout.ts';

export { pitchCode };
/** The sizes on the ruler. The result screen grows a range to the same ones. */
export const stops = [5, 8, 12, 15, 22];
export const starts = Array.from({ length: 63 }, (_, i) => naturalAt(i))
  .flatMap((n) => ([-1, 0, 1] as const).map((accidental) => ({ ...n, accidental })).filter(commonName))
  .sort((a, b) => chromatic(a) - chromatic(b));
const preferred = ['C', 'Db', 'D', 'Eb', 'E', 'F', 'F#', 'G', 'Ab', 'A', 'Bb', 'B'];
export function alias(p: WrittenPitch) {
  return starts.find((n) => chromatic(n) === chromatic(p) && spelling(n) !== spelling(p));
}
export interface Span {
  first: WrittenPitch;
  size: number;
  key: KeySignature;
  rule: Collection;
}
export function bounds(p: Preset): Span {
  const first = p.collection ? parsePitch(p.range[0]) : storable(p.pool[0]!);
  const last = p.collection ? parseSpelledPitch(p.range[1]) : storable(p.pool.at(-1)!);
  return {
    first,
    size: diatonic(last) - diatonic(first) + 1,
    key: p.key,
    rule: p.collection ?? blank(!p.keyless && spelling(p.key.tonic) === spelling(first)),
  };
}
export function editable(p: Preset) {
  if (p.collection) return true;
  return (
    !p.keyless &&
    p.content === 'lines-and-spaces' &&
    p.ledgerBelow === undefined &&
    p.ledgerAbove === undefined &&
    p.accidentals === 'key-only' &&
    (!p.modifiers || (p.modifiers.length === 1 && p.modifiers[0] === 'key')) &&
    !p.availableClefs?.slice(1).length &&
    p.pool.length >= 3 &&
    p.pool.every((n, i) => diatonic(n) === diatonic(p.pool[0]!) + i && n.accidental === keyAccidental(n.letter, p.key))
  );
}
function respelledRule(span: Span, first: WrittenPitch, key: KeySignature) {
  const { rule } = span;
  if (spelling(first) !== spelling(key.tonic) || spelling(span.first) !== spelling(span.key.tonic) || !rule.linked || (!rule.include.length && !rule.exclude.length) ||
      chromatic(first) !== chromatic(span.first) || first.letter === span.first.letter) return rule;
  // Exchange both names, so an explicitly added second spelling survives the round trip.
  const pairs = new Map<string, string>();
  for (let i = 0; i < 7; i++) {
    const from = spelling(step(span.first, span.key, i));
    const to = spelling(step(first, key, i));
    pairs.set(from, to);
    pairs.set(to, from);
  }
  const swap = (id: string) => pairs.get(id) ?? id;
  return { ...rule, include: rule.include.map(swap), exclude: rule.exclude.map(swap) };
}
export function move(span: Span, first: WrittenPitch, size = span.size): Span {
  // The key keeps the spelling of the start. G♯ gives G♯ major and never borrows the signature of A♭.
  const key = span.rule.linked ? majorKey(first) : span.key;
  const safe = 63 - diatonic(first);
  if (safe < 3) return span;
  return { first, key, rule: respelledRule(span, first, key), size: Math.min(safe, Math.max(3, size)) };
}
export function shift(span: Span, steps: number, size = span.size): Span {
  if (!steps) return move(span, span.first, size);
  const max = naturalAt(63 - Math.min(63, Math.max(3, size)));
  const midi = Math.max(
    12,
    Math.min(chromatic(max) + (commonName({ ...max, accidental: 1 }) ? 1 : 0), chromatic(span.first) + steps),
  );
  const candidates = starts.filter((n) => chromatic(n) === midi && diatonic(n) + size <= 63);
  const first =
    candidates.find((n) => pitchCode(n).slice(0, -1) === preferred[midi % 12]) ?? candidates[0] ?? span.first;
  return move(span, first, size);
}
export function changeKey(span: Span, key: KeySignature, center = chromatic(span.first)): Span {
  if (!span.rule.linked) return { ...span, key };
  const first = Array.from({ length: 9 }, (_, octave) => ({ ...key.tonic, octave }))
    .filter((n) => diatonic(n) + span.size <= 63)
    .sort((a, b) => Math.abs(chromatic(a) - center) - Math.abs(chromatic(b) - center))[0];
  return first ? { ...span, first, key, rule: respelledRule(span, first, key) } : span;
}
/** `steps` along the 15 key signatures. A key past seven signs steps back to the nearest of them, and never further out. */
export function stepKey(key: KeySignature, steps: number): KeySignature {
  const next = key.fifths + steps;
  return theoretical(key) && Math.abs(next) > Math.abs(key.fifths) ? key : keySignature(keyNames[Math.min(7, Math.max(-7, next)) + 7]!);
}
export function rangeSource(base: PresetSource, span: Span): PresetSource {
  const { first, size, key, rule } = span;
  const last = naturalAt(diatonic(first) + size - 1);
  const high =
    (size - 1) % 7
      ? { ...last, accidental: keyAccidental(last.letter, key) }
      : { ...last, accidental: first.accidental };

  return {
    id: workingRange,
    name: 'Custom', // Normalization names the resolved pool, including any overrides.
    clef: base.clef,
    ...(base.instrument ? { instrument: base.instrument } : {}),
    content: 'lines-and-spaces',
    accidentals: 'key-only',
    range: [pitchCode(first), pitchCode(high)],
    key,
    // Without a key that uses 𝄪, a removed F𝄪 changes nothing, so it is dropped.
    // A changed copy of a saved range is an unsaved one. `storedForm` gives it a version when it leaves the dialog.
    collection: theoretical(key) ? { ...rule, version: 1 } : { ...rule, version: 1, exclude: rule.exclude.filter(name => !doubled(name)) },
  };
}
/** The range that Custom starts from. It edits stored ranges, so G♯ major opens as A♭ major. */
export function storedSource(source: PresetSource): PresetSource {
  if (!beyondStorage(source)) return source;
  const span = bounds(runningPreset(source)), other = theoretical(span.key) && span.rule.linked ? alias(span.first) : undefined;
  const { first, size, key, rule } = other ? move(span, other) : { ...span, key: conventionalKey(span.key) };
  const kept = { ...rule, include: rule.include.filter(name => !doubled(name)) };
  const result = (rule: Collection) => rangeSource(source, { first, size, key, rule });
  try { normalizePreset(result(kept)); return result(kept); }
  catch { return result(blank(rule.linked)); }
}
export function startingPreset(id: string) {
  const catalog =
    instrumentPresets.find((p) => p.instrument === id) ??
    vocalPresets.find((p) => p.instrument === id) ??
    presets.find((p) => p.id === id + '-lines-and-spaces');
  if (!catalog) throw Error('Choose a supported part.');
  if (!catalog.instrument) return normalizePreset(rangeSource(catalog, { ...bounds(catalog), rule: blank(false) }));
  if (id === 'vocal-soprano') {
    const first = parsePitch('F4');
    return normalizePreset(rangeSource(catalog, { first, size: 5, key: keySignature('F'), rule: blank() }));
  }
  return catalog;
}
export function availableMethods(p: Preset, expansion: readonly (readonly SpelledPitch[])[] = []) {
  const methods = new Map<string, string>();
  if (movableReady(p, expansion)) methods.set('movable-do', 'Movable do');
  methods.set('names', 'Note names');
  methods.set('fixed-do', 'Fixed do');
  for (const item of practiceInstruments) {
    if (item.instrument && item.instrument !== p.instrument) continue;
    if (instrumentAvailability(item, p).disabled) continue;
    if (!item.instrument) methods.set(item.value, 'Piano keys');
    else if (item.instrument === 'trombone') methods.set(item.value, 'Slide positions');
    else if (item.instrument === 'tuba' || item.instrument === 'euphonium') methods.set(item.value, item.valves + 'V fingers');
    else methods.set(item.value, 'Fingerings');
  }
  methods.set('mic', 'Mic');
  return methods;
}
export function defaultMethod(p: Preset) {
  const available = availableMethods(p);
  if (p.instrument?.startsWith('vocal-') && available.has('movable-do')) return 'movable-do';
  return (
    practiceInstruments.find((i) => i.instrument && i.instrument === p.instrument && available.has(i.value))?.value ??
    'names'
  );
}

/** Start on the chosen open string. Keep as much of its Big 5 as this position covers. */
export function stringRange(instrument: string, string: string) {
  const base = presets.find(p => p.instrument === instrument && p.id.includes('-starter') && p.range[0][0] === string);
  const chart = fingeringFor(instrument);
  if (!base || !chart?.strings?.includes(string)) throw Error('Choose a string on this instrument.');
  const end = base.pool.findIndex(p => !onString(chart, p, string));
  return end < 0 ? base : normalizePreset(rangeSource(base, { ...bounds(base), size: end }));
}
