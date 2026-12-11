import test from 'node:test';
import assert from 'node:assert/strict';
import { Doghouse } from '../src/apps/tunotes/engine/doghouse.ts';
import { defaultPreset } from '../src/apps/tunotes/domain/presets.ts';

test('mastery retains wrong notes, counts questions once and reinforces a missed pitch three questions later', () => {
  let random = 0;
  const practice = new Doghouse(defaultPreset, () => random);
  const original = practice.pitch, token = practice.prompt;
  const wrong = {letter: original.letter === 'C' ? 'D' : 'C', accidental:0} as const;
  for (let i=0;i<5;i++) assert.equal(practice.answer(wrong),false);
  assert.equal(practice.pitch,original); assert.equal(practice.prompt,token); assert.equal(practice.correct,0);
  random = .9;
  practice.answer(original);
  assert.equal(practice.correct,1);
  for (let i=0;i<3;i++) practice.answer(practice.pitch);
  assert.equal(practice.pitch,original);
  for (let i=0;i<16;i++) practice.answer(practice.pitch);
  assert.equal(practice.correct,20);
});

test('practice preserves written accidentals rather than accepting the natural spelling', () => {
  const pitch = {...defaultPreset.pool[0]!, letter:'F' as const, accidental:1 as const};
  const practice = new Doghouse({...defaultPreset,pool:[pitch]});
  assert.equal(practice.answer({letter:'F',accidental:0}),false);
  assert.equal(practice.correct,0);
  assert.equal(practice.answer({letter:'F',accidental:1}),true);
  assert.equal(practice.correct,1);
});
