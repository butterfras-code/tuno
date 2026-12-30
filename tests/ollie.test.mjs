import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import test from 'node:test';
import { resolveBuddy } from '../src/shared/theme/buddy.ts';

test('Ollie has complete local Classic and Storybook rigs', () => {
  assert.equal(resolveBuddy('Ollie'), 'Ollie');
  for (const [folder, poses] of Object.entries({
    character: ['rest', 'play', 'box', 'expectant', 'welcome'],
    'yard-pack': ['rest', 'play', 'box', 'beg'],
  })) {
    for (const pose of poses) {
      const svg = readFileSync(
        'src/official/assets/' + folder + '/ollie-' + pose + '.svg',
        'utf8',
      );
      const ids = [...svg.matchAll(/\bid="([^"]+)"/g)].map((m) => m[1]);
      const unique = new Set(ids);
      assert.equal(unique.size, ids.length, pose);
      for (const [, ref] of svg.matchAll(/url\(#([^)]+)\)/g))
        assert.ok(unique.has(ref), ref);
      assert.doesNotMatch(svg, /<(?:image|script|foreignObject)\b/);
      assert.doesNotMatch(svg, /\b(?:rx|ry|r)="#|\bfill="undefined"/, pose);
      const prefix = folder === 'character' ? 'ollie-' + pose + '-' : '';
      const parts = ['head', 'tail', 'muzzle', 'nose'];
      for (const part of parts)
        assert.ok(unique.has(prefix + part), prefix + part);
    }
  }
});

import {
  earShell,
  classicCurl,
  tail,
  foreleg,
} from '../src/official/shared/ui/ollie/anatomy.js';
import { calibrate, preset } from '../src/official/shared/ui/ollie/model.js';
import { schedule } from '../src/official/shared/ui/ollie/score.js';

test('G1 ear overlap, curled tip and repeatable idle', () => {
  assert.match(earShell, /226 130L202 139Z/);
  assert.match(classicCurl['Tail-Tip'], /M379 350/);
  assert.deepEqual(
    schedule('Generated Idle', 12),
    schedule('Generated Idle', 12),
  );
  assert.notDeepEqual(
    schedule('Generated Idle', 12).events,
    schedule('Generated Idle', 13).events,
  );
});
for (const style of ['Classic', 'Storybook'])
  test(style + ' seated rig keeps planted contacts', () => {
    const svg = readFileSync(
      'src/official/shared/ui/ollie/' + style + '.svg',
      'utf8',
    );
    assert.doesNotMatch(svg, /raised-paw|offered-paw/);
    const ids = [...svg.matchAll(/ id="([^"]+)"/g)].map((m) => m[1]);
    assert.equal(new Set(ids).size, ids.length);
    for (const [, ref] of svg.matchAll(/url\(#([^)]+)\)/g))
      assert.ok(ids.includes(ref));
    const p = calibrate(style);
    for (let j = 0; j <= 100; j++) {
      const c = {
        ...preset(style, j % 6),
        lean: j / 100,
        weight: 1 - j / 50,
        tip: j * 0.3 - 10,
        shoulder: 0.6,
      };
      assert.deepEqual(tail(style === 'Storybook', p, c)(...p.Tail), p.Tail);
      for (const near of [false, true])
        assert.deepEqual(foreleg(p, near, c).skin(190, 440), [190, 440]);
    }
  });

import { storybookCoat } from '../scripts/ollie-coat.mjs';
import { biscuits, curlPoint, knead, whip } from '../src/official/shared/ui/ollie/beat.js';
import { pack } from '../src/official/shared/ui/classic-pack/index.ts';

test('Ollie lands left first and alternates without a jump across beats', () => {
  assert.equal(biscuits(0, 0).left.press, 1);
  assert.equal(biscuits(0, 0).right.press, 0);
  assert.deepEqual(biscuits(0, 0).left, biscuits(1, 0).right);
  for (let i = 0; i < 8; i++) assert.deepEqual(biscuits(i, 1), biscuits(i + 1, 0));
  const side = index => pack.Ollie.beat({ playing: true, mode: 'sides', index });
  assert.match(side(0), /M-15 5Q0-11 15 3/); // Happy eyelids throughout the press.
  assert.doesNotMatch(pack.Ollie.beat({ playing: true, mode: 'bounce' }), /M-15 5Q0-11 15 3/);
  const toes = (index, leg) => {
    const wrist = side(index).split('id="ollie-' + leg + '-wrist"')[1];
    return Number(wrist.split('</g>')[0].replaceAll(' d="M0 0"', '').match(/ d="M[\d.]+ ([\d.]+)/)[1]);
  };
  assert.ok(toes(0, 'far') > toes(1, 'far') + 12);
  assert.ok(toes(1, 'near') > toes(0, 'near') + 12);
});

test('the planted paw rolls forward before the elbow rises and swings back', () => {
  const points = t => {
    const bend = knead(biscuits(0, t).left, true, false);
    return bend('M224 272L220 335L207 422L186 457L206 457').match(/[\d.]+/g).map(Number);
  };
  const press = points(0), roll = points(.4), fold = points(1);
  assert.equal(press[7], 457);
  assert.ok(roll[4] < press[4] && roll[5] < press[5]);
  assert.equal(roll[2], press[2]);
  assert.ok(fold[2] > roll[2] && fold[3] < roll[3]);
  assert.deepEqual(fold.slice(0, 2), press.slice(0, 2));
  assert.ok(Math.abs(Math.hypot(fold[8] - fold[6], fold[9] - fold[7]) - 20) < .02);
});

test('both wrists rise over a planted toe before the paw lifts', () => {
  for (const [classic, near, toe, floor, heel, wrist] of [
    [false, true, 180, 457, 207, 422], [false, false, 149, 451, 174, 416],
    [true, true, 131, 285, 149, 263], [true, false, 106, 282, 124, 260],
  ]) {
    const roll = knead(biscuits(0, .5).left, near, classic);
    const [x, y, , top, , back] = roll(`M${toe} ${floor}L${heel} ${wrist}L${heel} ${floor}`).match(/[\d.]+/g).map(Number);
    assert.deepEqual([x, y], [toe, floor]);
    assert.ok(top < wrist - (classic ? 9 : 15));
    assert.ok(back < floor - (classic ? 10 : 15));
  }
});

test('Storybook keeps the M clear and the simplified coat on reimport', () => {
  const svg = readFileSync('src/official/shared/ui/ollie/Storybook.svg', 'utf8');
  assert.equal(storybookCoat(svg), svg);
  assert.match(svg, /id="Storybook-Head-Skull-Crown"[^>]*display="none"/);
  assert.match(svg, /id="color-Storybook-Head-Skull-Face"[^>]*><stop [^>]*\/><\/radialGradient>/);
});

test('the tip trails the rising tail and lands on the click with the base fixed', () => {
  const point = (f, x = 190) => {
    const { lift, lag } = whip(f);
    return curlPoint(x, 441, lift, lag);
  };
  assert.deepEqual(point(0), [190, 441]);
  assert.deepEqual(point(1), point(0));
  assert.ok(point(.5)[1] < 355);
  assert.ok(point(.25)[1] > point(.75)[1]);
  for (let i = 0; i <= 100; i++) assert.deepEqual(point(i / 100, 380), [380, 441]);
});

test('only Ollie catches a sardine in Classic', () => {
  for (const [name, { companion }] of Object.entries(pack)) {
    const svg = companion.picture(companion.state('rest'), companion.FRAME.practice);
    assert.equal(svg.includes('data-sardine'), name === 'Ollie');
  }
});
