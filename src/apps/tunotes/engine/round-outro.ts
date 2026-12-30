/** What the Chromatic Tug result screen says about a finished round. No screen code. See docs/architecture/round-outro.md. */
import type { InputMode } from '../domain/input.ts';
import { placementName, positionName, type StringEvidence } from '../domain/string-practice.ts';
import { pitchLabel, spelling, type SpelledPitch } from '../domain/notation.ts';
import { instruments, type Preset } from '../domain/presets.ts';
import { strongRound } from './adaptive.ts';
import type { Observation } from './practice.ts';

/** Plain text with some parts in bold. */
/** Bold words may say what they are about: which notes, or how to answer. */
export type Words = readonly (string | { readonly b: string; readonly about?: 'notes' | 'way' })[];
export const plain = (words: Words) => words.map(word => typeof word === 'string' ? word : word.b).join('');

const numbers = ['no', 'one', 'two', 'three', 'four', 'five', 'six', 'seven', 'eight', 'nine', 'ten'];
const often = (n: number) => n === 1 ? 'once' : n === 2 ? 'twice' : `${numbers[n] ?? n} times`;
const every = (n: number) => n === 2 ? 'Both times' : 'Each time';
const some = (n: number, one: string, many: string) => `${n} ${n === 1 ? one : many}`;
const list = (items: readonly string[]) => items.length < 2 ? items[0] ?? '' : `${items.slice(0, -1).join(', ')} and ${items.at(-1)}`;

export interface NoteTally { asked: number; missed: number; said: Map<string, number>; fingering: number; key: number; heard: number; late: number }
/** Every answer of one round, by written note. `Practice` keeps only the last 100. Never saved. */
export class RoundTally {
  readonly notes = new Map<string, NoteTally>();
  readonly placements = new Map<string, number>();
  readonly corrections = new Map<string, number>();
  readonly stringAttacks = new Map<StringEvidence['result'], number>();
  stringAttack({ result, cue, corrected }: StringEvidence) {
    this.stringAttacks.set(result, (this.stringAttacks.get(result) ?? 0) + 1);
    const target = cue ?? corrected;
    if (!target) return;
    const label = positionName(target) + placementName(target.placement) + ' on ' + target.string;
    const counts = cue ? this.placements : this.corrections;
    counts.set(label, (counts.get(label) ?? 0) + 1);
  }
  /** P12. Celebrate the pitch reached after a reminder, even via another valid stop. */
  placementDetails() {
    const rows: [string, string][] = [];
    for (const [label, count] of this.placements) {
      if (count < 2) continue;
      const corrected = this.corrections.get(label) ?? 0;
      const success = corrected ? ' You found the note ' + often(corrected) + ' on the next try.' : '';
      rows.push([label, count + ' reminders.' + success]);
    }
    return rows;
  }
  readonly modes = new Set<InputMode>();
  record({ pitch, answer, correct }: Observation, mode: InputMode) {
    this.modes.add(mode);
    const label = pitchLabel(pitch);
    const note = this.notes.get(label) ?? { asked: 0, missed: 0, said: new Map(), fingering: 0, key: 0, heard: 0, late: 0 };
    this.notes.set(label, note);
    note.asked++;
    if (correct) return;
    note.missed++;
    if (!('kind' in answer)) note.said.set(spelling(answer), (note.said.get(spelling(answer)) ?? 0) + 1);
    else if (answer.kind === 'solfege') note.said.set(answer.syllable, (note.said.get(answer.syllable) ?? 0) + 1);
    else if (answer.kind === 'fingering') note.fingering++;
    else if (answer.kind === 'keyboard') { if (answer.matchOctave) note.heard++; else note.key++; }
    else note.late++;
  }
  missed(pitch: SpelledPitch) { return this.notes.get(pitchLabel(pitch))?.missed ?? 0; }
}

/** Fewer answers than this say little about a note, so nothing is offered. */
export const QUICK_ROUND = 10;
export type RoundKind = 'none' | 'quick' | 'strong' | 'steady' | 'between' | 'rough';
export function roundKind(attempts: number, correct: number): RoundKind {
  if (!attempts) return 'none';
  if (attempts < QUICK_ROUND) return 'quick';
  if (strongRound(attempts, correct)) return 'strong';
  const accuracy = correct / attempts;
  return accuracy >= .9 ? 'steady' : accuracy < .7 ? 'rough' : 'between';
}
export function praise(kind: RoundKind, perfect: boolean) {
  if (kind === 'none') return 'Ready when you are.';
  if (perfect && kind !== 'quick') return 'Every single one!';
  return { quick: 'A quick one!', strong: 'Great round!', steady: 'Nice start!', between: 'Good practice!', rough: 'These are tricky.' }[kind];
}

/** A way to answer, with the words that go around the notes. */
export interface Way { readonly verb: string; readonly past: string; readonly tail: string }
const instrumentNames: Record<string, string> = { keyboards: 'mallets', 'alto-sax': 'alto sax' };
export function instrumentName(id: string | undefined) {
  if (!id) return 'instrument';
  const name = instruments.find(item => item.id === id)?.name;
  return instrumentNames[id] ?? name?.replace(/^(B♭|F) | \(.*\)$/g, '').toLowerCase() ?? 'instrument';
}
export function wayWords(mode: InputMode, { piano, instrument }: { piano: boolean; instrument?: string }): Way {
  if (mode === 'names') return { verb: 'name', past: 'named', tail: '' };
  if (mode === 'solfege') return { verb: 'name', past: 'named', tail: 'in solfège' };
  if (mode === 'instrument') return { verb: 'play', past: 'played', tail: piano ? 'on piano keys' : 'with fingerings' };
  return instrument?.startsWith('vocal-') ? { verb: 'sing', past: 'sang', tail: '' } : { verb: 'play', past: 'played', tail: `on my ${instrumentName(instrument)}` };
}

/** One sentence about the round. `tries` counts every answer. With Correct Only a note can take several, so the
 * two numbers no longer count the same thing and the sentence names both. */
export function roundSentence({ attempts, correct, pool, preset, way, retries }: {
  attempts: number; correct: number; pool: number; preset: Preset; way?: Way; retries: boolean;
}): Words {
  const past = way?.past ?? 'answered';
  const where: Words = preset.keyless ? [] : [' in ', { b: `${spelling(preset.key.tonic)} major` }];
  if (!attempts) return pool === 1 ? ['No notes yet. ', { b: 'This one' }, ' is waiting.'] : ['No notes yet. ', { b: `These ${pool}` }, ' are waiting.'];
  if (!correct) return ['You tried ', { b: some(attempts, 'note', 'notes') }, ...where, '.'];
  if (correct === attempts) return ['You ', past, ' ', { b: attempts === 1 ? 'your first note' : `all ${attempts} notes` }, ...where, '.'];
  if (retries) return ['You ', past, ' ', { b: some(correct, 'note', 'notes') }, ...where, ' in ', { b: `${attempts} tries` }, '.'];
  return ['You ', past, ' ', { b: `${correct} of ${attempts}` }, ' notes', ...where, '.'];
}

/** What happened on one note, in words that claim only what the answers show. */
export function aboutNote(pitch: SpelledPitch, tally: RoundTally): Words {
  const label = pitchLabel(pitch), name = { b: label }, note = tally.notes.get(label);
  if (!note) return [name, ' didn’t come up this round.'];
  const { asked, missed } = note;
  if (!missed) return [name, ' is steady.'];
  const score = asked === 1 ? ' slipped.' : missed === asked ? ` slipped ${missed === 2 ? 'both' : `all ${missed}`} times.` : ` slipped ${missed} of ${asked} times.`;
  const why: string[] = [];
  const said = [...note.said].sort((a, b) => b[1] - a[1]), spoken = said.reduce((sum, [, n]) => sum + n, 0);
  if (said.length === 1) why.push(missed === 1 ? `You said ${said[0]![0]}.` : spoken === missed ? `${every(missed)}, you said ${said[0]![0]}.` : `You said ${said[0]![0]} ${often(spoken)}.`);
  else if (said.length > 1) {
    const [top, second] = said as [[string, number], [string, number]];
    if (said.length === 2 && top[1] > 1) why.push(`You said ${top[0]} ${often(top[1])} and ${second[0]} ${often(second[1])}.`);
    else if (top[1] > second[1]) why.push(`Most often, you said ${top[0]}.`);
    else if (said.length <= 3 && top[1] === 1) why.push(`You said ${list(said.map(([word]) => word))}.`);
    else why.push('You said a few different notes.');
  }
  // These answers show a hand, a key or a sound. They do not say which note the student was thinking of.
  if (note.fingering) why.push(note.fingering === 1 ? 'You tried a different fingering.' : 'You tried other fingerings.');
  if (note.key) why.push(note.key === 1 ? 'You pressed a different key.' : 'You pressed other keys.');
  if (note.heard) why.push(note.heard === 1 ? 'The mic heard a different note.' : 'The mic heard other notes.');
  if (note.late) why.push(note.late === missed && missed > 1 ? `Time ran out ${missed === 2 ? 'both' : 'all'} times.` : note.late === 1 ? `Time ran out${missed > 1 ? ' once' : ''}.` : `Time ran out ${often(note.late)}.`);
  return [name, `${score} ${why.slice(0, 2).join(' ')}`];
}
/** The line under the staff. `hidden` counts slipped notes that a narrow staff leaves out. */
export function slippedLine(pool: readonly SpelledPitch[], tally: RoundTally, hidden = 0): Words {
  if (!tally.notes.size) return ['Tap a note to hear it.'];
  const slipped = pool.filter(pitch => tally.missed(pitch)).sort((a, b) => tally.missed(b) - tally.missed(a));
  if (!slipped.length) return ['All steady. Tap a note to hear it.'];
  const most = tally.missed(slipped[0]!), top = slipped.filter(pitch => tally.missed(pitch) === most);
  if (hidden) return [`${slipped.length} notes slipped, more than fit here. Tap one to see why.`];
  if (slipped.length === 1) return [{ b: pitchLabel(top[0]!) }, ` slipped away ${often(most)}. Tap it to see why.`];
  if (top.length > 2) return [top.length === slipped.length ? `${top.length} notes slipped away. Tap one to see why.` : 'A few notes slipped away. Tap one to see why.'];
  return [...top.flatMap((pitch, i) => i ? [' and ', { b: pitchLabel(pitch) }] : [{ b: pitchLabel(pitch) }]), ` slipped away ${top.length === slipped.length ? often(most) : 'most'}. Tap a note to see why.`];
}


export interface NoteOffer { readonly kind: 'more' | 'tricky' | 'home' | 'same'; readonly preset: Preset; readonly label: string; readonly detail: string }
export interface WayOffer {
  readonly kind: 'fingering' | 'instrument'; readonly way: Way; readonly label: string; readonly detail: string;
  /** Whether these notes can be answered this way. */
  readonly suits: (preset: Preset) => boolean;
}
type Pick = { readonly notes?: NoteOffer; readonly way?: WayOffer };
const ends = (preset: Preset) => `${pitchLabel(preset.pool[0]!)} to ${pitchLabel(preset.pool.at(-1)!)}`;
export function noteOffer(kind: NoteOffer['kind'], preset: Preset, size: number): NoteOffer {
  const count = preset.pool.length;
  if (kind === 'same') return { kind, preset, label: 'Same notes', detail: 'In Practice' };
  if (kind === 'tricky') return { kind, preset, label: `Just ${ends(preset)}`, detail: 'The tricky ones' };
  if (kind === 'home') return { kind, preset, label: `All ${count} notes`, detail: 'Your whole set' };
  return { kind, preset, label: `${count} notes`, detail: `${count - size} new` };
}
/** Says exactly what Practice will start. */
export function nextSentence({ notes, way: chosen }: Pick, size: number, current: Way): Words {
  const { verb, tail } = chosen?.way ?? current;
  const what = !notes || notes.kind === 'same' ? size === 1 ? 'the same note' : `the same ${size} notes` : notes.kind === 'tricky' ? `just ${ends(notes.preset)}`
    : notes.kind === 'home' ? `all ${notes.preset.pool.length} notes` : `${notes.preset.pool.length} notes`;
  const words = { b: what, about: 'notes' } as const;
  return tail ? [`Next, I’ll ${verb} `, words, ' ', { b: tail, about: 'way' }, '.'] : ['Next, I’ll ', { b: verb, about: 'way' }, ' ', words, '.'];
}
/** One warm line for the choice under it. */
export function nextCheer({ notes, way }: Pick, { kind, preset, notes: offers, ways }: { kind: RoundKind; preset: Preset; notes: readonly NoteOffer[]; ways: readonly WayOffer[] }): string {
  if (notes && way) return notes.kind === 'home' ? 'The whole set and a new skill. Go for it!' : 'New notes and a new skill. Go for it!';
  if (way) return way.kind === 'instrument' ? 'You know these. Let’s hear them!' : way.way.tail === 'on piano keys' ? 'You know the names. Now find the keys.' : 'You know the names. Now try the fingerings.';
  if (notes) {
    if (notes.kind === 'same') return 'Take your time. You can try the Challenge again later.';
    if (notes.kind === 'tricky') return 'A little extra time with the tricky ones.';
    if (notes.kind === 'home') return 'Bring those notes back to the others.';
    const added = notes.preset.pool.length - preset.pool.length;
    return added > 4 ? 'A big stretch. Take your time.' : `You’re ready for ${added === 1 ? 'a new note' : `${numbers[added]} new notes`}.`;
  }
  if (kind === 'none') return 'No rush. Start whenever you like.';
  if (kind === 'quick') return 'No rush. A few more and they’ll start to stick.';
  if (offers[0]?.kind === 'tricky') return 'Or give the tricky ones a little extra time.';
  if (offers.length || ways.length) return 'Or pull the rope to try something new.';
  return kind === 'strong' ? 'You know these well. Play them again any time.' : 'A few more and they’ll start to stick.';
}
