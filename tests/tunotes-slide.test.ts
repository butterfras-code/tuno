import { test } from 'node:test';
import assert from 'node:assert/strict';
import { acceptsFingering, isOpenNote, OPEN_FINGERING, primarySlide, slideCodes, tromboneFingering as chart } from '../src/apps/tunotes/domain/fingering.ts';
import { arcadeInputs, instrumentAvailability, practiceInstruments } from '../src/apps/tunotes/domain/input.ts';
import { presets } from '../src/apps/tunotes/domain/presets.ts';
import { parsePitch } from '../src/apps/tunotes/domain/notation.ts';
import { Practice } from '../src/apps/tunotes/engine/practice.ts';
import { Slide } from '../src/apps/tunotes/engine/slide.ts';
import { fitSlide, positionAt } from '../src/apps/tunotes/engine/slide-fit.ts';
import { FINGERING_SETTLE_MS as settle } from '../src/shared/input/fingering-policy.ts';
import { seeded } from './musical-model-support.ts';

const octave = presets.find(p => p.id === 'trombone-one-octave')!;
const item = practiceInstruments.find(i => i.value === 'trombone')!;
test('slide positions by octave, including alternates, without Open or a new classroom/game input', () => {
  assert.equal(arcadeInputs.some(i=>String(i)==='trombone'),false);
  const positions = [[1],[6],[4],[3],[1,6],[4],[2,6],[1,5]];
  assert.equal(octave.pool.length,8);
  octave.pool.forEach((note,i) => {
    assert.equal(primarySlide(note),positions[i]![0]);
    assert.equal(isOpenNote(chart,note),false);
    assert.equal(acceptsFingering(chart,note,OPEN_FINGERING),false);
    slideCodes.forEach((code,j) => assert.equal(acceptsFingering(chart,note,code),positions[i]!.includes(j+1)));
  });
  assert.equal(acceptsFingering(chart,parsePitch('F2'),slideCodes[0]!),false);
});
test('reject unmapped or single-position pools before a draw, including shared partials', () => {
  for (const pool of [['D3','G3'],['Bb2','F3','Bb3'],['C3'],['D3','F2','C3']]) {
    const preset = {...octave,pool:pool.map(n=>parsePitch(n))};
    assert.ok(instrumentAvailability(item,preset).disabled);
    assert.throws(()=>new Practice(preset,false,()=>0,Math.random,{inputFingering:()=>chart}),/two different|B♭ scale/);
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
test('reverse, angled and vertical swipes fit, stay ordered and tolerate jitter',()=>{
  const b={width:390,height:844,top:110,touch:true,safe:{bottom:20,left:0,right:0},reading:{width:196,height:118}};
  for(const fit of [fitSlide(b),fitSlide(b,[[366,708],[17,796]]),fitSlide(b,[[28,180],[28,800]]),fitSlide(b,[[388,820],[387,701]])]){
    for(let n=1;n<=7;n++){
      const x=fit.startX+fit.vx*fit.length*(n-1)/6, y=fit.startY+fit.vy*fit.length*(n-1)/6;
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
