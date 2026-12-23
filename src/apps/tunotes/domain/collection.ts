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
} from './notation.ts';
import type { PresetSource } from './presets.ts';

/** Octave-wide overrides. Boundaries stay independent of the first/last included pitch. */
export interface Collection {
  readonly version: 1;
  readonly linked: boolean;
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
    Object.keys(raw).some((k) => !['version', 'linked', 'include', 'exclude'].includes(k))
  )
    throw Error('Invalid spelling collection.');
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
  return Object.freeze({ version: 1, linked: raw.linked, include: check(raw.include), exclude: check(raw.exclude) });
}
export const naturalAt = (i: number): WrittenPitch => ({
  letter: letters[i % 7]!,
  octave: Math.floor(i / 7),
  accidental: 0,
});
export function defaultAccidental(note: AnswerSpelling, first: WrittenPitch, key: KeySignature) {
  return first.letter === note.letter ? first.accidental : keyAccidental(note.letter, key);
}
export function included(rule: Collection, note: AnswerSpelling, base: number | undefined) {
  const id = spelling(note);
  return rule.include.includes(id) || (!rule.exclude.includes(id) && note.accidental === base);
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
  // D♯, G♯ and A♯ use their conventional flat major signatures. Spell the
  // requested root explicitly, then take the remaining degrees from that key.
  const offset = rule.linked ? letters.indexOf(key.tonic.letter) - letters.indexOf(first.letter) : 0;
  if (offset !== 0 && !(offset === 1 && first.accidental === 1 && ['D', 'G', 'A'].includes(first.letter)))
    throw Error('Unsupported tonic spelling.');
  const unique = new Map<string, WrittenPitch>();
  for (let i = diatonic(first); i <= diatonic(last); i++) {
    const root = (i - diatonic(first)) % 7 === 0;
    const pos = i + (root ? 0 : offset);
    if (pos < 0 || pos > 62) throw Error('Outside the written range.');
    const natural = naturalAt(pos);
    const base = root ? first.accidental : keyAccidental(natural.letter, key);
    for (const accidental of [-1, 0, 1] as const) {
      const note = { ...natural, accidental };
      if (offset && root) {
        const flatRoot = { ...naturalAt(i + 1), accidental };
        if (included(rule, flatRoot, undefined))
          unique.set(spelling(flatRoot) + flatRoot.octave, Object.freeze(flatRoot));
      }
      if (included(rule, note, base)) unique.set(spelling(note) + note.octave, Object.freeze(note));
    }
  }
  return [...unique.values()].sort((a, b) => chromatic(a) - chromatic(b) || diatonic(a) - diatonic(b));
}
