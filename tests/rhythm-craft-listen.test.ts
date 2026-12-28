import assert from 'node:assert/strict';
import test from 'node:test';
import { defaultCraftConfig } from '../src/apps/rhythm-craft/config.ts';
import { generateCraftPuzzle } from '../src/apps/rhythm-craft/generator.ts';
import {
  describeParts, earBonus, heardParts, listenFeedback, newParts, nextDisclosure, noteWorth, soundsAlike, visibleMismatches,
  type EarPart,
} from '../src/apps/rhythm-craft/listen.ts';
import { loadListenFirst } from '../src/apps/rhythm-craft/listen-settings.ts';
import { validateMelody } from '../src/apps/rhythm-craft/melody-check.ts';
import { generateMelody, rangeFromPreset, withMelody, type MelodyRange } from '../src/apps/rhythm-craft/melody.ts';
import type { CraftPuzzle, PlacedEvent, WorkspaceState } from '../src/apps/rhythm-craft/model.ts';
import { totalMaterialCount } from '../src/apps/rhythm-craft/sharing.ts';
import { validatePuzzle } from '../src/apps/rhythm-craft/validator.ts';
import { chromatic, diatonic, parsePitch } from '../src/apps/tunotes/domain/notation.ts';
import { presets } from '../src/apps/tunotes/domain/presets.ts';
import { note, score, type RhythmEvent } from '../src/music/measure.ts';
import { deriveScore } from '../src/music/score.ts';

function seeded(seed: number) { let s = seed; return () => (s = (s * 1103515245 + 12345) % 2147483648) / 2147483648; }
const base = rangeFromPreset(presets.find(p => p.id === 'trumpet-bb-one-octave')!, true);
const everyNote: MelodyRange = { ...base, pool: 'C4 C#4 Db4 D4 D#4 Eb4 E4 F4 F#4 Gb4 G4 G#4 Ab4 A4 A#4 Bb4 B4 C5'.split(' ').map(parsePitch)
  .sort((a, b) => chromatic(a) - chromatic(b) || diatonic(a) - diatonic(b)) };

type Expression = CraftPuzzle['expressions'][string];
type Bar = readonly RhythmEvent[];
/** A 4/4 puzzle, rhythm only unless pitches are given, one for each attack. */
function craft(bars: readonly [Bar, Bar], pitches?: string, marks: Record<number, Expression> = {}): CraftPuzzle {
  const music = score(bars.map(notes => ({ meter: [4, 4], notes: [...notes] })));
  const { attacks, symbols } = deriveScore(music);
  const expressions = Object.fromEntries(Object.entries(marks).map(([i, mark]) => [attacks[+i]!.sources[0]!.source.id, mark]));
  const notes = symbols.filter(s => s.source.kind === 'note'), rests = symbols.filter(s => s.source.kind === 'rest');
  const puzzle: CraftPuzzle = {
    id: 'listen', config: defaultCraftConfig(), score: music, meter: '4/4', expressions, pieces: [], snapStep: [1, 16],
    reward: {
      structure: notes.length, detail: rests.length, connectors: symbols.filter(s => s.source.dots).length + symbols.filter(s => s.source.tieNext).length,
      decor: Object.values(marks).reduce((n, mark) => n + Number(Boolean(mark.dynamic)) + Number(Boolean(mark.articulation)), 0),
    },
  };
  if (!pitches) return puzzle;
  const names = pitches.split(' ').map(parsePitch), made: Record<string, ReturnType<typeof parsePitch>> = {};
  attacks.forEach((attack, i) => attack.sources.forEach(member => { made[member.source.id] = names[i]!; }));
  return { ...puzzle, melody: { ...generateMelody(music, everyNote, seeded(1)), pitches: made } };
}
/** The finished response. Pieces are named p0, p1 … in the order they are heard. */
function solved(puzzle: CraftPuzzle): WorkspaceState {
  const { symbols } = deriveScore(puzzle.score);
  const events: PlacedEvent[] = symbols.map((s, i) => ({
    id: `p${i}`, measure: s.measure, start: s.localStart, kind: s.source.kind, type: s.source.type, dots: (s.source.dots ?? 0) as 0 | 1,
    ...puzzle.expressions[s.source.id],
    ...(puzzle.melody && s.source.kind === 'note' ? { pitch: puzzle.melody.pitches[s.source.id]! } : {}),
  }));
  const ties = symbols.flatMap((s, i) => s.source.tieNext ? [{ id: `t${i}`, fromId: `p${i}`, toId: `p${i + 1}` }] : []);
  return { events, ties, nextId: 99 };
}
const change = (state: WorkspaceState, id: string, next: Partial<PlacedEvent>): WorkspaceState =>
  ({ ...state, events: state.events.map(e => e.id === id ? { ...e, ...next } : e) });
const only = (state: WorkspaceState, ...ids: string[]): WorkspaceState => ({ ...state, events: state.events.filter(e => ids.includes(e.id)), ties: state.ties.filter(t => ids.includes(t.fromId) && ids.includes(t.toId)) });
const keys = (parts: readonly EarPart[], kind: EarPart['kind']) => parts.filter(p => p.kind === kind).flatMap(p => p.eventIds).sort();
const paid = (puzzle: CraftPuzzle, state: WorkspaceState) => totalMaterialCount((puzzle.melody ? validateMelody(puzzle, state) : validatePuzzle(puzzle, state, 'exact')).earned);
const quarters = [note('quarter'), note('quarter'), note('quarter'), note('quarter')];
const eight = () => craft([quarters, quarters], 'C4 D4 E4 F4 G4 F4 E4 D4');

test('Listen First is off until a student turns it on', () => {
  assert.equal(loadListenFirst(), false);
  const saved = new Map<string, string>(), globals = globalThis as { localStorage?: unknown }, before = Object.getOwnPropertyDescriptor(globalThis, 'localStorage');
  Object.defineProperty(globalThis, 'localStorage', { configurable: true, value: { getItem: (k: string) => saved.get(k) ?? null, setItem: (k: string, v: string) => saved.set(k, v) } });
  try {
    for (const [text, on] of [['{"enabled":true}', true], ['{"enabled":false}', false], ['{"enabled":"yes"}', false], ['{', false], ['null', false]] as const) {
      saved.set('tuno:rhythm-craft:listen', text);
      assert.equal(loadListenFirst(), on, text);
    }
  } finally { if (before) Object.defineProperty(globalThis, 'localStorage', before); else delete globals.localStorage; }
});

test('a melody opens in two steps and a rhythm in one; each hidden layer adds one to a note', () => {
  assert.deepEqual([nextDisclosure('sound', true), nextDisclosure('rhythm', true), nextDisclosure('sound', false)], ['rhythm', 'full', 'full']);
  assert.deepEqual([noteWorth('sound', true), noteWorth('rhythm', true), noteWorth('full', true)], [3, 2, 1]);
  assert.deepEqual([noteWorth('sound', false), noteWorth('full', false)], [2, 1]);
});

test('the full blueprint earns no bonus, so ordinary play is unchanged', () => {
  const puzzle = eight();
  assert.deepEqual(heardParts(puzzle, solved(puzzle), 'full'), []);
  assert.equal(paid(puzzle, solved(puzzle)), 8);
});

test('three notes by ear, three pitches after the rhythm opens, two from the blueprint: 17', () => {
  const puzzle = eight(), done = solved(puzzle);
  // The first note's pitch is marked on the staff, so the three are p1, p2 and p3.
  const first = heardParts(puzzle, only(done, 'p1', 'p2', 'p3'), 'sound');
  const second = newParts(first, heardParts(puzzle, only(done, 'p1', 'p2', 'p3', 'p4', 'p5', 'p6'), 'rhythm'));
  assert.equal(describeParts(first), '3 rhythms and 3 pitches');
  assert.equal(describeParts(second), '3 pitches');
  assert.equal(totalMaterialCount(earBonus([...first, ...second])) + paid(puzzle, done), 17);
});

test('the whole melody by ear is 23: three for each note, less the pitch that is given', () => {
  const puzzle = eight(), done = solved(puzzle), parts = heardParts(puzzle, done, 'sound');
  assert.equal(keys(parts, 'pitch').includes('p0'), false);
  assert.equal(paid(puzzle, done) + totalMaterialCount(earBonus(parts)), 23);
});

test('rhythm first and pitch after the rhythm opens is still three: opening a layer costs nothing already found', () => {
  const puzzle = eight(), done = solved(puzzle);
  const flat = { ...done, events: done.events.map(e => ({ ...e, pitch: parsePitch('C4') })) };
  const rhythm = heardParts(puzzle, flat, 'sound');
  assert.deepEqual([keys(rhythm, 'rhythm').length, keys(rhythm, 'pitch').length], [8, 0]);
  const pitch = newParts(rhythm, heardParts(puzzle, done, 'rhythm'));
  assert.equal(paid(puzzle, done) + totalMaterialCount(earBonus([...rhythm, ...pitch])), 23);
});

test('onset, length and pitch are separate: a wrong length keeps the pitch, a wrong onset earns neither', () => {
  const puzzle = craft([[note('half'), note('half')], [note('half'), note('half')]], 'C4 E4 G4 D4'), done = solved(puzzle);
  const short = heardParts(puzzle, change(done, 'p1', { type: 'quarter' }), 'sound');
  assert.equal(keys(short, 'rhythm').includes('p1'), false);
  assert.equal(keys(short, 'pitch').includes('p1'), true);
  const late = heardParts(puzzle, only(change(done, 'p1', { type: 'quarter', start: [3, 4] }), 'p1'), 'sound');
  assert.deepEqual(late, []);
  const wrong = heardParts(puzzle, change(done, 'p1', { pitch: parsePitch('F4') }), 'sound');
  assert.equal(keys(wrong, 'rhythm').includes('p1'), true);
  assert.equal(keys(wrong, 'pitch').includes('p1'), false);
});

test('a melody in the right order but the wrong rhythm keeps its opening run of pitches', () => {
  const puzzle = craft([[note('half'), note('half')], [note('half'), note('half')]], 'C4 E4 G4 D4'), done = solved(puzzle);
  const crowd = (count: number, last = 'D4'): WorkspaceState => ({ ...done, events: ['C4', 'E4', 'G4', last].slice(0, count).map((name, i) =>
    ({ id: `p${i}`, measure: 0, start: [i, 4] as const, kind: 'note', type: 'quarter', dots: 0, pitch: parsePitch(name) })) });
  assert.deepEqual(keys(heardParts(puzzle, crowd(4), 'sound'), 'pitch'), ['p1', 'p2', 'p3']);
  assert.deepEqual(keys(heardParts(puzzle, crowd(4, 'F4'), 'sound'), 'pitch'), ['p1', 'p2']);
  assert.deepEqual(keys(heardParts(puzzle, crowd(2), 'sound'), 'pitch'), [], 'two notes are too few to be sure');
});

test('a rhythm sketched on one line earns no pitch, unless the melody really repeats', () => {
  const puzzle = craft([quarters, quarters], 'C4 C4 E4 C4 G4 C4 D4 C4'), done = solved(puzzle);
  const sketch = { ...done, events: done.events.map(e => ({ ...e, pitch: parsePitch('C4') })) };
  assert.equal(keys(heardParts(puzzle, sketch, 'sound'), 'pitch').length, 0);
  const repeated = craft([quarters, quarters], 'C4 C4 C4 C4 C4 C4 C4 C4');
  assert.equal(keys(heardParts(repeated, solved(repeated), 'sound'), 'pitch').length, 7);
});

test('an enharmonic twin sounds right, so it counts', () => {
  const puzzle = craft([quarters, quarters], 'C4 F#4 G4 F#4 E4 D4 E4 C4'), twin = change(solved(puzzle), 'p1', { pitch: parsePitch('Gb4') });
  assert.equal(keys(heardParts(puzzle, twin, 'sound'), 'pitch').includes('p1'), true);
  assert.equal(soundsAlike(puzzle, twin), true);
});

test('a tied note is one rhythm and one pitch, however its length is divided', () => {
  const tied = [note('quarter'), note('quarter', { tieNext: true }), note('eighth'), note('eighth'), note('quarter')];
  const puzzle = craft([tied, quarters], 'C4 E4 G4 D4 C4 E4 G4 D4'), done = solved(puzzle), parts = heardParts(puzzle, done, 'sound');
  assert.equal(describeParts(parts), '8 rhythms and 7 pitches');
  assert.deepEqual(earBonus(parts), { structure: 9 + 7, detail: 0, connectors: 1, decor: 0 });
  // The same sound as one dotted quarter.
  const dotted: WorkspaceState = { events: done.events.filter(e => e.id !== 'p2').map(e => e.id === 'p1' ? { ...e, dots: 1 as const } : e), ties: [], nextId: 99 };
  assert.equal(soundsAlike(puzzle, dotted), true);
  assert.equal(describeParts(heardParts(puzzle, dotted, 'sound')), '8 rhythms and 7 pitches');
  // Without the tie there are two attacks, and the length is wrong.
  const loose = { ...done, ties: [] };
  assert.equal(soundsAlike(puzzle, loose), false);
  assert.equal(keys(heardParts(puzzle, loose, 'sound'), 'rhythm').includes('p1'), false);
});

test('a dot belongs to its note, and a missing dot is a different length', () => {
  const bar = [note('quarter', { dots: 1 }), note('eighth'), note('half')], puzzle = craft([bar, quarters]), done = solved(puzzle);
  assert.deepEqual(earBonus(heardParts(puzzle, done, 'sound')), { structure: 7, detail: 0, connectors: 1, decor: 0 });
  assert.deepEqual(earBonus(heardParts(puzzle, change(done, 'p0', { dots: 0 }), 'sound')), { structure: 6, detail: 0, connectors: 0, decor: 0 });
});

test('a rest is a silence the student wrote: it has no pitch, and an empty space is not one', () => {
  const rest = note('quarter', { kind: 'rest' });
  const puzzle = craft([[note('quarter'), rest, rest, note('quarter')], quarters], 'C4 E4 G4 D4 C4 E4'), done = solved(puzzle);
  const parts = heardParts(puzzle, done, 'sound');
  assert.equal(earBonus(parts).detail, 2);
  assert.equal(describeParts(parts), '7 rhythms and 5 pitches', 'one silence');
  const half: WorkspaceState = { ...done, events: done.events.filter(e => e.id !== 'p2').map(e => e.id === 'p1' ? { ...e, type: 'half' as const } : e) };
  assert.equal(earBonus(heardParts(puzzle, half, 'sound')).detail, 2, 'two quarter rests and a half rest are one silence');
  assert.equal(earBonus(heardParts(puzzle, only(done, 'p0', 'p1', 'p3'), 'sound')).detail, 0, 'half of the silence');
  assert.equal(earBonus(heardParts(puzzle, only(done, 'p0', 'p3'), 'sound')).detail, 0, 'an empty space');
});

test('expression is found by ear only while it is hidden', () => {
  const puzzle = craft([quarters, quarters], 'C4 D4 E4 F4 G4 F4 E4 D4', { 0: { dynamic: 'mf' }, 2: { articulation: 'accent' } } as Record<number, Expression>), done = solved(puzzle);
  assert.equal(earBonus(heardParts(puzzle, done, 'sound')).decor, 2);
  assert.equal(earBonus(heardParts(puzzle, done, 'rhythm')).decor, 0, 'the rhythm blueprint shows it');
  assert.match(describeParts(heardParts(puzzle, done, 'sound')), /, 7 pitches and 2 expression marks$/);
  assert.equal(earBonus(heardParts(puzzle, change(done, 'p2', { articulation: 'staccato' }), 'sound')).decor, 1);
});

test('an unfinished measure keeps what is right and an empty one earns nothing', () => {
  const puzzle = eight(), done = solved(puzzle);
  assert.equal(describeParts(heardParts(puzzle, only(done, 'p1'), 'sound')), '1 rhythm and 1 pitch');
  assert.deepEqual(heardParts(puzzle, { events: [], ties: [], nextId: 1 }, 'sound'), []);
  assert.equal(describeParts([]), '');
});

test('a part is secured once, and stays secured when the construction changes', () => {
  const puzzle = eight(), done = solved(puzzle), secured = heardParts(puzzle, done, 'sound');
  assert.deepEqual(newParts(secured, heardParts(puzzle, done, 'sound')), []);
  assert.deepEqual(newParts(secured, heardParts(puzzle, done, 'rhythm')), []);
  assert.deepEqual(newParts(secured, heardParts(puzzle, only(done, 'p3'), 'sound')), []);
});

test('no puzzle can pay more by ear than three times its ordinary reward', () => {
  for (let seed = 1; seed <= 120; seed++) {
    const random = seeded(seed * 71), plain = generateCraftPuzzle(defaultCraftConfig(), random), puzzle = withMelody(plain, base, random);
    const ordinary = totalMaterialCount(plain.reward), rhythmic = heardParts(plain, solved(plain), 'sound'), melodic = heardParts(puzzle, solved(puzzle), 'sound');
    assert.deepEqual(earBonus(rhythmic), plain.reward, 'a rhythm by ear is worth exactly twice');
    assert.equal(new Set(melodic.map(p => p.key)).size, melodic.length);
    assert.ok(totalMaterialCount(earBonus(melodic)) <= 2 * ordinary);
    assert.ok(soundsAlike(puzzle, solved(puzzle)));
  }
});

test('Submit names a measure to listen to, and never a note, a count or a name', () => {
  const puzzle = eight(), done = solved(puzzle), pitch = validateMelody(puzzle, change(done, 'p5', { pitch: parsePitch('G4') }));
  assert.match(listenFeedback(pitch, false, 'sound'), /^The rhythm fits! Now listen for the pitches in Measure 2\./);
  assert.deepEqual([visibleMismatches(pitch, 'sound').length, visibleMismatches(pitch, 'rhythm').length], [0, 0]);
  assert.ok(visibleMismatches(pitch, 'full').length);
  assert.doesNotMatch(listenFeedback(pitch, false, 'sound'), /[A-G][♯♭]?\d|\bone\b|note/);
  const partial = validateMelody(puzzle, only(done, 'p1', 'p2'));
  // The same words whether the two notes are right or wrong.
  const guess = validateMelody(puzzle, only(change(change(done, 'p1', { pitch: parsePitch('B4') }), 'p2', { pitch: parsePitch('B4') }), 'p1', 'p2'));
  assert.equal(listenFeedback(partial, false, 'sound'), listenFeedback(guess, false, 'sound'));
});
