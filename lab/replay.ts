import { readFileSync } from 'node:fs';
import assert from 'node:assert/strict';
import { replayParallel } from './parallel.ts';
import { replay } from './session.ts';

// The game depends on input events. Browser interruptions and self-reports
// belong to the original observation only.
for (const path of process.argv.slice(2)) {
  const data = JSON.parse(readFileSync(path, 'utf8'));
  if (data.recording.rules) {
    const round = replayParallel(data.recording);
    const actual = JSON.parse(JSON.stringify(round.opportunities));
    for (const t of [...actual, ...data.openings]) delete t.invalid;
    assert.deepEqual(actual, data.openings);
    assert.deepEqual(round.winners, data.winners);
    assert.deepEqual(round.skips, data.skips);
    assert.deepEqual(
      round.seats.map((s) => s.cycles),
      data.results.seats.map((s: { cycles: unknown }) => s.cycles),
    );
    assert.deepEqual(
      round.teams.map((l) => l.points(round.rules)),
      data.standings.map((l: { score: number }) => l.score),
    );
    console.log(path, 'matched', actual.length, 'openings, standings, recoveries, skips and winners');
    continue;
  }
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
