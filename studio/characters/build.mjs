// Local Workshop panel. Run after starting dev:official. No app entry point,
// service worker or production build imports this module.
import { build } from 'esbuild';
import { copyFile, mkdir } from 'node:fs/promises';
import { fileURLToPath } from 'node:url';

const dir = fileURLToPath(new URL('.',import.meta.url));
const out = 'dist/hosted/studio/characters';
await mkdir(out,{recursive:true});
await build({
  entryPoints:[dir+'panel.js'], bundle:true, format:'esm', outdir:out,
  loader:{'.svg':'dataurl'}, inject:[dir+'clock.js'],
  plugins:[{ name:'local-buddy', setup(builder){
    builder.onResolve({filter:/percy-paw\.ts$/},args=>args.importer.endsWith("percy-pose.ts") ? {path:dir+"review-paw.js"} : undefined);
    // Freeze just this bundle's personal selection. Never touch storage.
    builder.onResolve({filter:/theme\/buddy\.ts$/},()=>({path:'buddy',namespace:'panel'}));
    builder.onLoad({filter:/.*/,namespace:'panel'},()=>({contents:`
      export const getBuddy=()=> 'Percy', subscribeBuddy=()=>()=>{}, buddyFamily=()=> 'storybook';
    `}));
  }}],
});
await copyFile(dir+'index.html',out+'/index.html');
console.log('Character Workshop at http://127.0.0.1:5173/studio/characters/');
