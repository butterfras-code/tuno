// The outer verification command owns the exclusive lock, process group and
// timeout. Both engines inherit that group, including all browser descendants.
import { spawn } from 'node:child_process';
import { closeSync, openSync, writeFileSync } from 'node:fs';

const [report, ...inputs] = process.argv.slice(2);
// The group receives termination together. Wait for both children to exit
// before the scheduler releases the lease, even when one ignores SIGTERM.
for (const signal of ['SIGINT', 'SIGTERM']) process.on(signal, () => {});
const results = await Promise.all(inputs.map(async input => {
  const { command, args, env, log } = JSON.parse(input);
  let fd;
  const started = Date.now();
  try {
    fd = openSync(log, 'a');
    const child = spawn(command, args, { env: { ...process.env, ...env }, stdio: ['ignore', fd, fd] });
    let error;
    child.once('error', cause => { error = cause.message; console.error(error); });
    return await new Promise(resolve => child.once('close', (exitCode, signal) => {
      resolve({ log, elapsedMs: Date.now() - started, exitCode, signal, error,
        result: exitCode === 0 && !error ? 'passed' : 'failed' });
    }));
  } catch (error) {
    console.error(error);
    return { log, elapsedMs: Date.now() - started, result: 'failed', error: error.message };
  } finally { if (fd !== undefined) closeSync(fd); }
}));
// The wrapper reports its own success separately from either child's result.
writeFileSync(report, JSON.stringify(results));
