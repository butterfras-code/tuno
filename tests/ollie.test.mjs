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
