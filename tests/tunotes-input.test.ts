import test from 'node:test';
import assert from 'node:assert/strict';
import { answerLayout, commonName, namedInKey } from '../src/apps/tunotes/domain/answer-layout.ts';
import { keyNames, keySignature, spelling } from '../src/apps/tunotes/domain/notation.ts';
import { defaultPreset, normalizePreset } from '../src/apps/tunotes/domain/presets.ts';

test('every available key spans a full octave and repeats its spelled tonic', () => {
  for (const name of keyNames) {
    const key=keySignature(name), layout=answerLayout(key);
    const tonic=layout.filter(t=>spelling(t.answer)===spelling(key.tonic));
    assert.equal(tonic.length,2);
    assert.deepEqual(tonic.map(t=>t.column),[1,15]);
    assert.deepEqual(tonic.map(t=>t.repeat),[false,true]);
    assert.ok(layout.every(t=>namedInKey(t.answer,key) && t.column>=1 && t.column<=15));
  }
});
test('black-key spellings sit halfway between naturals and align vertically', () => {
  const layout=answerLayout(keySignature('C'));
  const at=(label:string)=>layout.find(t=>spelling(t.answer)===label)!;
  for (const [natural,sharp,flat,next] of [['C','C♯','D♭','D'],['D','D♯','E♭','E'],['F','F♯','G♭','G'],['G','G♯','A♭','A'],['A','A♯','B♭','B']]) {
    assert.equal(at(sharp!).column,(at(natural!).column+at(next!).column)/2);
    assert.equal(at(sharp!).column,at(flat!).column);
    assert.equal(at(sharp!).row,1); assert.equal(at(flat!).row,3);
  }
  assert.deepEqual(layout.filter(t=>t.row===2).map(t=>spelling(t.answer)),['C','D','E','F','G','A','B','C']);
  assert.deepEqual(answerLayout(keySignature('Bb')).filter(t=>t.row===2).map(t=>spelling(t.answer)),['B','C','D','E','F','G','A']);
});
test('a key shows its own E♯, B♯, C♭ and F♭, and the other answers stay where they were', () => {
  const show=(name:string,row:number)=>answerLayout(keySignature(name)).filter(t=>t.row===row).map(t=>`${spelling(t.answer)}@${t.column}`).join(' ');
  assert.equal(show('F#',1),'F♯@1 G♯@3 A♯@5 C♯@9 D♯@11 E♯@13 F♯@15');
  assert.equal(show('C#',1),'C♯@1 D♯@3 E♯@5 F♯@7 G♯@9 A♯@11 B♯@13 C♯@15');
  assert.equal(show('Gb',3),'G♭@1 A♭@3 B♭@5 C♭@7 D♭@9 E♭@11 G♭@15');
  assert.equal(show('Cb',3),'C♭@1 D♭@3 E♭@5 F♭@7 G♭@9 A♭@11 B♭@13 C♭@15');
  // A range can also hold one of the four outside its key.
  const plain=answerLayout(keySignature('C')), extra=answerLayout(keySignature('C'),[{letter:'E',accidental:1}]);
  assert.deepEqual(extra.filter(t=>commonName(t.answer)),plain);
  assert.deepEqual(extra.filter(t=>!commonName(t.answer)),[{answer:{letter:'E',accidental:1},column:6,row:1,repeat:false}]);
  // No two buttons share a place in any key, even with all four added.
  const four=(['E','B','C','F'] as const).map((letter,i)=>({letter,accidental:i<2?1:-1} as const));
  for (const name of keyNames) {
    const layout=answerLayout(keySignature(name),four);
    assert.ok(layout.every(t=>t.column>=1 && t.column<=15),name);
    assert.equal(new Set(layout.map(t=>`${t.row} ${t.column}`)).size,layout.length,name);
    for (const p of four) assert.ok(layout.some(t=>spelling(t.answer)===spelling(p)),`${spelling(p)} in ${name}`);
  }
});
test('added sharps and flats keep to common names, and a key keeps its own notes', () => {
  for (const name of keyNames) {
    const preset=normalizePreset({...defaultPreset,keyless:false,key:keySignature(name),range:['C4','B5'],accidentals:'both'});
    assert.ok(preset.pool.every(p=>namedInKey(p,preset.key)));
  }
  assert.deepEqual(normalizePreset({...defaultPreset,keyless:false,key:keySignature('C#'),range:['B4','B4']}).pool.map(spelling),['B♯']);
});

 test('earlier saved rare-spelling configurations remain importable, and are now playable', async () => {
  const {emptySnapshot,validateSnapshot}=await import('../src/apps/tunotes/persistence/store.ts');
  const data=emptySnapshot();
  const {pool,version,...base}=defaultPreset;
  const source={...base,keyless:false,id:'legacy-custom',name:'Earlier C-flat',key:keySignature('Cb'),ledgerBelow:0,ledgerAbove:0,accidentals:'key-only' as const};
  data.customPresets.push(source);
  assert.equal(validateSnapshot(data).customPresets[0]!.key!.fifths,-7);
  assert.deepEqual([...new Set(normalizePreset(source).pool.map(spelling))].sort(),['A♭','B♭','C♭','D♭','E♭','F♭','G♭']);
 });

test('bare-letter guidance distinguishes required accidentals from ordinary naturals', async () => {
  const { missingAccidentalHint } = await import('../src/apps/tunotes/domain/keyboard-guidance.ts');
  const { parsePitch } = await import('../src/apps/tunotes/domain/notation.ts');
  const flatKey = { ...defaultPreset, keyless:false, key: keySignature('F') };
  assert.equal(missingAccidentalHint('B', parsePitch('Bb4'), flatKey), 'Use ↓ + B for B♭');
  assert.equal(missingAccidentalHint('F', parsePitch('F#4'), defaultPreset), 'Use ↑ + F for F♯');
  assert.equal(missingAccidentalHint('B', parsePitch('B4'), flatKey, true), 'Use → + B for B♮');
  assert.equal(missingAccidentalHint('B', parsePitch('B4'), flatKey), undefined);
  assert.equal(missingAccidentalHint('B', parsePitch('B4'), { ...flatKey, keyless: true }, true), undefined);
  assert.equal(missingAccidentalHint('B', parsePitch('B4'), defaultPreset, true), undefined);
  assert.equal(missingAccidentalHint('A', parsePitch('Bb4'), flatKey), undefined);
});
