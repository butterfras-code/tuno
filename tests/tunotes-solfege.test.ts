import test from 'node:test';
import assert from 'node:assert/strict';
import { syllableFor, movableReady } from '../src/apps/tunotes/domain/solfege.ts';
import { acceptsNote } from '../src/apps/tunotes/domain/fingering.ts';
import { vocalPresets, normalizePreset, defaultPreset, fingerprint } from '../src/apps/tunotes/domain/presets.ts';
import { chromatic, keySignature, keyAccidental, keyName, letters, parsePitch, pitchLabel, staffPosition } from '../src/apps/tunotes/domain/notation.ts';

test('each UIL card contains every in-key pitch within the published sounding bounds', () => {
  const fixtures = [
    ['Soprano','treble','D4 E5','D4 E5','C4 F5'],
    ['Alto','treble','C4 C5','C4 C5','A3 C5'],
    ['Tenor','treble-8','A3 F#4','A3 F#4','E3 F4'],
    ['Bass','bass','C3 B3','C3 B3','Ab2 C4'],
  ] as const;
  assert.equal(new Set(vocalPresets.filter(p => p.id.includes('-uil-')).map(p => p.id)).size,36);
  for (const [voice,clef,...ranges] of fixtures) for (const [i,bounds] of ranges.entries()) {
    const [low,high] = bounds.split(' ').map(n => chromatic(parsePitch(n)));
    const cards = vocalPresets.filter(p => p.name.startsWith(voice+' — UIL '+(i+1)+' in '));
    assert.deepEqual(cards.map(p => keyName(p.key)),i === 2 ? ['Bb','F','C','G','D'] : ['F','G']);
    for (const p of cards) {
      assert.equal(p.clef,clef);
      const expected = [];
      for (let octave=2; octave<=5; octave++) for (const letter of letters) {
        const pitch = {letter,octave,accidental:keyAccidental(letter,p.key)};
        if (chromatic(pitch) >= low! && chromatic(pitch) <= high!) expected.push(pitchLabel(pitch));
      }
      assert.deepEqual(p.pool.map(pitchLabel),expected);
      assert.deepEqual(p.range.map(n => pitchLabel(parsePitch(n))),[expected[0],expected.at(-1)]);
      assert.equal(movableReady(p),true);
    }
  }
  assert.equal(staffPosition(parsePitch('A3'),'treble-8'),staffPosition(parsePitch('A4'),'treble'));
  assert.equal(chromatic(parsePitch('A3')),57);
});

test('fixed and movable Do score written spellings with the same mapping as the correction', () => {
  for (const [key,pitch,fixed,movable] of [
    ['F','G4','Sol','Re'], ['F','Bb4','Ti','Fa'],
    ['G','G4','Sol','Do'], ['G','F#4','Fa','Ti'], ['B','Bb3','Ti','Do'],
  ] as const) {
    const note = parsePitch(pitch);
    for (const [doLetter,expected] of [['C',fixed],[key,movable]] as const) {
      assert.equal(syllableFor(note.letter,doLetter),expected);
      assert.ok(acceptsNote(note,{kind:'solfege',syllable:expected,doLetter}));
      assert.ok(!acceptsNote(note,{kind:'solfege',syllable:'La',doLetter}));
    }
  }
  assert.equal(movableReady(normalizePreset({...defaultPreset,keyless:true})),false);
  assert.equal(movableReady(normalizePreset({...defaultPreset,accidentals:'both'})),false);
});

test('staff-only ranges and their older saved forms have no tonic, while an explicit C major range does', () => {
  const {keyless: _keyless,...oldStaff} = defaultPreset;
  assert.equal(movableReady(defaultPreset),false);
  assert.equal(movableReady(normalizePreset(oldStaff)),false);
  assert.equal(fingerprint(normalizePreset(oldStaff),true),fingerprint({...defaultPreset,keyless:false},true));
  assert.equal(movableReady(normalizePreset({...oldStaff,id:'custom',key:undefined})),false);
  assert.equal(movableReady(normalizePreset({...oldStaff,id:'custom',key:keySignature('C')})),true);
});
