import test from 'node:test';
import assert from 'node:assert/strict';
import { automaticTheme, THEMES, isThemeId } from '../src/shared/theme/registry.ts';
import { resolveStoredTheme, setTheme, subscribeTheme, followsDevice, applyThemeToDocument } from '../src/shared/theme/state.ts';
import { pickAsset } from '../src/shared/theme/assets.ts';

test('only the four named themes can be selected', () => {
  assert.deepEqual(THEMES.map(t => t.label), ['Sunny Yard','Under the Shed','Uno’s Christmas Blanket','tUno Classic']);
  for (const {id,themeColor} of THEMES) {
    assert(isThemeId(id));
    const dataset: Record<string,string> = {};
    const meta = {content:''};
    applyThemeToDocument(id, {documentElement:{dataset},querySelector:()=>meta} as unknown as Document);
    assert.equal(meta.content,themeColor);
    assert.equal(dataset.theme,id);
  }
  for (const old of ['fireside','default',null,'unknown']) assert(!isThemeId(old));
});
test('seasonal defaults use local calendar boundaries and otherwise follow the device',()=>{
  for (const dark of [true,false]) {
    const normal = dark ? 'under' : 'sunny';
    assert.equal(automaticTheme(new Date(2026,10,30,23,59),dark),normal);
    assert.equal(automaticTheme(new Date(2026,11,1),dark),'wonderland');
    assert.equal(automaticTheme(new Date(2026,11,25,23,59),dark),'wonderland');
    assert.equal(automaticTheme(new Date(2026,11,26),dark),normal);
    assert.equal(automaticTheme(new Date(2027,0,1),dark),normal);
  }
});
test('saved choices migrate and previews never overwrite them',()=>{
  const saved=(id:string)=>({getItem:()=>id});
  for (const storage of [null, saved('unknown'), saved('auto')]) {
    assert.equal(resolveStoredTheme(storage),automaticTheme(new Date(),false));
  }
  assert.equal(resolveStoredTheme(saved('default')),'sunny');
  assert.equal(resolveStoredTheme(saved('fireside')),'wonderland');
  for (const {id} of THEMES) assert.equal(resolveStoredTheme(saved(id)),id);
  assert.equal(resolveStoredTheme(saved('under'),'?theme=sunny'),'sunny');
  assert.equal(resolveStoredTheme(saved('under'),'?theme=unknown'),'under');
  assert.equal(resolveStoredTheme({getItem(){throw Error('blocked')}}),resolveStoredTheme(null));
});
test('switching themes updates listeners and supports returning to automatic',()=>{
  const seen:string[]=[];
  const stop=subscribeTheme(t=>seen.push(t));
  setTheme('under',false);
  assert(!followsDevice());
  stop();
  setTheme(null,false);
  assert(followsDevice());
  assert.deepEqual(seen,['under']);
});
test('seasonal artwork only overrides available assets',()=>{
  const variants={default:'uno.svg',wonderland:'santa.svg'};
  assert.equal(pickAsset(variants,'under'),'uno.svg');
  assert.equal(pickAsset(variants,'wonderland'),'santa.svg');
  assert.equal(pickAsset({default:'fallback'},'wonderland'),'fallback');
});
