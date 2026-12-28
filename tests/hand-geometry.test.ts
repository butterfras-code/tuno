import assert from 'node:assert/strict';
import test from 'node:test';
import { handActions } from '../src/shared/input/hand-actions.ts';
import { acceptHand, automatic, fitTo, handStepDone, markHandStep, place, readFit, rememberHand, saveFit, type Bounds, type Point } from '../src/shared/input/hand-geometry.ts';
import { trumpetFingering as trumpet, hornFingering as horn, euphoniumFourValveFingering as four, fingeringFor } from '../src/apps/tunotes/domain/fingering.ts';

const tablet: Bounds = { width:1400, height:780, top:136, reading:{width:196,height:118}, touch:true, safe:{left:0,right:0,bottom:0} };
const phone = {...tablet,width:667,height:375,top:114};
const violin = fingeringFor('violin')!;
const near = (a: readonly Point[], b: readonly Point[], within = 1) => assert.ok(a.length === b.length && a.every(([x,y],i) => Math.hypot(x-b[i]![0],y-b[i]![1]) < within),JSON.stringify([a,b]));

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
      const rested = fitTo(chart,tablet,edge,points)!;
      assert.equal(rested.flip,flip);
      near(place(chart,tablet,rested)!.points,points,1e-6);
      for (const [i,p] of points.entries()) for (const q of points.slice(i+1)) {
        assert.ok(Math.max(Math.abs(p[0]-q[0]),Math.abs(p[1]-q[1]))>=size+4);
      }
    }
  }
});

test('fit preserves curvature, rejects collisions and keeps preferred geometry across constraints', () => {
  const fit = automatic(trumpet,tablet);
  const curve: Point[] = [[597,696],[697,680],[793,703]];
  const next = fitTo(trumpet,tablet,'bottom',curve)!;
  near(place(trumpet,tablet,next)!.points,curve,1e-6);
  assert.equal(fitTo(trumpet,tablet,'bottom',curve.slice(1)),undefined);
  assert.equal(fitTo(trumpet,tablet,'bottom',[curve[0]!,curve[0]!,curve[2]!]),undefined);
  assert.equal(place(trumpet,tablet,{...fit,pitch:47}),undefined);
  saveFit(trumpet,tablet,next);
  assert.equal(readFit(trumpet,{...tablet,touch:false}),undefined);
  assert.equal(readFit(trumpet,{...tablet,width:780,height:1400}),undefined);
  assert.equal(readFit(horn,tablet),undefined);
  const narrow = {...tablet,width:290,height:600};
  place(trumpet,narrow,next);
  near(place(trumpet,tablet,readFit(trumpet,tablet)!)!.points,curve,1e-6);
  saveFit(trumpet,tablet);
  assert.equal(readFit(trumpet,tablet),undefined);
});

test('a handprint spends padding and pad size before moving the hand', () => {
  const landscape = {...phone,sideNavigation:{top:0,width:370}};
  for (const spacing of [40,48,50,52,60,76]) {
    const points: Point[] = [[608,114+2*spacing],[608,114+spacing],[608,114]];
    const result = place(trumpet,landscape,fitTo(trumpet,landscape,'right',points)!)!;
    // Fingers closer than two targets spread around the middle one. Others keep their exact spots.
    near(result.points,points,spacing < 52 ? 52-spacing+1e-6 : 1e-6);
    assert.ok(result.size >= 48 && result.size <= Math.max(48,spacing));
    for (const [a,b] of [[0,1],[1,2]] as const) assert.ok(Math.abs(result.points[a]![1]-result.points[b]![1]) >= 48);
  }
  const close: Point[] = [[622,230],[622,156],[622,82]];
  const adjusted = place(trumpet,landscape,fitTo(trumpet,landscape,'right',close)!)!;
  near(adjusted.points,close,1e-6);
  assert.equal(adjusted.size,62);
});

test('a hand from the warm-up lands in the same place in Practice, in the same finger order', () => {
  const portrait = {...tablet,width:390,height:844,top:110};
  for (const [chart,edge,points] of [
    [trumpet,'bottom',[[110,640],[195,610],[280,635]]], [trumpet,'bottom',[[280,635],[195,610],[110,640]]],
    [trumpet,'right',[[300,560],[286,480],[300,400]]], [horn,'bottom',[[290,600],[205,570],[125,600],[330,700]]],
    [four,'bottom',[[70,640],[150,610],[230,612],[310,650]]], [violin,'bottom',[[310,640],[230,610],[150,612],[70,650]]], [violin,'left',[[90,400],[100,480],[98,560],[80,640]]],
  ] as [typeof trumpet, 'bottom' | 'left' | 'right', Point[]][]) {
    const fit = fitTo(chart,portrait,edge,points)!;
    near(place(chart,portrait,fit)!.points,points);
    assert.equal(fit.edge,edge);
  }
  // A sideways phone holds the same spot from its nearer side, so Practice keeps its music.
  const sideways = {...phone,width:844,height:390,sideNavigation:{top:0,width:370}};
  for (const [chart,edge,points] of [[trumpet,'right',[[600,300],[680,280],[760,300]]], [horn,'left',[[250,230],[170,210],[90,235],[290,320]]]] as [typeof trumpet, string, Point[]][]) {
    const fit = fitTo(chart,sideways,'bottom',points)!;
    assert.equal(fit.edge,edge); near(place(chart,sideways,fit)!.points,points);
  }
  // Round valves may sit closer on a diagonal than square pads can.
  const tight = place(trumpet,portrait,fitTo(trumpet,portrait,'bottom',[[150,640],[188,602],[226,564]])!)!;
  assert.ok(Math.abs(tight.points[0]![0]-tight.points[1]![0]) >= 48);
});

test('a hand from the top of the screen plays the same shape below the music', () => {
  const b = {...tablet,width:390,height:844,top:110}, fit = fitTo(horn,b,'top',[[125,160],[205,190],[290,160],[80,90]])!;
  assert.equal(fit.edge,'bottom');
  const {points,size} = place(horn,b,fit)!;
  assert.ok(points.every(([x,y]) => x-size/2 >= 0 && x+size/2 <= 390 && y+size/2 <= 844 && y-size/2 >= 110+118));
  assert.ok(points[3]![1] < points[0]![1],'the thumb stays above, where it was');
});

test('the newest hand wins, and a chosen target size outlives it', () => {
  const b = {...tablet,width:391,height:845,top:110}, first: Point[] = [[110,640],[195,610],[280,635]], second: Point[] = [[100,700],[180,690],[260,700]];
  const spot = () => place(trumpet,b,readFit(trumpet,b)!)!.points;
  saveFit(trumpet,b,{...automatic(trumpet,b),pitch:80,size:56});
  rememberHand(trumpet,b,{edge:'bottom',points:first}); assert.ok(readFit(trumpet,b)!.shape,'saved before Practice opens');
  acceptHand(trumpet,b); near(spot(),first); assert.equal(readFit(trumpet,b)!.size,56);
  rememberHand(trumpet,b,{edge:'bottom',points:second}); acceptHand(trumpet,b); near(spot(),second);
  // Something set by hand since then is newer still.
  rememberHand(trumpet,b,{edge:'bottom',points:first}); const own = {...automatic(trumpet,b),pitch:80}; saveFit(trumpet,b,own);
  acceptHand(trumpet,b); assert.deepEqual(readFit(trumpet,b),own);
  saveFit(trumpet,b); assert.equal(readFit(trumpet,b),undefined);
});

test('a rested hand comes back to the very same pixels, on any side of a phone', () => {
  for (const chart of [trumpet,horn,four,violin]) for (const flip of [false,true]) for (const [width,height,top] of [[390,844,120],[412,760,120],[360,640,120],[844,390,114],[800,360,114],[1024,768,140]] as const) for (const edge of ['bottom','left','right'] as const) {
    const b: Bounds = {...tablet,width,height,top}, name = JSON.stringify([chart.instrument,flip,width,edge]);
    const first = place(chart,b,{...automatic(chart,b),edge,flip}); if (!first) continue;
    const saved = JSON.parse(JSON.stringify(fitTo(chart,b,edge,first.points))), shown = place(chart,b,saved)!;
    assert.ok(saved.at,name);
    // Along the bottom of a sideways phone the hand slides to leave room for the music. The hand screen shows that place.
    if (edge !== 'bottom' || height > width || height > 600) near(shown.points,first.points,1);
    near(place(chart,b,JSON.parse(JSON.stringify(fitTo(chart,b,edge,shown.points))))!.points,shown.points,1);
  }
});

test('the hand step is asked once for each instrument and way up', () => {
  const values = new Map<string,string>();
  Object.assign(globalThis,{localStorage:{getItem:(k:string) => values.get(k) ?? null,setItem:(k:string,v:string) => values.set(k,v),removeItem:(k:string) => values.delete(k)}});
  const upright = {width:391,height:844,touch:true}, sideways = {width:844,height:391,touch:true};
  assert.equal(handStepDone(trumpet,upright),false);
  markHandStep(trumpet,['portrait']); assert.equal(handStepDone(trumpet,upright),true); assert.equal(handStepDone(trumpet,sideways),false,'a turned phone is another place to rest');
  markHandStep(trumpet); assert.equal(handStepDone(trumpet,sideways),true); assert.equal(handStepDone(four,upright),false,'another instrument is another hand');
  values.set('tunotes:fingering-tip-dismissed','true'); assert.equal(handStepDone(four,upright),true,'nobody who dismissed the old tip is asked');
});

test('fits saved by the earlier editor still load', () => {
  const values = new Map([['tunotes:hand-fit:v1:violin:4:portrait:touch:regular',JSON.stringify({edge:'right',size:70,pitch:90,reach:60,along:40,flip:true,shape:[[-1.5,0],[-.5,.2],[.5,.2],[1.5,0]],fullEdge:false})]]);
  Object.assign(globalThis,{localStorage:{getItem:(k:string) => values.get(k) ?? null,setItem:(k:string,v:string) => values.set(k,v),removeItem:(k:string) => values.delete(k)}});
  try { assert.equal(readFit(violin,{width:768,height:1024,touch:true})!.edge,'right'); } finally { Reflect.deleteProperty(globalThis,'localStorage'); }
});

test('Open follows the index and Fit stays clear of every pad including the horn trigger', () => {
  for (const b of [tablet,phone,{...tablet,width:390,height:844},{...tablet,width:768,height:1024}]) {
    for (const chart of [trumpet,horn,four,violin]) {
      const fit = automatic(chart,b), g = place(chart,b,fit)!;
      const actions = handActions(chart,b,fit.edge,g)!;
      for (const [x,y] of [actions.open,actions.fit]) {
        assert.ok(x >= 24 && x <= b.width-24 && y >= b.top+24 && y <= b.height-24);
        for (const [px,py] of g.points) assert.ok(Math.max(Math.abs(px-x),Math.abs(py-y)) >= g.size/2+32);
      }
      assert.ok(Math.hypot(actions.open[0]-actions.fit[0],actions.open[1]-actions.fit[1]) >= 60);
      if (chart === trumpet && fit.edge === 'bottom') {
        const [x,y] = g.points[0]!;
        assert.ok(actions.open[0]<x && actions.open[1]>y && Math.hypot(actions.open[0]-x,actions.open[1]-y)<110);
      }
    }
  }
});
