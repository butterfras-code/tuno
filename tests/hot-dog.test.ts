import test from 'node:test';
import assert from 'node:assert/strict';
import { HotDog, relayPresetRules, relayRoster, speedPresets, type RelayRules } from '../src/apps/tunotes/engine/hot-dog.ts';
import { defaultPreset, instrumentPresets } from '../src/apps/tunotes/domain/presets.ts';
import { parsePitch } from '../src/apps/tunotes/domain/notation.ts';
import { MIC_HOLD_MS } from '../src/apps/tunotes/engine/microphone.ts';
import { memoryTiming } from '../src/apps/tunotes/engine/memory.ts';
import { tempoDog, tempoDogs } from '../src/music/tempo-dogs.ts';

const seat = {name:'Sam', input:'names', preset:{...defaultPreset,pool:[parsePitch('C4')]}};
function game(n = 3, rules: RelayRules = relayPresetRules('Classic', n)) {
  return new HotDog(Array.from({length:n}, () => seat),rules,0,() => 0);
}
function pass(g: HotDog) { g.answer(g.pitch,g.prompt,g.opened + 1); }
function miss(g: HotDog) { g.answer(parsePitch('D4'),g.prompt,g.opened + 1); }

function countIn(g: HotDog) {
  const prompt = g.prompt;
  for (const beat of [4,3,2,1]) {
    assert.deepEqual([g.phase,g.countdown,g.prompt], ['eliminated',beat,prompt]);
    pass(g);
    g.beat();
  }
}

test('quick seats share settings and custom seats retain their instrument, input and exact pool', () => {
  const quick = relayRoster([seat],8,true);
  assert.deepEqual(quick.map(p => p.name),Array.from({length:8},(_,i) => 'Player '+(i+1)));
  assert.ok(quick.every(p => p.input === 'names' && p.preset === seat.preset));
  const second = {name:'Jo',input:'mic',preset:instrumentPresets[1]!};
  const g = new HotDog(relayRoster([seat,second],2,false),relayPresetRules('Classic', 2),0,() => .999);
  g.beat(); assert.deepEqual(g.pitch,seat.preset.pool[0]); pass(g); g.beat();
  assert.equal(g.player.name,'Jo'); assert.equal(g.player.input,'mic');
  assert.equal(g.pitch,second.preset.pool.at(-1));
  for (const n of [0,1,9,2.5]) assert.throws(() => relayRoster([seat],n,true));
});
test('early pass opens on next continuous beat with a fresh window; wrong answer eliminates once', () => {
  const g = game(); g.beat(); g.beat();
  g.answer(g.pitch,g.prompt,1200); assert.equal(g.phase,'waiting');
  g.beat(); assert.deepEqual([g.opened,g.deadline,g.left,g.active],[2000,6000,4,1]);
  g.answer(g.pitch,1,2010); assert.equal(g.phase,'playing');
  miss(g); miss(g); assert.deepEqual(g.eliminated,[{seat:1,reason:'Wrong note',expected:'C4',entered:'D'}]);
  countIn(g); assert.deepEqual([g.active,g.round],[2,1]); pass(g); g.beat();
  assert.deepEqual([g.active,g.next,g.round],[0,2,2]);
});
test('timeout starts a four-beat handoff; victory freezes the clock and restarting resets the roster', () => {
  const g = game(); for (let i=0; i<=4; i++) g.beat();
  countIn(g); assert.deepEqual([g.active,g.opened,g.deadline],[1,8000,12000]); miss(g); countIn(g);
  assert.deepEqual(g.eliminated.map(e => e.seat),[0,1]); assert.equal(g.next,2);
  const time = g.nextBeat; g.beat(); pass(g); assert.equal(g.nextBeat,time);
  const restarted = new HotDog(g.players,g.rules,200); restarted.beat();
  assert.deepEqual([restarted.active,restarted.remaining,restarted.round,restarted.bpm],[0,3,1,60]);
});
test('bounded pre-deadline attacks settle across a beat; late, abandoned and previous-turn attempts cannot score', () => {
  for (const limit of [memoryTiming.keyboardAccidental,memoryTiming.fingeringSettle,MIC_HOLD_MS+200]) {
    for (const correct of [true,false]) {
      const g = game(); for (let i=0; i<4; i++) g.beat();
      const attack = {onset:3999,limit}; g.beat(attack);
      assert.deepEqual([g.left,g.prompt,g.nextBeat],[0,1,5000]);
      g.answer(correct ? g.pitch : parsePitch('D4'),1,3999+limit,attack);
      assert.equal(g.eliminated.length,correct ? 0 : 1);
      if (correct) g.beat(); else countIn(g);
      assert.deepEqual([g.prompt,g.opened,g.left],[2,correct ? 5000 : 8000,4]);
      g.answer(g.pitch,1,5001,attack); assert.equal(g.phase,'playing');
    }
  }
  const delayed = game(2); delayed.beat();
  delayed.answer(parsePitch('D4'),delayed.prompt,1000,{onset:700,limit:120});
  assert.equal(delayed.eliminated[0]?.reason,'Wrong note', 'finalized answers inside the turn always count');
  for (const onset of [3999,4000]) {
    const g = game(2); for (let i=0; i<4; i++) g.beat();
    g.beat({onset,limit:120}); g.expire(4120,{onset,limit:120});
    countIn(g); assert.equal(g.phase,'over'); assert.equal(g.eliminated[0]?.reason,'Time ran out');
  }
});
test('Classic sets the round interval from the starting roster', () => {
  for (const n of [2,3,4,5,6,7,8]) {
    const g = game(n);
    const turns = Math.ceil(8/n)*n;
    for (let i=0; i<turns; i++) { g.beat(); assert.equal(g.bpm,60); pass(g); }
    const boundary = g.nextBeat; g.beat();
    assert.deepEqual([g.bpm,g.active,g.round],[70,0,1+turns/n]);
    assert.ok(Math.abs(g.nextBeat-boundary-60000/70) < 1e-8);
  }
});
test('eliminations shorten the rotation without delaying the next speed-up', () => {
  const g = game(4);
  for (let i=0;i<7;i++) {
    if (g.phase === 'eliminated') countIn(g); else g.beat();
    assert.equal(g.bpm,60); if (i===1) miss(g); else pass(g);
  }
  g.beat(); assert.deepEqual([g.round,g.bpm,g.remaining],[3,70,3]);
  for (let i=0;i<6;i++) { assert.equal(g.bpm,70); pass(g); g.beat(); }
  assert.deepEqual([g.round,g.bpm],[5,80]);
});
test('speed presets, custom caps, and badge boundaries use actual BPM', () => {
  for (const name of Object.keys(speedPresets) as (keyof typeof speedPresets)[]) {
    const rules = relayPresetRules(name, 2);
    const g = game(2,rules);
    for (let i=0;i<rules.rounds*2;i++) { g.beat(); assert.equal(g.bpm,60); pass(g); }
    g.beat(); assert.equal(g.bpm,60+rules.increase);
  }
  const g = game(2,{start:74,beats:1,rounds:1,increase:10,maximum:76});
  g.beat(); assert.equal(g.deadline,g.nextBeat); pass(g); g.beat(); pass(g); g.beat();
  assert.equal(g.bpm,76); assert.equal(tempoDog(g.bpm).name,'Andante Airedale');
  for (const [i,dog] of tempoDogs.entries()) {
    assert.equal(tempoDog(dog.min),dog);
    if (i) assert.equal(tempoDog(dog.min-1),tempoDogs[i-1]);
  }
  assert.throws(() => game(2,{...relayPresetRules('Classic', 2),maximum:40}));
  assert.throws(() => game(2,{...relayPresetRules('Classic', 2),rounds:0}));
});

test('a partial chord can finish across the deadline without extending the first press budget', async t => {
  const { FingeringPolicy } = await import('../src/apps/tunotes/engine/fingering-policy.ts');
  const g = game(2);
  for (let i=0;i<4;i++) g.beat();
  let time = 3970;
  t.mock.method(performance,'now',() => time);
  t.mock.timers.enable({apis:['setTimeout']});
  const policy = new FingeringPolicy((_code, token) => {
    g.answer(parsePitch('D4'),token.prompt,time,{onset:policy.attackStart!,limit:120});
  },{matches:() => false, settleMs:120, boundFromFirstPress:true});
  policy.update({session:1,prompt:g.prompt},false);
  policy.change('00000|01000');
  time = 4000; t.mock.timers.tick(30);
  g.beat({onset:policy.attackStart!,limit:120});
  assert.equal(g.phase,'playing');
  policy.change('00000|01100');
  time = 4089; t.mock.timers.tick(89);
  assert.equal(g.phase,'playing');
  time++; t.mock.timers.tick(1);
  assert.equal(g.eliminated[0]?.reason,'Wrong note');
});

test('each turn starts with a downbeat on the existing clock, including settled answers after zero', () => {
  const g = game();
  assert.equal(g.nextClick(),'accent');
  g.beat(); g.beat();
  const handoff = g.nextBeat;
  assert.equal(g.nextClick(),'beat');
  g.answer(g.pitch,g.prompt,1500);
  assert.equal(g.nextBeat,handoff);
  assert.equal(g.nextClick(),'accent');
  g.beat();
  assert.deepEqual([g.opened,g.left,g.nextClick()],[handoff,4,'beat']);
  g.beat(); g.beat(); g.beat();
  const pending = {onset:g.deadline-25,limit:120};
  assert.equal(g.nextClick(),'beat');
  g.beat(pending);
  g.answer(g.pitch,g.prompt,g.deadline+50,pending);
  assert.equal(g.nextClick(),'accent');
  g.beat(); miss(g);
  assert.equal(g.nextClick(),'beat');
  countIn(g);
  g.beat(); g.beat(); g.beat(); g.beat();
  assert.equal(g.countdown,4);
  g.beat(); g.beat(); g.beat();
  assert.equal(g.nextClick(),'silent'); // The winner screen follows this count.
});

test('every completed turn pauses for the next player unless handoffs are skipped', () => {
  const g = game(3,{...relayPresetRules('Classic', 3),rounds:1});
  g.turnHandoffs = true;
  g.beat(); pass(g);
  assert.equal(g.nextClick(),'silent');
  g.beat(); assert.deepEqual([g.phase,g.round,g.next],['handoff',1,1]);
  const pausedBeat = g.nextBeat;
  g.beat(); pass(g); assert.deepEqual([g.phase,g.prompt,g.nextBeat],['handoff',1,pausedBeat]);
  g.continueTurn(100000,false);
  assert.equal(g.nextClick(),'accent');
  g.beat(); assert.deepEqual([g.opened,g.round,g.active,g.left],[100000,1,1,4]);
  miss(g); countIn(g);
  assert.deepEqual([g.phase,g.round,g.next],['handoff',1,2]);
  g.continueTurn(200000,false);
  g.beat(); pass(g); g.beat();
  assert.deepEqual([g.phase,g.round,g.next,g.bpm],['handoff',1,0,60]);
  g.continueTurn(300000,false);
  g.beat(); assert.deepEqual([g.phase,g.round,g.active,g.bpm],['playing',2,0,70]);
  pass(g); g.beat();
  assert.deepEqual([g.phase,g.round,g.next],['handoff',2,2]);
  g.continueTurn(400000,true);
  g.beat(); pass(g); g.beat(); pass(g); g.beat();
  assert.deepEqual([g.phase,g.round,g.active],['playing',3,2]);
});
