// Storybook Percy. His body is solid: nothing on him swells as he lies down, and his elbows travel with his chest.
import assert from 'node:assert/strict';
import { test } from 'node:test';
import { asleep, FRAME, napping, perform, picture, shown, state } from '../src/official/shared/ui/percy/acting.js';
import { forelegs } from '../src/official/shared/ui/percy/figure.js';
import { sound } from './story-drawing.mjs';

const call = { duration: 460, contact: 333, lead: 0, raised: 1, quiet: false };
const act = (value, from, more = {}) => perform({ ...call, value, from, ...more });
// The area inside one of his pieces, read from the drawing itself.
const area = (pose, id) => {
  const d = picture(pose, FRAME.bed).match(new RegExp(`<clipPath id="percy-${id}"><path d="([^"]+)"`))[1];
  const points = [...d.matchAll(/(-?[\d.]+) (-?[\d.]+)(?=C|Z|$)/g)].map(([, x, y]) => [+x, +y]);
  assert.ok(points.length > 10, id);
  return Math.abs(points.reduce((sum, [x, y], i) => sum + x * points[(i + 1) % points.length][1] - y * points[(i + 1) % points.length][0], 0)) / 2;
};

test('Percy stays one size from sitting to asleep and back', () => {
  const sitting = state('rest');
  for (const [value, from] of [['sleep', sitting], ['wag', asleep]]) {
    const story = act(value, from);
    for (let t = 0; t <= story.end; t += 40) {
      const { pose } = story.at(t);
      for (const part of ['body', 'thigh']) {
        const size = area(pose, part) / area(sitting, part);
        assert.ok(size > 0.9 && size < 1.09, `${value} at ${t}: his ${part} is ${size.toFixed(2)} of its sitting size`);
      }
    }
  }
});

test('his elbows only move forward as he lies down, and finish ahead of where they stood', () => {
  const story = act('sleep', state('rest'));
  for (const side of ['near', 'far']) {
    let last = Infinity;
    for (let down = 0.2; down <= 1; down += 0.01) {
      const [x] = forelegs({ ...state('rest'), down })[side].e;
      assert.ok(x < last + 1.5, `${side} elbow goes back at ${down.toFixed(2)}`);
      last = x;
    }
  }
  assert.ok(forelegs(story.at(story.end).pose).near.e[0] < forelegs(state('rest')).near.e[0] - 100);
});

test('he takes his time lying down, and gets up sooner than that', () => {
  const nap = act('sleep', state('rest')),
    wake = act('wag', asleep);
  assert.ok(nap.end > 4000 && nap.end < 8000);
  assert.ok(wake.end < 2000);
  const last = nap.at(nap.end).pose;
  for (const joint of ['down', 'nap', 'blink']) assert.equal(last[joint], 1, joint);
  const up = wake.at(wake.end).pose;
  for (const joint of ['down', 'nap']) assert.equal(up[joint], 0, joint);
});

test('on the board he goes on breathing', () => {
  const nap = act('idle', state('rest')),
    breaths = new Set();
  for (let t = 8000; t < 12000; t += 200) breaths.add(nap.at(t).pose.breath.toFixed(1));
  assert.ok(breaths.size > 5);
});

test('his biscuit lands once, and he finishes it', () => {
  for (const [from, lead] of [[state('beg'), 0], [state('rest'), 460], [asleep, 460]]) {
    const story = act('catch', from, { lead });
    assert.equal(story.at(story.contact).flight, 1);
    assert.equal(story.at(story.contact).pose.down, 0, 'he is up before it lands');
    assert.equal(story.at(story.contact - 1).pose.flying, true);
    assert.equal(story.at(story.end).pose.treat[3], 0);
  }
});

test('every still picture of him is whole, with his collar and tag', () => {
  for (const [name, svg] of [['nap', napping()], ...['rest', 'wag', 'beg', 'catch', 'happy', 'sleep'].map((v) => [v, picture(shown(v), FRAME.practice)])]) {
    sound(svg, name);
    assert.match(svg, /percy-strap/, name);
    assert.match(svg, /#e9e4dc/, `${name}: his silver tag`);
  }
});
