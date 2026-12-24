import {
  chromatic,
  diatonic,
  keyAccidental,
  letters,
  parsePitch,
  spelling,
  type WrittenPitch,
  type KeySignature,
  type AnswerSpelling,
  type Accidental,
} from './notation.ts';
import { supportedAnswer } from './answer-layout.ts';
import type { PresetSource } from './presets.ts';

/** Octave-wide overrides. Boundaries stay independent of the first/last included pitch. */
export interface Collection {
  readonly version: 1;
  readonly linked: boolean;
  readonly bulk?: readonly Accidental[];
  readonly include: readonly string[];
  readonly exclude: readonly string[];
}
export class EmptyCollection extends Error {
  constructor() {
    super('Choose at least one note in this range.');
  }
}
export const blank = (linked = true): Collection => ({ version: 1, linked, include: [], exclude: [] });
export function collectionRule(raw: Collection): Collection {
  if (
    !raw ||
    raw.version !== 1 ||
    typeof raw.linked !== 'boolean' ||
    Object.keys(raw).some((k) => !['version', 'linked', 'bulk', 'include', 'exclude'].includes(k))
  )
    throw Error('Invalid spelling collection.');
  const bulk = raw.bulk === undefined ? [] : raw.bulk;
  if (!Array.isArray(bulk) || bulk.length > 3 || new Set(bulk).size !== bulk.length ||
      !bulk.every((a) => [-1, 0, 1].includes(a))) throw Error('Invalid spelling modifiers.');
  const seen = new Set<string>();
  function check(list: readonly string[]) {
    if (!Array.isArray(list) || list.length > 21) throw Error('Invalid spelling list.');
    for (const s of list) {
      if (typeof s !== 'string' || !/^[A-G][♯♭]?$/.test(s) || seen.has(s))
        throw Error('Invalid or conflicting spelling.');
      seen.add(s);
    }
    return Object.freeze([...list]);
  }
  return Object.freeze({
    version: 1,
    linked: raw.linked,
    ...(bulk.length ? { bulk: Object.freeze([...bulk].sort()) } : {}),
    include: check(raw.include),
    exclude: check(raw.exclude),
  });
}
export const naturalAt = (i: number): WrittenPitch => ({
  letter: letters[i % 7]!,
  octave: Math.floor(i / 7),
  accidental: 0,
});
// D♯, G♯ and A♯ major have no supported signature. Use the equivalent
// flat key for intervals, then write its black keys as sharps on the notes.
export function inlineSharps(first: WrittenPitch, key: KeySignature, linked: boolean) {
  return linked && first.letter !== key.tonic.letter;
}
export function scalePitch(first: WrittenPitch, key: KeySignature, linked: boolean, degree: number): WrittenPitch {
  const sharp = inlineSharps(first, key, linked);
  const n = naturalAt(diatonic(first) + degree + Number(sharp));
  const accidental = !linked && n.letter === first.letter ? first.accidental : keyAccidental(n.letter, key);
  if (sharp && accidental === -1) return { ...naturalAt(diatonic(n) - 1), accidental: 1 };
  return { ...n, accidental };
}
export function included(rule: Collection, note: AnswerSpelling, byDefault: boolean) {
  const id = spelling(note);
  return !rule.exclude.includes(id) && (byDefault || rule.include.includes(id) || !!rule.bulk?.includes(note.accidental));
}
export function customized(rule: Collection) {
  return !!(rule.include.length || rule.exclude.length || rule.bulk?.length);
}
export function toggleModifier(rule: Collection, accidental: Accidental): Collection {
  const bulk = new Set(rule.bulk);
  if (!bulk.delete(accidental)) bulk.add(accidental);
  return collectionRule({ ...rule, bulk: [...bulk] });
}
export function toggleSpelling(rule: Collection, note: AnswerSpelling, byDefault: boolean): Collection {
  const id = spelling(note);
  const include = new Set(rule.include),
    exclude = new Set(rule.exclude);
  include.delete(id);
  exclude.delete(id);
  if (included(rule, note, byDefault)) {
    if (byDefault || rule.bulk?.includes(note.accidental)) exclude.add(id);
  } else if (!byDefault) include.add(id);
  return { ...rule, include: [...include], exclude: [...exclude] };
}
export function collectionPool(source: PresetSource, key: KeySignature, rule: Collection) {
  const first = parsePitch(source.range[0]),
    last = parsePitch(source.range[1]);
  if (
    source.content !== 'lines-and-spaces' ||
    source.editorVersion !== undefined ||
    source.keyless ||
    source.exactRange ||
    !source.key ||
    source.expansion ||
    source.ledgerBelow !== undefined ||
    source.ledgerAbove !== undefined ||
    (source.accidentals && source.accidentals !== 'key-only')
  )
    throw Error('Conflicting range settings.');
  if (rule.linked && chromatic(first) % 12 !== chromatic({ ...key.tonic, octave: 4 }) % 12)
    throw Error('Starting note must match the linked tonic.');
  const offset = rule.linked ? letters.indexOf(key.tonic.letter) - letters.indexOf(first.letter) : 0;
  if (offset !== 0 && !(offset === 1 && first.accidental === 1 && ['D', 'G', 'A'].includes(first.letter)))
    throw Error('Unsupported tonic spelling.');
  const unique = new Map<string, WrittenPitch>();
  function add(note: WrittenPitch) {
    unique.set(spelling(note) + note.octave, Object.freeze(note));
  }
  const size = diatonic(last) - diatonic(first) + 1;
  for (let i = 0; i < size; i++) {
    const base = scalePitch(first, key, rule.linked, i);
    if (base.octave > 8) throw Error('Outside the written range.');
    if (!rule.exclude.includes(spelling(base))) add(base);
  }
  // Common enharmonic tonics share a sounding span, even across B/C.
  // Keep added spellings in that same span when the staff positions shift.
  const bySound = rule.linked && first.accidental !== 0 && supportedAnswer(first);
  const next = scalePitch(first, key, rule.linked, size);
  const position = bySound ? chromatic : diatonic;
  const low = position(first), stop = bySound ? chromatic(next) : diatonic(last) + 1;
  const additions = new Set(rule.include);
  for (const accidental of rule.bulk ?? []) {
    for (const letter of letters) additions.add(spelling({ letter, accidental }));
  }
  for (const id of additions) {
    if (rule.exclude.includes(id)) continue;
    const extra = parsePitch(id.replace('♯', '#').replace('♭', 'b') + '0');
    for (let octave = 0; octave <= 8; octave++) {
      const note = { ...extra, octave };
      if (low <= position(note) && position(note) < stop) add(note);
    }
  }
  return [...unique.values()].sort((a, b) => chromatic(a) - chromatic(b) || diatonic(a) - diatonic(b));
}
