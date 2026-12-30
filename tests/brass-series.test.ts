import assert from 'node:assert/strict';
import test from 'node:test';
import { brassPitch } from '../src/apps/tunotes/domain/brass-series.ts';
import { OPEN_FINGERING, slideCodes } from '../src/apps/tunotes/domain/fingering.ts';
import { pitchLabel } from '../src/apps/tunotes/domain/notation.ts';
import { binaryFingering } from '../src/shared/input/fingering-code.ts';

const trigger = binaryFingering(['leftThumb']);
const firstThird = binaryFingering(['rightIndex','rightRing']);
const fourth = binaryFingering(['rightLittle']);
for (const [id,code,concert,written] of [
  ['tuba',OPEN_FINGERING,'B♭0 B♭1 F2 B♭2 D3 F3'],
  ['euphonium',OPEN_FINGERING,'B♭1 B♭2 F3 B♭3 D4 F4'],
  ['trombone',slideCodes[0]!,'B♭1 B♭2 F3 B♭3 D4 F4'],
  ['trumpet-bb',OPEN_FINGERING,'B♭2 B♭3 F4 B♭4 D5 F5','C3 C4 G4 C5 E5 G5'],
  ['horn-f',OPEN_FINGERING,'F1 F2 C3 F3 A3 C4','C2 C3 G3 C4 E4 G4'],
  ['horn-f',trigger,'B♭1 B♭2 F3 B♭3 D4 F4','F2 F3 C4 F4 A4 C5'],
] as const) {
  test(id+' series '+code, () => {
    const series = Array.from({length:6},(_,i) => brassPitch(id,code,i+1));
    assert.equal(series.map(p => pitchLabel(p.sounding)).join(' '),concert);
    assert.equal(series.map(p => pitchLabel(p.written)).join(' '),written ?? concert);
  });
}

test('Alternate tubing lengths and theoretical combinations outside the chart', () => {
  const f = brassPitch('tuba',OPEN_FINGERING,3).sounding;
  for (const shape of [firstThird,fourth]) assert.deepEqual(brassPitch('tuba',shape,4).sounding,f);
  assert.equal(pitchLabel(brassPitch('trombone',slideCodes[5]!,4).written),'F3');
  assert.equal(pitchLabel(brassPitch('horn-f',binaryFingering(['leftThumb','leftIndex','leftRing']),8).written),'C5');
  assert.equal(pitchLabel(brassPitch('tuba',binaryFingering(['rightIndex','rightMiddle','rightRing','rightLittle']),1).written),'B-1');
  assert.throws(() => brassPitch('trumpet-bb',fourth,2));
  assert.throws(() => brassPitch('horn-f',trigger,0));
});
