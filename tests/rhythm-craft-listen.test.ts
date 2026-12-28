import assert from 'node:assert/strict';
import test from 'node:test';
import { craftConfigForPreset, defaultCraftConfig } from '../src/apps/rhythm-craft/config.ts';
import { generateCraftPuzzle } from '../src/apps/rhythm-craft/generator.ts';
import {
  byEar, checkHeadline, describeParts, earBonus, newParts, nextDisclosure, nextStep, rightParts, soundsAlike,
  type Disclosure, type EarPart,
} from '../src/apps/rhythm-craft/listen.ts';
import { loadListenFirst } from '../src/apps/rhythm-craft/listen-settings.ts';
import { validateMelody } from '../src/apps/rhythm-craft/melody-check.ts';
import { generateMelody, rangeFromPreset, withMelody, type MelodyRange } from '../src/apps/rhythm-craft/melody.ts';
import type { CraftPuzzle, PlacedEvent, WorkspaceState } from '../src/apps/rhythm-craft/model.ts';
import { levels } from '../src/apps/rhythm-craft/playback.ts';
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
const heardParts = (puzzle: CraftPuzzle, state: WorkspaceState, stage: Disclosure) => byEar(rightParts(puzzle, state), stage);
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

test('a melody opens in two steps and a rhythm in one', () => {
  assert.deepEqual([nextDisclosure('sound', true), nextDisclosure('rhythm', true), nextDisclosure('sound', false)], ['rhythm', 'full', 'full']);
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
  assert.equal(keys(rhythm, 'rhythm').length, 8);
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
  assert.deepEqual(keys(heardParts(puzzle, crowd(2), 'sound'), 'pitch'), ['p1'], 'two notes in order are already a relationship');
});

test('notes on one line are judged like any others: what is right counts, and one note never pays for two', () => {
  const puzzle = craft([quarters, quarters], 'C4 C4 E4 C4 G4 C4 D4 C4'), done = solved(puzzle);
  const line = { ...done, events: done.events.map(e => ({ ...e, pitch: parsePitch('C4') })) };
  assert.deepEqual(keys(heardParts(puzzle, line, 'sound'), 'pitch'), ['p1', 'p3', 'p5', 'p7']);
  const repeated = craft([quarters, quarters], 'C4 C4 C4 C4 C4 C4 C4 C4');
  assert.equal(keys(heardParts(repeated, solved(repeated), 'sound'), 'pitch').length, 7);
  // A beginner with two notes: the second note has slipped onto the third beat, and still pays once.
  const two = craft([quarters, quarters], 'C4 D4 D4 C4 D4 C4 D4 C4'), late = change(only(solved(two), 'p0', 'p1'), 'p1', { start: [1, 2] });
  assert.equal(heardParts(two, late, 'sound').filter(p => p.kind === 'pitch').length, 1);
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

const bonus = (parts: readonly EarPart[]) => totalMaterialCount(earBonus(parts));

test('partial and complete Submits at one stage pay the same total, in any order and whatever changes in between', () => {
  for (let seed = 1; seed <= 80; seed++) {
    const random = seeded(seed * 53), puzzle = withMelody(generateCraftPuzzle(defaultCraftConfig(), random), base, random), done = solved(puzzle);
    const atOnce = bonus(byEar(rightParts(puzzle, done), 'sound'));
    let secured: readonly EarPart[] = [], total = 0;
    const checked = new Set<string>();
    const submit = (state: WorkspaceState) => {
      const right = rightParts(puzzle, state), fresh = newParts(secured, byEar(right, 'sound'));
      secured = [...secured, ...fresh]; total += bonus(fresh);
      for (const part of right) checked.add(part.proof);
    };
    for (let i = 0; i < 6; i++) {
      const some = only(done, ...done.events.filter(() => random() < 0.6).map(e => e.id));
      submit(some.events.length ? change(some, some.events[0]!.id, puzzle.melody!.pitches && some.events[0]!.pitch ? { pitch: base.pool[Math.floor(random() * base.pool.length)]! } : {}) : some);
    }
    submit(done); submit(done);
    assert.equal(total, atOnce);
  }
});

test('a check holds for exactly what was checked: a changed pitch loses its mark, its rhythm keeps it, and undo brings it back', () => {
  const puzzle = eight(), done = solved(puzzle), checked = new Set(rightParts(puzzle, done).map(part => part.proof));
  const marked = (state: WorkspaceState, id: string) => rightParts(puzzle, state).filter(part => checked.has(part.proof) && part.eventIds.includes(id)).map(part => part.kind);
  assert.deepEqual(marked(done, 'p4'), ['rhythm', 'pitch']);
  assert.deepEqual(marked(change(done, 'p4', { pitch: parsePitch('A4') }), 'p4'), ['rhythm']);
  assert.deepEqual(marked(change(done, 'p4', { type: 'eighth' }), 'p4'), ['pitch']);
  assert.deepEqual(marked(done, 'p4'), ['rhythm', 'pitch']);
  // Something that was never checked gets no mark, however right it is.
  const first = new Set(rightParts(puzzle, only(done, 'p1')).map(part => part.proof));
  assert.deepEqual(rightParts(puzzle, done).filter(part => first.has(part.proof)).flatMap(part => part.eventIds), ['p1', 'p1']);
});

test('pitches that were right only in line lose their mark when a note before them changes', () => {
  const puzzle = craft([[note('half'), note('half')], [note('half'), note('half')]], 'C4 E4 G4 D4');
  const crowd: WorkspaceState = { events: ['C4', 'E4', 'G4'].map((name, i) => ({ id: `p${i}`, measure: 0, start: [i, 4] as const, kind: 'note', type: 'quarter', dots: 0, pitch: parsePitch(name) })), ties: [], nextId: 9 };
  const checked = new Set(rightParts(puzzle, crowd).map(part => part.proof)), has = (state: WorkspaceState) => rightParts(puzzle, state).filter(part => part.kind === 'pitch' && checked.has(part.proof)).flatMap(part => part.eventIds);
  assert.deepEqual(has(crowd), ['p0', 'p1', 'p2']);
  assert.deepEqual(has(change(crowd, 'p1', { pitch: parsePitch('F4') })), ['p0']);
});

test('removing a tie clears the rhythm of both notes', () => {
  const tied = [note('quarter'), note('quarter', { tieNext: true }), note('eighth'), note('eighth'), note('quarter')];
  const puzzle = craft([tied, quarters]), done = solved(puzzle), checked = new Set(rightParts(puzzle, done).map(part => part.proof));
  const lit = (state: WorkspaceState) => new Set(rightParts(puzzle, state).filter(part => checked.has(part.proof)).flatMap(part => part.eventIds));
  assert.ok(lit(done).has('p1') && lit(done).has('p2'));
  const loose = lit({ ...done, ties: [] });
  assert.ok(!loose.has('p1') && !loose.has('p2') && loose.has('p3'));
});

test('the given pitch is shown as right and never counted or paid', () => {
  const puzzle = eight(), right = rightParts(puzzle, only(solved(puzzle), 'p0'));
  assert.equal(right.find(part => part.kind === 'pitch')?.given, true);
  assert.equal(describeParts(byEar(right, 'sound')), '1 rhythm');
});

test('nothing revealed can pay: after the rhythm opens only pitch does, and after the melody nothing does', () => {
  const puzzle = eight(), right = rightParts(puzzle, solved(puzzle));
  assert.deepEqual([...new Set(byEar(right, 'rhythm').map(part => part.kind))], ['pitch']);
  assert.deepEqual(byEar(right, 'full'), []);
});

test('the next step names one measure and one thing to listen for, and never an answer', () => {
  const puzzle = eight(), done = solved(puzzle);
  const step = (state: WorkspaceState, left = 0, stage: Disclosure = 'sound') => nextStep(puzzle, state, rightParts(puzzle, state), left, stage);
  assert.equal(step(change(done, 'p5', { pitch: parsePitch('G4') })), 'Listen to the pitches in Measure 2.');
  assert.equal(step(change(done, 'p2', { type: 'eighth' })), 'Listen to the rhythm in Measure 1.');
  assert.equal(step(change(done, 'p2', { type: 'eighth' }), 0, 'rhythm'), 'Compare the rhythm in Measure 1.');
  assert.equal(step({ ...done, events: done.events.map(e => ({ ...e, pitch: parsePitch('C4') })) }), 'Now find the melody: move the notes up or down.');
  assert.equal(step(only(done, 'p0', 'p1'), 6), 'All right so far! 6 pieces to go.');
  assert.equal(step({ events: [], ties: [], nextId: 1 }, 8), 'Place what you hear, then Submit.');
});

test('Uno leads with what is new, then with what is still right', () => {
  const puzzle = eight(), done = solved(puzzle), three = rightParts(puzzle, only(done, 'p0', 'p1', 'p2')), all = rightParts(puzzle, done);
  const first = byEar(three, 'sound'), more = newParts(first, byEar(all, 'sound'));
  assert.equal(checkHeadline(first, three, []), 'You found 3 rhythms and 2 pitches by ear!');
  assert.equal(checkHeadline(more, all, first), '5 more rhythms and 5 pitches by ear!');
  assert.equal(checkHeadline([], three, first), 'You have 3 rhythms and 2 pitches right.');
  assert.doesNotMatch(checkHeadline([], [], []), /\d|0|wrong/);
});

test('by ear, a puzzle never has neighboring dynamics, whatever the level and meter', () => {
  const order = ['p', 'mp', 'mf', 'f'], pairs = new Set<string>();
  let three = 0;
  for (const preset of ['uno-3', 'uno-5', 'uil-4'] as const) for (let seed = 1; seed <= 150; seed++) {
    const puzzle = generateCraftPuzzle(craftConfigForPreset(preset), seeded(seed * 31), { clearDynamics: true });
    const marks = Object.values(puzzle.expressions).flatMap(mark => mark.dynamic ?? []), used = [...new Set(marks)].sort((a, b) => order.indexOf(a) - order.indexOf(b));
    assert.ok(used.length <= 2, marks.join());
    if (used.length === 2) { assert.ok(order.indexOf(used[1]!) - order.indexOf(used[0]!) > 1, marks.join()); pairs.add(used.join()); }
    if (marks.length === 3) three++;
  }
  assert.deepEqual([...pairs].sort(), ['mp,f', 'p,f', 'p,mf']);
  assert.ok(three > 0);
});

test('dynamics are clearly apart, and an accented f does not clip', () => {
  assert.ok(levels.mp / levels.p >= 2 && levels.mf / levels.mp >= 2 && levels.f / levels.mf >= 2);
  assert.ok(levels.f * 3 < 1);
});
