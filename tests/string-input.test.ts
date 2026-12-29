import { direction, fingerAxis, projectedStop } from '../src/shared/input/string-direction.ts';
import assert from 'node:assert/strict';
import { test, type TestContext } from 'node:test';
import { STRING_SETTLE_MS, StringGestures, placementKey, stringKeys } from '../src/shared/input/string-input.ts';
import { stringFingerings } from '../src/apps/tunotes/domain/string-fingering.ts';

function setup(t: TestContext) {
  t.mock.timers.enable({ apis: ['setTimeout'] });
  const answers: string[] = [];
  const hand = new StringGestures((code, token) => {
    assert.ok(hand.attackStart !== undefined);
    answers.push(token.prompt + ':' + code);
  });
  hand.update({session: 1, prompt: 1}, false);
  const tap = (pad: string) => { hand.down('tap', pad); hand.up('tap'); };
  const settle = () => t.mock.timers.tick(STRING_SETTLE_MS);
  return { hand, answers, tap, settle };
}

test('each placement takes one key, independent of the four string keys', () => {
  for (const chart of stringFingerings) {
    const keys = chart.placements!.map(placementKey);
    assert.ok(keys.every(key => key?.length === 1));
    assert.equal(new Set([...keys, ...stringKeys]).size, keys.length + 4);
  }
});

test('finger changes alone never attack, the highest contact sounds and a fresh attack can repeat', t => {
  const { hand, answers, tap, settle } = setup(t);
  hand.down('key:f', '1'); hand.down('pointer:2', '2-'); settle();
  assert.deepEqual(answers, []);
  hand.down('key:k', 'D'); hand.down('key:k', 'D'); settle();
  hand.update({session: 1, prompt: 2}, false);
  hand.down('key:k', 'D'); settle();
  assert.deepEqual(answers, ['1:D:2-']);
  hand.up('key:k'); tap('D'); settle();
  hand.up('pointer:2'); settle(); tap('D'); settle();
  hand.up('key:f'); settle(); tap('D'); settle();
  assert.deepEqual(answers, ['1:D:2-', '2:D:2-', '2:D:1', '2:D:0']);
});

test('late finger and brief contacts settle once from attack onset, even if the string remains held', t => {
  const { hand, answers, tap, settle } = setup(t);
  tap('D'); t.mock.timers.tick(STRING_SETTLE_MS - 2);
  tap('2'); assert.deepEqual(answers, []);
  t.mock.timers.tick(2); assert.equal(hand.attackStart, undefined);
  hand.down('pointer:3', 'A'); settle();
  tap('2-'); settle(); hand.up('pointer:3'); settle();
  assert.deepEqual(answers, ['1:D:2', '1:A:0']);
});

test('overlapping contacts have independent releases and separate attacks', t => {
  const { hand, answers, tap, settle } = setup(t);
  hand.down('keyboard', '2'); hand.down('touch', '2-');
  hand.down('pointer:3', 'D'); hand.up('touch'); tap('A'); settle();
  assert.deepEqual(answers, ['1:D:2-', '1:A:2']);
  assert.equal(hand.pressed('2'), true);
  hand.reset(); assert.equal(hand.pressed('2'), false);
});

test('interruption, lock and replaced prompts discard unsettled attacks', t => {
  const { hand, answers, tap, settle } = setup(t);
  tap('D'); hand.reset(); settle();
  tap('D'); hand.update({session: 1, prompt: 1}, true); settle();
  tap('D'); hand.update({session: 1, prompt: 1}, false); settle();
  tap('D'); hand.update({session: 1, prompt: 2}, false); settle();
  hand.down('finger', '1'); tap('D'); hand.update({session: 2, prompt: 2}, false); settle();
  tap('A'); settle();
  assert.deepEqual(answers, ['2:A:0']);
});

test('sticky chooses a single stop for one attack and bass position is captured at onset', t => {
  const { hand, answers, tap, settle } = setup(t);
  hand.sticky = true; hand.position = 'half';
  tap('1'); tap('4'); tap('D'); hand.position = 'first'; settle();
  assert.equal(hand.pressed('4'), false);
  tap('D'); settle(); tap('1'); tap('D'); settle();
  tap('2'); tap('2'); tap('D'); settle();
  assert.deepEqual(answers, ['1:D:4@half', '1:D:0', '1:D:1@first', '1:D:0']);
});

test('previews follow the sounding stop without submitting or clearing a sticky finger', t => {
  const { hand, tap, answers, settle } = setup(t);
  hand.position = 'half';
  assert.equal(hand.preview('D'), 'D:0');
  hand.down('key:f','1');
  hand.down('key:d','2');
  assert.equal(hand.preview('G'), 'G:2@half');
  hand.up('key:d');
  hand.position = 'first';
  assert.equal(hand.preview('D'), 'D:1@first');
  hand.reset(); hand.sticky = true;
  tap('4');
  const preview = hand.preview('A');
  assert.equal(preview, 'A:4@first');
  assert.deepEqual(answers, []);
  tap('A');
  assert.equal(hand.preview('A'), 'A:0');
  settle();
  assert.deepEqual(answers, ['1:' + preview]);
});

test('finger previews follow held strings without creating attacks', t => {
  const { hand, answers, settle } = setup(t);
  assert.equal(hand.previewFinger('2'), undefined);
  hand.down('k','D'); settle();
  assert.equal(hand.previewFinger('2-'), 'D:2-');
  hand.down('l','A'); settle();
  assert.equal(hand.previewFinger('4'), 'A:4');
  hand.up('l');
  assert.equal(hand.previewFinger('4'), 'D:4');
  hand.reset();
  assert.equal(hand.previewFinger('1'), undefined);
  assert.deepEqual(answers,['1:D:0','1:A:0']);
});

test('rotated stops ignore sideways drift and slide without a fresh attack', t => {
  const { hand, answers, settle } = setup(t);
  const axis = fingerAxis([325,580],[95,580]);
  const stop = (x: number, previous?: string) =>
    projectedStop('2',x,23,axis,64,['2','2-'],previous);
  assert.equal(direction(axis,'2-'),'right of');
  assert.equal(direction(axis,'3+'),'left of');
  assert.equal(stop(10),'2');
  assert.equal(stop(-25),'2');
  assert.equal(stop(24),'2-');
  assert.equal(stop(15,'2-'),'2-');
  assert.equal(stop(11,'2-'),'2');
  hand.down('pointer:1','2');
  hand.down('pointer:2','D');
  hand.move('pointer:1',stop(23)); settle();
  hand.move('pointer:1','2'); settle();
  assert.deepEqual(answers,['1:D:2-']);
  assert.equal(hand.preview('D'),'D:2');
  hand.up('pointer:2'); hand.down('pointer:2','D');
  hand.reset(); settle();
  assert.equal(hand.move('pointer:1','2-'),false);
  assert.deepEqual(answers,['1:D:2-']);
});

test('sliding a sticky finger prepares only the next string and never resurrects it', t => {
  const { hand, tap, settle, answers } = setup(t);
  hand.sticky = true;
  hand.down('pointer:1','2'); hand.move('pointer:1','2-');
  tap('D'); hand.move('pointer:1','2'); settle();
  tap('D'); settle();
  assert.deepEqual(answers,['1:D:2-','1:D:0']);
});
