import test from 'node:test';
import assert from 'node:assert/strict';
import { Zoomies, entrants, opponents, racePace, type RaceResult } from '../src/apps/tunotes/engine/zoomies.ts';
import { Challenge, defaultTimed, defaultTarget, type Comparison } from '../src/apps/tunotes/engine/challenge.ts';
import { defaultPreset } from '../src/apps/tunotes/domain/presets.ts';
import { NotesStore, parseBackup } from '../src/apps/tunotes/persistence/store.ts';
import { positions } from '../src/shared/ui/race-track.ts';

function seeded() {
  let seed = 349;
  return () => (seed = (Math.imul(1664525,seed) + 1013904223) >>> 0) / 4294967296;
}

test('character assignments keep the student lane fixed and sampling never redraws a plan', () => {
  const random = seeded();
  let calls = 0;
  const ids = entrants('a',['a','b','c','d'],random);
  assert.equal(ids[3],'a');
  assert.equal(new Set(ids).size,4);
  const plans = opponents(null,() => { calls++; return random(); });
  const generated = calls;
  for (const plan of plans) {
    const final = plan(60000);
    assert.equal(plan(0),0);
    assert.ok(plan(30000) < final);
    assert.equal(plan(60000),final);
  }
  assert.equal(calls,generated);
});

test('calibrate the fastest finisher, with attainable wins and no permanent last dog', () => {
  const random = seeded();
  for (const median of [null,8,16,30,50,90]) {
    const n = 3000, last = [0,0,0];
    let total = 0, wins = 0;
    for (let i=0; i<n; i++) {
      const dogs = entrants(3,[0,1,2,3],random);
      const scores = opponents(median,random).map(plan => plan(60000));
      const top = Math.max(...scores);
      total += top;
      if (top < (median ?? 30)) wins++;
      const dog = dogs[scores.indexOf(Math.min(...scores))]!;
      last[dog] = last[dog]! + 1;
    }
    assert.ok(last.every(count => count/n > .27 && count/n < .4));
    if (median === null) {
      assert.ok(Math.abs(total/n - 30) < .5);
      assert.ok(wins/n > .4 && wins/n < .6);
    } else {
      assert.ok(total/n > median && total/n < median * 1.09);
      assert.ok(wins/n > .12 && wins/n < .5);
    }
  }
});

test('a falling score coasts, passes and ties preserve order even on the final tick', () => {
  let previous = [0,0,0,0];
  const step = (scores: number[],fraction: number) => {
    const next = positions(scores,fraction,previous);
    for (const [i,x] of next.entries()) {
      assert.ok(x >= previous[i]! && x <= 1);
      if (fraction < 1) assert.ok(x < 1);
      for (const [j,y] of next.entries()) assert.equal(Math.sign(x-y),Math.sign(scores[i]!-scores[j]!));
    }
    previous = next;
  };
  step([0,0,0,0],0);
  step([6,4,2,3],.35);
  step([5,7,2,4],.4);
  step([5,7,9,5],.45);
  step([29,29,29,29],.995);
  step([30,29,29,28],.999);
  step([29,30,30,31],1);
  assert.equal(previous[3],1);
});

test('the shared active clock excludes countdown and pause, including a pause at the line', () => {
  let now = 0;
  const round = new Challenge(defaultPreset,defaultTimed,() => now);
  const plan = opponents(null,seeded())[0]!;
  round.ready(); now = 2999; round.tick();
  assert.equal(round.activeMs,0);
  now = 62999; round.tick(); round.pause();
  const before = plan(round.activeMs);
  now += 10000; round.tick();
  assert.equal(plan(round.activeMs),before);
  assert.equal(round.activeMs,59999);
  round.resume(); now++; round.tick();
  assert.equal(round.activeMs,60000);
  assert.equal(round.end,'completed');
  assert.equal(round.qualified,false);
});

const setup: Comparison = {input:'names',instrument:null,offset:null,signature:false,expansion:0};
const result: RaceResult = {context:'same',correct:20,attempts:25,interrupted:false,activeMs:60000,at:1,
  challenge:{rules:defaultTimed,comparison:setup,end:'completed',bestStreak:10}};

test('only the newest five compatible Challenge or Zoomies rounds set the median', () => {
  const c = result.challenge!;
  const excluded: RaceResult[] = [
    {...result,interrupted:true},{...result,context:'other'},{...result,activeMs:59000},
    {...result,attempts:0,correct:0},{...result,challenge:undefined},
    ...[{...c,comparison:undefined},{...c,comparison:undefined,raceInput:'names'},
      {...c,end:'partial' as const},{...c,rules:defaultTarget},
      {...c,rules:{...defaultTimed,seconds:30}},{...c,rules:{...defaultTimed,correctOnly:true as const}},
      {...c,rules:{...defaultTimed,scoring:'correct' as const}},
      ...[{input:'piano'},{instrument:'violin'},{signature:true},{expansion:1}].map(change =>
        ({...c,comparison:{...setup,...change}}))].map(challenge => ({...result,challenge})),
  ];
  for (const row of excluded) assert.equal(racePace([row],'same',setup),null);
  const mic = {...setup,input:'mic',offset:-2};
  assert.equal(racePace([{...result,challenge:{...c,comparison:mic}}],'same',{...mic,offset:0}),null);
  assert.equal(racePace([result],'same',setup),16);
  const history = [3,10,20,30,40,200].map((correct,at) => ({...result,at,correct,attempts:correct,
    challenge:at === 3 ? {...c,raceInput:'names'} : c})).reverse();
  assert.equal(racePace(history,'same',setup),30);
  assert.equal(racePace(history.slice(1,3),'same',setup),35);
});

test('ordinary Challenge retains scoring and labels while comparable results survive backup', () => {
  const store = new NotesStore();
  store.update(d => {
    d.profiles.push({id:'p',name:'Player',results:[],contexts:[],defaultPresetId:d.configuration.presetId});
    d.configuration.remember = true; d.configuration.profileId = 'p';
  });
  let now = 0;
  const challenge = new Challenge(defaultPreset,defaultTimed,() => now);
  challenge.comparison = setup;
  challenge.startPlaying();
  challenge.answer(challenge.token,challenge.pitch);
  now = 60000; challenge.tick(); store.record('p',challenge);
  const race = new Zoomies(defaultPreset,'names',{});
  race.startPlaying(); race.answer(race.token,race.pitch);
  race.finish(); store.record('p',race);
  const saved = parseBackup(store.export()).profiles[0]!.results;
  assert.equal(saved[0]!.challenge?.raceInput,undefined);
  assert.equal(saved[1]!.challenge?.raceInput,'names');
  assert.equal(saved[1]!.challenge?.end,'partial');
  assert.equal(challenge.score,1);
  assert.equal(racePace(saved,saved[0]!.context,setup),1);
});
