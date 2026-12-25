// Runs one part of the browser matrix, so GitHub can split it across small machines.
//
//   node scripts/browser-shard.mjs --part 3 --parts 12 [--list | --engine]
//
// The first half of the parts is Chromium and the second half is Firefox. Together the parts are
// always the whole active matrix from browser-checks.mjs. browser-suite.mjs runs the checks.
import { spawn } from 'node:child_process';
import { appendFileSync, readFileSync } from 'node:fs';
import { parseArgs } from 'node:util';
import { browserEngines, browserPlan } from './browser-checks.mjs';

// Measured seconds, used only to share the work evenly. A check without a time still runs.
const times = JSON.parse(readFileSync(new URL('./browser-shard-times.json', import.meta.url), 'utf8'));

/** Every part as { engine, files }. Longest checks go first, each to the part with the least work. */
export function browserParts(count, { plan = browserPlan(), seconds = times } = {}) {
  if (!Number.isInteger(count) || count < browserEngines.length || count % browserEngines.length) throw Error(`The number of parts must be a multiple of ${browserEngines.length}.`);
  return browserEngines.flatMap(engine => {
    const parts = Array.from({ length: count / browserEngines.length }, () => ({ engine, files: [], seconds: 0 }));
    const weight = file => seconds[file]?.[engine] ?? 30;
    const files = plan.filter(item => item.engine === engine).map(item => item.file).sort((a, b) => weight(b) - weight(a) || a.localeCompare(b));
    for (const file of files) {
      const part = parts.reduce((least, item) => item.seconds < least.seconds ? item : least);
      part.files.push(file); part.seconds += weight(file);
    }
    return parts;
  });
}

async function main() {
  const { values } = parseArgs({ options: { part: { type: 'string' }, parts: { type: 'string' }, list: { type: 'boolean' }, engine: { type: 'boolean' } } });
  const parts = browserParts(Number(values.parts)), part = parts[Number(values.part) - 1];
  if (!part?.files.length) throw Error(`Part ${values.part} of ${values.parts} has no checks.`);
  if (values.engine) return console.log(part.engine);
  console.log(`Part ${values.part} of ${values.parts}: ${part.engine}, ${part.files.length} checks\n${part.files.map(file => '  ' + file).join('\n')}`);
  if (values.list) return;
  const child = spawn(process.execPath, ['scripts/browser-suite.mjs', '--engine', part.engine, ...part.files.flatMap(file => ['--check', file])], { stdio: 'inherit' });
  for (const signal of ['SIGINT', 'SIGTERM']) process.on(signal, () => child.kill(signal));
  const code = await new Promise(resolve => { child.once('error', () => resolve(1)); child.once('close', status => resolve(status ?? 1)); });
  process.exitCode = code;
  // The suite keeps each check's output in a file. Show what failed here, where people look first.
  let results = [];
  try { results = JSON.parse(readFileSync('dist/validation/browser-summary.json', 'utf8')).results; } catch { /* Stopped before the first check. */ }
  const failed = results.filter(item => item.result !== 'passed');
  for (const item of failed) {
    let log = ''; try { log = readFileSync(item.log, 'utf8').trim().split('\n').slice(-60).join('\n'); } catch { log = item.error ?? 'No log.'; }
    console.log(`\n===== ${item.check}: ${item.result}${item.timedOut ? ' (timed out)' : ''} =====\n${log}`);
  }
  if (process.env.GITHUB_STEP_SUMMARY) appendFileSync(process.env.GITHUB_STEP_SUMMARY, failed.length
    ? `**Did not pass**\n\n${failed.map(item => `- ${item.check}: ${item.result}`).join('\n')}\n` : `${results.length} checks passed in ${part.engine}.\n`);
}

if (import.meta.main) await main();
