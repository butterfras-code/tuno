import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { Activity, defaultPreferences, readPreferences } from '../src/apps/rhythm-walk/activity.ts';
import { captureRhythm, rhythmAdapter } from '../src/apps/rhythm-walk/sharing.ts';
import { defaultGeneration, generateExercise, generationIssue, selectedSixteenthPatterns, type GenerationSettings } from '../src/apps/rhythm-walk/shared/generation.ts';
import { applyTeachingPreset, customizeTeachingPreset, generationLevels, narrowedMeter } from '../src/apps/rhythm-walk/shared/teaching-presets.ts';
import type { CountMeter } from '../src/apps/rhythm-walk/shared/meter.ts';
import { classFormats } from '../src/shared/classroom/formats.ts';
import { canRead, requiredFormats } from '../src/shared/classroom/format-needs.ts';
import { receiveActivity } from '../src/shared/classroom/receive.ts';
import type { View } from '../src/shared/classroom/connection.ts';
import { requireSendable } from '../src/shared/sharing/sending.ts';
import { activityUrl, readActivityLink } from '../src/shared/sharing/activity-link.ts';

const seeded = (n: number) => () => { n = (Math.imul(n, 1664525) + 1013904223) >>> 0; return n / 2 ** 32; };
function level(id: string, scope: 'general' | 'percussion' = 'general'): GenerationSettings {
  const result = applyTeachingPreset(defaultGeneration(), generationLevels.find(p => p.id === id)!, undefined, scope);
  assert.ok(result.supported);
  return { ...result.settings, sixteenthPatterns: selectedSixteenthPatterns(result.settings) };
}
const restore = (generation: unknown) => readPreferences(JSON.stringify({ ...defaultPreferences(), generation })).generation;
const captured = (generation: GenerationSettings, seed = 7) => captureRhythm(new Activity({ ...defaultPreferences(), generation }, generateExercise(generation, seeded(seed))));
const narrowed = (['uil-3', 'uil-4'] as const).flatMap(id => (['general', 'percussion'] as const).flatMap(scope =>
  (['2/4', '3/4', '4/4'] as const).map(meter => ({ id, scope, meter, settings: { ...level(id, scope), meters: [meter] as CountMeter[] } }))));

/** Written out here, so a change to the production figure list cannot change the rule it is checked against. */
const basic = ['quarter', 'half', 'half.', 'whole', 'eighth eighth', 'quarter. eighth'];
const sixteenths = ['eighth. 16th', 'eighth 16th 16th', '16th 16th 16th 16th'];
const rests = ['-quarter', '-eighth eighth', 'eighth -eighth'];
const allowed = { 'uil-3': { general: [...basic, ...rests], percussion: [...basic, ...rests, ...sixteenths] }, 'uil-4': { general: [...basic, ...rests, ...sixteenths, 'eighth quarter eighth'], percussion: [...basic, ...rests, ...sixteenths, 'eighth quarter eighth'] } };
const beats: Record<string, number> = { whole: 4, half: 2, quarter: 1, eighth: .5, '16th': .25 };
type Written = { kind: string; type: string; dots: number };
const length = (n: Written) => beats[n.type]! * (n.dots ? 1.5 : 1);
const spelled = (n: Written) => (n.kind === 'rest' ? '-' : '') + n.type + '.'.repeat(n.dots);
/** Whether whole figures, each starting on a beat, spell out the bar. */
function parses(notes: readonly Written[], figures: readonly string[], at = 0): boolean {
  if (at === notes.length) return true;
  return figures.some(figure => {
    const part = notes.slice(at, at + figure.split(' ').length);
    return part.map(spelled).join(' ') === figure && Number.isInteger(notes.slice(0, at).reduce((sum, n) => sum + length(n), 0)) && parses(notes, figures, at + part.length);
  });
}

test('a narrowed UIL level plays only its meter, with whole figures and few rests, at 1 to 4 measures', () => {
  for (const { id, scope, meter, settings } of narrowed) for (const measures of [1, 2, 3, 4]) {
    const generation = { ...settings, measures }, name = `${id} ${scope} ${meter} × ${measures}`;
    assert.equal(generationIssue(generation), null, name);
    for (let sample = 1; sample <= 150; sample++) {
      const bars = generateExercise(generation, seeded(sample * 77)).measures;
      assert.equal(bars.length, measures);
      const notes = bars.flatMap(bar => bar.notes);
      for (const bar of bars) {
        assert.equal(bar.meter.join('/'), meter, name);
        assert.ok(parses(bar.notes, allowed[id][scope]), `${name}: ${bar.notes.map(spelled).join(' ')}`);
      }
      assert.ok(notes.every(n => !n.tieNext && !n.timeModification));
      assert.equal(notes[0]!.kind, 'note');
      assert.ok(notes.filter(n => n.kind === 'note').length >= 4);
      const silent = notes.filter(n => n.kind === 'rest').reduce((sum, n) => sum + length(n), 0);
      assert.ok(silent <= .15 * measures * Number(meter[0]) + 1e-9, name);
    }
  }
});
test('the figure check can fail: Custom in 3/4 breaks up UIL III figures', () => {
  const custom = customizeTeachingPreset({ ...level('uil-3'), meters: ['3/4'] });
  const broken = Array.from({ length: 200 }, (_, n) => generateExercise(custom, seeded(n + 1)).measures).filter(bars => bars.some(bar => !parses(bar.notes, allowed['uil-3'].general)));
  assert.ok(broken.length > 10);
});
test('a narrowed UIL level survives saving, reloading and a link', async () => {
  for (const { meter, settings } of narrowed) {
    assert.equal(narrowedMeter(settings), meter);
    assert.deepEqual(restore(settings), settings);
    const value = captured(settings);
    assert.deepEqual(await readActivityLink(await activityUrl('https://tuno.cc/rhythm/', rhythmAdapter, value), rhythmAdapter), { kind: 'loaded', value });
    assert.deepEqual(value.preferences.generation, settings);
  }
});
test('only the level’s own meters are read this way', () => {
  const uil3 = level('uil-3');
  // The dig can keep two of three. That is still the level, but has no single chosen meter.
  const two = { ...uil3, meters: ['3/4', '4/4'] as CountMeter[] };
  assert.deepEqual(restore(two), two); assert.equal(narrowedMeter(two), undefined);
  assert.throws(() => requireSendable(captured(two)), /Two UIL time signatures together/);
  for (const changed of [
    { ...uil3, meters: ['6/8'] }, { ...uil3, meters: ['2/2', '3/4'] }, { ...uil3, meters: ['3/4'], ties: true },
    { ...uil3, meters: ['3/4'], ingredients: uil3.ingredients.slice(1) }, { ...uil3, meters: ['3/4'], figureProfile: undefined },
    { ...uil3, meters: ['3/4'], figureProfile: { version: 1, level: 4, scope: 'general' } }, { ...level('uil-1'), meters: ['3/4'] }, { ...level('uil-2'), meters: ['2/4'] },
  ]) {
    const read = restore(changed);
    assert.equal(read.teachingPreset?.customized, true, JSON.stringify(changed.meters));
    assert.equal(read.figureProfile, undefined);
    assert.equal(narrowedMeter(read), undefined);
  }
  assert.throws(() => rhythmAdapter.validate({ ...captured(uil3), preferences: { ...captured(uil3).preferences, generation: { ...level('uil-1'), meters: ['3/4'] } } }), /Unsupported rhythm generation settings/);
});
test('settings saved before this form are read as they were', () => {
  for (const { id } of generationLevels) {
    const usual = level(id); assert.deepEqual(restore(usual), usual);
    // Custom has always dropped the UIL rules. They do not come back on their own.
    const edited = customizeTeachingPreset({ ...usual, meters: ['3/4'] }); assert.deepEqual(restore(edited), edited);
    const kept = restore({ ...edited, ...(usual.figureProfile ? { figureProfile: usual.figureProfile } : {}) });
    assert.deepEqual(kept, edited, 'customized settings stay customized');
    for (const settings of [usual, edited]) if (!generationIssue(settings)) assert.deepEqual(requiredFormats(captured(settings)), [], id);
  }
});
test('a class holds pages that cannot read the narrowed level, and only that', () => {
  for (const { settings } of narrowed) assert.deepEqual(requiredFormats(captured(settings)), ['level-meter-1']);
  const exercise = captured(narrowed[1]!.settings);
  assert.equal(canRead([], requiredFormats(exercise)), false);
  assert.equal(canRead(classFormats.filter(name => name !== 'level-meter-1'), requiredFormats(exercise)), false);
  assert.equal(canRead(classFormats, requiredFormats(exercise)), true);
  assert.deepEqual(requiredFormats({ ...level('uil-3'), meters: ['3/4'] }), [], 'Rhythm Craft keeps its settings elsewhere');
  const view = { role: 'student', exercise, classMode: { mode: 'rhythm' } } as unknown as View;
  assert.equal(receiveActivity(view), view);
  const { examples } = JSON.parse(readFileSync(new URL('./fixtures/classroom/baseline-82e9a5a.json', import.meta.url), 'utf8')).activities.rhythm;
  for (const example of examples) assert.deepEqual(requiredFormats(rhythmAdapter.validate(example)), []);
});
test('new rounds made from a class message stay in the chosen meter', () => {
  const { preferences } = rhythmAdapter.validate(JSON.parse(JSON.stringify(captured(narrowed[1]!.settings))));
  for (let round = 1; round <= 60; round++) for (const bar of generateExercise(preferences.generation, seeded(round)).measures) assert.deepEqual([...bar.meter], [3, 4]);
});
