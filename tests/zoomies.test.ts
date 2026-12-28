import test from 'node:test';
import assert from 'node:assert/strict';
import { Zoomies, entrants, performancePlan, racePace } from '../src/apps/tunotes/engine/zoomies.ts';
import { defaultTimed } from '../src/apps/tunotes/engine/challenge.ts';
import { defaultPreset } from '../src/apps/tunotes/domain/presets.ts';
import { NotesStore, parseBackup } from '../src/apps/tunotes/persistence/store.ts';
import { positions } from '../src/shared/ui/race-track.ts';

test('four distinct racers, fixed player lane and a precomputed timeline', () => {
  const ids = entrants('a',['a','b','c','d'],() => 0);
  assert.deepEqual(ids,['b','c','d','a']);
  let calls = 0;
  const plan = performancePlan(30,() => { calls++; return .5; });
  const generated = calls;
  const final = plan(60000);
  assert.equal(plan(0),0);
  assert.ok(plan(30000) < final);
  assert.equal(plan(60000),final);
  assert.equal(calls,generated);
});

test('scaling keeps order and puts tied leaders at the stripe only at time', () => {
  assert.deepEqual(positions([0,0],0),[0,0]);
  assert.deepEqual(positions([4,8,8,2],8),[.25,.5,.5,.125]);
  assert.deepEqual(positions([4,8,8,2],0),[.5,1,1,.25]);
});

test('pace follows only comparable, completed races and rewards accuracy', () => {
  const result = {context:'same',correct:20,attempts:25,interrupted:false,
    challenge:{rules:defaultTimed,raceInput:'names',end:'completed' as const,bestStreak:10}};
  const history = [result,{...result,correct:0,interrupted:true},{...result,context:'other',correct:2},
    {...result,challenge:{...result.challenge,end:'partial' as const},correct:1}];
  assert.equal(racePace(history,'same','piano'),30);
  assert.equal(racePace(history,'same','names'),16);
  assert.equal(racePace([{...result,correct:50,attempts:50}],'same','names'),50);
});

test('Zoomies uses the Challenge clock and preserves its label in shared backups', () => {
  const store = new NotesStore();
  store.update(d => {
    d.profiles.push({id:'p',name:'Player',results:[],contexts:[],defaultPresetId:d.configuration.presetId});
    d.configuration.remember = true; d.configuration.profileId = 'p';
  });
  const race = new Zoomies(defaultPreset,'names',{});
  assert.deepEqual(race.rules,defaultTimed);
  race.startPlaying();
  race.answer(race.token,race.pitch);
  race.finish(); store.record('p',race);
  const result = parseBackup(store.export()).profiles[0]!.results[0]!;
  assert.equal(result.challenge?.raceInput,'names');
  assert.equal(result.challenge?.end,'partial');
  assert.equal(racePace([result],result.context,'names'),30);
});
