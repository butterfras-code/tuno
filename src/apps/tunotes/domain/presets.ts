import { degreeOf, degreeName } from './solfege.ts';
import { canonical } from '../../../shared/canonical.ts';
import { commonName, namedInKey } from './answer-layout.ts';
import { EmptyCollection, collectionPool, collectionRule, refuseLater, type Collection } from './collection.ts';
import { diatonic, parsePitch, pitchAt, staffPosition, storable, theoretical, keySignature, keyAccidental, keyName, pitchLabel, chromatic, ledgerPositions, spelling } from './notation.ts';
import { earlierDefinitions } from './catalog-history.ts';
import type { Accidental, Clef, KeySignature, SpelledPitch, WrittenPitch } from './notation.ts';
export type Content = 'lines' | 'spaces' | 'lines-and-spaces';
export type Policy = 'key-only' | 'sharps' | 'flats' | 'both';
export type Modifier = 'key' | 'flat' | 'natural' | 'sharp';
const drills = {
  natural: ['La minor · natural', []],
  harmonic: ['La minor · harmonic (Si)', ['Si']],
  ascending: ['La minor · melodic up (Fi Si)', ['Fi','Si']],
  descending: ['La minor · melodic down (natural)', []],
  chromatic: ['Fully chromatic', ['Di','Ri','Fi','Si','Li','Ra','Me','Se','Le','Te']],
  altered: ['UIL Level 5 tones (Fi Si Di Te)', ['Fi','Si','Di','Te']],
} as const;
type Drill = keyof typeof drills;
export interface PresetSource {
  readonly drill?: Drill;
  /** Individual note choices, made in Chromatic Tug. */
  readonly collection?: Collection;
  readonly editorVersion?: 2; readonly modifiers?: readonly Modifier[]; readonly availableClefs?: readonly Clef[]; readonly endpointClefs?: readonly [Clef, Clef];
  readonly id: string; readonly name: string; readonly clef: Clef; readonly range: readonly [string, string]; readonly content: Content;
  readonly key?: KeySignature; readonly keyless?: boolean; readonly exactRange?: boolean; readonly accidentals?: Policy; readonly ledgerBelow?: number; readonly ledgerAbove?: number;
  readonly instrument?: string; readonly expansion?: readonly [string, string];
}
export interface Preset extends PresetSource { readonly version: 1; readonly key: KeySignature; readonly pool: readonly SpelledPitch[] }
export const doubled = (name: string) => /[𝄪𝄫]/u.test(name);
/** The one range that Chromatic Tug is trying out. It has its own place, so it never replaces the student's Custom range,
 * and it is not one of their presets. Only an explicit save makes a preset. */
export const workingRange = 'custom-tug';
/** A custom range that came by link or from a class, while Practice or Challenge plays it. It is not kept. */
export const receivedRange = 'custom-shared-solo';
/** With an unread range in that place, `freeId` gives it a longer one. */
export const isWorking = (id: string) => id === workingRange || id === `${workingRange}-local`;
/** Ranges without a name of their own. They are named by their notes. */
export const unnamed = (id: string) => id === 'custom-current' || id === 'custom-shared' || isWorking(id);
/** A key past seven signs, or a double among the note choices. Only `runningPreset` reads such a source. */
export function beyondStorage({ key, collection }: PresetSource) {
  return !!key && !!collection && (theoretical(key) || [...collection.include, ...collection.exclude].some(doubled));
}
/** Version 1 saved ranges, history, results, links and class messages hold one sharp or flat and at most seven signs.
 * A range with 𝄪 or 𝄫, or in a key past seven signs, needs version 2. `sending.ts` says when one is sent, and `NotesStore.records` says when it is recorded. */
export function fitsStorage(preset: Preset) {
  return !theoretical(preset.key) && !beyondStorage(preset) && preset.pool.every(p => Math.abs(p.accidental) < 2);
}
/** Whether Note Names asks for a note of this range. Notes chosen one by one are always asked. */
export function hasNameButton(preset: Preset, pitch: SpelledPitch) { return !!preset.collection || namedInKey(pitch, preset.key); }
/** Games also offer E♯ as an added sharp in keys without one. Pitch and fingering ask for it there. Note Names does not. */
export function playablePreset(preset: Preset | undefined, input: string): Preset | undefined {
  if (!preset || input !== 'names') return preset;
  return withNotes(preset, preset.pool.filter(p => hasNameButton(preset, p)));
}
/** Undefined when nothing is left. */
function withNotes(preset: Preset, pool: Preset['pool']): Preset | undefined {
  if (!pool.length) return undefined;
  return pool.length === preset.pool.length ? preset : { ...preset, pool };
}
/** The range as released versions before E♯, B♯, C♭ and F♭ were readable knew it. Old links and history use these notes,
 * and class pages may still. A range with individual note choices never left a note out. */
export function commonNotes(preset: Preset): Preset | undefined {
  return preset.collection ? preset : withNotes(preset, preset.pool.filter(commonName));
}
// Older snapshots of the clef and ledger exercises store the internal C spelling
// key, even though these catalog ranges do not establish a tonic.
const unkeyedStaffIds = new Set<string>();
function staffPreset(source: PresetSource) {
  unkeyedStaffIds.add(source.id);
  return normalizePreset(source);
}
// The shipped keyboards-* IDs also key progress, scores and shared ranges.
const malletName = 'Mallet Percussion';
export function catalogInstrumentId(id: string) {
  return /^(keyboards|xylophone)$/i.test(id) ? 'keyboards' : id;
}

export function restoreInstrument(source: PresetSource): PresetSource {
  if (!source.instrument || catalogInstrumentId(source.instrument) !== 'keyboards') return source;
  // Old links and local snapshots include the catalog title. Preserve user-defined names.
  const name = source.id.startsWith('keyboards-')
    ? source.name.replace(/^(Keyboards|Xylophone) — /, malletName + ' — ') : source.name;
  return { ...source, instrument: 'keyboards', name };
}

/** Version 1 only. Links, class messages and the class server depend on that. `openSaved` in saved-range.ts also reads version 2. */
export function normalizePreset(source: PresetSource, options: { legacySpellings?: boolean } = {}): Preset {
  refuseLater(source, 1);
  if (!source.id || !source.name || !['treble', 'bass', 'alto', 'tenor', 'treble-8'].includes(source.clef)) throw new Error('Preset needs an ID, name and supported clef.');
  source = restoreInstrument(source);
  if (!['lines', 'spaces', 'lines-and-spaces'].includes(source.content)) throw new Error('Choose lines, spaces or both.');
  const low = parsePitch(source.range[0]), high = parsePitch(source.range[1]);
  if (diatonic(low) > diatonic(high) || chromatic(low) > chromatic(high)) throw new Error('Lowest note must not be above highest note.');
  if (!source.collection && source.editorVersion === undefined && !source.exactRange && !source.keyless && (low.accidental || high.accidental)) throw new Error('Use ascending natural range boundaries.');
  if (source.keyless !== undefined && typeof source.keyless !== 'boolean') throw new Error('Invalid key signature choice.');
  if (source.exactRange !== undefined && typeof source.exactRange !== 'boolean') throw new Error('Invalid exact range choice.');
  if (source.editorVersion !== undefined && source.editorVersion !== 2) throw new Error('Unsupported custom editor version.');
  if (source.editorVersion === 2) {
    if (!source.modifiers || new Set(source.modifiers).size !== source.modifiers.length || source.modifiers.some(m => !['key','flat','natural','sharp'].includes(m))) throw new Error('Invalid spelling modifiers.');
    if (!source.availableClefs?.length || new Set(source.availableClefs).size !== source.availableClefs.length || source.availableClefs.some(c => !clefs.includes(c))) throw new Error('Select at least one available clef.');
    if (!source.endpointClefs || source.endpointClefs.length !== 2 || source.endpointClefs.some(c => !clefs.includes(c))) throw new Error('Choose two endpoint clefs.');
    if (source.ledgerBelow !== undefined || source.ledgerAbove !== undefined) throw new Error('Graphical ranges do not use ledger limits.');
  } else if (source.modifiers || source.availableClefs || source.endpointClefs) throw new Error('Graphical settings require editor version 2.');
  const selectedKey = source.key ?? keySignature('C');
  const keyless = source.editorVersion === 2 ? !source.modifiers!.includes('key')
    : source.keyless ?? (!source.key || unkeyedStaffIds.has(source.id) && selectedKey.fifths === 0);
  const exactRange = source.exactRange || keyless || Boolean(low.accidental || high.accidental);
  if (source.keyless && selectedKey.fifths !== 0) throw new Error('An exercise without a key signature must use natural key settings.');
  if (source.keyless && source.modifiers?.includes('key')) throw new Error('An exercise without a key signature cannot enable the key modifier.');
  const key = source.editorVersion === 2 && !source.modifiers!.includes('key') ? keySignature('C') : selectedKey, policy = source.accidentals ?? 'key-only';
  if (!Number.isInteger(selectedKey.fifths) || Math.abs(selectedKey.fifths) > 7 || selectedKey.mode !== 'major' || keySignature(keyName(selectedKey)).tonic.letter !== selectedKey.tonic.letter || keySignature(keyName(selectedKey)).tonic.accidental !== selectedKey.tonic.accidental) throw new Error('Invalid major key.');
  if (!['key-only','sharps','flats','both'].includes(policy)) throw new Error('Invalid accidental policy.');
  for (const limit of [source.ledgerBelow, source.ledgerAbove]) if (limit !== undefined && (!Number.isInteger(limit) || limit < 0 || limit > 4)) throw new Error('Ledger limits must be 0–4.');
  const drill = source.drill;
  if (drill !== undefined && (typeof drill !== 'string' || !Object.hasOwn(drills,drill) || keyless ||
      policy !== 'both' || source.collection || source.editorVersion || !source.exactRange))
    throw Error('Invalid vocal practice pool.');
  if (source.collection !== undefined) {
    const collection = collectionRule(source.collection);
    const pool = collectionPool(source, key, collection);
    if (!pool.length) throw new EmptyCollection();
    const name = unnamed(source.id) ? generatedPresetName(source, pool) : source.name;
    return Object.freeze({ ...source, name, collection, accidentals: policy, range: Object.freeze([...source.range]) as readonly [string, string], version: 1, key, pool });
  }
  const pool: WrittenPitch[] = [];
  for (let p = staffPosition(low, source.clef); p <= staffPosition(high, source.clef); p++) {
    if (source.ledgerBelow !== undefined && p < -2 * source.ledgerBelow - 1 || source.ledgerAbove !== undefined && p > 9 + 2 * source.ledgerAbove) continue;
    const natural = pitchAt(p, source.clef);
    const position = staffPosition(natural, clefForPitch(source, natural));
    if (source.content !== 'lines-and-spaces' && Math.abs(position % 2) !== (source.content === 'lines' ? 0 : 1)) continue;
    // A stored key has at most seven signs, so it never needs a double.
    const inKey = storable({ ...natural, accidental: keyAccidental(natural.letter, key) }).accidental;
    const alterations = new Set<Accidental>([inKey]);
    if (policy !== 'key-only') alterations.add(0);
    if (policy === 'sharps' || policy === 'both') alterations.add(1);
    if (policy === 'flats' || policy === 'both') alterations.add(-1);
    if (exactRange && source.editorVersion !== 2) {
      if (diatonic(natural) === diatonic(low)) alterations.add(low.accidental);
      if (diatonic(natural) === diatonic(high)) alterations.add(high.accidental);
    }
    if (source.editorVersion === 2) {
      alterations.clear();
      // Unmarked notes follow the key, or are natural when no key is enabled.
      if (source.modifiers!.includes('key')) alterations.add(inKey);
      else if (!source.modifiers!.includes('natural')) alterations.add(0);
      if (source.modifiers!.includes('flat')) alterations.add(-1);
      if (source.modifiers!.includes('natural')) alterations.add(0);
      if (source.modifiers!.includes('sharp')) alterations.add(1);
    }
    for (const accidental of exactRange && source.editorVersion !== 2 ? [...alterations].sort((a,b) => a-b) : alterations) {
      const pitch = { ...natural, accidental };
      if ((source.editorVersion === 2 || exactRange) && (chromatic(pitch) < chromatic(low) || chromatic(pitch) > chromatic(high))) continue;
      if (drill) {
        const value = degreeOf(pitch,key);
        const extras: readonly string[] = drills[drill][1];
        if (!value) continue;
        const syllable = degreeName(value,key.tonic.letter)!;
        if (accidental !== inKey && !extras.includes(syllable)) continue;
        if (syllable === 'Sol' && (drill === 'harmonic' || drill === 'ascending')) continue;
        if (syllable === 'Fa' && drill === 'ascending') continue;
      }
      if ((!drill && options.legacySpellings) || namedInKey(pitch, key)) pool.push(Object.freeze(pitch));
    }
  }
  if (!pool.length) throw new Error('These settings produce an empty pool. Widen the range or change content or modifiers.');
  const graphical = source.editorVersion === 2 ? { modifiers: Object.freeze([...source.modifiers!]), availableClefs: Object.freeze([...source.availableClefs!]), endpointClefs: Object.freeze([...source.endpointClefs!]) as readonly [Clef,Clef] } : {};
  return Object.freeze({ ...source, ...graphical, ...(keyless ? { keyless: true } : {}), accidentals: policy, range: Object.freeze([...source.range]) as readonly [string, string], version: 1, key, pool: Object.freeze(pool) });
}
/** A range for the current visit. It also accepts what no stored format can hold: a key past seven signs and
 * doubles among the note choices. Everything else goes through `normalizePreset`, with the same result.
 * Do not use it to read saved, sent or imported data. Check `fitsStorage` before keeping its result. */
export function runningPreset(source: PresetSource, options?: Parameters<typeof normalizePreset>[1]): Preset {
  const { key, collection } = source;
  if (!key || !collection || !beyondStorage(source)) return normalizePreset(source, options);
  const pool = collectionPool(source, key, collection);
  if (!pool.length) throw new EmptyCollection();
  // A saved range keeps the name that its owner gave it.
  const name = collection.version === 2 && !unnamed(source.id) ? source.name : generatedPresetName(source, pool);
  return Object.freeze({ ...source, name, accidentals: 'key-only', version: 1, key, pool });
}
export const clefs: readonly Clef[] = ['treble','bass','alto','tenor'];
/** Stable assignment keeps each note in the most readable enabled clef. */
export function clefForPitch(source: Pick<PresetSource, 'clef' | 'availableClefs'>, pitch: Parameters<typeof staffPosition>[0]): Clef {
  if (!source.availableClefs) return source.clef;
  const enabled = source.availableClefs;
  return clefs.filter(c => enabled.includes(c)).sort((a,b) => {
    const pa = staffPosition(pitch,a), pb = staffPosition(pitch,b);
    return ledgerPositions(pa).length - ledgerPositions(pb).length || Math.abs(pa-4) - Math.abs(pb-4);
  })[0] ?? source.clef;
}
export function modifiersFor(source: PresetSource): readonly Modifier[] {
  if (source.modifiers) return source.modifiers;
  const base: Modifier[] = source.keyless ? [] : ['key'];
  if (source.keyless && !unkeyedStaffIds.has(source.id)) base.push('natural');
  return [...base, ...(!source.keyless && source.accidentals && source.accidentals !== 'key-only' ? ['natural' as const] : []), ...(source.accidentals === 'flats' || source.accidentals === 'both' ? ['flat' as const] : []), ...(source.accidentals === 'sharps' || source.accidentals === 'both' ? ['sharp' as const] : [])];
}
/** Lowest to highest note, as shown beside a range name. Individual note choices can reach past the configured span or stop short of it. */
export function rangeSpan(source: PresetSource, pool: readonly string[]): string {
  return source.collection ? `${pool[0]}–${pool.at(-1)}` : source.range.join('–');
}
/** Stable default label; modifier order follows the configurator, not click order. */
export function generatedPresetName(source: PresetSource, pool?: readonly SpelledPitch[]): string {
  if (source.collection && pool) return `${rangeSpan(source, pool.map(pitchLabel))} · ${spelling((source.key ?? keySignature('C')).tonic)} major`;
  const range = source.range.map(p => pitchLabel(parsePitch(p))).join('–');
  const content = source.content === 'lines' ? 'Line' : source.content === 'spaces' ? 'Space' : 'Both';
  const modifiers = modifiersFor(source);
  const key = modifiers.includes('key') ? ` in ${spelling((source.key ?? keySignature('C')).tonic)} major` : '';
  const accidentals = ([['flat','♭'],['natural','♮'],['sharp','♯']] as const).filter(([id]) => modifiers.includes(id)).map(([,symbol]) => symbol).join(' ');
  return `${range} ${content}${key}${accidentals ? ` + ${accidentals}` : ''}`;
}
const staffPresets = clefs.flatMap(clef => (['lines','spaces','lines-and-spaces'] as const).map(content => staffPreset({
  id: `${clef}-${content}`, name: `${clef[0]!.toUpperCase() + clef.slice(1)} — ${content === 'lines-and-spaces' ? 'Lines + Spaces' : content === 'lines' ? 'Lines' : 'Spaces'}`,
  clef, range: [pitchLabel(pitchAt(0, clef)), pitchLabel(pitchAt(8, clef))], content,
})));
const ledgerPresets = clefs.flatMap(clef => ([1,2,4] as const).flatMap(count => (['above','below','both'] as const).filter(side => count !== 4 || side !== 'both').map(side => staffPreset({
  id: `${clef}-ledger-${count}-${side}`, name: `${clef} — ${count} ledger ${count === 1 ? 'line' : 'lines'} ${side}`,
  clef, range: [pitchLabel(pitchAt(side === 'above' ? 0 : -count * 2, clef)), pitchLabel(pitchAt(side === 'below' ? 8 : 8 + count * 2, clef))], content: 'lines-and-spaces',
}))));
type InstrumentLevel = { readonly id: string; readonly name: string; readonly range: readonly [string, string]; readonly key: string | null; readonly accidentals?: Policy };
type InstrumentDefinition = {
  readonly id: string; readonly name: string; readonly clef: Clef; readonly transpose: number;
  readonly ranges: { readonly start: { readonly name?: string; readonly range: readonly [string, string]; readonly key: string | null; readonly accidentals?: Policy }; readonly full: readonly [string, string]; readonly levels?: readonly InstrumentLevel[] };
};
export const stringInstruments = [
  { id: 'violin', name: 'Violin', clef: 'treble', transpose: 0, ranges: {
    start: { name: 'Big 5: D', range: ['D4','A4'], key: 'D' }, full: ['G3','B5'], levels: [
      { id: 'starter-g', name: 'Big 5: G', range: ['G3','D4'], key: 'G' },
      { id: 'starter-a', name: 'Big 5: A', range: ['A4','E5'], key: 'A' },
      { id: 'starter-e', name: 'Big 5: E', range: ['E5','B5'], key: 'E' },
    ],
  } },
  { id: 'viola', name: 'Viola', clef: 'alto', transpose: 0, ranges: {
    start: { name: 'Big 5: D', range: ['D4','A4'], key: 'D' }, full: ['C3','E5'], levels: [
      { id: 'starter-c', name: 'Big 5: C', range: ['C3','G3'], key: 'C' },
      { id: 'starter-g', name: 'Big 5: G', range: ['G3','D4'], key: 'G' },
      { id: 'starter-a', name: 'Big 5: A', range: ['A4','E5'], key: 'A' },
    ],
  } },
  { id: 'cello', name: 'Cello', clef: 'bass', transpose: 0, ranges: {
    start: { name: 'Big 5: D', range: ['D3','A3'], key: 'D' }, full: ['C2','E4'], levels: [
      { id: 'starter-c', name: 'Big 5: C', range: ['C2','G2'], key: 'C' },
      { id: 'starter-g', name: 'Big 5: G', range: ['G2','D3'], key: 'G' },
      { id: 'starter-a', name: 'Big 5: A', range: ['A3','E4'], key: 'A' },
    ],
  } },
  { id: 'double-bass', name: 'Double bass', clef: 'bass', transpose: 12, ranges: {
    start: { name: 'Big 5: D', range: ['D3','A3'], key: 'D' }, full: ['E2','D4'], levels: [
      { id: 'starter-e', name: 'Big 5: E', range: ['E2','B2'], key: 'E' },
      { id: 'starter-a', name: 'Big 5: A', range: ['A2','E3'], key: 'A' },
      { id: 'starter-g', name: 'Big 5: G', range: ['G3','D4'], key: 'G' },
    ],
  } },
] as const satisfies readonly InstrumentDefinition[];
// Ranges use exact written pitches (Bb2 and F#4 are valid endpoints). Set key to
// null for no key signature, and accidentals to 'both' for chromatic practice.
// Full is the adaptive limit, not an extra picker choice. IDs are unique per instrument.
export const bandInstruments = [
  { id: 'flute', name: 'Flute', clef: 'treble', transpose: 0, ranges: {
    start: { name: 'Big 5: F', range: ['F4','C5'], key: 'F' }, full: ['B3','C7'], levels: [
      { id: 'starter-bb', name: 'Big 5: B♭', range: ['Bb4','F5'], key: 'Bb' },
      { id: 'one-octave', name: '1 octave', range: ['F4','F5'], key: 'F' },
      { id: 'one-and-half-octaves', name: '1.5 octaves', range: ['C4','F5'], key: 'F' },
      { id: 'two-octaves', name: '2 octaves', range: ['C4','C6'], key: 'F' },
    ],
  } },
  { id: 'oboe', name: 'Oboe', clef: 'treble', transpose: 0, ranges: {
    start: { name: 'Big 5: F', range: ['F4','C5'], key: 'F' }, full: ['Bb3','A6'], levels: [
      { id: 'starter-bb', name: 'Big 5: B♭', range: ['Bb4','F5'], key: 'Bb' },
      { id: 'one-octave', name: '1 octave', range: ['F4','F5'], key: 'F' },
      { id: 'one-and-half-octaves', name: '1.5 octaves', range: ['Bb3','F5'], key: 'F' },
      { id: 'two-octaves', name: '2 octaves', range: ['C4','C6'], key: 'F' },
    ],
  } },
  { id: 'bassoon', name: 'Bassoon', clef: 'bass', transpose: 0, ranges: {
    start: { name: 'Big 5: F', range: ['F2','C3'], key: 'F' }, full: ['Bb1','Bb4'], levels: [
      { id: 'starter-bb', name: 'Big 5: B♭', range: ['Bb2','F3'], key: 'Bb' },
      { id: 'one-octave', name: '1 octave', range: ['F2','F3'], key: 'F' },
      { id: 'one-and-half-octaves', name: '1.5 octaves', range: ['F2','C4'], key: 'F' },
      { id: 'two-octaves', name: '2 octaves', range: ['F2','F4'], key: 'F' },
    ],
  } },
  { id: 'keyboards', name: malletName, clef: 'treble', transpose: 0, ranges: {
    start: { range: ['C4','G4'], key: 'C' }, full: ['C3','C6'], levels: [
      { id: 'one-octave', name: '1 octave', range: ['C4','C5'], key: 'C' },
      { id: 'one-and-half-octaves', name: '1.5 octaves', range: ['C4','G5'], key: 'C' },
      { id: 'two-octaves', name: '2 octaves', range: ['C4','C6'], key: 'C' },
    ],
  } },
  { id: 'clarinet-bb', name: 'B♭ Clarinet', clef: 'treble', transpose: 2, ranges: {
    start: { range: ['C4','G4'], key: 'C' }, full: ['E3','G6'], levels: [
      { id: 'one-octave', name: '1 octave', range: ['F3','F4'], key: 'F' },
      { id: 'one-and-half-octaves', name: '1.5 octaves', range: ['F3','C5'], key: 'F' },
      { id: 'two-octaves', name: '2 octaves', range: ['F3','F5'], key: 'F' },
    ],
  } },
  { id: 'alto-sax', name: 'Alto saxophone', clef: 'treble', transpose: 9, ranges: {
    start: { range: ['G4','D5'], key: 'G' }, full: ['Bb3','F6'], levels: [
      { id: 'one-octave', name: '1 octave', range: ['G4','G5'], key: 'G' },
      { id: 'one-and-half-octaves', name: '1.5 octaves', range: ['C4','G5'], key: 'G' },
      { id: 'two-octaves', name: '2 octaves', range: ['C4','C6'], key: 'C' },
    ],
  } },
  { id: 'trumpet-bb', name: 'B♭ Trumpet', clef: 'treble', transpose: 2, ranges: {
    start: { range: ['C4','G4'], key: 'C' }, full: ['F#3','C6'], levels: [
      { id: 'one-octave', name: '1 octave', range: ['C4','C5'], key: 'C' },
      { id: 'one-and-half-octaves', name: '1.5 octaves', range: ['G3','C5'], key: 'C' },
      { id: 'two-octaves', name: '2 octaves', range: ['G3','G5'], key: 'C' },
    ],
  } },
  { id: 'horn-f', name: 'F Horn', clef: 'treble', transpose: 7, ranges: {
    start: { name: 'Big 5: C', range: ['C4','G4'], key: 'C' }, full: ['C2','G5'], levels: [
      { id: 'starter-f', name: 'Big 5: F', range: ['F4','C5'], key: 'F' },
      { id: 'one-octave', name: '1 octave', range: ['F3','F4'], key: 'F' },
      { id: 'one-and-half-octaves', name: '1.5 octaves', range: ['F3','C5'], key: 'F' },
      { id: 'two-octaves', name: '2 octaves', range: ['F3','F5'], key: 'F' },
    ],
  } },
  { id: 'trombone', name: 'Trombone', clef: 'bass', transpose: 0, ranges: {
    start: { range: ['Bb2','F3'], key: 'Bb' }, full: ['E2','Bb4'], levels: [
      { id: 'one-octave', name: '1 octave', range: ['Bb2','Bb3'], key: 'Bb' },
      { id: 'one-and-half-octaves', name: '1.5 octaves', range: ['F2','Bb3'], key: 'Bb' },
      { id: 'two-octaves', name: '2 octaves', range: ['F2','F4'], key: 'Bb' },
    ],
  } },
  { id: 'euphonium', name: 'Euphonium (bass clef)', clef: 'bass', transpose: 0, ranges: {
    start: { range: ['Bb2','F3'], key: 'Bb' }, full: ['E2','Bb4'], levels: [
      { id: 'one-octave', name: '1 octave', range: ['Bb2','Bb3'], key: 'Bb' },
      { id: 'one-and-half-octaves', name: '1.5 octaves', range: ['F2','Bb3'], key: 'Bb' },
      { id: 'two-octaves', name: '2 octaves', range: ['F2','F4'], key: 'Bb' },
    ],
  } },
  { id: 'tuba', name: 'Tuba (bass clef)', clef: 'bass', transpose: 0, ranges: {
    start: { range: ['Bb1','F2'], key: 'Bb' }, full: ['E1','Bb3'], levels: [
      { id: 'one-octave', name: '1 octave', range: ['Bb1','Bb2'], key: 'Bb' },
      { id: 'one-and-half-octaves', name: '1.5 octaves', range: ['F1','Bb2'], key: 'Bb' },
      { id: 'two-octaves', name: '2 octaves', range: ['F1','F3'], key: 'Bb' },
    ],
  } },
] as const satisfies readonly InstrumentDefinition[];
export const instruments = [...bandInstruments, ...stringInstruments] as const;
export const writtenToConcert = (pitch: SpelledPitch, concertToWritten: number) => chromatic(pitch) - concertToWritten;
function instrumentPreset(i: InstrumentDefinition, level: InstrumentLevel): Preset {
  const fullLow = parsePitch(i.ranges.full[0]), fullHigh = parsePitch(i.ranges.full[1]);
  const low = parsePitch(level.range[0]), high = parsePitch(level.range[1]);
  if (chromatic(low) < chromatic(fullLow) || chromatic(high) > chromatic(fullHigh)) throw new Error(`${i.id}-${level.id} exceeds its full range.`);
  return normalizePreset({ id: `${i.id}-${level.id}`, name: `${i.name} — ${level.name}`, clef: i.clef, range: level.range, expansion: i.ranges.full, instrument: i.id, key: keySignature(level.key ?? 'C'), ...(level.key === null ? { keyless: true } : {}), exactRange: true, accidentals: level.accidentals, content: 'lines-and-spaces' });
}
const instrumentIds = new Set<string>();
for (const i of instruments) {
  if (!/^[a-z0-9-]+$/.test(i.id) || instrumentIds.has(i.id)) throw new Error(`Duplicate or invalid instrument ID: ${i.id}`);
  instrumentIds.add(i.id);
  const fullLow = parsePitch(i.ranges.full[0]), fullHigh = parsePitch(i.ranges.full[1]);
  if (chromatic(fullLow) > chromatic(fullHigh)) throw new Error(`Invalid full range: ${i.id}`);
  const levelIds = new Set(['starter']);
  for (const level of i.ranges.levels ?? []) {
    if (!/^[a-z0-9-]+$/.test(level.id) || levelIds.has(level.id)) throw new Error(`Duplicate or invalid range ID: ${i.id}-${level.id}`);
    levelIds.add(level.id);
  }
}
export const instrumentPresets = instruments.map((i: InstrumentDefinition) => instrumentPreset(i,{ ...i.ranges.start, id: 'starter', name: i.ranges.start.name ?? 'Big 5' }));
export const instrumentRangePresets = instruments.flatMap(i => (i.ranges.levels ?? []).map(level => instrumentPreset(i,level)));
// https://www.uiltexas.org/music/concert-sight-reading/choir-sight-reading-criteria
// Endpoints are sounding pitches. The tenor octave clef places E3 on the bottom line.
export const vocalRanges = [
  {name:'Soprano', clef:'treble', parts:['Sop. I','Sop. I','Sop. I'], ranges:[['D4','E5'],['D4','E5'],['C4','F5']]},
  {name:'Alto', clef:'treble', parts:['Alto','Alto','Alto'], ranges:[['C4','C5'],['C4','C5'],['A3','C5']]},
  {name:'Tenor', clef:'treble-8', parts:['Ten. I','Ten. I','Ten. I'], ranges:[['A3','F#4'],['A3','F#4'],['E3','F4']]},
  {name:'Bass', clef:'bass', parts:['Bass 2','Bass','Bass'], ranges:[['C3','B3'],['C3','B3'],['Ab2','C4']]},
] as const;
const uilKeys = [['F','G'],['F','G'],['Bb','F','C','G','D']] as const;
const uilPresets = vocalRanges.flatMap(voice => uilKeys.flatMap((keys,index) => keys.map(name => {
  const key = keySignature(name);
  const [low,high] = voice.ranges[index]!.map(parsePitch) as [WrittenPitch,WrittenPitch];
  // Resolve to in-key endpoints before normalizing an exact range (which preserves
  // explicitly spelled endpoints, including chromatic ones in instrumental presets).
  const boundary = (limit: WrittenPitch, direction: 1 | -1) => {
    const position = staffPosition(limit,voice.clef);
    let pitch: SpelledPitch = {...limit,accidental:keyAccidental(limit.letter,key)};
    if (direction * (chromatic(pitch) - chromatic(limit)) < 0) {
      const adjacent = pitchAt(position + direction,voice.clef);
      pitch = {...adjacent,accidental:keyAccidental(adjacent.letter,key)};
    }
    return pitchLabel(pitch).replace('♭','b').replace('♯','#');
  };
  const range = [boundary(low,1),boundary(high,-1)] as const;
  const instrument = 'vocal-' + voice.name.toLowerCase();
  return normalizePreset({
    id: instrument + '-uil-' + (index+1) + '-' + name.toLowerCase(),
    name: voice.name + ' — UIL ' + (index+1) + ' in ' + spelling(key.tonic),
    clef: voice.clef, instrument, range, exactRange:true, content:'lines-and-spaces', key,
  });
})));
// Append after the complete UIL catalog so existing range positions stay stable.
const starters = {
  Soprano: ['F', 'F4', 'C5'], Alto: ['C', 'C4', 'G4'],
  Tenor: ['Bb', 'Bb3', 'F4'], Bass: ['C', 'C3', 'G3'],
} as const;
export const vocalStarters = vocalRanges.map(({ name, clef }) => {
  const [tonic, low, high] = starters[name];
  const instrument = 'vocal-' + name.toLowerCase();
  const key = keySignature(tonic);
  return normalizePreset({
    id: instrument + '-do-sol', name: name + ' — Do to Sol in ' + spelling(key.tonic),
    clef, instrument, range: [low, high], exactRange: true, content: 'lines-and-spaces', key,
  });
});
export const vocalPresets = [...uilPresets, ...vocalStarters];
// Random drills use the broadest existing SATB bounds. C major has all 17 everyday spellings.
export const vocalDrills = vocalRanges.flatMap(voice => (Object.keys(drills) as Drill[]).flatMap(drill =>
  (drill === 'chromatic' ? ['C'] : ['C','F','G']).map(name => {
    const instrument = 'vocal-' + voice.name.toLowerCase();
    return normalizePreset({
      id: instrument + '-' + drill + '-' + name.toLowerCase(), instrument, drill,
      name: voice.name + ' — ' + drills[drill][0] + ' in ' + name + ' · random pool',
      clef:voice.clef, range:voice.ranges[2], exactRange:true, content:'lines-and-spaces',
      key:keySignature(name), accidentals:'both',
    });
  })));
export const presets: readonly Preset[] = Object.freeze([...staffPresets, ...ledgerPresets, ...instrumentPresets, ...instrumentRangePresets, ...vocalPresets, ...vocalDrills]);
if (new Set(presets.map(p => p.id)).size !== presets.length) throw new Error('Duplicate catalog preset IDs.');
export const defaultPreset = presets[2]!;
export function fingerprint(p: Preset, adaptive = false, activity: 'practice' | 'challenge' = 'practice') {
  // Keep the original C-based history IDs for the unkeyed staff catalog.
  const contextKey = p.keyless && p.editorVersion !== 2 && !unkeyedStaffIds.has(p.id) ? 'none' : keyName(p.key);
  // An entry that holds what version 1 cannot says 2.
  const version = theoretical(p.key) || p.pool.some(note => Math.abs(note.accidental) > 1) ? 2 : p.version;
  const parts: unknown[] = [p.id, version, p.clef, contextKey, p.accidentals, p.pool.map(pitchLabel), activity, adaptive, 'letters'];
  if (p.editorVersion === 2) parts.push({ version: 2, clefs: clefs.filter(c => p.availableClefs!.includes(c)), modifiers: ['key','flat','natural','sharp'].filter(m => p.modifiers!.includes(m as Modifier)) });
  return JSON.stringify(parts);
}
/** The ID this exercise had before its key's E♯, B♯, C♭ and F♭ were readable. New history continues from it. */
export function earlierFingerprint(p: Preset, adaptive = false, activity: 'practice' | 'challenge' = 'practice') {
  const earlier = commonNotes(p);
  return earlier && earlier !== p ? fingerprint(earlier, adaptive, activity) : undefined;
}

/** A definition without its name, and optionally without its full range. A name is a label, not music.
 * Normalization and link decoding may reconstruct the same preset in a different key order. */
const music = ({ name, expansion, ...rest }: Preset, whole = true) => JSON.stringify(canonical(whole ? { ...rest, expansion } : rest));
/** An earlier definition shows today's name while it still asks for today's notes. With other notes, that name could be wrong. */
const earlier = earlierDefinitions.map(source => {
  const preset = normalizePreset(source), today = presets.find(p => p.id === preset.id);
  return today && music(today, false) === music(preset, false) ? Object.freeze({ ...preset, name: today.name }) : preset;
});
/** Every definition that a built-in range has had, today's first. */
export const catalogDefinitions = (id: string): readonly Preset[] => [...presets, ...earlier].filter(preset => preset.id === id);
/** The built-in range with exactly this music, from this release or an earlier one. A changed label does not matter. */
export function matchingCatalogPreset(preset: Preset): Preset | undefined {
  const known = catalogDefinitions(preset.id);
  return known.find(item => item === preset) ?? known.find(item => music(item) === music(preset));
}

export function findPresetSource(id: string | undefined, custom: readonly PresetSource[], first: 'catalog' | 'custom') {
  const catalogs = first === 'catalog' ? [presets, custom] : [custom, presets];
  for (const catalog of catalogs) {
    const source = catalog.find(item => item.id === id);
    if (source) return source;
  }
}

export function selectedPitches(preset: Preset, labels: readonly string[]) {
  const selected = new Set(labels);
  return preset.pool.filter(pitch => selected.has(pitchLabel(pitch)));
}
