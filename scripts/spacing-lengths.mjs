// Counts padding, margin and gap declarations with a plain px or rem length in each stylesheet.
// node scripts/spacing-lengths.mjs --write records the current counts for tests/spacing-roles.test.mjs.
import { execFileSync } from 'node:child_process';
import { readFileSync, writeFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';

const root = fileURLToPath(new URL('../', import.meta.url));
export const baselineFile = new URL('../tests/spacing-lengths.json', import.meta.url);

export function plainSpacing(css) {
  const code = css.replace(/\/\*[\s\S]*?\*\//g, '');
  const spacing = /(?:^|[{;\s])(?:padding|margin|gap|row-gap|column-gap)(?:-(?:block|inline|top|right|bottom|left)(?:-(?:start|end))?)?\s*:\s*([^;{}]+)/g;
  return [...code.matchAll(spacing)].filter(([, value]) => /(?<![\w.-])-?(?:\d*\.)?\d*[1-9]\d*(?:\.\d+)?(?:px|rem)\b/.test(value)).length;
}

export function countAll() {
  const files = execFileSync('git', ['ls-files', '--cached', '--others', '--exclude-standard', 'src/*.css'], { cwd: root, encoding: 'utf8' }).trim().split('\n');
  return Object.fromEntries(files.sort().map(file => [file, plainSpacing(readFileSync(root + file, 'utf8'))]));
}

if (process.argv[1] === fileURLToPath(import.meta.url)) {
  const counts = countAll();
  if (process.argv.includes('--write')) writeFileSync(baselineFile, JSON.stringify(counts, null, 2) + '\n');
  console.log(`${Object.values(counts).reduce((a, b) => a + b, 0)} plain spacing lengths in ${Object.keys(counts).length} stylesheets.`);
}
