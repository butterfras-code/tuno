import assert from 'node:assert/strict';
import test from 'node:test';
import { instruments } from '../src/apps/tunotes/domain/presets.ts';
import { parseSpelledPitch, pitchLabel } from '../src/apps/tunotes/domain/notation.ts';
import { registers, shiftOctaves, type Instrument } from '../src/worksheets/ensemble.ts';

const pitches = (notes:string)=>notes.split(' ').map(parseSpelledPitch);
const instrument = (id:Instrument['id'])=>instruments.find(i=>i.id===id)!;

test('P10: written D stays D even on transposing instruments',()=>{
  const source=pitches('D4 F#4 E4 G4 A4');
  for (const [id,octave] of [
    ['violin',4],['viola',4],['cello',3],['double-bass',3],['trumpet-bb',4],['horn-f',4],['alto-sax',4],['tuba',2],
  ] as const) {
    const choice=registers(source,instrument(id))[0]!;
    assert.deepEqual(shiftOctaves(source,choice.shift).map(pitchLabel),
      ['D','F♯','E','G','A'].map(name=>name+octave),id);
  }
});

test('one octave shift preserves enharmonic spellings, repetitions and contour across B/C',()=>{
  const source=pitches('B4 C5 C#5 Db5 D5 B4 Bb4');
  const choice=registers(source,instrument('tuba'))[0]!;
  assert.deepEqual(shiftOctaves(source,choice.shift).map(pitchLabel),
    ['B1','C2','C♯2','D♭2','D2','B1','B♭1']);
  assert.deepEqual(source.map(pitchLabel),['B4','C5','C♯5','D♭5','D5','B4','B♭4']);
});

test('full written limits are inclusive, flag edge registers and reject impossible contours',()=>{
  const trumpet=instrument('trumpet-bb');
  const exact=registers(pitches('F#3 C6'),trumpet);
  assert.equal(exact.length,1);
  assert.ok(exact[0]!.warning);
  assert.deepEqual(registers(pitches('F3 C6'),trumpet),[]);
  assert.deepEqual(registers(pitches('F#3 C#6'),trumpet),[]);
  assert.deepEqual(registers(pitches('C4 C6'),instrument('tuba')),[]);
});

test('matching starter ranges take priority over the default register',()=>{
  const source=pitches('G3 A3 B3 C4 D4');
  assert.equal(registers(source,instrument('cello'))[0]!.label,'G2–D3');
  assert.equal(registers(source,instrument('double-bass'))[0]!.label,'G3–D4');
});
