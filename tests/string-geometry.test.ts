import assert from 'node:assert/strict';
import test from 'node:test';
import { defaultGrip, measureStringHand, readGrip, saveGrip, stringLayout, touchedStop } from '../src/shared/input/string-geometry.ts';
import { openBounds, readFit } from '../src/shared/input/hand-geometry.ts';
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
