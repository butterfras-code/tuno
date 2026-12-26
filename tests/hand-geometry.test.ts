import assert from 'node:assert/strict';
import test from 'node:test';
import { acceptHand, automatic, capture, fitTo, offerHand, place, readFit, saveFit, type Bounds, type Point } from '../src/shared/input/hand-geometry.ts';
import { trumpetFingering as trumpet, hornFingering as horn, euphoniumFourValveFingering as four, fingeringFor } from '../src/apps/tunotes/domain/fingering.ts';

const tablet: Bounds = { width:1400, height:780, top:136, reading:{width:196,height:118}, touch:true, safe:{left:0,right:0,bottom:0} };
const phone = {...tablet,width:667,height:375,top:114};
const violin = fingeringFor('violin')!;

test('the playing edge follows touch context, chart hand and actual usable space', () => {
  assert.equal(automatic(trumpet,phone).edge,'right');
  assert.equal(automatic(horn,phone).edge,'left');
  assert.equal(automatic(trumpet,{...phone,touch:false}).edge,'bottom');
  assert.equal(automatic(horn,{...tablet,width:390,height:844}).edge,'bottom');
  const standard = automatic(trumpet,tablet);
  const hand = place(trumpet,tablet,standard)!;
  assert.deepEqual(hand.points,[[604,712],[700,712],[796,712]]);
  assert.equal(hand.size,82);
  assert.deepEqual(place(trumpet,tablet,{...standard,size:72})!.points,hand.points);
  assert.equal(place(trumpet,tablet,{...standard,pitch:120})!.size,82);
  const inset = place(trumpet,{...tablet,safe:{...tablet.safe,bottom:38}},standard)!;
  assert.ok(inset.points.every(([,y])=>780-y-inset.size/2>=48));
});

test('reversal retains horn handedness and contact order for all grips', () => {
  for (const chart of [trumpet,horn,four,violin]) for (const edge of ['left','bottom','right'] as const) {
    for (const flip of [true,false]) {
      const fit = {...automatic(chart,tablet),edge,flip};
      const {points,size} = place(chart,tablet,fit)!;
      assert.equal(points.length,chart.fingers.length);
      if (chart.thumb) {
        const [a,b,,t] = points as [Point,Point,Point,Point];
        assert.ok((b[0]-a[0])*(t[1]-a[1])-(b[1]-a[1])*(t[0]-a[0])<0);
      }
      const captured = capture(chart,tablet,fit,[...points].reverse())!;
      assert.deepEqual(place(chart,tablet,captured)!.points,points);
      for (const [i,p] of points.entries()) for (const q of points.slice(i+1)) {
        assert.ok(Math.max(Math.abs(p[0]-q[0]),Math.abs(p[1]-q[1]))>=size+4);
      }
    }
  }
});

test('fit preserves curvature, rejects collisions and keeps preferred geometry across constraints', () => {
  const fit = automatic(trumpet,tablet);
  const curve: Point[] = [[597,696],[697,680],[793,703]];
  const next = capture(trumpet,tablet,fit,curve)!;
  assert.deepEqual(place(trumpet,tablet,next)!.points,curve);
  assert.equal(capture(trumpet,tablet,fit,curve.slice(1)),undefined);
  assert.equal(place(trumpet,tablet,{...fit,pitch:47}),undefined);
  assert.equal(capture(horn,tablet,fit,[[500,700],[600,700],[700,700],[800,700]]),undefined);
  saveFit(trumpet,tablet,next);
  assert.equal(readFit(trumpet,{...tablet,touch:false}),undefined);
  assert.equal(readFit(trumpet,{...tablet,width:780,height:1400}),undefined);
  assert.equal(readFit(horn,tablet),undefined);
  const narrow = {...tablet,width:290,height:600};
  place(trumpet,narrow,next);
  assert.deepEqual(place(trumpet,tablet,readFit(trumpet,tablet)!)!.points,curve);
  saveFit(trumpet,tablet);
  assert.equal(readFit(trumpet,tablet),undefined);
});

test('a handprint spends padding and pad size before moving the hand', () => {
  const landscape = {...phone,sideNavigation:{top:0,width:370}};
  const fit = automatic(trumpet,landscape);
  for (const spacing of [48,49,50,51,52,76]) {
    const points: Point[] = [[608,114+2*spacing],[608,114+spacing],[608,114]];
    const print = capture(trumpet,landscape,fit,points)!;
    const result = place(trumpet,landscape,print)!;
    assert.ok(result.points.every(([x,y],i) => Math.hypot(x-points[i]![0],y-points[i]![1]) < 1e-8));
    assert.ok(result.size >= 48 && result.size <= spacing);
  }
  const near: Point[] = [[622,230],[622,156],[622,82]];
  const adjusted = place(trumpet,landscape,capture(trumpet,landscape,fit,near)!)!;
  assert.deepEqual(adjusted.points,near);
  assert.equal(adjusted.size,62);
  const overlap: Point[] = [[608,230],[608,183],[608,114]];
  assert.equal(place(trumpet,landscape,capture(trumpet,landscape,fit,overlap)!),undefined);
});

test('a hand from the warm-up lands in the same place in Practice, in the same finger order', () => {
  const portrait = {...tablet,width:390,height:844,top:110};
  const near = (a: readonly Point[], b: readonly Point[]) => a.every(([x,y],i) => Math.hypot(x-b[i]![0],y-b[i]![1]) < 1);
  for (const [chart,edge,points] of [
    [trumpet,'bottom',[[110,640],[195,610],[280,635]]], [trumpet,'bottom',[[280,635],[195,610],[110,640]]],
    [trumpet,'right',[[300,560],[286,480],[300,400]]], [horn,'bottom',[[290,600],[205,570],[125,600],[330,700]]],
  ] as [typeof trumpet, 'bottom' | 'right', Point[]][]) {
    const fit = fitTo(chart,portrait,edge,points)!;
    assert.ok(near(place(chart,portrait,fit)!.points,points),JSON.stringify([points,place(chart,portrait,fit)]));
    assert.equal(fit.edge,edge);
  }
  // A sideways phone holds the same spot from its nearer side, so Practice keeps its music.
  const sideways = {...phone,width:844,height:390,sideNavigation:{top:0,width:370}};
  for (const [chart,edge,points] of [[trumpet,'right',[[600,300],[680,280],[760,300]]], [horn,'left',[[250,230],[170,210],[90,235],[290,320]]]] as [typeof trumpet, string, Point[]][]) {
    const fit = fitTo(chart,sideways,'bottom',points)!;
    assert.equal(fit.edge,edge); assert.ok(near(place(chart,sideways,fit)!.points,points),JSON.stringify(place(chart,sideways,fit)));
  }
  // Round valves may sit closer on a diagonal than square pads can.
  const tight = place(trumpet,portrait,fitTo(trumpet,portrait,'bottom',[[150,640],[188,602],[226,564]])!)!;
  assert.ok(Math.abs(tight.points[0]![0]-tight.points[1]![0]) >= 48);
});

test('Practice takes a warm-up spot once, and never over a fit the student made', () => {
  const b = {...tablet,width:391,height:845,top:110}, first: Point[] = [[110,640],[195,610],[280,635]], second: Point[] = [[100,700],[180,690],[260,700]];
  offerHand(trumpet,b,{edge:'bottom',points:first}); assert.equal(readFit(trumpet,b),undefined,'offering saves nothing');
  acceptHand(trumpet,b); assert.equal(readFit(trumpet,b)!.from,'warm-up');
  offerHand(trumpet,b,{edge:'bottom',points:second}); acceptHand(trumpet,b);
  assert.ok(Math.abs(place(trumpet,b,readFit(trumpet,b)!)!.points[0]![1]-700) < 1,'a newer warm-up replaces it');
  const own = {...automatic(trumpet,b),pitch:80}; saveFit(trumpet,b,own);
  offerHand(trumpet,b,{edge:'bottom',points:first}); acceptHand(trumpet,b); assert.deepEqual(readFit(trumpet,b),own);
  saveFit(trumpet,b);
});
