import assert from 'node:assert/strict';
import test from 'node:test';
import { answerButton, readStaff } from '../src/watch/staff.ts';

test('read the displayed lines and spaces from the bottom of either staff', () => {
  for (const [clef, letters] of [['treble','EFGABCDEF'], ['bass','GABCDEFGA']] as const) {
    const places = ['first line','first space','second line','second space','third line',
      'third space','fourth line','fourth space','fifth line'];
    assert.equal(places.map(place => readStaff(`${clef} clef, no key signature, ${place} from bottom`)).join(''), letters);
  }
});

test('a changed range requires a new reader', () => {
  for (const label of ['', 'alto clef, first line', 'treble clef, no key signature, ledger line',
    'bass clef, no key signature, first line from bottom, sharp before the note']) {
    assert.throws(() => readStaff(label));
  }
});

test('answer the written note with fixed Do or the one-octave piano', () => {
  assert.deepEqual(Array.from('GBDFA', note => answerButton(note, 'Fixed do')), ['Sol','Ti','Re','Fa','La']);
  assert.deepEqual(Array.from('FACE', note => answerButton(note, 'Piano keys')),
    ['Answer F 4','Answer A 4','Answer C 5','Answer E 4']);
  assert.throws(() => answerButton('H', 'Note names'));
});
