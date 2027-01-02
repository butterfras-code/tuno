import { test } from 'node:test';
import assert from 'node:assert/strict';
import { acceptsFingering, isOpenNote, OPEN_FINGERING, primarySlide, slideCodes, tromboneFingering as chart } from '../src/apps/tunotes/domain/fingering.ts';
import { arcadeInputs, inputInstruments, instrumentAvailability, nonMicInputs } from '../src/apps/tunotes/domain/input.ts';
import { fingeringFor } from '../src/apps/tunotes/domain/fingering.ts';
import { brassPitch } from '../src/apps/tunotes/domain/brass-series.ts';
import { availableMethods, defaultMethod } from '../src/apps/tunotes/domain/tug-range.ts';
import { sequenceProblem } from '../src/apps/tunotes/domain/playability.ts';
import { chromatic } from '../src/apps/tunotes/domain/notation.ts';
import { presets } from '../src/apps/tunotes/domain/presets.ts';
import { parsePitch } from '../src/apps/tunotes/domain/notation.ts';
import { Practice } from '../src/apps/tunotes/engine/practice.ts';
import { Slide, SLIDE_GAME_SETTLE_MS } from '../src/apps/tunotes/engine/slide.ts';
import { slideStops, bellRim, fitSlide, positionAt } from '../src/apps/tunotes/engine/slide-fit.ts';
import { FINGERING_SETTLE_MS as settle } from '../src/shared/input/fingering-policy.ts';
import { seeded } from './musical-model-support.ts';

const octave = presets.find(p => p.id === 'trombone-one-octave')!;
const item = inputInstruments.find(i => i.value === 'trombone')!;
test('every trombone preset offers slide positions, wherever another brass instrument offers fingerings', () => {
  const sets = presets.filter(p => p.instrument === 'trombone');
  assert.equal(sets.length,4);
  for (const set of sets) {
    assert.equal(instrumentAvailability(item,set).disabled,false,set.id);
    assert.equal(sequenceProblem(set.pool,{chart}),'',set.id);
    assert.equal(availableMethods(set).get('trombone'),'Slide positions');
    assert.equal(defaultMethod(set),'trombone');
  }
  assert.ok(arcadeInputs.includes('trombone') && nonMicInputs.includes('trombone'));
  // The same written range as euphonium.
  const covered = (instrument: string) => Object.keys(fingeringFor(instrument)!.pitches).map(Number).filter(n => n >= 40 && n <= 70);
  assert.deepEqual(covered('trombone'),covered('euphonium'));
});
test('the chart holds every position on partials 2 to 9, except four that published charts leave out', () => {
  const played = new Map<number, Set<number>>();
  slideCodes.forEach((code,i) => { for (let partial = 2; partial <= 9; partial++) {
    const pitch = chromatic(brassPitch('trombone',code,partial).written);
    played.set(pitch,(played.get(pitch) ?? new Set()).add(i+1));
  } });
  for (const [pitch,codes] of Object.entries(chart.pitches)) {
    const positions = codes.map(code => slideCodes.indexOf(code)+1), possible = played.get(Number(pitch))!;
    assert.ok(positions.every(n => possible.has(n)),pitch);
    // Left out by the published charts: D4 in 7th and A♭4 in 1st (flat seventh partial), G♭4 in 7th and G4 in 6th (ninth).
    const left = [...possible].filter(n => !positions.includes(n));
    assert.deepEqual(left,{ 62:[7], 66:[7], 67:[6], 68:[1] }[pitch] ?? [],pitch);
  }
});
test('slide positions by octave, including alternates, without Open', () => {
  const positions = [[1],[6],[4],[3],[1,6],[4],[2,6],[1,5]];
  assert.equal(octave.pool.length,8);
  octave.pool.forEach((note,i) => {
    assert.equal(primarySlide(note),positions[i]![0]);
    assert.equal(isOpenNote(chart,note),false);
    assert.equal(acceptsFingering(chart,note,OPEN_FINGERING),false);
    slideCodes.forEach((code,j) => assert.equal(acceptsFingering(chart,note,code),positions[i]!.includes(j+1)));
  });
  assert.equal(acceptsFingering(chart,parsePitch('F2'),slideCodes[0]!),false);
  assert.equal(acceptsFingering(chart,parsePitch('F2'),slideCodes[5]!),true);
});
test('reject unmapped or single-position pools before a draw, including shared partials', () => {
  for (const pool of [['D3','G3'],['Bb2','F3','Bb3'],['C3'],['D3','B4','C3']]) {
    const preset = {...octave,pool:pool.map(n=>parsePitch(n))};
    assert.equal(instrumentAvailability(item,preset).disabled,pool.includes('B4'));
    assert.throws(()=>new Practice(preset,false,()=>0,Math.random,{inputFingering:()=>chart}),/two different|covered by/);
  }
});
test('first position can start, and primary positions always change across bags and adaptive draws', () => {
  for (const adaptive of [false,true]) {
    const s = new Practice(octave,false,()=>0,adaptive ? seeded(5) : ()=>.999,{
      inputFingering:()=>chart,liftForOpen:true,adaptive,canAnswer:p=>!!primarySlide(p),continueAfter:'instant',
    });
    if (!adaptive) assert.equal(primarySlide(s.pitch),1);
    assert.equal(s.answer(s.token,{kind:'fingering',instrument:'trombone',code:OPEN_FINGERING}),false);
    assert.equal(s.attempts,0);
    for (let i=0;i<160;i++) {
      const n = primarySlide(s.pitch)!;
      assert.ok(s.answer(s.token,{kind:'fingering',instrument:'trombone',code:slideCodes[n-1]!}));
      assert.ok(s.last?.correct); assert.ok(s.advance(s.token));
      assert.notEqual(primarySlide(s.pitch),n);
    }
  }
});
test('settle follows movement, overlapping keys, releases, lock, blur and prompt changes', t=>{
  t.mock.timers.enable({apis:['setTimeout']});
  const tick = (ms=settle)=>t.mock.timers.tick(ms);
  const results: number[] = [];
  const s = new Slide(n=>results.push(n),()=>{});
  s.update({session:1,prompt:1},false);
  s.press('1',1); tick(200); s.press('4',4); s.release('1'); tick(settle-1);
  assert.equal(results.length,0);
  s.press('4',4); tick(1); tick(); assert.deepEqual(results,[4]);
  s.update({session:1,prompt:2},false); s.press('4',4); tick();
  s.press('6',6); tick(80); s.release('6'); tick(); s.release('4'); tick();
  s.select(3); tick(300); s.select(3,true); tick(300); s.reset(); tick();
  s.select(6); s.update({session:1,prompt:3},false); tick();
  s.select(2); s.update({session:1,prompt:3},true); tick();
  s.update({session:1,prompt:3},false); tick(); assert.deepEqual(results,[4]);
  s.select(7); tick(); s.update({session:1,prompt:4},false); s.select(7,true); tick();
  s.select(1); tick(); assert.deepEqual(results,[4,7,1]);
});
test('in games a fresh correct press scores at once, and a sweep still has to settle', t=>{
  t.mock.timers.enable({apis:['setTimeout']});
  const results: number[] = [], attacks: (number|undefined)[] = [];
  const s: Slide = new Slide(n=>{ results.push(n); attacks.push(s.attackStart); },()=>{},{settleMs:SLIDE_GAME_SETTLE_MS,matches:n=>n===4});
  s.update({session:1,prompt:1},false);
  s.select(1,true,true); s.select(4,true); assert.deepEqual(results,[]);
  s.select(6,true); assert.ok(s.attackStart); t.mock.timers.tick(SLIDE_GAME_SETTLE_MS); assert.deepEqual(results,[6]);
  assert.equal(s.attackStart,undefined);
  s.update({session:1,prompt:2},false); s.press('4',4); assert.deepEqual(results,[6,4]);
  assert.ok(attacks.every(Boolean));
  s.update({session:1,prompt:2},true); s.release('4'); s.press('4',4); t.mock.timers.tick(500); assert.deepEqual(results,[6,4]);
});
test('the slide reaches farther per semitone and the bell separates third and fourth', () => {
  assert.equal(slideStops[0], 0);
  assert.equal(slideStops[6], 1);
  assert.ok(slideStops[2]! < bellRim && bellRim < slideStops[3]!);
  assert.ok(bellRim - slideStops[2]! < slideStops[3]! - bellRim);
  const gaps = slideStops.slice(1).map((x,i) => x-slideStops[i]!);
  for (let i=1; i<gaps.length; i++) assert.ok(Math.abs(gaps[i]!/gaps[i-1]! - 2**(1/12)) < 1e-10);
});
test('reverse, angled and vertical swipes fit, stay ordered and tolerate jitter',()=>{
  const b={width:390,height:844,top:110,touch:true,safe:{bottom:20,left:0,right:0},reading:{width:196,height:118}};
  for(const fit of [fitSlide(b),fitSlide(b,[[366,708],[17,796]]),fitSlide(b,[[28,180],[28,800]]),fitSlide(b,[[388,820],[387,701]])]){
    for(let n=1;n<=7;n++){
      const x=fit.startX+fit.vx*fit.length*slideStops[n-1]!, y=fit.startY+fit.vy*fit.length*slideStops[n-1]!;
      assert.ok(x>=24&&x<=366&&y>=134&&y<=804);
      assert.equal(positionAt(fit,x,y),n);
      assert.equal(positionAt(fit,x+3,y-3,n),n);
    }
    assert.equal(positionAt(fit,-100,-100),undefined);
  }
});

test('Auto Every redraws a conflicting lookahead on a switch to slide', () => {
  let enabled = false;
  const pool = ['D3','F3','Bb2'].map(note=>parsePitch(note));
  const session = new Practice({...octave,pool},false,()=>0,()=>.999,{
    inputFingering:()=> enabled ? chart : undefined,continueAfter:'auto',
    auto:{ value:{ type:'whole',dots:0 }, bpm:80,lookahead:true,sound:false },
  });
  assert.equal(primarySlide(session.pitch),1);
  assert.equal(primarySlide(session.nextPreview!),1);
  enabled=true; session.keepAnswerable();
  assert.equal(primarySlide(session.nextPreview!),4);
});
