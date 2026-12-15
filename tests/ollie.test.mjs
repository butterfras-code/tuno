import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import test from 'node:test';
import {resolveBuddy} from '../src/shared/theme/buddy.ts';

test('Ollie has complete local Classic and Storybook rigs',()=>{
  assert.equal(resolveBuddy('Ollie'),'Ollie');
  for (const [folder,poses] of Object.entries({
    character:['welcome','expectant','rest','play','box'],
    'yard-pack':['beg','rest','play','box']
  })) {
    for(const pose of poses) {
      const svg=readFileSync('src/official/assets/'+folder+'/ollie-'+pose+'.svg','utf8');
      const ids=[...svg.matchAll(/\bid="([^"]+)"/g)].map(m=>m[1]);
      const unique=new Set(ids);
      assert.equal(unique.size,ids.length,pose);
      for(const [,ref] of svg.matchAll(/url\(#([^)]+)\)/g)) assert.ok(unique.has(ref),ref);
      assert.doesNotMatch(svg,/<(?:image|script|foreignObject)\b/);
      const prefix=folder==='character'?'ollie-'+pose+'-':'';
      const parts=['head','tail','muzzle','nose'];
      if(pose==='beg')parts.push('portrait','ear-near','ear-far','near-eye','far-eye','raised-paws','far-foreleg','bark','quiet');
      if(pose==='welcome'||pose==='expectant')parts.push('eyes','ears','eye-left','eye-right','gaze-eye-left','gaze-eye-right','mouth','leg-left','paw-left','haunches','coat','fold');
      for(const part of parts)assert.ok(unique.has(prefix+part),prefix+part);
    }
  }
});

test('the standalone Classic drawing offers only one left foreleg',()=>{
  const svg=readFileSync('src/official/assets/yard-pack/ollie-beg.svg','utf8');
  assert.match(svg,/<g id="far-foreleg" display="none">/);
  assert.match(svg,/<g id="raised-far-foreleg" data-pivot=/);
});
