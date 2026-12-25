import test from 'node:test';
import assert from 'node:assert/strict';
import { activityLimits, activityUrl, readActivityLink } from '../src/shared/sharing/activity-link.ts';
import { captureTools, toolAdapter } from '../src/practice/sharing.ts';
import { createPracticeStore } from '../src/practice/state.ts';
import { captureRange, notesAdapter } from '../src/apps/tunotes/sharing.ts';
import type { NotesActivity } from '../src/apps/tunotes/sharing.ts';
import { defaultPreset, normalizePreset, presets } from '../src/apps/tunotes/domain/presets.ts';
import { defaultTimed } from '../src/apps/tunotes/engine/challenge.ts';
import { Activity, defaultPreferences } from '../src/apps/rhythm-walk/activity.ts';
import { captureRhythm, hasTapInvitation, rhythmAdapter, withTapInvitation } from '../src/apps/rhythm-walk/sharing.ts';
import { generateExercise, selectedSixteenthPatterns } from '../src/apps/rhythm-walk/shared/generation.ts';
import { applyTeachingPreset, generationLevels, matchesTeachingPreset } from '../src/apps/rhythm-walk/shared/teaching-presets.ts';
import { NotesStore, STORAGE_KEY, emptySnapshot } from '../src/apps/tunotes/persistence/store.ts';
import { note, score } from '../src/music/measure.ts';

const base = 'https://tuno.cc/notes/?testing=1&fixture=bad#settings';
const notes = (): NotesActivity => ({mode:'practice',ranges:[captureRange(defaultPreset,false,false)],pace:'correct',intro:false,rules:defaultTimed,format:'turns'});

test('all tools round trip with companion settings, no runtime evidence or volume',async () => {
  const store = createPracticeStore(); store.dispatch({type:'tempo',value:132}); store.dispatch({type:'audio',value:{tonePlaying:true,liveHz:440}});
  for (const focus of ['tuner','tone','metronome'] as const) {
    store.dispatch({type:'focus',value:focus}); const value = captureTools(store);
    const url = await activityUrl(base,toolAdapter,value); const loaded = await readActivityLink(url,toolAdapter);
    assert.deepEqual(loaded,{kind:'loaded',value}); assert.equal(new URL(url).hash,'');
    assert.deepEqual([...new URL(url).searchParams.keys()],['activity']);
    assert.ok(!('toneVolume' in value)); assert.ok(!('liveHz' in value));
  }
  assert.throws(() => toolAdapter.validate({...captureTools(store),tempo:NaN}));
});

test('all built-in ranges and custom ranges preserve their pool and adaptive choice',async () => {
  for (const preset of presets) {
    const range = captureRange(preset,true,true);
    assert.deepEqual(notesAdapter.validate({...notes(),ranges:[range]}).ranges[0],range);
  }
  const custom = normalizePreset({...defaultPreset,id:'custom-private-id',name:'Private student name',range:['C4','G5'],exactRange:true,accidentals:'both'});
  const value = {...notes(),ranges:[captureRange(custom,true,true)]};
  assert.ok(!JSON.stringify(value).includes('Private')); assert.ok(!JSON.stringify(value).includes('private-id'));
  const url = await activityUrl(base,notesAdapter,value);
  assert.deepEqual(await readActivityLink(url,notesAdapter),{kind:'loaded',value});
  assert.throws(() => notesAdapter.validate({...value,ranges:[{...value.ranges[0],pool:['C0']}]}));
});

test('multiplayer includes ordered ranges and rules, bounded to eight generic slots',async () => {
  const value: NotesActivity = {...notes(),mode:'multiplayer',format:'head-to-head',ranges:[captureRange(defaultPreset,false,true),captureRange(presets.find(p => p.clef === 'bass')!,false,true)]};
  assert.deepEqual(await readActivityLink(await activityUrl(base,notesAdapter,value),notesAdapter),{kind:'loaded',value});
  const correctOnlyChallenge: NotesActivity = {...notes(),mode:'challenge',rules:{...defaultTimed,correctOnly:true}};
  const correctOnlyMulti: NotesActivity = {...value,rules:{goal:'target',target:12,timeout:120,accuracyFloor:80,correctOnly:true}};
  assert.deepEqual(await readActivityLink(await activityUrl(base,notesAdapter,correctOnlyChallenge),notesAdapter),{kind:'loaded',value:correctOnlyChallenge});
  assert.deepEqual(await readActivityLink(await activityUrl(base,notesAdapter,correctOnlyMulti),notesAdapter),{kind:'loaded',value:correctOnlyMulti});
  assert.match(notesAdapter.describe(correctOnlyChallenge),/Correct Only$/);
  assert.match(notesAdapter.describe(correctOnlyMulti),/Correct Only$/);
  assert.throws(() => notesAdapter.validate({...value,ranges:Array(9).fill(value.ranges[0])}));
  assert.throws(() => notesAdapter.validate({...value,ranges:[]}));
  assert.throws(() => notesAdapter.validate({...value,profileId:'private'}));
});

test('rhythm sharing preserves written passage and captured settings rather than pending edits',async () => {
  const preferences = defaultPreferences();
  const passage = score([{meter:[4,4],notes:[note('quarter',{tieNext:true}),note('quarter'),note('quarter',{kind:'rest'}),note('eighth',{dots:1}),note('16th')]}]);
  const activity = new Activity(preferences,passage);
  const original = captureRhythm(activity);
  preferences.generation.measures = 4; preferences.counting = {...preferences.counting,offbeat:'+'};
  activity.countingAnswer = {...activity.countingAnswer,counts:{...activity.countingAnswer.counts,[activity.countingPlan.counts[0]!.id]:'1'}};
  const value = captureRhythm(activity);
  assert.deepEqual(value.score,passage); assert.deepEqual(value.preferences.counting,original.preferences.counting);
  assert.equal(value.preferences.generation.measures,2);
  assert.ok(!('answer' in value));
  assert.deepEqual(await readActivityLink(await activityUrl(base,rhythmAdapter,value),rhythmAdapter),{kind:'loaded',value});
  assert.throws(() => rhythmAdapter.validate({...value,preferences:{...value.preferences,bpm:999}}));
  assert.throws(() => rhythmAdapter.validate({...value,score:{measures:[...passage.measures,...passage.measures,...passage.measures,...passage.measures,...passage.measures]}}));
});

test('every rhythm preset shares and restores explicit groupings without changing their order',async t => {
  for (const definition of generationLevels) for (const scope of definition.source ? ['general', 'percussion'] as const : ['general'] as const) {
    await t.test(`${definition.id} ${scope}`,async () => {
      const preferences = defaultPreferences();
      const applied = applyTeachingPreset(preferences.generation,definition,undefined,scope);
      assert.ok(applied.supported);
      preferences.generation = applied.settings;
      // The chooser makes inferred groupings explicit in display order.
      const patterns = selectedSixteenthPatterns(preferences.generation);
      for (const order of [patterns,[...patterns].reverse()]) {
        preferences.generation.sixteenthPatterns = [...order];
        const before = structuredClone(preferences.generation);
        assert.equal(matchesTeachingPreset(preferences.generation,definition),true);
        assert.deepEqual(preferences.generation,before,'matching must not mutate settings');
        const activity = new Activity(preferences,generateExercise(preferences.generation,() => 0.5));
        const value = captureRhythm(activity);
        assert.ok(rhythmAdapter.describe(value).includes(definition.label));
        assert.deepEqual(value.preferences.generation,before);
        assert.deepEqual(activity.exerciseGeneration,before);
        assert.deepEqual(await readActivityLink(await activityUrl(base,rhythmAdapter,value),rhythmAdapter),{kind:'loaded',value});
        const recipient = new Activity({...defaultPreferences(),...structuredClone(value.preferences)},value.score);
        recipient.next(() => 0.25);
        assert.deepEqual(recipient.exerciseGeneration,before,'continued practice retains the shared preset and scope');
      }
    });
  }
});

test('transport rejects invalid, conflicting, wrong-route, unknown-version and oversized links',async () => {
  const good = await activityUrl(base,notesAdapter,notes());
  const urls = [good+'&counting=1',good+'&activity=1j.e30',good.replace('/notes/','/rhythm/'),good.replace('activity=1','activity=9'),good.slice(0,-7),'https://tuno.cc/notes/?activity=1z.bad','https://tuno.cc/notes/?activity='+ 'a'.repeat(activityLimits.encoded+1)];
  for (const url of urls) assert.equal((await readActivityLink(url,notesAdapter)).kind,'error',url.slice(0,80));
  assert.equal((await readActivityLink('https://tuno.cc/notes/',notesAdapter)).kind,'none');
  const bomb = new Uint8Array(await new Response(new Blob([' '.repeat(activityLimits.decodedBytes+1)]).stream().pipeThrough(new CompressionStream('deflate'))).arrayBuffer());
  assert.equal((await readActivityLink('https://tuno.cc/notes/?activity=1z.'+Buffer.from(bomb).toString('base64url'),notesAdapter)).kind,'error');
});

test('the tap invitation stays outside the activity and defaults to off',async () => {
  const value = captureRhythm(new Activity(defaultPreferences(),score([{meter:[4,4],notes:Array.from({length:4},() => note('quarter'))}])));
  const plain = await activityUrl(base,rhythmAdapter,value), invited = withTapInvitation(plain);
  assert.equal(hasTapInvitation(plain),false);
  assert.equal(hasTapInvitation(invited),true);
  assert.equal(invited,plain+'&invite=tap','the activity itself is untouched');
  assert.equal(withTapInvitation(invited),invited);
  // Released copies ignore a separate parameter, but refuse an unknown activity field.
  assert.deepEqual(await readActivityLink(invited,rhythmAdapter),{kind:'loaded',value});
  assert.throws(() => rhythmAdapter.validate({...value,invite:'tap'}));
  assert.throws(() => rhythmAdapter.validate({...value,preferences:{...value.preferences,invite:'tap'}}));
  for (const extra of ['&invite=','&invite','&invite=hold','&invite=TAP','&invite=true','&invite=tap&invite=tap','&invite=tap,hold','&Invite=tap']) {
    assert.equal(hasTapInvitation(plain+extra),false,extra);
    assert.deepEqual(await readActivityLink(plain+extra,rhythmAdapter),{kind:'loaded',value},extra);
  }
});

test('shared NotesStore protects saved configuration and profile preferences on progress flush',() => {
  const initial = emptySnapshot(); initial.configuration.continueAfter = 'correct';
  initial.profiles.push({id:'local',name:'Student',results:[],contexts:[],defaultPresetId:defaultPreset.id,adaptive:true});
  let saved = JSON.stringify(initial);
  const store = new NotesStore({getItem:() => saved,setItem:(_k,v) => {saved=v;},removeItem:() => {}});
  store.beginSharedSession();
  store.update(data => {data.configuration.continueAfter='instant';data.profiles[0]!.adaptive=false;});
  assert.equal(JSON.parse(saved).configuration.continueAfter,'correct');
  assert.equal(JSON.parse(saved).profiles[0].adaptive,true);
  assert.equal(store.data.configuration.continueAfter,'instant');
  assert.equal(STORAGE_KEY,'tunotes:data:v1');
});

test('representative payload corpus stays below the encoded budget',async t => {
  const largest = presets.reduce((a,b) => a.pool.length > b.pool.length ? a : b);
  const multiplayer: NotesActivity = {...notes(),mode:'multiplayer',ranges:Array.from({length:8},() => captureRange(largest,true,true))};
  const preferences = defaultPreferences();preferences.generation.measures=4;
  const rhythm = captureRhythm(new Activity(preferences,generateExercise(preferences.generation,() => 0.5)));
  const varied: NotesActivity = {...notes(),mode:'multiplayer',ranges:Array.from({length:8},(_,i) => captureRange(normalizePreset({...defaultPreset,id:`custom-${i}`,name:'Custom',range:[`C${i%3}`,`B${8-i%3}`],exactRange:true,accidentals:'both'}),false,true))};
  const dense = captureRhythm(new Activity(preferences,score(Array.from({length:4},() => ({meter:[4,4] as const,notes:Array.from({length:16},() => note('16th'))})))));
  for (const [name,url] of [['tools',await activityUrl(base,toolAdapter,captureTools(createPracticeStore()))],['eight-player',await activityUrl(base,notesAdapter,multiplayer)],['four-measure',await activityUrl(base,rhythmAdapter,rhythm)],['eight-varied',await activityUrl(base,notesAdapter,varied)],['dense-four-measure',await activityUrl(base,rhythmAdapter,dense)]]) {
    assert.ok(url!.length < activityLimits.encoded); t.diagnostic(`${name}: ${url!.length} URL characters`);
  }
});

test('version-one decode fixtures retain their complete meaning',async () => {
  const { readFile } = await import('node:fs/promises');
  const fixtures = JSON.parse(await readFile(new URL('./fixtures/activity-sharing-v1.json',import.meta.url),'utf8'));
  for (const fixture of fixtures) {
    const adapter = fixture.app === 'tuno' ? toolAdapter : fixture.app === 'tunotes' ? notesAdapter : rhythmAdapter;
    const result = await readActivityLink(fixture.url,adapter as typeof toolAdapter);
    assert.deepEqual(result,{kind:'loaded',value:fixture.value});
  }
});

test('full rhythm sessions save only explicitly selected counting defaults',async () => {
  const {createPreferenceSession} = await import('../src/apps/rhythm-walk/counting-session.ts');
  const {countingPreferencesUrl} = await import('../src/music/counting/link.ts');
  const saved = defaultPreferences(); saved.bpm = 71;
  const shared = {...defaultPreferences(),bpm:123,counting:{...saved.counting,offbeat:'+' as const}};
  const session = createPreferenceSession(JSON.stringify(saved),'',shared);
  assert.equal(session.isLinked(),true); assert.equal(session.preferences.bpm,123);
  assert.equal(JSON.parse(session.serialize()).bpm,71);
  assert.deepEqual(JSON.parse(session.serialize()).counting,saved.counting);
  let written = '';
  session.saveAsDefaults(raw => {written=raw;});
  assert.equal(JSON.parse(written).bpm,71); assert.deepEqual(JSON.parse(written).counting,shared.counting);
  assert.equal(session.isLinked(),true,'the complete activity still stays temporary');
  const legacy = countingPreferencesUrl('https://tuno.cc/rhythm/?activity=old',saved.counting);
  assert.equal(new URL(legacy).searchParams.has('activity'),false);
});

test('explicit profile default saves remain available within an isolated notes session',() => {
  const initial = emptySnapshot(); initial.profiles.push({id:'local',name:'Student',results:[],contexts:[],defaultPresetId:defaultPreset.id});
  let saved = JSON.stringify(initial);
  const store = new NotesStore({getItem:() => saved,setItem:(_k,v) => {saved=v;},removeItem:() => {}});
  store.beginSharedSession();
  const bass = presets.find(p => p.clef === 'bass')!;
  store.saveProfileDefault('local',bass.id);
  assert.equal(JSON.parse(saved).profiles[0].defaultPresetId,bass.id);
  store.update(data => {data.configuration.continueAfter='correct';});
  assert.equal(JSON.parse(saved).configuration.continueAfter,undefined);
});

test('automatic custom selections stay temporary while explicit custom saves persist',() => {
  let saved = JSON.stringify(emptySnapshot());
  const store = new NotesStore({getItem:() => saved,setItem:(_k,v) => {saved=v;},removeItem:() => {}});
  store.beginSharedSession();
  const source = captureRange(normalizePreset({...defaultPreset,id:'custom-new',name:'Draft'}),false,false).source;
  store.automaticPreset(source.id);
  store.update(data => {data.customPresets.push(source);data.configuration.presetId=source.id;});
  assert.deepEqual(JSON.parse(saved).customPresets,[]);
  store.update(data => {data.customPresets.push({...source,id:'custom-explicit',name:'Saved explicitly'});});
  assert.equal(JSON.parse(saved).customPresets[0].id,'custom-explicit');
});

test('Yard Guard preserves the playable pool for both note names and instrument input', async () => {
  const { yardAdapter } = await import('../src/apps/tunotes/yard-sharing.ts');
  const raw = { ...defaultPreset, id:'custom-yard', name:'Custom', range:['C4','G5'] as const, exactRange:true, accidentals:'both' as const };
  const names = captureRange(normalizePreset(raw),false,true);
  const instrumental = captureRange(normalizePreset(raw,{legacySpellings:true}),false,true,true);
  assert(instrumental.pool.length > names.pool.length);
  for (const [input,range] of [['names',names],['piano',instrumental]] as const) {
    const value = {input,range,muted:true,timerMode:'endless' as const};
    const url = await activityUrl(base,yardAdapter,value);
    assert.deepEqual(await readActivityLink(url,yardAdapter),{kind:'loaded',value});
    assert.throws(()=>yardAdapter.validate({...value,range:{...range,pool:[]}}));
  }
});

test('Play Time links identify their game and validate relay seats and selected pitches',async () => {
  const { relayAdapter, gameNotes } = await import('../src/apps/tunotes/arcade-sharing.ts');
  const range = gameNotes({...defaultPreset,pool:defaultPreset.pool.slice(0,2)},'names');
  const seats = [{...range,instrument:''},{...range,input:'piano' as const,instrument:''}];
  const value = {players:2,seats,speed:'Custom' as const,showKeySignature:false,
    pace:{start:90,increase:5,rounds:3,maximum:140}};
  const url = new URL(await activityUrl(base,relayAdapter,value));
  assert.equal(url.searchParams.get('game'),'hot-dog');
  assert.deepEqual(await readActivityLink(url.href,relayAdapter),{kind:'loaded',value});
  url.searchParams.set('game','memory');
  assert.equal((await readActivityLink(url.href,relayAdapter)).kind,'error');
  for (const invalid of [
    {...value,players:3}, {...value,pace:{...value.pace,maximum:80}},
    {...value,seats:[{...seats[0],notes:['C0']}]},
    {...value,seats:[{...seats[0],name:'Private'}]},
  ]) assert.throws(() => relayAdapter.validate(invalid));
});

test('Yard Guard links verify the expansion used in play and accept legacy custom ranges', async () => {
  const { captureYardRange, yardAdapter } = await import('../src/apps/tunotes/yard-sharing.ts');
  const { yardExpansionPlan } = await import('../src/apps/tunotes/engine/yard-expansion.ts');
  const { trumpetFingering } = await import('../src/apps/tunotes/domain/fingering.ts');
  const { pitchLabel } = await import('../src/apps/tunotes/domain/notation.ts');
  const custom = normalizePreset({
    ...defaultPreset, id:'custom-yard', name:'Custom', range:['C4','G4'], exactRange:true, content:'lines-and-spaces',
  });
  const legacy = { input:'names', timerMode:'2m', muted:false, range:captureRange(custom,true,false) } as const;
  assert.deepEqual(legacy.range.expansionPools, []);
  assert.deepEqual(await readActivityLink(await activityUrl(base,yardAdapter,legacy),yardAdapter), {kind:'loaded',value:legacy});
  for (const input of ['names','trumpet-bb'] as const) {
    const range = captureYardRange(custom,input,true,false);
    const plan = yardExpansionPlan(custom,input === 'trumpet-bb' ? trumpetFingering : undefined,input === 'names');
    assert.ok(plan.length > 0);
    assert.deepEqual(range.expansionPools,plan.map(group => group.map(pitchLabel)));
    const value = {...legacy, expansionModel:'yard-v1' as const, input, range};
    assert.deepEqual(await readActivityLink(await activityUrl(base,yardAdapter,value),yardAdapter),{kind:'loaded',value});
    assert.throws(() => yardAdapter.validate({...value,range:{...range,expansionPools:[]}}));
    assert.deepEqual(captureYardRange(custom,input,false,false).expansionPools,[]);
  }
});

test('every arcade answer method survives link capture, decode and re-encoding', async () => {
  const { encodeInput, decodeInput, arcadeInputs } = await import('../src/apps/tunotes/domain/input.ts');
  const { gameNotes, memoryAdapter } = await import('../src/apps/tunotes/arcade-sharing.ts');
  for (const id of arcadeInputs) {
    const value = {range:gameNotes(defaultPreset,id), showKeySignature:false, micOffset:'0'};
    const loaded = await readActivityLink(await activityUrl(base,memoryAdapter,value),memoryAdapter);
    assert.equal(loaded.kind,'loaded');
    const decoded = decodeInput(loaded.value.range.input);
    assert.equal(encodeInput(decoded.mode,decoded.instrument ?? 'piano',decoded.system ?? 'fixed'),id);
  }
});

test('reloading a catalog ledger range in the picker keeps its one-sided expansion', async () => {
  const { captureYardRange } = await import('../src/apps/tunotes/yard-sharing.ts');
  const { resolveSharedPreset } = await import('../src/apps/tunotes/sharing.ts');
  const { yardExpansionPlan } = await import('../src/apps/tunotes/engine/yard-expansion.ts');
  const { pitchLabel } = await import('../src/apps/tunotes/domain/notation.ts');
  const ledger = presets.find(p => p.id === 'treble-ledger-1-above')!;
  const saved = captureYardRange(ledger,'piano',true,false);
  const { pool, version, ...source } = resolveSharedPreset(saved.source,true);
  const reloaded = normalizePreset(source,{legacySpellings:true});
  assert.deepEqual(yardExpansionPlan(reloaded,undefined,false).map(group => group.map(pitchLabel)),saved.expansionPools);
});
