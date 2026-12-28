/** The optional pitch layer of a Rhythm Craft puzzle.
 *
 * Rhythm generation stays in ./generator.ts. This module gives each attack of a finished rhythm a written pitch from
 * the student's own note range, and answers questions about writing pitches on one staff. It draws nothing.
 * See docs/architecture/rhythm-craft-melody.md. */
import { compare, toNumber } from '../../music/fraction.ts';
import type { Fraction } from '../../music/fraction.ts';
import { deriveScore } from '../../music/score.ts';
import type { RhythmScore } from '../../music/score.ts';
import { printedAccidentals } from '../../music/accidentals.ts';
import {
  chromatic,
  diatonic,
  keyAccidental,
  pitchLabel,
  spelling,
  staffPosition,
  type Alteration,
  type Clef,
  type KeySignature,
  type SpelledPitch,
} from '../tunotes/domain/notation.ts';
import { clefForPitch, instruments, type Preset } from '../tunotes/domain/presets.ts';
import type { CraftPuzzle, PlacedEvent, WorkspaceState } from './model.ts';

/** What Rhythm Craft needs from the suite's selected range. */
export interface MelodyRange {
  readonly name: string;
  readonly instrument?: string;
  readonly clef: Clef;
  readonly availableClefs?: readonly Clef[];
  readonly key: KeySignature;
  readonly keyless: boolean;
  /** Whether the student's staff prints the key signature. Off prints accidentals beside the notes. */
  readonly showSignature: boolean;
  /** Every enabled written pitch, low to high. Two spellings of one sound are both here. */
  readonly pool: readonly SpelledPitch[];
  /** Semitones from concert to written pitch. B♭ trumpet is 2. */
  readonly transpose: number;
}

export interface CraftMelody {
  readonly range: MelodyRange;
  /** One clef for the whole puzzle. */
  readonly clef: Clef;
  /** The enabled pitches that this clef carries, low to high. */
  readonly pool: readonly SpelledPitch[];
  /** Written pitch for every sounding note of the score by note ID, including tied continuations. */
  readonly pitches: Readonly<Record<string, SpelledPitch>>;
}

const lowToHigh = (a: SpelledPitch, b: SpelledPitch) => chromatic(a) - chromatic(b) || diatonic(a) - diatonic(b);

export function samePitch(a: SpelledPitch | undefined, b: SpelledPitch | undefined): boolean {
  if (!a || !b) return a === b;
  return a.letter === b.letter && a.accidental === b.accidental && a.octave === b.octave;
}

export function rangeFromPreset(preset: Preset, showSignature: boolean): MelodyRange {
  const instrument = instruments.find(item => item.id === preset.instrument);
  return Object.freeze({
    name: instrument?.name ?? preset.name,
    ...(preset.instrument ? { instrument: preset.instrument } : {}),
    clef: preset.clef,
    ...(preset.availableClefs ? { availableClefs: preset.availableClefs } : {}),
    key: preset.key,
    keyless: Boolean(preset.keyless),
    showSignature: showSignature && !preset.keyless,
    pool: Object.freeze([...preset.pool].sort(lowToHigh)),
    transpose: instrument?.transpose ?? 0,
  });
}

export function rangeSpanLabel(range: MelodyRange): string {
  const low = pitchLabel(range.pool[0]!), high = pitchLabel(range.pool.at(-1)!);
  return low === high ? low : `${low}–${high}`;
}

/** Such as "B♭ Trumpet · C4–C5 · C major". */
export function rangeSummary(range: MelodyRange): string {
  return [range.name, rangeSpanLabel(range), range.keyless ? 'No key' : `${spelling(range.key.tonic)} ${range.key.mode}`].join(' · ');
}

/** Changes when a new puzzle is needed. */
export function rangeDigest(range: MelodyRange): string {
  return JSON.stringify([
    range.clef, range.availableClefs ?? null, range.key.fifths, range.keyless, range.showSignature,
    range.pool.map(pitchLabel), range.transpose,
  ]);
}

/** The sharps or flats printed after the clef. */
export function signatureFifths(range: MelodyRange): number {
  return range.showSignature ? range.key.fifths : 0;
}

/** The accidental that belongs to a letter without extra effort: the key's, or natural when there is no key. */
function homeAccidental(range: MelodyRange, letter: SpelledPitch['letter']): Alteration {
  return range.keyless ? 0 : keyAccidental(letter, range.key);
}
export function isHome(range: MelodyRange, pitch: SpelledPitch): boolean {
  return pitch.accidental === homeAccidental(range, pitch.letter);
}
export function isTonic(range: MelodyRange, pitch: SpelledPitch): boolean {
  return !range.keyless && pitch.letter === range.key.tonic.letter && pitch.accidental === range.key.tonic.accidental;
}

// --- Generation ---

function pickWeighted<T>(items: readonly { readonly value: T; readonly weight: number }[], random: () => number): T {
  const total = items.reduce((sum, item) => sum + item.weight, 0);
  let left = random() * total;
  for (const item of items) {
    left -= item.weight;
    if (left < 0) return item.value;
  }
  return items.at(-1)!.value;
}

/** Leaps this wide or smaller are comfortable to sing in one breath. */
const COMPASS = 12;

/** A singable stretch of a wide range. Every sound of the range can be drawn, across puzzles. */
function singableSounds(sounds: readonly number[], random: () => number): readonly number[] {
  if (sounds.at(-1)! - sounds[0]! <= COMPASS + 2) return sounds;
  const start = Math.floor(random() * sounds.length);
  let low = start, high = start;
  // Grow toward whichever neighbor is nearer. A sparse range still gets three sounds when it has them.
  while (low > 0 || high < sounds.length - 1) {
    const down = low > 0 ? sounds[start]! - sounds[low - 1]! : Infinity;
    const up = high < sounds.length - 1 ? sounds[high + 1]! - sounds[start]! : Infinity;
    const nextLow = down <= up ? low - 1 : low, nextHigh = down <= up ? high : high + 1;
    if (sounds[nextHigh]! - sounds[nextLow]! > COMPASS && high - low >= 2) break;
    low = nextLow; high = nextHigh;
  }
  return sounds.slice(low, high + 1);
}

/** Steps first, some repeats, a few skips. Works from real distance, so gaps in a custom range stay gaps. */
function intervalWeight(semitones: number): number {
  const size = Math.abs(semitones);
  if (size === 0) return 1.5;
  if (size <= 2) return 6;
  if (size <= 4) return 2.2;
  if (size === 5 || size === 7) return 0.9;
  if (size === 12) return 0.2;
  return size < 12 ? 0.25 : 0.03;
}

function walk(
  attacks: readonly { readonly start: Fraction; readonly duration: Fraction }[],
  sounds: readonly number[],
  range: MelodyRange,
  spelledHome: ReadonlySet<number>,
  random: () => number,
): number[] {
  const tonic = range.keyless ? undefined : ((chromatic({ ...range.key.tonic, octave: 4 }) % 12) + 12) % 12;
  const degree = (sound: number) => tonic === undefined ? undefined : (((sound - tonic) % 12) + 12) % 12;
  const stable = (sound: number) => [0, 4, 7].includes(degree(sound) ?? -1);
  // One simple shape for the phrase: rise and fall, dip and return, climb, or descend.
  const shape = pickWeighted([
    { value: 'arch', weight: 4 }, { value: 'valley', weight: 2 }, { value: 'rise', weight: 2 }, { value: 'fall', weight: 2 },
  ] as const, random);
  const turn = Math.max(1, Math.floor(attacks.length * (0.4 + random() * 0.3)));
  const heading = (i: number) =>
    shape === 'rise' ? 1 : shape === 'fall' ? -1 : (shape === 'arch') === (i < turn) ? 1 : -1;
  const line: number[] = [];
  for (let i = 0; i < attacks.length; i++) {
    const last = i === attacks.length - 1, previous = line[i - 1], before = line[i - 2];
    line.push(pickWeighted(sounds.map((sound, at) => {
      const home = spelledHome.has(sound);
      let weight: number;
      if (previous === undefined) {
        // Start where the shape has somewhere to go.
        const place = sounds.length > 1 ? at / (sounds.length - 1) : 0.5;
        weight = heading(0) > 0 ? 1.3 - place : 0.3 + place;
        if (stable(sound)) weight *= 2.5;
        if (!home) weight *= 0.3;
      } else {
        const move = sound - previous;
        weight = intervalWeight(move);
        if (move && Math.sign(move) === heading(i)) weight *= 1.9;
        if (before !== undefined && previous === before && move === 0) weight *= 0.12;
        // After a leap, turn back by step.
        if (before !== undefined && Math.abs(previous - before) >= 5 && move) {
          weight *= Math.abs(move) <= 2 && Math.sign(move) !== Math.sign(previous - before) ? 2.4 : 0.6;
        }
        // A changed note leans into its neighbor.
        if (!spelledHome.has(previous)) weight *= Math.abs(move) === 1 && home ? 6 : 0.5;
        else if (!home) weight *= Math.abs(move) <= 2 ? 0.45 : 0.15;
      }
      if (toNumber(attacks[i]!.duration) >= 0.5 && stable(sound)) weight *= 1.6;
      if (last) weight *= degree(sound) === 0 ? 6 : stable(sound) ? 2 : home ? 0.8 : 0.1;
      return { value: sound, weight };
    }), random));
  }
  return line;
}

/** Name each sound once per puzzle: the key's own spelling, then the plainest, then sharp going up and flat going down. */
function spellLine(line: readonly number[], pool: readonly SpelledPitch[], range: MelodyRange): SpelledPitch[] {
  const chosen = new Map<number, SpelledPitch>();
  return line.map((sound, i) => {
    const existing = chosen.get(sound);
    if (existing) return existing;
    const onward = line.slice(i + 1).find(other => other !== sound) ?? sound;
    const rising = onward >= sound;
    const spelled = pool.filter(pitch => chromatic(pitch) === sound).sort((a, b) =>
      Number(isHome(range, b)) - Number(isHome(range, a)) ||
      Math.abs(a.accidental) - Math.abs(b.accidental) ||
      (rising ? b.accidental - a.accidental : a.accidental - b.accidental))[0]!;
    chosen.set(sound, spelled);
    return spelled;
  });
}

/** A puzzle uses one clef. A part that reads several gets the clef in proportion to the notes it carries. */
function chooseClef(range: MelodyRange, random: () => number): Clef {
  if (!range.availableClefs || range.availableClefs.length < 2) return range.clef;
  const counts = new Map<Clef, number>();
  for (const pitch of range.pool) {
    const clef = clefForPitch(range, pitch);
    counts.set(clef, (counts.get(clef) ?? 0) + 1);
  }
  return pickWeighted([...counts].map(([value, weight]) => ({ value, weight })), random);
}

export function generateMelody(rhythm: RhythmScore, range: MelodyRange, random = Math.random): CraftMelody {
  if (!range.pool.length) throw new Error('Choose at least one note for the melody.');
  const clef = chooseClef(range, random);
  const pool = range.availableClefs && range.availableClefs.length > 1
    ? range.pool.filter(pitch => clefForPitch(range, pitch) === clef)
    : range.pool;
  const attacks = deriveScore(rhythm).attacks;
  const all = [...new Set(pool.map(chromatic))].sort((a, b) => a - b);
  const home = new Set(pool.filter(pitch => isHome(range, pitch)).map(chromatic));
  const variety = Math.min(3, all.length, attacks.length);
  let line: number[] = [];
  for (let attempt = 0; attempt < 8; attempt++) {
    const next = walk(attacks, singableSounds(all, random), range, home, random);
    if (new Set(next).size > new Set(line).size) line = next;
    if (new Set(line).size >= variety) break;
  }
  const spelled = spellLine(line, pool, range);
  const pitches: Record<string, SpelledPitch> = {};
  attacks.forEach((attack, i) => {
    for (const member of attack.sources) pitches[member.source.id] = spelled[i]!;
  });
  return Object.freeze({ range, clef, pool, pitches: Object.freeze(pitches) });
}

export function withMelody(puzzle: CraftPuzzle, range: MelodyRange, random = Math.random): CraftPuzzle {
  return Object.freeze({ ...puzzle, melody: generateMelody(puzzle.score, range, random) });
}

// --- Writing on the staff ---

/** The spellings the range enables on one line or space, flat to sharp. */
export function spellingsAt(melody: CraftMelody, place: number): readonly SpelledPitch[] {
  return melody.pool.filter(pitch => diatonic(pitch) === place).sort((a, b) => a.accidental - b.accidental);
}
export function alternatives(melody: CraftMelody, pitch: SpelledPitch): readonly SpelledPitch[] {
  return spellingsAt(melody, diatonic(pitch));
}

/** Lines and spaces that hold an enabled note, low to high. */
export function enabledPlaces(melody: CraftMelody): readonly number[] {
  return [...new Set(melody.pool.map(diatonic))].sort((a, b) => a - b);
}

/** Snap a height on the staff, in staff steps from the bottom line, to the nearest enabled line or space. */
export function nearestPlace(melody: CraftMelody, position: number): number {
  const bottom = diatonic(melody.pool[0]!) - staffPosition(melody.pool[0]!, melody.clef);
  return enabledPlaces(melody).reduce((best, place) =>
    Math.abs(place - bottom - position) < Math.abs(best - bottom - position) ? place : best);
}

function before(a: Pick<PlacedEvent, 'start'>, b: Pick<PlacedEvent, 'start'>) { return compare(a.start, b.start) < 0; }

/** The event that is tied into this one, if any. */
function tiedFrom(workspace: WorkspaceState, event: PlacedEvent): PlacedEvent | undefined {
  const tie = workspace.ties.find(item => item.toId === event.id);
  return tie && workspace.events.find(item => item.id === tie.fromId);
}

/** The printed sign for each placed note. A sign holds until the barline, as in printed music.
 * A note tied over the barline keeps its pitch without a new sign, and passes nothing on to the new measure. */
export function placedSigns(puzzle: CraftPuzzle, workspace: WorkspaceState): ReadonlyMap<string, Alteration> {
  const signs = new Map<string, Alteration>();
  if (!puzzle.melody) return signs;
  for (let measure = 0; measure < puzzle.score.measures.length; measure++) {
    const written = workspace.events
      .filter(event => event.measure === measure && event.pitch)
      .sort((a, b) => compare(a.start, b.start))
      .filter(event => {
        const from = tiedFrom(workspace, event);
        return !from || from.measure === measure;
      });
    printedAccidentals(written.map(event => event.pitch!), signatureFifths(puzzle.melody.range), 'measure')
      .forEach((sign, i) => { if (sign !== undefined) signs.set(written[i]!.id, sign); });
  }
  return signs;
}

/** What a plain note on this line or space means here: an accidental earlier in the measure, then the key.
 * When the range leaves that spelling out, the closest enabled one is used. */
export function spellingFor(
  puzzle: CraftPuzzle,
  workspace: WorkspaceState,
  place: number,
  at: { readonly measure: number; readonly start: Fraction; readonly ignoreId?: string },
): SpelledPitch {
  const melody = puzzle.melody!;
  const enabled = spellingsAt(melody, place);
  const earlier = workspace.events
    .filter(event => event.id !== at.ignoreId && event.measure === at.measure && event.pitch &&
      diatonic(event.pitch) === place && before(event, at))
    .sort((a, b) => compare(b.start, a.start))[0];
  const wanted = earlier?.pitch!.accidental ?? homeAccidental(melody.range, enabled[0]!.letter);
  return [...enabled].sort((a, b) =>
    Math.abs(a.accidental - wanted) - Math.abs(b.accidental - wanted) || Math.abs(a.accidental) - Math.abs(b.accidental))[0]!;
}

/** The next enabled line or space up or down. Undefined at the edge of the range. */
export function stepPlace(melody: CraftMelody, pitch: SpelledPitch, direction: 1 | -1): number | undefined {
  const here = diatonic(pitch);
  const places = enabledPlaces(melody);
  return direction > 0 ? places.find(place => place > here) : places.filter(place => place < here).at(-1);
}

/** Where a note lands when no height was pointed at, as from the keyboard: level with the note before it. */
export function startingPitch(puzzle: CraftPuzzle, workspace: WorkspaceState, measure: number, start: Fraction): SpelledPitch {
  const melody = puzzle.melody!;
  const previous = workspace.events
    .filter(event => event.pitch && (event.measure < measure || event.measure === measure && compare(event.start, start) < 0))
    .sort((a, b) => b.measure - a.measure || compare(b.start, a.start))[0];
  if (previous?.pitch) return previous.pitch;
  return melody.pool.find(pitch => isTonic(melody.range, pitch)) ?? melody.pool[0]!;
}

// --- Dragging a placed note ---

export interface DragIntent { readonly time: boolean; readonly pitch: boolean }
/** Which directions a drag has committed to. A sideways move keeps its pitch and a vertical move keeps its beat until
 * the pointer clearly goes the other way too. Once committed, a direction follows the pointer for the rest of the drag. */
export function dragIntent(previous: DragIntent, dx: number, dy: number, stepPx: number): DragIntent {
  const across = Math.abs(dx), along = Math.abs(dy);
  return {
    time: previous.time || across >= 12 && across > along * 0.45,
    pitch: previous.pitch || along >= Math.max(5, stepPx * 0.6) && along > across * 0.45,
  };
}

/** Written pitches in sounding order, one for each attack. */
export function attackPitches(workspace: WorkspaceState): readonly SpelledPitch[] {
  const continued = new Set(workspace.ties.map(tie => tie.toId));
  return [...workspace.events]
    .filter(event => event.kind === 'note' && event.pitch && !continued.has(event.id))
    .sort((a, b) => a.measure - b.measure || compare(a.start, b.start))
    .map(event => event.pitch!);
}
/** The written note the melody begins on. */
export function firstAttack(puzzle: CraftPuzzle) {
  return deriveScore(puzzle.score).symbols.find(symbol => symbol.source.kind === 'note');
}
export function targetPitches(puzzle: CraftPuzzle): readonly SpelledPitch[] {
  return deriveScore(puzzle.score).attacks.map(attack => puzzle.melody!.pitches[attack.sources[0]!.source.id]!);
}
