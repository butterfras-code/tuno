import assert from 'node:assert/strict';
import test from 'node:test';
import { adjustStringHand, defaultGrip, measureStringHand, readGrip, saveGrip, stringLayout, touchedStop } from '../src/shared/input/string-geometry.ts';
import { openBounds, readFit, type Point } from '../src/shared/input/hand-geometry.ts';
import { stringFingerings } from '../src/apps/tunotes/domain/string-fingering.ts';

const [violin, viola] = stringFingerings;
const phone = openBounds({ width: 390, height: 844, touch: true });

test('B04 split-hand pads clear one another, the tools and the reading region at both calibration limits', () => {
  for (const [width, height] of [[320,568], [360,640], [400,550], [400,650], [390,844], [768,800],
    [768,1024], [667,375], [844,390], [1366,650], [1920,1080]] as const) {
    const b = { ...openBounds({width,height,touch:true}), top:120 };
    for (const limit of [0, 1, 2]) {
      const grip = defaultGrip(b);
      if (limit) for (const part of Object.values(grip)) Object.assign(part, limit === 1 ?
        { size: 48, pitch: 52, along: 0, reach: 8 } : { size: 96, pitch: 124, along: 100, reach: 90 });
      const g = stringLayout(b, grip);
      assert.ok(g, width + ' × ' + height);
      assert.ok(g.actions.width >= 110 && g.actions.height >= 48);
      const pads = [
        ...violin.placements!.filter(p => p.length === 1).map(stop => ({ center: g.stop(stop), size: g.fingers.size })),
        ...violin.strings!.map((_, i) => ({ center: g.attack(i), size: g.strings.size })),
      ];
      for (const [i, { center: [x,y], size }] of pads.entries()) {
        assert.ok(size >= 48 && x >= size/2 && x <= width-size/2 && y >= size/2 && y <= height-size/2, JSON.stringify({width,height,size,x,y}));
        assert.ok(g.edge === 'bottom' ? y-size/2 >= height-g.depth || x-size/2 >= width-g.rightInset : x-size/2 >= width-g.depth);
        assert.ok(x-size/2 >= g.actions.left+g.actions.width || y-size/2 >= g.actions.top+g.actions.height);
        for (const other of pads.slice(i+1)) {
          assert.ok(Math.max(Math.abs(x-other.center[0]),Math.abs(y-other.center[1])) >= (size+other.size)/2+3.9);
        }
      }
      assert.ok(g.stop('1')[1] < g.stop('4')[1]);
      assert.ok(g.attack(0)[0] < g.attack(3)[0]);
    }
  }
});

test('split fit restores both stages independently by instrument, device and orientation, leaving the old hand untouched', () => {
  const grip = defaultGrip(phone);
  grip.fingers.pitch = 74;
  grip.strings.along = 12;
  saveGrip(violin, phone, grip);
  assert.deepEqual(readGrip(viola, phone), defaultGrip(phone));
  assert.equal(readFit(violin, phone), undefined);
  for (const other of [{ ...phone, width: 844, height: 390 }, { ...phone, touch: false }]) {
    assert.deepEqual(readGrip(violin, other), defaultGrip(other));
  }
  assert.deepEqual(readGrip(violin, phone), grip);
});

test('four taps keep uneven fingertip spacing and reach independent of contact order', () => {
  const fingers = measureStringHand(phone, 'fingers', [[346,610],[350,480],[343,680],[338,540]])!;
  const strings = measureStringHand(phone, 'strings', [[302,794],[80,800],[216,790],[146,786]])!;
  const grip = { fingers, strings };
  const g = stringLayout(phone, grip)!;
  assert.deepEqual([1,2,3,4].map(n => g.stop(String(n)).map(Math.round)),
    [[350,480],[338,540],[346,610],[343,680]]);
  assert.deepEqual([0,1,2,3].map(i => g.attack(i).map(Math.round)),
    [[80,800],[146,786],[216,790],[302,794]]);
  assert.deepEqual(g.stop('4+'),g.stop('4'));
  saveGrip(violin, phone, grip);
  assert.deepEqual(readGrip(violin, phone), grip);
  assert.equal(measureStringHand(phone, 'strings', [[20,810],[80,810],[200,810]]), undefined);
  assert.equal(measureStringHand(phone, 'fingers', [[350,400],[360,401],[350,460],[350,530]]), undefined);
});

test('Fold8 cover keeps both hands at the recorded contacts and reads low above and high below', () => {
  const b = openBounds({width:400,height:650,touch:true});
  const fingers = measureStringHand(b,'fingers',[[361,207],[354,280],[356,356],[364,429]])!;
  const strings = measureStringHand(b,'strings',[[64,591],[155,581],[245,586],[331,600]])!;
  const g = stringLayout(b,{fingers,strings})!;
  assert.deepEqual(g.stop('1'), [361,207]);
  assert.deepEqual(g.stop('4'), [364,429]);
  assert.deepEqual(g.attack(1), [155,581]);
  const touch = (n: string, dy: number) => touchedStop(n,dy,74,violin.placements!);
  assert.equal(touch('1',-27),'1-');
  assert.equal(touch('1',12),'1');
  assert.equal(touch('2',-25),'2-');
  assert.equal(touch('2',26),'2');
  assert.equal(touch('3',25),'3+');
  assert.equal(touch('4',-24),'4-');
  assert.equal(touch('4',26),'4+');
});

const desk = { ...openBounds({width:768,height:1024,touch:true}), top:124 };
const left: Point[] = [[290,787],[215,759],[143,776],[78,808]];
const right: Point[] = [[458,709],[535,694],[600,706],[673,744]];
const deskGrip = () => ({
  fingers:measureStringHand(desk,'fingers', [left[3]!,left[1]!,left[0]!,left[2]!])!,
  strings:measureStringHand(desk,'strings', [...right].reverse())!,
});

test('typing posture keeps two independent arcs, regardless of tap order or which hand is reversed', () => {
  const grip = deskGrip();
  assert.deepEqual(grip.fingers.points,left);
  assert.deepEqual(grip.strings.points,right);
  const layout = stringLayout(desk,grip)!;
  assert.deepEqual([1,2,3,4].map(n => layout.stop(String(n))),left);
  assert.deepEqual([0,1,2,3].map(layout.attack),right);
  assert.ok(layout.reading!.top >= desk.top);
  assert.ok(layout.reading!.height > 430);
  assert.ok(layout.actions.top+48 < 694);
  grip.fingers = adjustStringHand(desk,'fingers',grip.fingers,{flip:true});
  const reversed = stringLayout(desk,grip)!;
  assert.deepEqual([1,2,3,4].map(n => reversed.stop(String(n))),[...left].reverse());
  assert.deepEqual([0,1,2,3].map(reversed.attack),right);
  saveGrip(viola,desk,grip);
  assert.deepEqual(readGrip(viola,desk),grip);
  assert.deepEqual(readGrip(viola,{...desk,touch:false}),defaultGrip(desk));
  const turned = {...desk,width:desk.height,height:desk.width};
  assert.deepEqual(readGrip(viola,turned),defaultGrip(turned));
  assert.deepEqual(readGrip(viola,desk).fingers.points,left);
});

test('manual adjustments translate or scale a print about its center, preserving the asymmetric shape', () => {
  const { fingers } = deskGrip();
  const moved = adjustStringHand(desk,'fingers',fingers,{along:50,reach:50,size:48,pitch:fingers.pitch*1.2});
  const points = moved.points!;
  for (const axis of [0,1] as const) {
    assert.equal(points.reduce((s,p) => s+p[axis],0)/4,axis ? 512 : 384);
    assert.ok(Math.abs((points[0]![axis]-points[2]![axis]) - (left[0]![axis]-left[2]![axis])*1.2) < 1e-6);
  }
  assert.equal(moved.size,48);
  assert.deepEqual(fingers.points,left);
  const wider = stringLayout({...desk,width:860},{...deskGrip(),fingers:moved})!;
  assert.equal(wider.stop('1')[0],points[0]![0]+46);
  assert.equal(wider.stop('1')[1],points[0]![1]);
});

test('a single vertical hand can be on the left, or either hand can cross the old strip', () => {
  const b = {...openBounds({width:844,height:390,touch:true}),top:90};
  const grip = defaultGrip(b);
  const arc: Point[] = [[63,130],[77,188],[59,264],[41,331]];
  grip.fingers = measureStringHand(b,'fingers',arc)!;
  const one = stringLayout(b,grip)!;
  assert.deepEqual([1,2,3,4].map(n => one.stop(String(n))),arc);
  const other: Point[] = [[741,130],[755,203],[738,276],[729,332]];
  grip.strings = measureStringHand(b,'strings',other)!;
  const two = stringLayout(b,grip)!;
  assert.deepEqual([1,2,3,4].map(n => two.stop(String(n))),arc);
  assert.deepEqual([0,1,2,3].map(two.attack),other);
  assert.ok(two.reading!.left > 77 && two.reading!.left+two.reading!.width < 729);
});

test('colliding hands, narrow windows and safe insets keep all targets separate from controls and reading', () => {
  for (const [width,height] of [[320,568],[400,650],[768,800],[844,390],[1366,650],[1920,1080]] as const) {
    const b = {...openBounds({width,height,touch:true}),top:110,safe:{left:6,right:8,bottom:12},sideNavigation:{top:0,width:370}};
    const raw: Point[] = [[6,100],[44,135],[65,164],[85,210]];
    const grip = {fingers:measureStringHand(b,'fingers',raw)!,strings:measureStringHand(b,'strings',raw)!};
    const g = stringLayout(b,grip)!;
    assert.ok(g.adjustment);
    assert.ok(g.reading && g.reading.width>=196 && g.reading.height>=180);
    const pads = [...[1,2,3,4].map(n => ({p:g.stop(String(n)),r:g.fingers.size/2})),
      ...[0,1,2,3].map(i => ({p:g.attack(i),r:g.strings.size/2}))];
    for (const [i,{p:[x,y],r}] of pads.entries()) {
      assert.ok(r>=24 && x-r>=6 && x+r<=width-8 && y-r>=110 && y+r<=height-12);
      for (const {p:[u,v],r:q} of pads.slice(i+1)) assert.ok(Math.max(Math.abs(x-u),Math.abs(y-v))>=r+q);
      for (const area of [g.actions,g.reading]) {
        assert.ok(x+r<=area.left || x-r>=area.left+area.width || y+r<=area.top || y-r>=area.top+area.height);
      }
    }
  }
});

test('stored measured extremes and previous edge fits coexist, damaged point data falls back per hand', () => {
  const [, , cello, bass] = stringFingerings;
  const fit = adjustStringHand(desk,'fingers',deskGrip().fingers,{size:96,pitch:124,along:100,reach:0,flip:true});
  const legacy = { ...defaultGrip(desk).strings, shape:[[-1.5,0],[-.5,.22],[.5,.1],[1.5,0]] };
  Object.assign(globalThis,{localStorage:{getItem:(key: string) => {
    if (key.includes('-strings:')) return JSON.stringify(legacy);
    return JSON.stringify(key.includes('cello-') ? fit : {...fit,points:[[0,1]]});
  }}});
  try {
    assert.deepEqual(readGrip(cello,desk),{fingers:fit,strings:legacy});
    assert.deepEqual(readGrip(bass,desk),{fingers:defaultGrip(desk).fingers,strings:legacy});
  } finally { Reflect.deleteProperty(globalThis,'localStorage'); }
});
