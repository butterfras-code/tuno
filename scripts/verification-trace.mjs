// Loaded into a check's own Node processes by the scheduler (NODE_OPTIONS=--import). It writes down every project file
// the check opens, including each built page its test host serves, so a saved pass can name exactly what it covered.
import childProcess from 'node:child_process';
import fs from 'node:fs';
import { registerHooks, syncBuiltinESMExports } from 'node:module';
import { basename, join, relative, resolve, sep } from 'node:path';
import { fileURLToPath } from 'node:url';
import { promisify } from 'node:util';

const directory = process.env.TUNO_TRACE, root = process.env.TUNO_TRACE_ROOT;
// The scheduler's own wrappers are not part of what a check covers.
if (directory && root && !/^verification-(command|pair)\.mjs$/.test(basename(process.argv[1] ?? ''))) {
  const files = new Set(), unseen = new Set(), base = join(directory, `${process.pid}-${Date.now()}`);
  const { writeFileSync } = fs;
  const add = target => {
    if (typeof target === 'number' || target === undefined || target === null) return;
    let name;
    try { name = target instanceof URL ? fileURLToPath(target) : resolve(String(target)); } catch { return; }
    const path = relative(root, name).split(sep).join('/');
    if (path && !path.startsWith('../') && !/(^|\/)node_modules\//.test(path) && !path.startsWith('.verification-runs/')) files.add(path);
  };
  const wrap = (object, name, before) => {
    const original = object[name];
    if (!original) return;
    const recorded = call => function (...args) { before(...args); return call.apply(this, args); };
    object[name] = recorded(original);
    // Some of these have their own promise version, which util.promisify uses instead.
    if (original[promisify.custom]) Object.defineProperty(object[name], promisify.custom, { value: recorded(original[promisify.custom]) });
  };
  const writes = flags => typeof flags === 'string' && /[wa]/.test(flags);
  for (const name of ['readFile', 'readFileSync', 'createReadStream', 'copyFile', 'copyFileSync', 'cp', 'cpSync', 'existsSync']) wrap(fs, name, add);
  for (const name of ['open', 'openSync']) wrap(fs, name, (path, flags) => { if (!writes(flags)) add(path); });
  for (const name of ['readFile', 'copyFile', 'cp']) wrap(fs.promises, name, add);
  wrap(fs.promises, 'open', (path, flags) => { if (!writes(flags)) add(path); });
  // A list of source files can change without any file in it changing.
  const listed = path => { const before = files.size; add(path); if (files.size > before) { const name = [...files].at(-1); files.delete(name); if (!name.startsWith('dist')) unseen.add(`list ${name}`); } };
  for (const name of ['readdir', 'readdirSync', 'opendir', 'opendirSync', 'glob', 'globSync']) wrap(fs, name, listed);
  for (const name of ['readdir', 'opendir', 'glob']) wrap(fs.promises, name, listed);

  // Another program can read files that this process never sees. Browsers get theirs from the test host.
  const quiet = /[\\/]ms-playwright[\\/]|^openssl$/;
  const ran = (command, args, options) => {
    options = Array.isArray(args) ? options : args;
    if (quiet.test(command)) return;
    if (command === process.execPath && (!options?.env || options.env.NODE_OPTIONS === process.env.NODE_OPTIONS && options.env.TUNO_TRACE === directory)) return;
    unseen.add(`run ${basename(String(command))}`);
  };
  for (const name of ['spawn', 'spawnSync', 'execFile', 'execFileSync']) wrap(childProcess, name, ran);
  for (const name of ['exec', 'execSync', 'fork']) wrap(childProcess, name, command => unseen.add(`run ${command}`));
  syncBuiltinESMExports();
  registerHooks({ load(url, context, next) { if (url.startsWith('file:')) add(new URL(url.split(/[?#]/)[0])); return next(url, context); } });

  writeFileSync(`${base}.started`, '');
  process.on('exit', () => writeFileSync(`${base}.json`, JSON.stringify({ files: [...files], unseen: [...unseen] })));
}
