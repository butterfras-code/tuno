/** Ranges with individual note choices: version 1 through `normalizePreset`, and version 2, which also holds keys past seven signs, 𝄪 and 𝄫.
 *
 * `storedForm` is the only writer. `sharing.ts` uses both for Practice and Challenge in links and class messages, so the
 * class server contains this file. Keep it free of anything that saves work. Games keep `normalizePreset`.
 * The specification is docs/architecture/range-collections.md#version-2.
 */
import { collectionPool, collectionVersion, EmptyCollection, step, type Collection } from './collection.ts';
import { chromatic, diatonic, letters, majorKey, parsePitch, parseSpelledPitch, parseSpelling, pitchCode, pitchLabel, theoretical, type Clef } from './notation.ts';
import { catalogInstrumentId, doubled, generatedPresetName, normalizePreset, presets, unnamed, type Preset, type PresetSource } from './presets.ts';
import { UnknownFormat } from './unknown-format.ts';

export const isVersion2 = (source: unknown) => collectionVersion(source) === 2;

const own = ['id', 'name', 'clef', 'range', 'content', 'key', 'accidentals', 'collection', 'instrument'];
/** Version 1 settings that a collection cannot have. They are known, so they are wrong here and not newer. */
const other = ['keyless', 'exactRange', 'ledgerBelow', 'ledgerAbove', 'editorVersion', 'modifiers', 'availableClefs', 'endpointClefs', 'expansion'];
function fail(message: string): never { throw new Error(message); }
function fields(value: unknown, keys: readonly string[], known: readonly string[] = []) {
  if (!value || typeof value !== 'object' || Array.isArray(value)) fail('Expected an object.');
  const row = value as Record<string, unknown>;
  for (const key of Object.keys(row)) if (!keys.includes(key)) {
    if (!known.includes(key)) throw new UnknownFormat('This range needs a newer version.');
    if (row[key] !== undefined) fail('Conflicting range settings.');
  }
  return row;
}
const text = (value: unknown) => typeof value === 'string' && value.length > 0 && value.length <= 80 ? value : fail('Invalid or oversized text.');
const rank = (name: string) => { const { letter, accidental } = parseSpelling(name); return letters.indexOf(letter) * 5 + accidental; };
function names(value: unknown) {
  if (!Array.isArray(value) || value.length > 35) fail('Invalid spelling list.');
  value.forEach((name, i) => {
    if (typeof name !== 'string' || !/^[A-G](?:♯|♭|𝄪|𝄫)?$/u.test(name) || i && rank(value[i - 1]) >= rank(name)) fail('Invalid or unordered spelling.');
  });
  return Object.freeze([...value as string[]]);
}
function choices(value: unknown): Collection {
  const raw = fields(value, ['version', 'linked', 'bulk', 'include', 'exclude']);
  if (typeof raw.linked !== 'boolean') fail('Invalid spelling collection.');
  const { bulk } = raw;
  if (bulk !== undefined && (!Array.isArray(bulk) || !bulk.length || bulk.length > 3 || !bulk.every((sign, i) => [-1, 0, 1].includes(sign) && (!i || bulk[i - 1] < sign)))) fail('Invalid spelling modifiers.');
  const include = names(raw.include), exclude = names(raw.exclude);
  if (include.some(name => exclude.includes(name))) fail('Conflicting spellings.');
  return Object.freeze({ version: 2, linked: raw.linked, ...(bulk ? { bulk: Object.freeze([...bulk]) } : {}), include, exclude });
}
function key(value: unknown) {
  const raw = fields(value, ['tonic', 'fifths', 'mode']), tonic = fields(raw.tonic, ['letter', 'accidental', 'octave']);
  if (!(letters as readonly unknown[]).includes(tonic.letter) || ![-1, 0, 1].includes(tonic.accidental as number) || tonic.octave !== 4 || raw.mode !== 'major') fail('Invalid major key.');
  const { letter, accidental, octave } = tonic as unknown as ReturnType<typeof parsePitch>;
  const { fifths } = majorKey({ letter, accidental });
  if (raw.fifths !== fifths) fail('Invalid major key.');
  return Object.freeze({ tonic: Object.freeze({ letter, accidental, octave }), fifths, mode: 'major' as const });
}
/** Checks one version 2 record and returns it with its fields in the usual order. Nothing is repaired: a record in another form is refused. */
export function readVersion2(input: unknown): PresetSource { return open(input).source; }
function open(input: unknown) {
  const raw = fields(input, own, other);
  if (!isVersion2(raw)) fail('Invalid spelling collection.');
  const id = text(raw.id), name = text(raw.name);
  if (!/^[a-zA-Z0-9_-]+$/.test(id)) fail('Invalid ID.');
  if (!['treble', 'bass', 'alto', 'tenor', 'treble-8'].includes(raw.clef as string)) fail('Choose a supported clef.');
  if (raw.content !== 'lines-and-spaces' || raw.accidentals !== 'key-only') fail('Conflicting range settings.');
  const collection = choices(raw.collection), signature = key(raw.key), instrument = raw.instrument;
  if (instrument !== undefined && (text(instrument) !== catalogInstrumentId(instrument as string) || !presets.some(preset => preset.instrument === instrument))) throw new UnknownFormat('This range uses an instrument from a newer version.');
  if (!Array.isArray(raw.range) || raw.range.length !== 2 || !raw.range.every(note => typeof note === 'string' && /^[A-G](?:##?|bb?)?[0-8]$/.test(note))) fail('A range needs two boundaries.');
  const range = Object.freeze([...raw.range]) as unknown as readonly [string, string];
  const first = parsePitch(range[0]), last = parseSpelledPitch(range[1]), steps = diatonic(last) - diatonic(first);
  if (steps < 0 || chromatic(first) > chromatic(last)) fail('Lowest note must not be above highest note.');
  if (pitchCode(step(first, signature, steps)) !== range[1]) fail('The range must end on a note of its key.');
  // One stored form for each range: see “When a range needs version 2”.
  if (!theoretical(signature)) {
    if (!collection.include.some(doubled)) fail('This range belongs in version 1.');
    if (collection.exclude.some(doubled)) fail('A removed double needs a key that has one.');
  }
  const source: PresetSource = { id, name, clef: raw.clef as Clef, range, content: 'lines-and-spaces', key: signature, accidentals: 'key-only', collection, ...(instrument === undefined ? {} : { instrument: instrument as string }) };
  const pool = collectionPool(source, signature, collection); // Refuses a start that is not the linked tonic.
  if (!pool.length) throw new EmptyCollection();
  return { source, pool };
}
/** Opens a saved range with its exact notes. Use it only for data from this device. */
export function openSaved(input: PresetSource, options?: Parameters<typeof normalizePreset>[1]): Preset {
  if (!isVersion2(input)) return normalizePreset(input, options);
  const { source, pool } = open(input);
  return Object.freeze({ ...source, name: unnamed(source.id) ? generatedPresetName(source, pool) : source.name, version: 1, key: source.key!, pool });
}
const ordered = (names: readonly string[]) => [...names].sort((a, b) => rank(a) - rank(b));
/** The one form in which a range from Chromatic Tug is kept: version 2 only when version 1 cannot hold it, with the same notes and spelling.
 * A range without note choices, such as one from Custom, already has its form. Throws when the range cannot be opened again. */
export function storedForm(source: PresetSource): PresetSource {
  const { collection: rule, key: signature } = source;
  if (!rule || !signature) return source;
  const { tonic: { letter, accidental }, fifths } = signature, tonic = { letter, accidental, octave: 4 }, past = theoretical(signature);
  // Without a key that has one, a removed double changes nothing. Neither version stores it.
  const include = ordered(rule.include), exclude = ordered(past ? rule.exclude : rule.exclude.filter(name => !doubled(name)));
  const bulk = [...rule.bulk ?? []].sort((a, b) => a - b);
  const result: PresetSource = {
    id: source.id, name: source.name, clef: source.clef, range: [source.range[0], source.range[1]], content: 'lines-and-spaces',
    key: { tonic, fifths, mode: 'major' }, accidentals: 'key-only',
    collection: { version: past || include.some(doubled) ? 2 : 1, linked: rule.linked, ...(bulk.length ? { bulk } : {}), include, exclude },
    ...(source.instrument === undefined ? {} : { instrument: source.instrument }),
  };
  return { ...result, name: openSaved(result).name };
}
/** Why a screen that only knows ordinary keys passes over this range. Show it as text only: names can come from a file. */
export const elsewhere = (source: PresetSource) => `“${source.name}” can be played in Practice and Challenge, not here yet.`;

/** A history entry holds what version 1 cannot: a key past seven signs or a double. Its second place says 2. */
export function writtenContext(key: unknown, pool: readonly unknown[]) {
  const tonic = typeof key === 'string' && /^[A-G][#b]?$/.test(key) ? parseSpelling(key) : undefined;
  if (!tonic) fail('Invalid major key.');
  for (const name of pool) if (typeof name !== 'string' || pitchLabel(parseSpelledPitch(name)) !== name) fail('Invalid pitch label.');
  if (!(tonic && theoretical(majorKey(tonic as Parameters<typeof majorKey>[0]))) && !pool.some(name => doubled(name as string))) fail('This entry belongs in version 1.');
}
