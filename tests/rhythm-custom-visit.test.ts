import { registerHooks } from 'node:module';
import test from 'node:test';
import assert from 'node:assert/strict';
import { installTinyDom, type TinyElement } from './tiny-dom.ts';
import { createSettingsPage } from '../src/apps/rhythm-walk/shared/settings.ts';
import { craftConfigForPreset, craftConfigLabel } from '../src/apps/rhythm-craft/config.ts';
import type { CraftConfig, CraftPresetId } from '../src/apps/rhythm-craft/model.ts';
import { applyTeachingPreset, customizeTeachingPreset, generationLevels } from '../src/apps/rhythm-walk/shared/teaching-presets.ts';
import { defaultGeneration, generateExercise, generationIssue, selectedSixteenthPatterns, type GenerationSettings } from '../src/apps/rhythm-walk/shared/generation.ts';
import { Activity, defaultPreferences, readPreferences } from '../src/apps/rhythm-walk/activity.ts';
import { defaultCountingPreferences } from '../src/music/counting/preferences.ts';
import { captureRhythm, rhythmAdapter } from '../src/apps/rhythm-walk/sharing.ts';
import { activityUrl, readActivityLink } from '../src/shared/sharing/activity-link.ts';

installTinyDom();
const seeded = (n: number) => () => { n = (Math.imul(n, 1664525) + 1013904223) >>> 0; return n / 2 ** 32; };
function level(id: string, scope: 'general' | 'percussion' = 'general'): GenerationSettings {
  const result = applyTeachingPreset(defaultGeneration(), generationLevels.find(p => p.id === id)!, undefined, scope);
  assert.ok(result.supported);
  return { ...result.settings, sixteenthPatterns: selectedSixteenthPatterns(result.settings) };
}
/** The chooser as Uno234 and worksheets both use it. */
function chooser(initial: GenerationSettings) {
  let accepted = structuredClone(initial);
  const settings = createSettingsPage({
    initialGeneration: initial, initialCounting: defaultCountingPreferences, generation: value => { accepted = value; },
    back() {}, start() {}, dismiss() {}, counting() {}, saveCountingDefaults() {}, isLinked: () => false,
  });
  const node = settings.presetChooser as unknown as TinyElement;
  return {
    open: () => settings.beginPresetSelection(),
    use: () => { settings.finishPresetSelection(true); return accepted; },
    cancel: () => { settings.finishPresetSelection(false); return accepted; },
    valid: () => settings.validGeneration(),
    tab: (index: number) => node.querySelector(`#rhythm-preset-tab-${index}`)!,
    pencil: (id: string) => node.querySelector(`[data-preset-id="${id}"] .rhythm-preset-edit`)!,
    card: (id: string) => node.querySelector(`[data-preset-id="${id}"] .rhythm-preset-select`)!,
    input: (selector: string) => node.querySelector(selector)!,
    length: (n: number) => node.querySelectorAll('.exercise-length input').find(input => input.value === String(n))!,
    note: () => node.querySelector('.rhythm-preset-panel')!.children[1]!.textContent,
  };
}

test('visiting Custom by tab, keyboard or pencil leaves every level exactly as it was', () => {
  for (const definition of generationLevels) for (const scope of definition.source ? ['general', 'percussion'] as const : ['general'] as const) {
    const before = level(definition.id, scope);
    const visits = {
      tab: (ui: ReturnType<typeof chooser>) => ui.tab(2).click(),
      keyboard: (ui: ReturnType<typeof chooser>) => ui.tab(1).fire('keydown', { key: 'End' }),
      pencil: (ui: ReturnType<typeof chooser>) => ui.pencil(definition.id).click(),
    };
    for (const [name, visit] of Object.entries(visits)) {
      const ui = chooser(before); ui.open(); visit(ui);
      assert.equal(ui.tab(2).getAttribute('aria-selected'), 'true');
      assert.match(ui.note(), new RegExp(`^${definition.label}, unchanged\\.`));
      ui.tab(definition.source ? 1 : 0).click();
      assert.equal(ui.card(definition.id).getAttribute('aria-pressed'), 'true', 'the level still shows as selected');
      ui.tab(2).click();
      assert.deepEqual(ui.use(), before, `${definition.id} ${scope} ${name}`);
    }
  }
});

test('UIL I and II never rest on beat 1 after a visit to Custom', () => {
  for (const id of ['uil-1', 'uil-2']) {
    const ui = chooser(level(id)); ui.open(); ui.tab(2).click();
    const settings = ui.use();
    let rests = 0;
    for (let sample = 0; sample < 400; sample++) for (const measure of generateExercise(settings, seeded(sample + 1)).measures) {
      assert.equal(measure.notes[0]!.kind, 'note');
      rests += measure.notes.filter(note => note.kind === 'rest').length;
    }
    assert.ok(rests > 0, 'the sample does contain rests');
  }
});

test('the first real edit customizes, and undoing it by hand stays customized', () => {
  const before = level('uil-1');
  const ui = chooser(before); ui.open(); ui.tab(2).click();
  ui.input('[data-setting="ties"]').check();
  assert.match(ui.note(), /^Based on UIL I, customized\. The UIL figure and rest rules are off\.$/);
  ui.input('[data-setting="ties"]').check(false);
  ui.tab(1).click();
  assert.equal(ui.card('uil-1').getAttribute('aria-pressed'), 'false');
  assert.deepEqual(ui.use(), customizeTeachingPreset(before));
  // Choosing the level again is the way back.
  ui.open(); ui.tab(1).click(); ui.card('uil-1').click();
  assert.deepEqual(ui.use(), before);
  for (const selector of ['[data-meter="3/4"]', '[data-ingredient="half-rest"]', '[data-sixteenth-pattern="8-16-16"]', '[data-setting="syncopation"]']) {
    const edited = chooser(before); edited.open(); edited.tab(2).click(); edited.input(selector).check();
    const settings = edited.use();
    assert.equal(settings.teachingPreset?.customized, true, selector);
    assert.equal(settings.figureProfile, undefined, selector);
  }
});

test('length never customizes a level, and never revives the rules of an edited one', () => {
  const plain = chooser(level('uil-1')); plain.open(); plain.tab(2).click(); plain.length(4).check();
  assert.deepEqual(plain.use(), { ...level('uil-1'), measures: 4 });
  const edited = chooser(level('uil-1')); edited.open(); edited.tab(2).click();
  edited.input('[data-setting="ties"]').check(); edited.length(3).check();
  assert.ok(edited.valid(), 'Use these rhythms stays available');
  assert.deepEqual(edited.use(), { ...customizeTeachingPreset({ ...level('uil-1'), ties: true }), measures: 3 });
});

test('Cancel restores the level after an edit, and saved customized settings are left alone', () => {
  const before = level('uil-3');
  const ui = chooser(before); ui.open(); ui.tab(2).click(); ui.input('[data-setting="ties"]').check();
  assert.deepEqual(ui.cancel(), before);
  ui.open(); ui.tab(2).click();
  assert.match(ui.note(), /^UIL III, unchanged\./);
  assert.deepEqual(ui.use(), before);
  const saved = customizeTeachingPreset(level('uil-1'));
  const old = chooser(saved); old.open();
  assert.equal(old.tab(2).getAttribute('aria-selected'), 'true');
  assert.match(old.note(), /^Based on UIL I, customized\./);
  old.tab(1).click(); old.tab(2).click();
  assert.deepEqual(old.use(), saved);
});

test('visited and edited levels round trip through saved preferences and activity links', async () => {
  for (const edit of [false, true]) for (const { id } of generationLevels) {
    const ui = chooser(level(id)); ui.open(); ui.tab(2).click();
    if (edit) ui.input('[data-setting="syncopation"]').check(!level(id).syncopation);
    const generation = ui.use();
    assert.equal(generation.teachingPreset?.customized, edit);
    assert.equal(generationIssue(generation), null);
    const preferences = { ...defaultPreferences(), generation };
    assert.deepEqual(readPreferences(JSON.stringify(preferences)).generation, generation);
    const value = captureRhythm(new Activity(preferences, generateExercise(generation, seeded(7))));
    const link = await activityUrl('https://tuno.cc/rhythm/', rhythmAdapter, value);
    assert.deepEqual(await readActivityLink(link, rhythmAdapter), { kind: 'loaded', value });
    assert.deepEqual(value.preferences.generation, generation);
  }
});

test('Rhythm Craft keeps a visited level and customizes an edited one', async () => {
  // The build bundles artwork and styles; Node needs a stand-in for both.
  registerHooks({ load: (url, context, next) => /\.(svg|css)$/.test(url) ? { format: 'module', source: 'export default ""', shortCircuit: true } : next(url, context) });
  const { createCraftPresetDialog } = await import('../src/apps/rhythm-craft/entry.ts');
  for (const { id } of generationLevels) {
    let applied: CraftConfig | undefined;
    const view = createCraftPresetDialog({ onApply: config => { applied = config; } });
    const node = view.dialog as unknown as TinyElement & { showModal(): void; close(): void };
    node.showModal = node.close = () => {};
    const press = (name: string) => node.querySelectorAll('button').find(button => button.textContent === name)!.click();
    const config = craftConfigForPreset(id as CraftPresetId);
    view.open(config); press('Custom'); press('Use preset');
    assert.deepEqual(applied, config);
    view.open(config); press('Custom'); node.querySelector('[data-setting="syncopation"]')!.check(!applied!.generation?.syncopation); press('Use preset');
    assert.match(craftConfigLabel(applied!), /customized/);
    assert.equal(applied!.generation?.figureProfile, undefined);
  }
});
