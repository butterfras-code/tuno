import { mkdir, readdir, readFile, writeFile, cp } from 'node:fs/promises';
import { execFileSync } from 'node:child_process';
import { viewportProfiles } from '../scripts/viewport-profiles.mjs';
import { build } from 'esbuild';
import { THEMES } from '../src/shared/theme/registry.ts';

const root = 'dist/hosted';
const files = await readdir(root, { recursive: true });
for (const file of files) {
  if (file.startsWith('studio/') || (/\.(html|css|js|webmanifest)$/.test(file) &&
    /tuno-studio-v1|\/studio\//.test(await readFile(root + '/' + file, 'utf8')))) {
    throw Error('Unexpected studio content in application build: ' + file);
  }
}
const pages = process.env.CF_PAGES === '1';
const preview = pages && process.env.CF_PAGES_BRANCH === 'design/studio';
if (pages && !preview && !process.argv.includes('--pages')) throw Error('Only design/studio may publish the workbench');
if (preview || !process.argv.includes('--pages')) {
  const out = root + '/studio';
  await mkdir(out);
  for (const file of ['index.html','studio.css','studio.js','directions.css']) await cp('studio/'+file, out+'/'+file);
  await build({entryPoints:['studio/directions.js'],bundle:true,loader:{'.svg':'dataurl'},format:'esm',outfile:out+'/directions.js'});
  const revision = process.env.CF_PAGES_COMMIT_SHA || execFileSync('git',['rev-parse','HEAD'],{encoding:'utf8'}).trim();
  await writeFile(out+'/config.js', 'export default '+JSON.stringify({viewportProfiles, themes:THEMES,revision}));
  console.log('Design Studio ready at /studio/');
}
