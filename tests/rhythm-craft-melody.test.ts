import assert from 'node:assert/strict';
import test from 'node:test';
import { defaultCraftConfig } from '../src/apps/rhythm-craft/config.ts';
import { generateCraftPuzzle } from '../src/apps/rhythm-craft/generator.ts';
import { pitchScale, blockLabel } from '../src/apps/rhythm-craft/melody-blueprint.ts';
import { validateMelody } from '../src/apps/rhythm-craft/melody-check.ts';
import { defaultMelodySettings, loadMelodySettings } from '../src/apps/rhythm-craft/melody-settings.ts';
import {
  alternatives, dragIntent, generateMelody, nearestPlace, placedSigns, rangeDigest, rangeFromPreset, rangeSummary,
  spellingFor, stepPlace, targetPitches, withMelody, type MelodyRange,
} from '../src/apps/rhythm-craft/melody.ts';
import type { CraftPuzzle, PlacedEvent, WorkspaceState } from '../src/apps/rhythm-craft/model.ts';
import { craftPlaybackPlan } from '../src/apps/rhythm-craft/playback.ts';
import { attachTie, movePlaced, placeOrReplaceEvent, setPitch } from '../src/apps/rhythm-craft/workspace-state.ts';
import { chromatic, diatonic, parsePitch, pitchLabel, type KeySignature } from '../src/apps/tunotes/domain/notation.ts';
import { presets } from '../src/apps/tunotes/domain/presets.ts';
import { note, score } from '../src/music/measure.ts';
import { deriveScore } from '../src/music/score.ts';

function seeded(seed: number) { let s = seed; return () => (s = (s * 1103515245 + 12345) % 2147483648) / 2147483648; }

const trumpet = rangeFromPreset(presets.find(p => p.id === 'trumpet-bb-one-octave')!, true);
const range = (names: string, over: Partial<MelodyRange> = {}): MelodyRange =>
  ({ ...trumpet, ...over, pool: names.split(' ').map(parsePitch).sort((a, b) => chromatic(a) - chromatic(b) || diatonic(a) - diatonic(b)) });
const chromaticRange = range('C4 C#4 Db4 D4 D#4 Eb4 E4 F4 F#4 Gb4 G4 G#4 Ab4 A4 A#4 Bb4 B4 C5');
const flats: KeySignature = { tonic: { letter: 'D', accidental: -1 }, fifths: -5, mode: 'major' };

/** quarter tied to quarter, quarter rest, quarter | half, half */
function rhythm(): CraftPuzzle {
  const music = score([
    { meter: [4, 4], notes: [note('quarter', { tieNext: true }), note('quarter'), note('quarter', { kind: 'rest' }), note('quarter')] },
    { meter: [4, 4], notes: [note('half'), note('half')] },
  ]);
  return {
    id: 'melody', config: defaultCraftConfig(), score: music, meter: '4/4', expressions: {},
    pieces: [
      { key: 'note:quarter', category: 'note', count: 3 }, { key: 'note:half', category: 'note', count: 2 },
      { key: 'rest:quarter', category: 'rest', count: 1 }, { key: 'mod:tie', category: 'modifier', count: 1 },
    ],
    reward: { structure: 0, detail: 0, connectors: 0, decor: 0 }, snapStep: [1, 4],
  };
}
function melodic(pitches: string, within = trumpet): CraftPuzzle {
  const base = rhythm(), names = pitches.split(' ').map(parsePitch), made: Record<string, ReturnType<typeof parsePitch>> = {};
  deriveScore(base.score).attacks.forEach((attack, i) => attack.sources.forEach(member => { made[member.source.id] = names[i]!; }));
  return { ...base, melody: { ...generateMelody(base.score, within, seeded(1)), pitches: made } };
}
/** The finished response, as a student would write it. */
function solved(puzzle: CraftPuzzle): WorkspaceState {
  const events: PlacedEvent[] = deriveScore(puzzle.score).symbols.map((s, i) => ({
    id: `p${i}`, measure: s.measure, start: s.localStart, kind: s.source.kind, type: s.source.type, dots: 0,
    ...(s.source.kind === 'note' ? { pitch: puzzle.melody!.pitches[s.source.id]! } : {}),
  }));
  return { events, ties: [{ id: 't', fromId: 'p0', toId: 'p1' }], nextId: 9 };
}
const change = (state: WorkspaceState, id: string, next: Partial<PlacedEvent>): WorkspaceState =>
  ({ ...state, events: state.events.map(e => e.id === id ? { ...e, ...next } : e) });

test('melodic mode, pitch labels off by default; a damaged setting falls back to off', () => {
  assert.deepEqual(defaultMelodySettings, { enabled: false, labels: false, sounds: true });
  assert.deepEqual(loadMelodySettings(), defaultMelodySettings);
});

test('the suite range arrives whole: B♭ trumpet written C4–C5 in C major', () => {
  assert.equal(rangeSummary(trumpet), 'B♭ Trumpet · C4–C5 · C major');
  assert.deepEqual(trumpet.pool.map(pitchLabel), ['C4', 'D4', 'E4', 'F4', 'G4', 'A4', 'B4', 'C5']);
  assert.equal(trumpet.transpose, 2);
  assert.notEqual(rangeDigest(trumpet), rangeDigest(range('C4 D4 E4')));
});

test('a melody uses only enabled notes, keeps ties on one pitch and leaves rests unpitched', () => {
  const ranges = [trumpet, chromaticRange, range('C4 E4 F#4 G4 C5'), range('G4'), range('Db4 Eb4 F4 Gb4 Ab4 Bb4 C5 Db5', { key: flats })];
  for (const [r, choice] of ranges.entries()) for (let seed = 1; seed <= 60; seed++) {
    const random = seeded(seed * 97 + r), puzzle = withMelody(generateCraftPuzzle(defaultCraftConfig(), random), choice, random);
    const enabled = new Set(choice.pool.map(pitchLabel)), { symbols, attacks } = deriveScore(puzzle.score);
    for (const s of symbols) {
      const pitch = puzzle.melody!.pitches[s.source.id];
      if (s.source.kind === 'rest') assert.equal(pitch, undefined);
      else assert.ok(enabled.has(pitchLabel(pitch!)), pitchLabel(pitch!));
    }
    for (const attack of attacks) assert.equal(new Set(attack.sources.map(m => pitchLabel(puzzle.melody!.pitches[m.source.id]!))).size, 1);
    // One name for one sound within a puzzle.
    const names = new Map<number, string>();
    for (const pitch of targetPitches(puzzle)) {
      assert.equal(names.get(chromatic(pitch)) ?? pitchLabel(pitch), pitchLabel(pitch));
      names.set(chromatic(pitch), pitchLabel(pitch));
    }
  }
});

test('adding a melody leaves the rhythm puzzle itself alone', () => {
  const plain = generateCraftPuzzle(defaultCraftConfig(), seeded(5)), { melody, ...rest } = withMelody(plain, trumpet, seeded(6));
  assert.ok(melody);
  assert.deepEqual(rest, plain);
  assert.equal('melody' in plain, false);
});

test('every chosen note turns up across puzzles, and melodies mostly step', () => {
  const sounds = new Set<number>();
  let steps = 0, leaps = 0;
  for (let seed = 1; seed <= 250; seed++) {
    const line = targetPitches(withMelody(rhythm(), chromaticRange, seeded(seed * 31))).map(chromatic);
    line.forEach((sound, i) => { sounds.add(sound); if (i) Math.abs(sound - line[i - 1]!) <= 4 ? steps++ : leaps++; });
  }
  assert.equal(sounds.size, 13);
  assert.ok(steps > leaps * 3, `${steps} close moves, ${leaps} wide ones`);
});

test('blueprint height is real distance: 0 2 4 5 7 9 11 12 half steps with two-unit blocks', () => {
  const { unit, center, top, bottom } = pitchScale(trumpet);
  const heights = trumpet.pool.map(p => (center(chromatic(trumpet.pool[0]!)) - center(chromatic(p))) / unit);
  assert.deepEqual(heights.map(h => Math.round(h * 1e6) / 1e6), [0, 2, 4, 5, 7, 9, 11, 12]);
  assert.ok(center(72) - unit >= top && center(60) + unit <= bottom, 'whole blocks stay inside the track');
  const sparse = range('C4 E4 F#4 G4 C5'), scale = pitchScale(sparse);
  const gaps = sparse.pool.slice(1).map((p, i) => Math.round((scale.center(chromatic(sparse.pool[i]!)) - scale.center(chromatic(p))) / scale.unit * 1e6) / 1e6);
  assert.deepEqual(gaps, [4, 2, 1, 5]);
  // Three octaves grow taller instead of squeezing a half step out of sight.
  assert.ok(pitchScale(range('C3 C6')).unit >= 5);
  assert.equal(blockLabel(trumpet, parsePitch('F#4')), 'F♯');
  assert.equal(blockLabel(range('C3 C6'), parsePitch('C6')), 'C6');
});

test('playback sounds written C4 as concert B♭3 on trumpet and holds ties; rhythm-only playback is unpitched', () => {
  const puzzle = melodic('C4 E4 G4 C5');
  assert.deepEqual(craftPlaybackPlan(puzzle).attacks.map(a => a.concert), [58, 62, 65, 70]);
  assert.deepEqual(craftPlaybackPlan(puzzle, solved(puzzle)).attacks.map(a => a.concert), [58, 62, 65, 70]);
  assert.ok(craftPlaybackPlan(rhythm()).attacks.every(a => a.concert === undefined));
});

test('a plain drop follows the key, then an accidental earlier in the measure', () => {
  const inFlats = melodic('Db4 F4 Ab4 Db5', range('Db4 Eb4 F4 Gb4 Ab4 Bb4 C5 Db5', { key: flats }));
  const empty: WorkspaceState = { events: [], ties: [], nextId: 1 };
  assert.equal(pitchLabel(spellingFor(inFlats, empty, diatonic(parsePitch('G4')), { measure: 0, start: [0, 1] })), 'G♭4');
  const open = melodic('C4 E4 G4 C5', chromaticRange), place = diatonic(parsePitch('F4'));
  assert.equal(pitchLabel(spellingFor(open, empty, place, { measure: 0, start: [0, 1] })), 'F4');
  const sharp: WorkspaceState = { events: [{ id: 'a', measure: 0, start: [0, 1], kind: 'note', type: 'quarter', dots: 0, pitch: parsePitch('F#4') }], ties: [], nextId: 2 };
  assert.equal(pitchLabel(spellingFor(open, sharp, place, { measure: 0, start: [1, 4] })), 'F♯4');
  assert.equal(pitchLabel(spellingFor(open, sharp, place, { measure: 1, start: [0, 1] })), 'F4');
  // Every enabled spelling can be reached from its line or space.
  assert.deepEqual(new Set(chromaticRange.pool.flatMap(p => alternatives(open.melody!, p)).map(pitchLabel)), new Set(chromaticRange.pool.map(pitchLabel)));
});

test('signs print once per measure, cancel with a natural and stay off tied notes', () => {
  const puzzle = melodic('F#4 F#4 F4 G4', chromaticRange), at = (id: string, measure: number, start: [number, number], pitch: string): PlacedEvent =>
    ({ id, measure, start, kind: 'note', type: 'quarter', dots: 0, pitch: parsePitch(pitch) });
  const signs = placedSigns(puzzle, { events: [at('a', 0, [0, 1], 'F#4'), at('b', 0, [1, 4], 'F#4'), at('c', 0, [1, 2], 'F4'), at('d', 0, [3, 4], 'F#4'), at('e', 1, [0, 1], 'F#4')], ties: [{ id: 't', fromId: 'd', toId: 'e' }], nextId: 9 });
  assert.deepEqual([...signs], [['a', 1], ['c', 0], ['d', 1]]);
});

test('placing snaps to enabled lines and spaces, and stepping skips the gaps', () => {
  const sparse = melodic('C4 E4 G4 C5', range('C4 E4 F#4 G4 C5')).melody!;
  assert.equal(nearestPlace(sparse, -2), diatonic(parsePitch('C4')));
  assert.equal(nearestPlace(sparse, -12), diatonic(parsePitch('C4')));
  assert.equal(nearestPlace(sparse, 0.3), diatonic(parsePitch('E4')));
  assert.equal(stepPlace(sparse, parsePitch('G4'), 1), diatonic(parsePitch('C5')));
  assert.equal(stepPlace(sparse, parsePitch('C5'), 1), undefined);
});

test('a drag keeps the direction the student did not mean to change', () => {
  const none = { time: false, pitch: false };
  assert.deepEqual(dragIntent(none, 60, 4, 8), { time: true, pitch: false });
  assert.deepEqual(dragIntent(none, 60, 14, 8), { time: true, pitch: false });
  assert.deepEqual(dragIntent(none, 9, 30, 8), { time: false, pitch: true });
  assert.deepEqual(dragIntent(none, 40, 40, 8), { time: true, pitch: true });
  assert.deepEqual(dragIntent({ time: false, pitch: true }, 3, 0, 8), { time: false, pitch: true });
});

test('moving, replacing and tying keep pitch correct in the workspace', () => {
  const puzzle = melodic('C4 E4 G4 C5'), state = solved(puzzle);
  const raised = setPitch(state, 'p0', parsePitch('D4'));
  assert.ok(raised.ok);
  assert.deepEqual(['p0', 'p1'].map(id => pitchLabel(raised.state.events.find(e => e.id === id)!.pitch!)), ['D4', 'D4']);
  assert.equal(pitchLabel(state.events[0]!.pitch!), 'C4', 'the earlier state is untouched, so undo can restore it');
  const loose: WorkspaceState = { ...state, ties: [] , events: state.events.map(e => e.id === 'p1' ? { ...e, pitch: parsePitch('E4') } : e) };
  assert.equal(attachTie(loose, puzzle, 'p0', 'p1').ok, false);
  assert.equal(attachTie({ ...state, ties: [] }, puzzle, 'p0', 'p1').ok, true);
  const lone: WorkspaceState = { events: [state.events[0]!], ties: [], nextId: 9 };
  const moved = movePlaced(lone, puzzle, 'p0', 1, [1, 4]);
  assert.ok(moved.ok);
  assert.equal(pitchLabel(moved.state.events[0]!.pitch!), 'C4');
  const longer = placeOrReplaceEvent(lone, puzzle, 'note', 'half', 0, [0, 1]);
  assert.ok(longer.ok);
  assert.deepEqual(longer.state.events.map(e => [e.type, pitchLabel(e.pitch!)]), [['half', 'C4']]);
  const placed = placeOrReplaceEvent({ events: [], ties: [], nextId: 1 }, puzzle, 'rest', 'quarter', 0, [0, 1], parsePitch('C4'));
  assert.ok(placed.ok);
  assert.equal(placed.state.events[0]!.pitch, undefined);
});

test('feedback separates pitch from rhythm and never names the answer', () => {
  const puzzle = melodic('C4 E4 G4 C5'), done = solved(puzzle);
  assert.equal(validateMelody(puzzle, done).ok, true);
  const high = validateMelody(puzzle, change(done, 'p3', { pitch: parsePitch('F4') }));
  assert.equal(high.ok, false);
  assert.deepEqual(high.mismatches.map(m => m.kind), ['pitch']);
  assert.match(high.summary, /^The rhythm fits! One note in Measure 1/);
  // The same wrong pitch across a tie is one difference.
  const tied = validateMelody(puzzle, change(change(done, 'p0', { pitch: parsePitch('D4') }), 'p1', { pitch: parsePitch('D4') }));
  assert.equal(tied.mismatches.length, 1);
  const short = validateMelody(puzzle, change(done, 'p4', { type: 'quarter' }));
  assert.match(short.summary, /^Your pitches are in order! .*Measure 2: note lengths/);
  assert.ok(short.mismatches.some(m => m.kind === 'duration'));
  const late = validateMelody(puzzle, change(done, 'p5', { type: 'quarter', start: [3, 4] }));
  assert.ok(late.mismatches.some(m => m.kind === 'onset'));
  const silent = validateMelody(puzzle, change(done, 'p2', { kind: 'note', pitch: parsePitch('E4') }));
  assert.ok(silent.mismatches.some(m => m.kind === 'rest'));
  for (const result of [high, tied, short, late, silent]) {
    assert.doesNotMatch([result.summary, ...result.mismatches.map(m => m.message)].join(' '), /\b[A-G][♯♭]?\d/);
  }
});

test('an enharmonic twin matches the sound and says how the blueprint writes it', () => {
  const puzzle = melodic('C4 F#4 G4 C5', chromaticRange), result = validateMelody(puzzle, change(solved(puzzle), 'p3', { pitch: parsePitch('Gb4') }));
  assert.equal(result.ok, true);
  assert.match(result.summary, /Same sound! G♭ and F♯ are two names for one pitch\. This blueprint writes F♯\./);
});
