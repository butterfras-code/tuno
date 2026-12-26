/** Reader for ranges with individual note choices, version 1. Nothing in the released app creates one yet.
 * saved-range.ts reads version 2, from saved work only.
 *
 * A collection keeps a configured span and key, then adds or removes spellings in every octave.
 * The notes it resolves to are part of the format: the same stored source must always give the same written
 * notes in the same order. Changing that needs a new version. See docs/architecture/range-collections.md.
 */
import { chromatic, diatonic, keyAccidental, letters, parseSpelledPitch, pitchLabel, spelling, type Accidental, type KeySignature, type SpelledPitch, type WrittenPitch } from './notation.ts';
import { commonName } from './answer-layout.ts';
import type { PresetSource } from './presets.ts';
import { UnknownFormat } from './unknown-format.ts';

export interface Collection {
  /** 2 only in a range from saved work: a key past seven signs, or added doubles. */
  readonly version: 1 | 2;
  /** The start is the tonic. Unlinked, the start is any note and only the signature sets the others. */
  readonly linked: boolean;
  /** Adds every natural, sharp or flat spelling inside the span. */
  readonly bulk?: readonly Accidental[];
  /** Spellings without an octave, such as F♯. A removed spelling wins over `bulk` and the key. */
  readonly include: readonly string[];
  readonly exclude: readonly string[];
}
export class EmptyCollection extends Error {
  constructor() { super('Choose at least one note in this range.'); }
}
/** The version a range claims, before anything else about it is known. */
export function collectionVersion(source: unknown): unknown {
  const rule = source && typeof source === 'object' ? (source as { collection?: unknown }).collection : undefined;
  return rule && typeof rule === 'object' ? (rule as { version?: unknown }).version : undefined;
}
/** Says so first, because such a range may differ in any other field too. */
export function refuseLater(source: unknown, known: number) {
  const version = collectionVersion(source);
  if (Number.isInteger(version) && (version as number) > known) throw new UnknownFormat('This range needs a newer version.');
}
const fields = ['version', 'linked', 'bulk', 'include', 'exclude'];

export function collectionRule(input: unknown): Collection {
  if (!input || typeof input !== 'object' || Array.isArray(input)) throw new Error('Invalid spelling collection.');
  const raw = input as Record<string, unknown>;
  if (Number.isInteger(raw.version) && (raw.version as number) > 1 || raw.version === 1 && Object.keys(raw).some(key => !fields.includes(key))) throw new UnknownFormat('This range needs a newer version.');
  if (raw.version !== 1 || typeof raw.linked !== 'boolean') throw new Error('Invalid spelling collection.');
  const bulk = raw.bulk === undefined ? [] : raw.bulk;
  if (!Array.isArray(bulk) || new Set(bulk).size !== bulk.length || !bulk.every(value => value === -1 || value === 0 || value === 1)) throw new Error('Invalid spelling modifiers.');
  const seen = new Set<string>();
  const spellings = (list: unknown) => {
    if (!Array.isArray(list) || list.length > 21) throw new Error('Invalid spelling list.');
    for (const name of list) {
      if (typeof name !== 'string' || !/^[A-G][♯♭]?$/.test(name) || seen.has(name)) throw new Error('Invalid or conflicting spelling.');
      seen.add(name);
    }
    return Object.freeze([...list as string[]]);
  };
  return Object.freeze({
    version: 1, linked: raw.linked,
    ...(bulk.length ? { bulk: Object.freeze([...bulk as Accidental[]].sort((a, b) => a - b)) } : {}),
    include: spellings(raw.include), exclude: spellings(raw.exclude),
  });
}

/** False when the range is only a span in a key, with nothing added or removed. */
export const customized = (rule: Collection | undefined) => !!rule && !!(rule.bulk?.length || rule.include.length || rule.exclude.length);

/** The note a number of staff steps above the start. The start's own spelling repeats in every octave. */
export function step(first: WrittenPitch, key: KeySignature, steps: number): SpelledPitch {
  const position = diatonic(first) + steps, letter = letters[position % 7]!;
  return { letter, accidental: letter === first.letter ? first.accidental : keyAccidental(letter, key), octave: Math.floor(position / 7) };
}
/** Written notes, ordered by sound and then by staff position. F♯ and G♭ stay two notes.
 * A key past seven signs gives doubles here. `normalizePreset` refuses those keys and names first, so a version 1 range has none. */
export function collectionPool(source: PresetSource, key: KeySignature, rule: Collection): readonly SpelledPitch[] {
  if (source.content !== 'lines-and-spaces' || source.editorVersion !== undefined || source.modifiers || source.availableClefs || source.endpointClefs || source.keyless || source.exactRange || !source.key || source.expansion
    || source.ledgerBelow !== undefined || source.ledgerAbove !== undefined || source.accidentals && source.accidentals !== 'key-only') throw new Error('Conflicting range settings.');
  const { letter, accidental, octave } = parseSpelledPitch(source.range[0]), last = parseSpelledPitch(source.range[1]);
  if (accidental === 2 || accidental === -2) throw new Error('A range starts on a note with at most one sharp or flat.');
  const first: WrittenPitch = { letter, accidental, octave };
  // A preview stored G♯ major as the key of A♭. That spells B♯, E♯ and F𝄪 as C, F and G, so it is refused.
  if (rule.linked && spelling(first) !== spelling(key.tonic)) throw new Error('The starting note must match the key.');
  const size = diatonic(last) - diatonic(first) + 1, pool = new Map<string, SpelledPitch>();
  const add = (note: SpelledPitch) => {
    if (note.octave > 8) throw new Error('This range is outside the staff.');
    pool.set(pitchLabel(note), Object.freeze(note));
  };
  for (let i = 0; i < size; i++) {
    const note = step(first, key, i);
    if (!rule.exclude.includes(spelling(note))) add(note);
  }
  // F♯ and G♭ major cover the same sounds. When the start is a black key, added notes follow
  // sound and not staff position, so respelling the key cannot move them by an octave.
  const bySound = rule.linked && first.accidental !== 0 && commonName(first);
  const place = bySound ? chromatic : diatonic, low = place(first), stop = bySound ? chromatic(step(first, key, size)) : diatonic(last) + 1;
  const extras = new Set([...rule.include, ...(rule.bulk ?? []).flatMap(accidental => letters.map(letter => spelling({ letter, accidental })))]);
  for (const name of extras) if (!rule.exclude.includes(name)) for (let octave = 0; octave <= 8; octave++) {
    const note = parseSpelledPitch(name + octave);
    if (low <= place(note) && place(note) < stop) add(note);
  }
  return Object.freeze([...pool.values()].sort((a, b) => chromatic(a) - chromatic(b) || diatonic(a) - diatonic(b)));
}
export const editorNotice = 'This range has individual note choices, which can’t be edited here. Custom starts a new range without them. The saved range stays.';
