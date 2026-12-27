import assert from 'node:assert/strict';
import test from 'node:test';
import { chromatic, keySignature, parseSpelledPitch, pitchLabel } from '../src/apps/tunotes/domain/notation.ts';
import { concertPart, worksheetInstruments as instruments, registers, shiftOctaves, type Instrument } from '../src/worksheets/ensemble.ts';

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

test('concert B flat 3 is MIDI 58 in both directions, including octave transposers',()=>{
  // Independent written examples and sounding offsets. Some are deliberately
  // outside playable limits, which the register selector handles separately.
  const cases=[
    ['flute','Bb3','Bb',0],['oboe','Bb3','Bb',0],['trumpet-bb','C4','C',2],
    ['clarinet-bb','C4','C',2],['alto-sax','G4','G',9],['horn-f','F4','F',7],
    ['tenor-sax','C5','C',14],['piccolo','Bb2','Bb',-12],['double-bass','Bb4','Bb',12],
    ['trombone','Bb3','Bb',0],['euphonium','Bb3','Bb',0],['tuba','Bb3','Bb',0],
  ] as const;
  for (const [from,note,key] of cases) for (const [to,expected,signature,offset] of cases) {
    const part=concertPart(pitches(note),keySignature(key),instrument(from),instrument(to));
    assert.deepEqual(part.pitches,pitches(expected),from+' to '+to);
    assert.equal(chromatic(part.pitches[0]!)-offset,58);
    assert.equal(part.key.fifths,keySignature(signature).fifths);
    assert.equal(part.key.tonic.letter,signature[0]);
  }
});

test('chromatic changes retain their degree and octave across a transposing source',()=>{
  const original=pitches('C4 C#4 Db4 E4 F#4 B4 C5');
  const part=concertPart(original,keySignature('C'),instrument('trumpet-bb'),instrument('trombone'));
  assert.deepEqual(part.pitches,pitches('Bb3 B3 Cb4 D4 E4 A4 Bb4'));
  assert.deepEqual(part.pitches.map(chromatic),[58,59,59,62,64,69,70]);
  const reverse=concertPart(part.pitches,part.key,instrument('trombone'),instrument('trumpet-bb'));
  assert.deepEqual(reverse.pitches,original);
  assert.equal(reverse.key.fifths,0);
  const sharp=concertPart(pitches('E#4'),keySignature('F#'),instrument('violin'),instrument('trumpet-bb'));
  assert.deepEqual(sharp.pitches,pitches('F##4'));
  assert.equal(sharp.key.fifths,8);
});

test('a comfortable octave is a separate alternative to unison',()=>{
  const target=instrument('flute');
  const exact=concertPart(pitches('C4 G4'),keySignature('C'),instrument('trumpet-bb'),target);
  assert.deepEqual(exact.pitches.map(chromatic),[58,65]);
  const options=registers(exact.pitches,target);
  assert.ok(!options.some(o=>o.shift===0));
  assert.deepEqual(shiftOctaves(exact.pitches,1).map(chromatic),[70,77]);
  assert.deepEqual(exact.pitches.map(chromatic),[58,65]);
});
