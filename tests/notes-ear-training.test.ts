import test from 'node:test';
import assert from 'node:assert/strict';
import { vocalStarters, normalizePreset } from '../src/apps/tunotes/domain/presets.ts';
import { movableReady, referenceDo, syllableFor } from '../src/apps/tunotes/domain/solfege.ts';
import { pitchLabel } from '../src/apps/tunotes/domain/notation.ts';
import { captureRange, rangePreset } from '../src/apps/tunotes/sharing.ts';

test('each voice starts on Do and shares five in-key steps through Sol', () => {
  assert.deepEqual(vocalStarters.map(p => p.pool.map(pitchLabel).join(' ')), [
    'F4 G4 A4 B♭4 C5', 'C4 D4 E4 F4 G4', 'B♭3 C4 D4 E♭4 F4', 'C3 D3 E3 F3 G3',
  ]);
  for (const preset of vocalStarters) {
    const exercise = rangePreset(captureRange(preset, false, true));
    assert.ok(movableReady(exercise));
    assert.equal(pitchLabel(referenceDo(exercise)), pitchLabel(preset.pool[0]!));
    assert.deepEqual(exercise.pool.map(p => syllableFor(p.letter, exercise.key.tonic.letter)), ['Do','Re','Mi','Fa','Sol']);
  }
});

test('reference Do follows the octave of the range even when Do is absent', () => {
  const high = normalizePreset({ ...vocalStarters[0]!, range: ['G5','C6'] });
  assert.equal(pitchLabel(referenceDo(high)), 'F5');
});
