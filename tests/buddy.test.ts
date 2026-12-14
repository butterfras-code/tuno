import assert from 'node:assert/strict';
import test from 'node:test';
import { buddies, resolveBuddy, buddyFamily, getBuddy, chooseBuddy, subscribeBuddy } from '../src/shared/theme/buddy.ts';

test('practice buddy identity is a closed set independent of appearance', () => {
  for (const id of buddies) assert.equal(resolveBuddy(id),id);
  for (const value of [null, undefined, '', 'classic', 'old-dog', '__proto__', 1]) assert.equal(resolveBuddy(value),'Uno');
  assert.equal(buddyFamily('classic'),'classic');
  for (const theme of ['sunny','under','wonderland']) assert.equal(buddyFamily(theme),'storybook');
});

test('a local choice works without storage and listeners can unsubscribe', () => {
  assert.equal(getBuddy(),'Uno');
  const seen: string[] = [];
  const stop = subscribeBuddy(()=>seen.push(getBuddy()));
  chooseBuddy('Percy');
  chooseBuddy('Percy');
  stop();
  chooseBuddy('Uno');
  assert.deepEqual(seen,['Percy']);
});
