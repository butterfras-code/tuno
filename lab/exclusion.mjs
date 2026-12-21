import { readdirSync, readFileSync } from 'node:fs';
import { unzipSync } from 'fflate';
import assert from 'node:assert/strict';
const files = readdirSync('dist', { recursive: true, withFileTypes: true }).filter((f) => f.isFile());
const check = (path, data) => {
  assert.doesNotMatch(path, /\blab\/|classroom-lab/i);
  assert.doesNotMatch(
    Buffer.from(data).toString(),
    /Classroom Lab|classroom-lab|lab\/(engine|dashboard|batch)\.ts|LOCAL STUDY|startRecovery|continuePractice|personal-calibration|switchScale|attemptSD|Competitive participation|Take my seat|local-practice-device|Relay rehearsal|Skip to my next turn|Join simulation|practiceGame\(|Unstoppable Uno|group-session|Competition formats|Team Relay · scoring|group-student|Play again tomorrow|Team Survival|winter-panel|Guaranteed turn|Backyard Championship|studio-stage|Visual workbench|studio-views|bonus-stage|survivalHandoff|survival-study|You earned your way out of the Doghouse/,
  );
};
let archives = 0,
  workers = 0;
for (const file of files) {
  const path = file.parentPath + '/' + file.name;
  const data = readFileSync(path);
  if (file.name === 'sw.js') workers++;
  if (path.endsWith('.zip')) {
    archives++;
    for (const [entry, bytes] of Object.entries(unzipSync(data))) check(entry, bytes);
  } else check(path, data);
}
assert.ok(workers);
console.log(
  'No lab entry points, markers or scripts in',
  files.length,
  'build files including',
  workers,
  'service workers and',
  archives,
  'expanded archives',
);
