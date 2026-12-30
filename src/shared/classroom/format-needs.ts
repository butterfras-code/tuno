/** Which formats a class payload uses. The class server and the teacher's page read the payload itself, after its
 * validator accepted it. They never rely on a label from the sender. Student pages do not need this module. */
import { commonName, namedInKey } from '../../apps/tunotes/domain/answer-layout.ts';
import { keyAccidental, type Accidental, type KeySignature, type Letter } from '../../apps/tunotes/domain/notation.ts';
import { narrowedMeter } from '../../apps/rhythm-walk/shared/teaching-presets.ts';
import type { GenerationSettings } from '../../apps/rhythm-walk/shared/generation.ts';
import type { ClassFormat } from './formats.ts';

/** Something newer than this list. No page can declare it, so nobody receives it by mistake. */
export type FormatNeed = ClassFormat | 'unregistered';
type Node = Record<string, unknown>;
const object = (value: unknown): value is Node => !!value && typeof value === 'object';

/** Baseline pages have no button for these names. In a class range they refuse the whole range. In games they leave the
 * notes out without a word. Games answered by fingering, sound or movable Do already read them. Practice and Challenge
 * check the range before they ask how to answer, so there movable Do makes no difference. */
function needsUncommonNames(source: Node, notes: readonly unknown[], input: unknown) {
  if (input !== undefined && input !== 'names' && input !== 'movable-practice') return false;
  const key = source.key as KeySignature | undefined;
  return key?.fifths === -7 || notes.some(label => {
    const [letter, sign] = String(label), pitch = { letter: letter as Letter, accidental: (sign === '♯' ? 1 : sign === '♭' ? -1 : 0) as Accidental };
    // An added E♯ outside its key has no button on any page, so it is nobody's news.
    return !commonName(pitch) && (!!source.collection || !!key && namedInKey(pitch, key));
  });
}
function find(value: unknown, input: unknown, found: Set<FormatNeed>) {
  if (!object(value)) return;
  if (typeof value.input === 'string') input = value.input;
  // Baseline pages refuse a game whose input they do not know.
  if (value.input === 'trombone') found.add('slide-positions-1');
  if (value.solfege === 'movable') input = 'movable-practice';
  if (value.drill !== undefined) found.add('chromatic-solfege-1');
  // Challenge rules have a goal too, with other values that every page reads.
  if (value.goal === 'beats') found.add('merge-beats-1');
  if (value.collection !== undefined) {
    const version = object(value.collection) && value.collection.version;
    found.add(version === 1 ? 'range-collection-1' : version === 2 ? 'range-collection-2' : 'unregistered');
  }
  const notes = value.pool ?? value.notes;
  if ((input === 'movable-do' || input === 'movable-practice') && object(value.source) && Array.isArray(notes)) {
    const key = value.source.key as KeySignature | undefined;
    const expansion = value.adaptive && Array.isArray(value.expansionPools) ? value.expansionPools.flat() : [];
    if (key && [...notes,...expansion].some(label => {
      const [letter, sign] = String(label);
      return keyAccidental(letter as Letter,key) !== (sign === '♯' ? 1 : sign === '♭' ? -1 : 0);
    })) found.add('chromatic-solfege-1');
  }
  if (object(value.source) && Array.isArray(notes) && needsUncommonNames(value.source, notes, input)) found.add('uncommon-names-1');
  // Only Uno234 keeps its settings under `preferences`. Baseline pages refuse the whole exercise. Rhythm Craft has always read its own form.
  if (object(value.preferences) && object(value.preferences.generation) && narrowedMeter(value.preferences.generation as unknown as GenerationSettings)) found.add('level-meter-1');
  for (const child of Object.values(value)) find(child, input, found);
}
/** Every format in these payloads. Settings, a projector demo and a student's own range all go through here. */
export function requiredFormats(...payloads: unknown[]): FormatNeed[] {
  const found = new Set<FormatNeed>();
  for (const payload of payloads) find(payload, undefined, found);
  return [...found];
}
export const canRead = (reads: readonly string[] | undefined, needs: readonly FormatNeed[]) => needs.every(name => !!reads?.includes(name));
