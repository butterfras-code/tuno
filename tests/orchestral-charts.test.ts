import { strict as assert } from 'node:assert';
import { test } from 'node:test';
import { acceptsFingering, validFingering, validInstrumentFingering } from '../src/apps/tunotes/domain/fingering.ts';
import { parsePitch } from '../src/apps/tunotes/domain/notation.ts';
import { instruments, writtenToConcert } from '../src/apps/tunotes/domain/presets.ts';
import { stringFingerings, stringPitch, writtenStringPitch } from '../src/apps/tunotes/domain/string-fingering.ts';

// Independent check on the written note names. Start from concert MIDI, then
// add the interval from the nut and the catalog transposition exactly once.
const upper = { 0: 0, '1-': 1, 1: 2, '2-': 3, 2: 4, 3: 5, '3+': 6, '4-': 6, 4: 7, '4+': 8 };
const checks = [
  { id: 'violin', strings: 'GDAE', opens: [55, 62, 69, 76], stops: upper },
  { id: 'viola', strings: 'CGDA', opens: [48, 55, 62, 69], stops: upper },
  { id: 'cello', strings: 'CGDA', opens: [36, 43, 50, 57],
    stops: { 0: 0, '1-': 1, 1: 2, 2: 3, '2+': 4, 3: 4, '3+': 5, 4: 5, '4+': 6 } },
  { id: 'double-bass', strings: 'EADG', opens: [28, 33, 38, 43],
    stops: { 0: 0, '1@half': 1, '2@half': 2, '4@half': 3, '1@first': 2, '2@first': 3, '4@first': 4 } },
];
for (const { id, strings, opens, stops } of checks) {
  test(`${id} – every string and stop agrees with its interval, transposition and reverse lookup`, () => {
    const chart = stringFingerings.find(c => c.instrument === id)!;
    const transpose = instruments.find(i => i.id === id)!.transpose;
    assert.equal(transpose, id === 'double-bass' ? 12 : 0);
    assert.deepEqual(chart.strings, [...strings]);
    const expected = new Set<string>();
    for (const [stop, offset] of Object.entries(stops)) {
      if (stop !== '0') assert.ok(chart.placements!.includes(stop.split('@')[0]!));
      opens.forEach((open, i) => {
        const code = `${strings[i]}:${stop}`, pitch = open + transpose + offset;
        expected.add(code);
        assert.ok(validFingering(code), code);
        assert.equal(stringPitch(chart, code), pitch, code);
        assert.ok(chart.pitches[pitch]?.includes(code), code);
      });
    }
    const actual = Object.values(chart.pitches).flat();
    assert.equal(actual.length, expected.size);
    assert.deepEqual(new Set(actual), expected);
  });
}

test('open, stopped, extended and overlapping placements are checked by pitch and octave', () => {
  const [violin, viola, cello, bass] = stringFingerings;
  for (const code of ['A:0', 'D:4']) {
    assert.ok(acceptsFingering(violin, parsePitch('A4'), code));
    assert.ok(!acceptsFingering(violin, parsePitch('A3'), code));
  }
  assert.ok(!acceptsFingering(violin, parsePitch('A4'), 'A:0', 'D'));
  assert.ok(acceptsFingering(violin, parsePitch('F4'), 'D:2-'));
  assert.ok(!acceptsFingering(violin, parsePitch('F4'), 'D:2'));
  assert.ok(acceptsFingering(violin, parsePitch('F#4'), 'D:2'));
  for (const code of ['D:3+', 'D:4-']) assert.ok(acceptsFingering(viola, parsePitch('Ab4'), code));
  for (const code of ['D:3', 'D:2+']) assert.ok(acceptsFingering(cello, parsePitch('F#3'), code));
  for (const code of ['D:1@first', 'D:2@half']) assert.ok(acceptsFingering(bass, parsePitch('E3'), code));
  assert.equal(writtenToConcert(parsePitch('E3'), instruments.find(i => i.id === 'double-bass')!.transpose), 40);
  for (const code of ['D:1', 'D:3@half', 'D:0@first', 'C:0', 'G:4+', 'G:2@second']) {
    assert.equal(validInstrumentFingering(bass, code), false, code);
  }
  assert.equal(cello.pitches[64], undefined); // E4 requires a shift.
  assert.equal(bass.pitches[60], undefined); // Written C4 requires a shift.
});

test('Explorer keeps the authored spelling for enharmonic placements', () => {
  const [violin] = stringFingerings;
  assert.deepEqual(writtenStringPitch(violin,'D:3+'),parsePitch('G#4'));
  assert.deepEqual(writtenStringPitch(violin,'D:4-'),parsePitch('Ab4'));
  assert.equal(writtenStringPitch(violin,'D:0@first'),undefined);
});
