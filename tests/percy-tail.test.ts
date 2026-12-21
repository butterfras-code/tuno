import { test } from 'node:test';
import assert from 'node:assert/strict';
import { percySpine } from '../src/official/shared/ui/percy-tail.ts';

test('Percy keeps his tail root, link lengths and taper through transitions',()=>{
  for(const side of [0,.5,1]){
    for(let frame=0;frame<=240;frame++){
      const points=percySpine(frame/60,Math.min(1,frame/90),side);
      assert.equal(points.length,33);
      assert.deepEqual([points[0]!.x,points[0]!.y],[351,697]);
      for(const [i,p] of points.entries()){
        const t=i/32;
        assert.equal(p.r,46-17*t-15*t*t);
        const next=points[i+1];
        if(!next)continue;
        const depth=8.65*p.dx*Math.sin(p.turn);
        assert.ok(Math.abs(Math.hypot(next.x-p.x,next.y-p.y,depth)-8.65)<1e-8);
      }
    }
  }
});

test('down lands low every beat and side alternates across barlines',()=>{
  const tip=(beat:number,side:number)=>percySpine(beat,1,side).at(-1)!;
  for(const meter of [3,4]){
    for(let beat=0;beat<3*meter;beat++){
      assert.ok(tip(beat,0).y-tip(beat+.5,0).y>210);
      assert.ok(Math.abs(tip(beat,0).y-Math.max(...Array.from({length:100},(_,i)=>tip(beat+i/100,0).y)))<1);
      assert.ok(beat%2 ? tip(beat,1).x>550 : tip(beat,1).x<485);
    }
  }
});
