import test from 'node:test';
import assert from 'node:assert/strict';
import { countingExample, countingSummary, modelAnswer } from '../src/apps/rhythm-walk/shared/counting-example.ts';
import { defaultGeneration, ingredients, type GenerationSettings } from '../src/apps/rhythm-walk/shared/generation.ts';
import { generationLevels } from '../src/apps/rhythm-walk/shared/teaching-presets.ts';
import { buildCountingPlan } from '../src/music/counting/plan.ts';
import { defaultCountingPreferences } from '../src/music/counting/preferences.ts';
import { evaluateAnswer } from '../src/music/counting/answer.ts';

const examples: Record<string, Partial<GenerationSettings>> = {
  beginner: { ingredients: ['quarter','half'] },
  eighths: { ingredients: ['quarter','eighth','quarter-rest'] },
  sixteenths: { ingredients: ['quarter','sixteenth'] },
  dotted: { ingredients: ['quarter','dotted-quarter','eighth'] },
  ties: { ingredients: ['quarter'], ties:true },
  triplets: { ingredients: ['quarter','triplet-eighth'] },
  compound: { meters:['6/8'], ingredients:['eighth','quarter','dotted-quarter','eighth-rest','triplet-eighth','sixteenth'] },
};
for (const [name, selection] of Object.entries(examples)) test('worked answers and vocabulary: ' + name, () => {
  const config = { ...defaultGeneration(), ...selection };
  const { source, options } = countingExample(config);
  assert.deepEqual(countingExample(config).source, source);
  assert.ok(source.measures.length >= 1 && source.measures.length <= 2);
  const notes = source.measures.flatMap(m => m.notes);
  for (const bar of source.measures) {
    assert.equal(bar.meter.join('/'), config.meters![0]);
    for (const n of bar.notes) assert.ok(ingredients.some(i => config.ingredients.includes(i.id) &&
      i.event.kind === n.kind && i.event.type === n.type && i.event.dots === n.dots &&
      Boolean(i.event.timeModification) === Boolean(n.timeModification)));
  }
  if (name === 'beginner') {
    assert.deepEqual(new Set(notes.map(n => n.type)), new Set(['quarter','half']));
    assert.deepEqual(options,{vocabulary:false,rests:false,long:true,dotted:false,sixteenths:false});
    assert.equal(countingSummary(buildCountingPlan(source)), '1 2 3 4');
    assert.ok(buildCountingPlan(source).units.some(u => u.durationApplicable));
  }
  if (name === 'ties') assert.ok(options.long && notes.some(n => n.tieNext));
  if (name === 'triplets') {
    assert.equal(options.vocabulary,false);
    assert.match(countingSummary(buildCountingPlan(source)), /la li/);
  }
  if (name === 'compound') {
    assert.ok(options.dotted && !options.long && !options.vocabulary && !options.sixteenths);
    assert.ok(notes.every(n => !n.timeModification && n.type !== '16th'));
  }
  if (name === 'eighths') assert.ok(options.vocabulary && options.rests && notes.some(n => n.kind === 'rest'));
  if (name === 'dotted') assert.ok(options.dotted && notes.some(n => n.dots));
  if (name === 'sixteenths') assert.ok(options.sixteenths && notes.some(n => n.type === '16th'));
  for (const vocabulary of ['numbers','syllables'] as const) for (const dotted of [true,false])
    for (const longNotes of [true,false]) for (const includeRests of [true,false]) {
      const plan = buildCountingPlan(source, { ...defaultCountingPreferences, vocabulary,dotted,longNotes,includeRests });
      const answer = modelAnswer(plan);
      for (const result of Object.values(evaluateAnswer(plan, answer))) assert.notEqual(result.verdict, 'incorrect');
      if (name === 'sixteenths') assert.match(countingSummary(plan), vocabulary === 'numbers' ? /1 e \+ a/ : /1 ti te ta/);
    }
});

test('ties between quarters and eighths offer the dotted choice and show its effect', () => {
  const { options, source } = countingExample({ ...defaultGeneration(), ingredients: ['quarter', 'eighth'], ties: true });
  assert.ok(options.dotted && options.long);
  const count = (dotted: boolean) => buildCountingPlan(source, { ...defaultCountingPreferences, dotted }).counts.length;
  assert.ok(count(true) > count(false));
  assert.equal(countingExample({ ...defaultGeneration(), ingredients: ['quarter'], ties: true }).options.dotted, false);
});

test('all enabled meters contribute controls even when only one can be shown', () => {
  const { options,source } = countingExample({ ...defaultGeneration(), meters:['2/4','6/8'], ingredients:['quarter','eighth','sixteenth','dotted-quarter-rest'] });
  assert.ok(options.sixteenths && options.rests && options.dotted);
  assert.equal(new Set(source.measures.map(m=>m.meter.join('/'))).size,1);
});

test('every supported teaching preset has a scorable worked passage', () => {
  for (const { recommended } of generationLevels) {
    if (!recommended.meters?.length || !recommended.ingredients.length) continue;
    const plan = buildCountingPlan(countingExample(recommended).source);
    assert.equal(evaluateAnswer(plan,modelAnswer(plan)).tokens.verdict,'correct');
  }
});
