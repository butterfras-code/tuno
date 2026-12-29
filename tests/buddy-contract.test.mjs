// What each buddy can do, checked against what is really there. See docs/design/buddy-contract.md.
// Percy, Daisy and Ollie also perform outside these casts, so scripts/buddy-contract-browser-check.mjs
// watches them in their real hosts and compares that with the same list.
import assert from 'node:assert/strict';
import { test } from 'node:test';
import { buddies } from '../src/shared/theme/buddy.ts';
import { can, gaps, notApplicable, specials, stock, stockActs } from '../src/official/shared/ui/storybook/contract.ts';
import { companions } from '../src/official/shared/ui/storybook/companions.ts';
import { beats } from '../src/official/shared/ui/storybook/beats.ts';
import { drummers } from '../src/official/shared/ui/storybook/drummers.ts';
import { foremen } from '../src/official/shared/ui/storybook/foremen.ts';
import { guards } from '../src/official/shared/ui/storybook/guards.ts';

const casts = { companion: companions, beat: beats, drum: drummers, foreman: foremen, guard: guards };
const missing = (id) => gaps[id] ?? [],
  noPlace = (id) => notApplicable[id] ?? [];

test('Uno, Trooper and Daisy have the whole stock set', () => {
  for (const id of ['Uno', 'Trooper', 'Daisy']) {
    assert.deepEqual([...missing(id), ...noPlace(id)], [], id);
    for (const [scene, cast] of Object.entries(casts)) assert.ok(cast[id], `${id} has no ${scene}`);
    for (const act of stockActs) assert.ok(can(id, act), `${id} ${act}`);
  }
});

test('the list of gaps is true for every buddy', () => {
  for (const id of buddies) {
    for (const act of [...missing(id), ...noPlace(id)]) assert.ok(stockActs.includes(act), `${id}: ${act} is not a stock act`);
    assert.deepEqual(missing(id).filter((act) => noPlace(id).includes(act)), [], `${id}: a gap has a place to be filled`);
    for (const act of stockActs) {
      const listed = missing(id).includes(act) || noPlace(id).includes(act);
      // A buddy in a cast owes that scene in full, and a filled gap comes off the list. Only the quiet minute can wait:
      // a companion without one naps instead.
      if (act === 'minute' && casts.companion[id]) continue;
      if (casts[stock[act]][id]) assert.ok(!listed, `${id} performs ${act} now. Take it off the list.`);
      // Nothing else stands in for these, so a buddy outside the cast has a gap to declare.
      else if (act === 'minute' || stock[act] === 'guard') assert.ok(listed, `${id} cannot ${act}, and the list does not say so`);
    }
  }
});

test('everyone in a cast brings every part that scene needs', () => {
  const parts = {
    companion: ['state', 'shown', 'perform', 'picture', 'headMatrix', 'biteMatrix', 'aim', 'origin'],
    foreman: ['attitude', 'lively', 'foreman'],
    guard: ['guard', 'leaves'],
  };
  for (const [scene, cast] of Object.entries(casts))
    for (const [id, role] of Object.entries(cast)) {
      if (!parts[scene]) assert.equal(typeof role, 'function', `${id} ${scene}`);
      for (const part of parts[scene] ?? []) assert.equal(typeof role[part], 'function', `${id} ${scene}.${part}`);
    }
  for (const [id, { FRAME, asleep, headMatrix }] of Object.entries(companions))
    assert.ok(FRAME.practice && FRAME.bed && asleep && headMatrix, id);
  for (const [id, { GONE }] of Object.entries(guards)) assert.ok(GONE > 500, `${id} needs time to go home`);
});

test('every companion act starts where he is, ends, and settles', () => {
  const call = { duration: 600, contact: 333, lead: 0, raised: 1, quiet: false };
  for (const [id, buddy] of Object.entries(companions)) {
    const drawn = (pose) => buddy.picture(pose, buddy.FRAME.practice);
    for (const value of ['sleep', 'rest', 'wag', 'beg', 'catch', 'happy', 'idle'])
      for (const from of [buddy.asleep, buddy.state('rest'), buddy.state('beg')]) {
        const act = buddy.perform({ ...call, value, from });
        // A treat appears where it is thrown from. Every joint of his own starts where it was.
        const now = act.at(0).pose;
        for (const [joint, was] of Object.entries(from))
          if (typeof was === 'string') assert.equal(now[joint], was, `${id} ${value}: ${joint} changes at the start`);
          else if (joint !== 'treat' && joint !== 'chips' && typeof was !== 'boolean')
            [was].flat().forEach((n, i) => assert.ok(Math.abs(n - [now[joint]].flat()[i]) < 1e-6, `${id} ${value}: ${joint} jumps at the start`));
        // The same moment always gives the same drawing. Interruptions and theme changes ask again.
        assert.equal(drawn(act.at(240).pose), drawn(act.at(240).pose), `${id} ${value} remembers something`);
        if (value === 'idle') {
          assert.equal(act.end, Infinity, `${id} lives until he is interrupted`);
          continue;
        }
        assert.ok(act.end > 0 && act.end < 20000, `${id} ${value} ends`);
        const flight = act.at(act.end).flight;
        assert.equal(flight, value === 'catch' ? 1 : -1, `${id} ${value} treat`);
      }
  }
});

test('specials belong to one buddy, except petting, and a screen can be told no', () => {
  const all = buddies.flatMap((id) => specials[id]);
  const own = all.filter((act) => act !== 'petting');
  assert.equal(new Set(own).size, own.length, 'only petting is shared');
  for (const id of buddies) for (const act of all) assert.equal(can(id, act), specials[id].includes(act), `${id} ${act}`);
  assert.deepEqual(buddies.filter((id) => can(id, 'petting')), ['Trooper', 'Daisy']);
  // A buddy who can be petted feels a hand during the quiet minute, and no one else says they do.
  for (const [id, buddy] of Object.entries(companions)) {
    const idle = buddy.perform({ value: 'idle', from: buddy.state('rest'), duration: 600, contact: 333, lead: 0, raised: 1, quiet: true });
    assert.equal(typeof idle.touch === 'function', can(id, 'petting'), id);
  }
});
