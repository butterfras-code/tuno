import assert from 'node:assert/strict';
import test from 'node:test';
import { keySignature, pitchLabel } from '../src/apps/tunotes/domain/notation.ts';
import { normalizePreset } from '../src/apps/tunotes/domain/presets.ts';
import { emptySnapshot, parseBackup } from '../src/apps/tunotes/persistence/store.ts';
import { captureRange, validateRange } from '../src/apps/tunotes/sharing.ts';

test('custom practice retains a real voice or instrument in backups and existing portable ranges', () => {
  for (const instrument of ['vocal-soprano', 'trumpet-bb']) {
    const source = {
      id: 'custom-current',
      name: 'Five',
      clef: 'treble',
      instrument,
      key: keySignature('F'),
      range: ['F4', 'C5'],
      content: 'lines-and-spaces',
      accidentals: 'key-only',
    } as const;
    const backup = (id: string) =>
      JSON.stringify({ ...emptySnapshot(), customPresets: [{ ...source, instrument: id }] });
    const saved = parseBackup(backup(instrument)).customPresets[0]!;
    const preset = normalizePreset(saved);
    assert.deepEqual(preset.pool.map(pitchLabel), ['F4', 'G4', 'A4', 'B♭4', 'C5']);
    assert.equal(validateRange(captureRange(preset, false, true)).source.instrument, instrument);
    assert.throws(() => parseBackup(backup('unknown-instrument')), /Unknown range instrument/);
  }
});
