import test from 'node:test';
import assert from 'node:assert/strict';
import { installTinyDom, type TinyElement } from './tiny-dom.ts';
import { Activity, defaultPreferences, readPreferences } from '../src/apps/rhythm-walk/activity.ts';
import { captureRhythm, rhythmAdapter } from '../src/apps/rhythm-walk/sharing.ts';
import { figureIngredients, defaultGeneration, generateExercise, generationIssue, ingredients, reachableSymbols, selectedSixteenthPatterns, type GenerationSettings } from '../src/apps/rhythm-walk/shared/generation.ts';
import { applyLevelMeter, applyTeachingPreset, chosenMeter, customizeTeachingPreset, generationLevels, levelLabel, levelMeters, shortLevelLabel } from '../src/apps/rhythm-walk/shared/teaching-presets.ts';
import { profileFigures, rhythmFigures, type FigureId } from '../src/apps/rhythm-walk/shared/figures.ts';
import { createSettingsPage } from '../src/apps/rhythm-walk/shared/settings.ts';
import { defaultCountingPreferences } from '../src/music/counting/preferences.ts';
import type { CountMeter } from '../src/apps/rhythm-walk/shared/meter.ts';
import { requiredFormats } from '../src/shared/classroom/format-needs.ts';
import { activityUrl, readActivityLink } from '../src/shared/sharing/activity-link.ts';

installTinyDom();
const seeded = (n: number) => () => { n = (Math.imul(n, 1664525) + 1013904223) >>> 0; return n / 2 ** 32; };
const find = (id: string) => generationLevels.find(p => p.id === id)!;
function settle(result: ReturnType<typeof applyTeachingPreset>): GenerationSettings {
  assert.ok(result.supported);
  return { ...result.settings, sixteenthPatterns: selectedSixteenthPatterns(result.settings) };
}
const level = (id: string, scope: 'general' | 'percussion' = 'general') => settle(applyTeachingPreset(defaultGeneration(), find(id), undefined, scope));
const kept = (id: string, meter: CountMeter, scope: 'general' | 'percussion' = 'general', measures = 2) => settle(applyLevelMeter({ ...level(id, scope), measures }, find(id), meter));
/** The approved scope, written out. UIL I and II stay in 4/4 without a choice. */
const offers: Record<string, string> = { 'uno-1': '2/4 3/4 4/4', 'uno-2': '2/4 3/4 4/4 6/8', 'uno-3': '2/4 3/4 4/4 6/8', 'uno-4': '2/4 3/4 4/4 6/8', 'uno-5': '2/4 3/4 4/4 6/8', 'uil-1': '', 'uil-2': '', 'uil-3': '2/4 3/4 4/4', 'uil-4': '2/4 3/4 4/4' };
const scopes = (id: string) => id.startsWith('uil') ? ['general', 'percussion'] as const : ['general'] as const;
const every = Object.entries(offers).flatMap(([id, list]) => (list ? list.split(' ') : []).flatMap(meter => scopes(id).map(scope => ({ id, scope, meter: meter as CountMeter }))));
type Note = { kind: string; type: string; dots: number; timeModification?: unknown };
const written = (n: Note) => JSON.stringify([n.kind, n.type, n.dots, n.timeModification ?? null]);

test('each level offers exactly the approved time signatures', () => {
  for (const definition of generationLevels) assert.equal(levelMeters(definition).join(' '), offers[definition.id], definition.id);
});
test('every level, offered meter and length plays only that meter with the level’s own notes and rules', () => {
  const refused: string[] = [];
  for (const { id, scope, meter } of every) for (const measures of [1, 2, 3, 4]) {
    const settings = kept(id, meter, scope, measures), name = `${id} ${scope} ${meter} × ${measures}`, usual = level(id, scope);
    assert.deepEqual({ ...settings, meters: 0, measures: 0, teachingPreset: 0 }, { ...usual, meters: 0, measures: 0, teachingPreset: 0 }, 'nothing but the meter changes');
    if (generationIssue(settings)) { refused.push(name); continue; }
    const vocabulary = new Set((settings.figureProfile ? figureIngredients(settings.figureProfile) : settings.ingredients).map(i => written(ingredients.find(x => x.id === i)!.event as Note)));
    const reachable = reachableSymbols(settings, meter);
    for (let sample = 1; sample <= 60; sample++) {
      const bars = generateExercise(settings, seeded(sample * 131)).measures, notes = bars.flatMap(bar => bar.notes);
      assert.ok(bars.length === measures && bars.every(bar => bar.meter.join('/') === meter), name);
      for (const note of notes) assert.ok(vocabulary.has(written(note)), `${name}: ${written(note)}`);
      if (!settings.figureProfile) for (const note of notes) {
        const symbol = ingredients.find(i => written(i.event as Note) === written(note))!;
        assert.ok(reachable.has(symbol.id), `${name} played ${symbol.id}, which the card fades`);
      }
      const size = (n: Note) => ({ whole: 4, half: 2, quarter: 1, eighth: .5, '16th': .25 })[n.type]! * (n.dots ? 1.5 : 1);
      const beats = meter === '6/8' ? 3 : Number(meter[0]);
      assert.equal(notes[0]!.kind, 'note');
      assert.ok(notes.filter(n => n.kind === 'rest').reduce((sum, n) => sum + size(n), 0) <= .15 * beats * measures + 1e-9, name);
      if (!settings.ties) assert.ok(notes.every(n => !n.tieNext));
    }
  }
  assert.deepEqual(refused, ['uno-1 general 2/4 × 1', 'uno-1 general 3/4 × 1'], 'four attacks do not fit there');
});
test('faded symbols are exactly the ones that never turn up', () => {
  // Written out by hand from the bar length, four attacks and the 15% rest limit.
  const faded = (id: string, meter: CountMeter, measures: number, scope: 'general' | 'percussion' = 'general') => {
    const settings = kept(id, meter, scope, measures), used = reachableSymbols(settings, meter);
    return (settings.figureProfile ? profileFigures(settings.figureProfile) : settings.ingredients).filter(symbol => !used.has(symbol)).join(' ');
  };
  assert.equal(faded('uno-1', '2/4', 2), 'quarter-rest half');
  assert.equal(faded('uno-1', '4/4', 2), '');
  assert.equal(faded('uno-2', '4/4', 2), 'half-rest');
  assert.equal(faded('uno-2', '4/4', 4), '');
  assert.equal(faded('uil-3', '3/4', 2), 'QR W', 'a whole note never fits, and one quarter rest is over the limit');
  assert.equal(faded('uil-3', '3/4', 3), 'W');
  // And by listening: in a large sample every other symbol does turn up.
  for (const [id, meter, measures] of [['uno-2', '3/4', 2], ['uno-3', '6/8', 2], ['uil-3', '2/4', 3], ['uno-4', '4/4', 3]] as const) {
    const settings = kept(id, meter, 'general', measures), heard = new Set<string>();
    for (let n = 1; n <= 2500; n++) for (const bar of generateExercise(settings, seeded(n * 17)).measures) for (const note of bar.notes) heard.add(ingredients.find(i => written(i.event as Note) === written(note))!.id);
    const used = reachableSymbols(settings, meter);
    const expected = settings.figureProfile ? [...new Set([...used].flatMap(f => rhythmFigures[f as FigureId].events.map(e => ingredients.find(i => written(i.event as Note) === written(e as Note))!.id)))] : [...used];
    assert.deepEqual([...heard].sort(), expected.sort(), `${id} ${meter}`);
  }
});
test('a chosen meter keeps today’s stored form for Uno levels and names every level', async () => {
  for (const { id, scope, meter } of every) {
    const settings = kept(id, meter, scope), definition = find(id), usualMeter = definition.recommended.meters!.join() === meter;
    if (usualMeter) { assert.deepEqual(settings, level(id, scope), 'the level’s own single meter is the level itself'); continue; }
    if (!definition.source) assert.deepEqual(settings, customizeTeachingPreset({ ...level(id), meters: [meter] }));
    assert.equal(chosenMeter(settings), meter);
    assert.equal(shortLevelLabel(settings), `${definition.label} · ${meter}`);
    assert.equal(levelLabel(settings), `${definition.label} · ${meter}${definition.source ? ` · ${scope} · figure practice` : ''}`);
    assert.deepEqual(readPreferences(JSON.stringify({ ...defaultPreferences(), generation: settings })).generation, settings);
    const value = captureRhythm(new Activity({ ...defaultPreferences(), generation: settings }, generateExercise(settings, seeded(5))));
    assert.deepEqual(await readActivityLink(await activityUrl('https://tuno.cc/rhythm/', rhythmAdapter, value), rhythmAdapter), { kind: 'loaded', value });
    assert.ok(rhythmAdapter.describe(value).includes(`${definition.label} · ${meter} · `));
    assert.deepEqual(requiredFormats(value), definition.source ? ['level-meter-1'] : []);
    assert.deepEqual(settle(applyLevelMeter(settings, definition)), level(id, scope === 'percussion' ? scope : 'general'), 'Any brings the level back');
  }
});
test('labels of ordinary and customized levels do not change', () => {
  assert.equal(levelLabel(level('uno-3')), 'Uno3'); assert.equal(shortLevelLabel(level('uno-3')), 'Uno3');
  assert.equal(levelLabel(level('uil-3')), 'UIL III · general · figure practice'); assert.equal(shortLevelLabel(level('uil-3')), 'UIL III');
  for (const edited of [{ ...level('uno-3'), ties: false }, { ...level('uno-3'), meters: ['3/4'] as CountMeter[], ties: false }, { ...level('uno-3'), meters: ['2/4', '3/4'] as CountMeter[] }, { ...level('uil-1'), meters: ['3/4'] as CountMeter[] }].map(customizeTeachingPreset)) {
    assert.equal(chosenMeter(edited), undefined); assert.equal(shortLevelLabel(edited), 'Custom'); assert.match(levelLabel(edited), / · customized$/);
  }
  assert.equal(levelLabel(defaultGeneration()), 'Custom');
  assert.equal(applyLevelMeter(level('uil-1'), find('uil-1'), '3/4').supported, false);
});

function chooser(initial: GenerationSettings, levelMeters = true) {
  let accepted = structuredClone(initial);
  const settings = createSettingsPage({
    levelMeters, initialGeneration: initial, initialCounting: defaultCountingPreferences, generation: value => { accepted = value; },
    back() {}, start() {}, dismiss() {}, counting() {}, saveCountingDefaults() {}, isLinked: () => false,
  });
  const node = settings.presetChooser as unknown as TinyElement;
  settings.beginPresetSelection();
  return {
    node, use: () => { settings.finishPresetSelection(true); return accepted; },
    get: (selector: string) => node.querySelector(selector)!,
    card: (id: string) => node.querySelector(`[data-preset-id="${id}"] .rhythm-preset-select`)!,
    pick: (value: string) => { const inputs = node.querySelectorAll('.level-meter input'); inputs.forEach(i => { i.checked = false; }); inputs.find(i => i.value === value)!.check(); },
    row: () => node.querySelectorAll('.level-meter input').map(i => i.value + (i.checked ? '*' : '') + (i.disabled ? '-' : '')).join(' '),
    status: () => node.querySelector('.level-meter-notes')?.children[0]!.textContent,
    faded: () => node.querySelectorAll('.rhythm-preset-symbol').filter(s => s.classList.contains('is-unused')).map(s => s.dataset.symbol).join(' '),
  };
}
test('the row sits on the selected level only and starts on today’s behavior', () => {
  for (const id of Object.keys(offers)) {
    const ui = chooser(level(id)), own = find(id).recommended.meters!;
    assert.equal(ui.node.querySelectorAll('.level-meter').length, offers[id] ? 1 : 0, id);
    if (offers[id]) assert.equal(ui.row(), own.length > 1 ? 'any* ' + offers[id] : offers[id]!.replace(own[0]!, own[0] + '*'));
    assert.equal(ui.faded(), '');
    assert.deepEqual(ui.use(), level(id));
  }
});
test('choosing a meter keeps the level, fades what cannot appear and says so', () => {
  const ui = chooser(level('uil-3'));
  assert.equal(ui.status(), 'Each exercise uses one: 2/4, 3/4 or 4/4.');
  const row = ui.get('.level-meter'); ui.pick('3/4');
  assert.equal(ui.get('.level-meter'), row, 'the row stays in place, so it keeps its focus');
  assert.equal(ui.status(), 'Every exercise is in 3/4. Faded symbols won’t appear in 2 measures of 3/4.');
  assert.equal(ui.faded(), 'QR W');
  assert.match(ui.card('uil-3').getAttribute('aria-description')!, /Not in these exercises: QR, W\./);
  assert.equal(ui.card('uil-3').getAttribute('aria-pressed'), 'true');
  // Looking at Custom, by tab or pencil, keeps the choice. So does the instrument scope.
  ui.get('#rhythm-preset-tab-2').click(); assert.match(ui.get('.rhythm-preset-panel').children[1]!.textContent, /^UIL III · 3\/4\. /);
  ui.get('#rhythm-preset-tab-1').click(); ui.get('[data-preset-id="uil-3"] .rhythm-preset-edit').click(); ui.get('#rhythm-preset-tab-1').click();
  const scope = ui.get('.rhythm-preset-panel').children[0]!.children[1]!; scope.value = 'percussion'; scope.fire('change');
  assert.deepEqual(ui.use(), kept('uil-3', '3/4', 'percussion'));
  const back = chooser(kept('uil-3', '3/4')); assert.equal(back.row(), 'any 2/4 3/4* 4/4'); back.pick('any'); assert.deepEqual(back.use(), level('uil-3'));
  const again = chooser(kept('uil-3', '3/4')); again.card('uil-3').click(); assert.deepEqual(again.use(), level('uil-3'), 'choosing the level loads its usual meters');
});
test('a length that cannot be filled turns the choice off and says why', () => {
  const ui = chooser({ ...level('uno-1'), measures: 1 });
  assert.equal(ui.row(), '2/4- 3/4- 4/4*');
  assert.equal(ui.status(), 'Every exercise is in 4/4. 2/4 and 3/4 need at least 2 measures.');
  // Shortened later in Custom: the choice stays visible with its reason, and nothing is swapped silently.
  const short = chooser(kept('uno-1', '3/4', 'general', 1));
  assert.equal(short.row(), '2/4- 3/4* 4/4');
  assert.match(short.status()!, /2\/4 and 3\/4 need at least 2 measures\.$/);
});
test('an Uno level kept to one meter in Custom shows on its card, and a real edit still customizes', () => {
  const saved = customizeTeachingPreset({ ...level('uno-3'), meters: ['3/4'] });
  const ui = chooser(saved); assert.equal(ui.row(), 'any 2/4 3/4* 4/4 6/8'); assert.deepEqual(ui.use(), saved);
  const edited = chooser(kept('uil-3', '3/4')); edited.get('#rhythm-preset-tab-2').click(); edited.get('[data-setting="ties"]').check();
  const settings = edited.use(); assert.equal(settings.figureProfile, undefined); assert.equal(settings.teachingPreset?.customized, true); assert.equal(chosenMeter(settings), undefined);
});
test('without the option, as in worksheets, there is no row and a one-meter Uno level is still Custom', () => {
  for (const id of Object.keys(offers)) assert.equal(chooser(level(id), false).get('.level-meter') ?? null, null);
  const ui = chooser(kept('uno-3', '3/4'), false);
  assert.equal(ui.get('#rhythm-preset-tab-2').getAttribute('aria-selected'), 'true');
  assert.match(ui.get('.rhythm-preset-panel').children[1]!.textContent, /^Based on Uno3, customized\./);
});
