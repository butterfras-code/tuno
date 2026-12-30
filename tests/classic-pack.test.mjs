// The Classic look of every buddy goes through the same shared performer. Each one is a single drawing through every act.
import assert from 'node:assert/strict';
import { test } from 'node:test';
import { buddies } from '../src/shared/theme/buddy.ts';
import { pack } from '../src/official/shared/ui/classic-pack/index.ts';
import { anchors } from '../src/official/shared/ui/squirrels/index.js';
import { drawings, run } from './story-drawing.mjs';

test('every buddy has a Classic figure', () => assert.deepEqual(Object.keys(pack).sort(), [...buddies].sort()));

const acts = ['sleep', 'rest', 'wag', 'beg', 'catch', 'happy', 'idle'];
const call = { duration: 600, contact: 333, raised: 1, quiet: false, long: false };
for (const [id, { companion: buddy, beat, guard }] of Object.entries(pack)) {
  test(`${id} keeps one Classic drawing through every act and interruption`, () => {
    const seen = drawings();
    const starts = { sleep: buddy.asleep, rest: buddy.state('rest'), beg: buddy.state('beg'), happy: buddy.state('happy') };
    starts.catch = buddy.perform({ ...call, lead: 0, value: 'catch', from: starts.rest }).at(500).pose;
    starts['half down'] = buddy.perform({ ...call, lead: 0, value: 'sleep', from: starts.rest }).at(900).pose;
    for (const [was, from] of Object.entries(starts))
      for (const value of acts) {
        const act = buddy.perform({ ...call, value, from, lead: value === 'catch' && was !== 'beg' ? 460 : 0 });
        run(seen, `${was} to ${value}`, Number.isFinite(act.end) ? act.end : 6000, (t) => buddy.picture(act.at(t).pose, buddy.FRAME.practice), 32);
      }
    for (const value of acts) seen.see(buddy.picture(buddy.shown(value), buddy.FRAME.practice), `still ${value}`);
    for (const mode of ['edges', 'sides', 'bounce'])
      for (let t = 0; t < 2; t += 0.05) seen.see(beat({ playing: true, mode, index: Math.floor(t), fraction: t % 1, tap: t / 2, look: t / 2 }), `beat ${mode}`);
    if (id === 'Squirrels') {
      assert.equal(guard, undefined, 'the pair never joins Yard Guard');
      assert.deepEqual(seen.names(), ['squirrels/classic', 'squirrels/classic-beat']);
      return;
    }
    for (let t = 0; t <= 1; t += 0.05) seen.see(guard({ bark: t * 420, bonk: t * 900, tired: t, dizzy: 1 - t, joy: t / 2, clock: t * 4000 }), 'guard');
    const name = id.toLowerCase();
    assert.deepEqual(seen.names(), ['classic', 'classic-beat', 'classic-guard'].map((scene) => `${name}/${scene}`));
  });
  if (id === 'Squirrels') test('both Classic tails keep time while the heads stay still', () => {
    const frame = (mode, index, fraction) => {
      const svg = beat({ playing: true, still: true, mode, index, fraction });
      return {
        tails: [...svg.matchAll(/data-part="tail"><path[^>]* d="([^"]+)"/g)].map(m => m[1]),
        heads: [...svg.matchAll(/data-part="head" transform="([^"]+)"/g)].map(m => m[1]),
      };
    };
    for (const mode of ['sides', 'bounce']) {
      const floor = frame(mode, 0, 0), lift = frame(mode, 0, .5);
      assert.equal(floor.tails.length, 2);
      assert.equal(lift.tails.length, 2);
      assert.equal(floor.heads.length, 2);
      assert.deepEqual(lift.heads, floor.heads);
      for (const i of [0, 1]) assert.notEqual(floor.tails[i], lift.tails[i]);
      assert.deepEqual(frame(mode, 2, 0), floor);
    }
  });
  else test(`${id} keeps the tail cue with reduced motion`, () => {
    const tail = (mode, index, fraction) => beat({ playing: true, still: true, mode, index, fraction }).split(`id="${id.toLowerCase()}-tail"`)[1].split(/id="[a-z]+-far-hind-leg"/)[0];
    const floor = tail('bounce', 0, 0);
    assert.equal(tail('sides', 0, 0), floor, 'both ways of beating share the floor on the right');
    assert.notEqual(tail('bounce', 0, 0.5), floor, 'lifts');
    assert.equal(tail('bounce', 1, 0), floor, 'lands on the next beat');
    assert.notEqual(tail('sides', 1, 0), floor, 'reaches the other side');
    assert.notEqual(tail('bounce', 0, 0.5), tail('sides', 0, 0.5), 'a lift is not a pass behind the back');
  });
  test(`${id} never jumps when one Classic act interrupts another`, () => {
    const moments = [['rest', 0], ['beg', 700], ['sleep', 900], ['sleep', 1700], ['catch', 520], ['happy', 200]];
    for (const [first, at] of moments) {
      const from = buddy.perform({ ...call, lead: 0, value: first, from: buddy.state('rest') }).at(at).pose;
      for (const value of acts) {
        const pose = buddy.perform({ ...call, lead: 0, value, from }).at(0).pose;
        if (id === 'Squirrels') assert.deepEqual(anchors(pose), anchors(from));
        else for (const key in from.at) assert.ok(Math.abs(pose.at[key] - from.at[key]) < 1e-9, `${first} ${at} to ${value}: ${key}`);
        assert.ok(Math.abs(pose.down - from.down) < 0.51 || value !== 'sleep', `${first} to ${value}: down`);
      }
    }
  });
  test(`${id} ends every Classic act where the next one starts`, () => {
    for (const value of ['rest', 'happy', 'sleep']) {
      const act = buddy.perform({ ...call, quiet: true, lead: 0, value, from: buddy.state('rest') });
      const { pose } = act.at(act.end), rest = buddy.state(value);
      if (id === 'Squirrels') assert.deepEqual(anchors(pose), anchors(rest));
      else for (const key in rest.at) assert.ok(Math.abs(pose.at[key] - rest.at[key]) < 0.02, `${value}: ${key} ${pose.at[key]} ${rest.at[key]}`);
    }
  });
}
