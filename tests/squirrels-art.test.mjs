// Geometry in the artists' 1000 × 800 stage. Tests use the same joints as the painted limbs.
import assert from 'node:assert/strict';
import test from 'node:test';
import { anchors, durations, sample, squirrels } from '../src/official/shared/ui/squirrels/index.js';
import { FORM } from '../src/official/shared/ui/squirrels/design.js';
import { solve } from '../src/official/shared/ui/squirrels/body.js';
import { dist } from '../src/official/shared/ui/squirrels/ink.js';
import { hardHat } from '../src/official/shared/ui/hard-hat.ts';
import { classicForeman, storyForeman } from '../src/official/shared/ui/squirrel-roles.ts';
import { nose, walker } from '../src/official/ui/tuner-art.ts';
import { cueAt, cueTimes, introductions } from '../src/official/watch/booth/cues.ts';
import { drawings, sound } from './story-drawing.mjs';

const names = ['steph', 'carl'];
const jump = time => sample({ act: 'chestBump', time });
const world = (who, pose, [x, y]) => [pose.x + (who === 'carl' ? -x : x), pose.y + y];

test('four fixed limb segments and seven tail bones stay attached, including between contact poses', () => {
  for (const act of Object.keys(durations)) {
    const last = {};
    for (let time = 0; time <= durations[act]; time += 4) {
      const pose = sample({ act, time, fraction: time / 1000 });
      for (const who of names) {
        const p = pose[who], { limb, tail } = solve(who, p), form = FORM[who];
        const length = (a, b, bone) => {
          if (!(Math.abs(dist(a, b) - form[bone]) < 1e-6))
            assert.fail(`${who} ${act} ${time} ms: ${bone} changed length`);
        };
        for (const [side, l] of Object.entries(limb)) {
          length(l.shoulder, l.elbow, 'humerus');
          length(l.elbow, l.wrist, 'ulna');
          length(l.hip, l.knee, 'femur');
          length(l.knee, l.heel, 'tibia');
          const key = who + side, elbow = world(who, p, l.elbow);
          if (time && dist(elbow, last[key]) > 19) assert.fail(`${key} elbow flipped in ${act} at ${time} ms`);
          last[key] = elbow;
        }
        assert.equal(tail.length, 8);
        for (let i = 1; i < tail.length; i++) length(tail[i - 1], tail[i], 'tail');
      }
    }
  }
});

test('on the air a host can move the mouth of whoever speaks', () => {
  const open = (options, who) => sample({ act: 'broadcast', time: 1200, ...options })[who].face.open;
  for (const who of ['steph', 'carl']) for (const mood of ['', 'dry', 'cheer', 'hopeful']) {
    const other = who === 'steph' ? 'carl' : 'steph', wide = [0, .3, .6, 1].map(mouth => open({ speaker: who, mood, mouth }, who));
    assert.ok(wide[0] <= .05 && wide.every((value, i) => !i || value > wide[i - 1]), `${who} ${mood}`);
    assert.equal(open({ speaker: who, mood, mouth: 1 }, other), open({ speaker: who, mood }, other), 'Nobody else joins in');
    assert.equal(open({ speaker: who, mood, mouth: .6, transition: { from: sample({ act: 'broadcast' }), progress: .1 } }, who), wide[2], 'The words do not wait for a change of pose');
  }
  assert.ok(open({ speaker: 'carl', mood: 'startled', mouth: 0 }, 'carl') > .1, 'A fright still holds it open');
});

test('on the air each has a mood of their own, and moves from any mood to any other', () => {
  const moods = ['', 'dry', 'cheer', 'protest', 'skeptical', 'sly', 'hopeful', 'down', 'startled', 'asleep'];
  const pose = (steph, carl, more) => sample({ act: 'broadcast', time: 1200, mood: { steph, carl }, ...more });
  assert.equal(new Set(moods.map(mood => JSON.stringify(pose(mood, '').steph.face))).size, moods.length, 'No two look alike');
  for (const mood of moods) {
    assert.deepEqual(pose(mood, mood), pose('', '', { mood }), 'One mood is for both');
    assert.deepEqual(pose('dry', mood).steph, pose('dry', '').steph, 'His is not hers');
    const talks = [...Array(20)].map((_, i) => pose(mood, mood, { speaker: 'carl', time: i * 90 }));
    assert.ok(new Set(talks.map(({ carl }) => carl.face.open)).size > 5, `He can speak ${mood}`);
    assert.equal(new Set(talks.map(({ steph }) => steph.face.open)).size, 1, 'and only he does');
    for (const next of moods) {
      const last = {};
      for (let step = 0; step <= 40; step++) {
        const now = pose(next, next, { transition: { from: pose(mood, mood), progress: step / 40 } });
        for (const who of names) for (const [side, { elbow }] of Object.entries(solve(who, now[who]).limb)) {
          const key = who + side, at = world(who, now[who], elbow);
          if (last[key] && dist(at, last[key]) > 19) assert.fail(`${key} elbow flipped from ${mood || 'as usual'} to ${next || 'as usual'}`);
          last[key] = at;
        }
      }
    }
  }
});

test('the four toes push on the same patch of ground until takeoff', () => {
  const planted = {};
  for (let ms = 890; ms <= 1040; ms += 2) {
    const pose = jump(ms);
    for (const who of names) {
      for (const [side, { toe }] of Object.entries(solve(who, pose[who]).limb)) {
        const point = world(who, pose[who], toe), key = who + side;
        planted[key] ??= point;
        assert.ok(dist(point, planted[key]) < .05, `${key} slid at ${ms} ms`);
      }
    }
  }
});

test('ribs come together above the ground, faces stay apart, and Carl lands first', () => {
  for (let time = 1320; time <= 1400; time += 4) {
    const { steph, carl } = anchors({ act: 'chestBump', time });
    assert.ok(dist(steph.chest, carl.chest) < 120);
    assert.ok(dist(steph.nose, carl.nose) > 175);
    assert.ok(names.every(who => jump(time)[who].y < -90));
  }
  const rebound = anchors({ act: 'chestBump', time: 1570 });
  assert.ok(dist(rebound.steph.chest, rebound.carl.chest) > 270);
  assert.ok(jump(1710).carl.y < -5 && Math.abs(jump(1720).carl.y) < .001);
  assert.ok(jump(1750).steph.y < -5 && Math.abs(jump(1760).steph.y) < .001);
});

test('high five arrives together, holds briefly and releases', () => {
  const gap = time => {
    const { steph, carl } = anchors({ act: 'highFive', time });
    return dist(steph.far, carl.far);
  };
  // Each splayed paw is now about 26 units wide. Their rims meet,
  // with both wrists vertical and the two palms at the same height.
  for (let t = 500; t <= 620; t += 4) {
    const { steph, carl } = anchors({ act: 'highFive', time: t });
    assert.ok(gap(t) > 23 && gap(t) < 28);
    assert.ok(Math.abs(steph.far[1] - carl.far[1]) < 1);
  }
  assert.ok(gap(420) > 80 && gap(690) > 80);
});

test('quiet poses leave space between the paws and keep the acorn for the toss and reward', () => {
  for (const act of ['idle', 'mischief', 'listen', 'rest', 'sleep']) {
    for (let time = 0; time <= durations[act]; time += 100) {
      const { steph, carl } = anchors({ act, time });
      const gap = Math.min(carl.near[0], carl.far[0]) - Math.max(steph.near[0], steph.far[0]);
      assert.ok(gap > 48, `${act} at ${time} ms leaves room for both sets of fingers`);
    }
    for (const time of [0, 190, 1337, 2001, 5700, 7452, 8100]) {
      assert.ok(!squirrels({ act, time }).includes('data-part="acorn" display="inline"'), `${act} at ${time} ms`);
    }
  }
});

test('Carl folds forward over his planted feet as he slips into sleep', () => {
  const end = sample({ act: 'rest', time: durations.rest });
  assert.deepEqual(end, sample({ act: 'sleep', time: 0 }));
  const start = sample({ act: 'rest', time: 0 }).carl, feet = solve('carl', start).limb;
  for (const act of ['rest', 'sleep']) {
    for (let time = 0; time <= durations[act]; time += 40) {
      const p = sample({ act, time }).carl, { limb } = solve('carl', p);
      for (const side of ['near', 'far']) {
        for (const point of ['heel', 'toe']) {
          const before = world('carl', start, feet[side][point]);
          const now = world('carl', p, limb[side][point]);
          assert.ok(dist(before, now) < .01, `${act} ${side} ${point} moved at ${time} ms`);
        }
      }
      if (act === 'rest' && time < durations.rest) continue;
      assert.ok(p.hip[0] > limb.near.heel[0], 'pelvis comes forward of the back heel');
      assert.ok(p.head[0] > p.hip[0] && p.head[0] < limb.near.toe[0], 'head settles above the foot');
    }
  }
});

test('short necks, forward-facing soles and separate digits survive both looks', () => {
  for (const act of ['front', 'threeQuarter', 'profile', 'listen', 'sleep', 'rest']) {
    const pose = sample({ act, time: durations[act] });
    for (const who of names) {
      const p = pose[who], { C, limb } = solve(who, p);
      assert.ok(C[1] - p.head[1] < 103, `${who} ${act}: skull above shoulders`);
      for (const [side, { heel, toe }] of Object.entries(limb)) {
        assert.ok(Math.abs(heel[1] - toe[1]) < .05, `${who} ${act}: sole not level`);
        const left = act === 'front' && side === 'near';
        assert.equal(Math.sign(toe[0] - heel[0]), left ? -1 : 1);
      }
    }
  }
  for (const family of ['classic', 'storybook']) {
    const svg = squirrels({ family, act: 'threeQuarter', still: true });
    assert.equal(svg.match(/data-part="paw-/g).length, 4);
    assert.equal(svg.match(/<use href="#[^"]+palm(near|far)-line" fill="[^"]+"\/>/g).length, 4);
  }
});

test('patty-cake anticipates beat one, strikes all four knees and keeps wrists continuous', () => {
  const pose = (barEdge, fraction) => ({ act: 'beat', mode: 'sides', fraction, barEdge });
  const clap = anchors(pose('first', 0));
  assert.ok(dist(clap.steph.far, clap.carl.far) < 28);
  const last = anchors(pose('last', 1));
  const up = anchors(pose(undefined, .5));
  const pat = anchors({ ...pose(undefined, 0), accent: 1 });
  for (const who of names) {
    const p = sample(pose(undefined, 0))[who];
    for (const [side, limb] of Object.entries(solve(who, p).limb)) {
      const [x, y] = world(who, p, limb.knee);
      assert.ok(Math.abs(pat[who][side][0] - x) < 16);
      assert.ok(Math.abs(pat[who][side][1] - (735 + y - 41)) < 11);
      assert.ok(up[who][side][1] + 35 < pat[who][side][1]);
      assert.ok(dist(last[who][side], clap[who][side]) < .1);
    }
  }
  const planted = {}, previous = {};
  for (const barEdge of ['first', undefined, 'last', 'first']) {
    for (let i = 0; i <= 100; i++) {
      const frame = sample(pose(barEdge, i / 100));
      for (const who of names) {
        const p = frame[who], { limb } = solve(who, p);
        for (const [side, l] of Object.entries(limb)) {
          const key = who + side;
          const wrist = world(who, p, l.wrist);
          if (previous[key]) assert.ok(dist(wrist, previous[key]) < 10, `${key} jumped at ${barEdge} ${i}`);
          previous[key] = wrist;
          const heel = world(who, p, l.heel);
          planted[key] ??= heel;
          assert.ok(dist(heel, planted[key]) < .05, `${key} heel slid`);
        }
      }
    }
  }
});

test('the default beat sways in the same direction, with Carl following more gently', () => {
  const side = index => anchors({ act: 'beat', index, mode: 'bounce' });
  const a = side(0), b = side(1);
  const travel = who => b[who].crown[0] - a[who].crown[0];
  assert.ok(travel('steph') > travel('carl') && travel('carl') > 48);
});

test('reduced tap lifts ears without dipping either head', () => {
  const a = sample({ act: 'idle', still: true }), b = sample({ act: 'tap', still: true });
  for (const who of names) {
    assert.deepEqual(a[who].head, b[who].head);
    assert.equal(a[who].tilt, b[who].tilt);
    assert.notDeepEqual(a[who].face.ears, b[who].face.ears);
  }
});

test('only Carl’s near toes lift off the floor on either beat pattern', () => {
  for (const mode of ['bounce', 'sides']) {
    const planted = {};
    let lift = 0;
    for (let i = 0; i < 200; i++) {
      const pose = sample({ act: 'beat', mode, index: Math.floor(i / 100), fraction: i / 100, accent: 1 });
      for (const who of names) {
        for (const [side, limb] of Object.entries(solve(who, pose[who]).limb)) {
          for (const joint of ['heel', 'toe']) {
            const key = who + side + joint, point = world(who, pose[who], limb[joint]);
            planted[key] ??= point;
            if (key === 'carlneartoe') lift = Math.max(lift, planted[key][1] - point[1]);
            else assert.ok(dist(point, planted[key]) < .05, `${key} slid on ${mode}`);
          }
        }
      }
    }
    assert.ok(lift > 40);
  }
});

test('the throwing arm clears Steph’s cheek from the backswing through the follow-through', () => {
  for (let time = 0; time <= 800; time += 4) {
    const { steph } = sample({ act: 'throw', time });
    const { elbow, wrist } = solve('steph', steph).limb.near;
    assert.ok(Math.min(elbow[1], wrist[1]) - steph.head[1] >= 90, `paw behind cheek at ${time} ms`);
  }
});

test('a single acorn leaves the moving paw on the upswing in both framings', () => {
  for (const who of ['pair', 'steph']) {
    const trajectory = [];
    for (let time = 544; time < 553; time++) {
      const svg = squirrels({ act: 'throw', who, time });
      const nuts = [...svg.matchAll(/data-part="acorn" display="inline" transform="translate\(([-.\d]+) ([-.\d]+)\)/g)];
      assert.equal(nuts.length, 1);
      const [x, y] = nuts[0].slice(1).map(Number);
      const [, ox, oy] = svg.match(/data-squirrel="steph" transform="translate\(([-.\d]+) ([-.\d]+)\)/);
      // The prop moves from Steph's local coordinates to the stage at release.
      trajectory.push(nuts[0].index < svg.indexOf('data-squirrel=') ? [x, y] : [x + Number(ox), y + Number(oy)]);
    }
    for (let i = 1; i < trajectory.length; i++) {
      const a = trajectory[i - 1], b = trajectory[i];
      assert.ok(b[0] > a[0] && b[1] < a[1] && dist(a, b) < 6, `${who}: ${a} to ${b}`);
    }
  }
  assert.doesNotMatch(squirrels({ act: 'throw', who: 'carl', time: 630 }), /data-part="acorn" display="inline"/);
});

test('two hats and the grip stay on the same landmarks in all seven moods', () => {
  const { steph, carl } = anchors({ act: 'front', still: true });
  assert.ok(carl.crown[0] - steph.crown[0] > .78 * 284);
  for (const actor of [storyForeman, classicForeman]) {
    const seen = drawings(), faces = new Set();
    for (const mood of ['idle', 'focused', 'anticipate', 'encourage', 'happy', 'excited', 'celebrate']) {
      const svg = actor.foreman({ tool: '<path/>', helmet: hardHat(actor === classicForeman), mood,
        pose: actor.attitude(mood), time: 210, bounce: actor.lively(mood) });
      seen.see(svg, mood);
      for (const { crown: [x, y] } of [steph, carl])
        assert.ok(svg.includes(`translate(${x} ${y + 18}) scale(.78)`), mood);
      assert.ok(svg.includes(`id="uno-tool" transform="translate(${steph.far.join(' ')})`));
      assert.ok(svg.includes(`data-part="grip" transform="translate(${steph.far.join(' ')})`));
      assert.ok(svg.includes('data-squirrel="steph" transform="translate(320 735)'));
      faces.add(svg.split('data-part="head"')[1].split('data-squirrel')[0]);
    }
    assert.ok(faces.size >= 5);
  }
});

test('Trail draws one needle tip and both walking states without the full practice illustration', () => {
  const art = walker('Squirrels');
  assert.equal((art.match(/class="tuner-nose"/g) ?? []).length, 1);
  const [, x, rx] = art.match(/class="tuner-nose" cx="([\d.]+)" rx="([\d.]+)"/);
  assert.equal(Number(x) + Number(rx), nose('Squirrels'));
  for (const part of ['paws--a', 'paws--b', 'tail', 'tail--happy']) assert.ok(art.includes(`class="tuner-${part}"`));
  assert.doesNotMatch(art, /<svg|<clipPath/);
});

test('booth introductions can be sought and interrupted, with one silent speaker at a time', () => {
  assert.equal(Object.keys(introductions).length, 8);
  assert.ok(cueTimes.carl - cueTimes.steph >= 2000 && cueTimes.out - cueTimes.carl >= 2000);
  for (const [id, intro] of Object.entries(introductions)) {
    assert.match(intro.href, /^\/(tune|tempo|notes|board|watch)\//);
    const at = time => cueAt(id, time);
    assert.equal(at(0).line, '');
    assert.equal(at(cueTimes.steph).line, intro.steph);
    assert.equal(at(cueTimes.carl).line, intro.carl);
    assert.equal(at(cueTimes.out).line, '');
    assert.ok(!at(cueTimes.duration - 1).done && at(cueTimes.duration).done);
    assert.equal(at(cueTimes.steph).voice, 'steph');
  }
  assert.equal(cueAt('guard', 3100).mood, 'protest');
  assert.equal(cueAt('relay', 3100).mood, 'cheer');
  assert.equal(cueAt('relay', 4100).mood, 'dry');
});

test('every layer reference belongs to its own drawing, including tucked arms and headphones', () => {
  for (const family of ['classic', 'storybook']) {
    for (const act of ['idle', 'chestBump', 'broadcast']) {
      const svg = squirrels({ act, family, headphones: act === 'broadcast', construction: true, time: 1360 });
      sound(svg, family + act);
      const ids = new Set([...svg.matchAll(/ id="([^"]+)"/g)].map(m => m[1]));
      for (const [, target] of svg.matchAll(/ href="#([^"]+)"/g)) assert.ok(ids.has(target), target);
    }
  }
});
