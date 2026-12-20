import { readFileSync } from 'node:fs';
import assert from 'node:assert/strict';
import { replay } from './session.ts';

// The game depends on input events. Browser interruptions and self-reports
// belong to the original observation only.
for (const path of process.argv.slice(2)) {
  const data = JSON.parse(readFileSync(path, 'utf8'));
  const copy = JSON.parse(JSON.stringify(replay(data.recording).export()));
  assert.deepEqual(copy.classroom, data.classroom);
  for (const field of ['practice', 'recovery', 'skips', 'waits'])
    assert.deepEqual(copy.observed[field], data.observed[field]);
  for (const log of [data, copy]) for (const turn of log.observed.turns) delete turn.invalid;
  assert.deepEqual(copy.observed.turns, data.observed.turns);
  console.log(
    path,
    'matched',
    copy.classroom.completed,
    'resolved turns,',
    copy.observed.turns.length,
    'personal openings',
  );
}
