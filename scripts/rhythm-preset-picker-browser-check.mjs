import { captureFailure } from './verification-screenshots.mjs';
import assert from 'node:assert/strict';
import { chromium, firefox } from './test-browsers.mjs';
import { hostBuild } from './test-host.mjs';
import { primaryViewports } from './viewport-profiles.mjs';

import { defaultGeneration } from '../src/apps/rhythm-walk/shared/generation.ts';
import { countingExample } from '../src/apps/rhythm-walk/shared/counting-example.ts';
import { buildCountingPlan } from '../src/music/counting/plan.ts';
import { defaultCountingPreferences } from '../src/music/counting/preferences.ts';
import { THEMES } from '../src/shared/theme/registry.ts';
import { evaluateAnswer } from '../src/music/counting/answer.ts';

const host = await hostBuild();
const browser = await ({ chromium, firefox })[process.env.TUNO_BROWSER || 'chromium'].launch();
try {
  const sizes = [...[320, 375, 640, 1280].map(width => ({ width, height: 812 })), ...primaryViewports.map(profile => profile.viewport)];
  const chromebook = primaryViewports[1].viewport;
  const phone = { width: 375, height: 812 };
  const layoutSizes = sizes.filter(s =>
    !(s.width === chromebook.width && s.height === chromebook.height) &&
    !(s.width === phone.width && s.height === phone.height));
  await checkFull(chromebook, false, []);
  await checkFull(phone, true, layoutSizes);
} catch (error) {
  await captureFailure(browser, error);
  throw error;
} finally { await browser.close(); await host.close(); }

async function checkFull({ width, height }, runWorked, extraSizes) {
  const page = await browser.newPage({ viewport: { width, height }, serviceWorkers: 'block' });
  const errors = []; page.on('pageerror', error => errors.push(error.message));
  await page.goto(new URL('/rhythm/?testing=1', host.url).href);
  const read = () => page.evaluate(() => JSON.parse(localStorage.getItem('tuno.rhythm-walk.preferences.v1')).generation);
  let original = await read();
  await page.locator('.count-slot').first().focus(); await page.keyboard.press('1');
  const answer = await page.locator('.count-slot').first().textContent();
  assert.equal(answer, '1');
  const music = () => page.locator('.passage g[data-event]').evaluateAll(nodes => nodes.map(n => [n.dataset.value, n.dataset.kind, n.dataset.dots, n.dataset.start, n.dataset.duration]));
  const passage = await music();
  const exerciseId = () => page.locator('.passage').getAttribute('data-exercise-id');
  const originalId = await exerciseId();
  const dialog = page.getByRole('dialog', { name: 'Choose rhythms', exact: true });
  const open = () => page.getByRole('button', { name: 'Choose rhythms', exact: true }).click();
  const preview = () => dialog.getByRole('button', { name: 'Use these rhythms', exact: true }).click();
  const step = page.getByRole('dialog', { name: 'How to count these rhythms' });
  const use = async () => { await preview(); await step.getByRole('button', { name: 'Start practice' }).click(); };
  const uno = () => dialog.getByRole('tab', { name: 'Uno’s Choice', exact: true }).click();
  await open(); await preview();
  assert.equal(await exerciseId(), originalId, 'Preview retains the exercise');
  await step.getByRole('button', { name: 'Back', exact: true }).click();
  await dialog.getByRole('button', { name: 'Cancel', exact: true }).click();
  assert.equal(await page.locator('.count-slot').first().textContent(), answer);
  assert.doesNotMatch(await page.locator('.exercise-summary').textContent(), /Pending settings/);
  original = await read();
  await open(); await uno();
  assert.equal(await dialog.locator('.rhythm-preset-card').count(), 5);
  const boxes = await dialog.locator('.rhythm-preset-card').evaluateAll(nodes => nodes.map(n => { const r = n.getBoundingClientRect(); return { x: r.x, right: r.right, y: r.y, bottom: r.bottom }; }));
  assert.ok(boxes.every((b, i) => b.x === boxes[0].x && b.right === boxes[0].right && (!i || b.y >= boxes[i - 1].bottom)), 'one column at every width');
  assert.equal(await dialog.evaluate(d => d.scrollWidth <= d.clientWidth + 1), true);
  await dialog.getByRole('button', { name: 'Uno3', exact: true }).click();
  assert.deepEqual(await read(), original, 'selection remains a draft');
  await dialog.getByRole('button', { name: 'Cancel', exact: true }).click();
  assert.deepEqual(await read(), original, 'Cancel discards selection');
  assert.deepEqual(await music(), passage, 'Cancel preserves the score');
  assert.equal(await page.locator('.count-slot').first().textContent(), answer, 'Cancel preserves the answer');
  await open(); await uno();
  await dialog.getByRole('button', { name: 'Uno3', exact: true }).click(); await use();
  assert.equal((await read()).teachingPreset.id, 'uno-3');
  assert.equal((await read()).teachingPreset.customized, false);
  assert.notEqual(await exerciseId(), originalId, 'Start practice generates a new exercise');
  assert.equal(await page.locator('.count-slot').first().textContent(), '·', 'new exercise clears the prior answer');
  assert.match(await page.locator('.exercise-summary').textContent(), /Current exercise: Uno3/);
  assert.doesNotMatch(await page.locator('.exercise-summary').textContent(), /Pending settings/);
  const summary = await page.locator('.rhythm-preset-trigger .config-detail').textContent();
  assert(summary.startsWith('Uno3 · '));
  assert(summary.includes(await page.locator('.plan-measure').count() + ' bar'));
  const firstId = await exerciseId();
  await page.locator('.count-slot').first().focus(); await page.keyboard.press('1');
  await open(); await use();
  const appliedId = await exerciseId();
  assert.notEqual(appliedId, firstId, 'Start practice always creates a fresh exercise');
  await page.locator('.count-slot').first().focus(); await page.keyboard.press('1');
  assert.equal(await page.locator('.count-slot').first().textContent(), answer);
  await open();
  assert.equal(await dialog.getByRole('button', { name: 'Uno3', exact: true }).getAttribute('aria-pressed'), 'true');
  await dialog.getByRole('button', { name: 'Customize Uno4', exact: true }).click();
  assert.equal(await dialog.getByRole('tab', { name: 'Custom', exact: true }).getAttribute('aria-selected'), 'true');
  assert.match(await dialog.locator('.rhythm-preset-panel > .setting-hint').textContent(), /^Uno4, unchanged\./);
  assert.equal(await dialog.locator('[data-setting="ties"]').isChecked(), true);
  await dialog.locator('[data-setting="ties"]').uncheck();
  await preview();
  await step.getByRole('button', { name: 'Back', exact: true }).click();
  assert.equal(await dialog.locator('[data-setting="ties"]').isChecked(), false);
  await page.keyboard.press('Escape');
  assert.equal((await read()).teachingPreset.id, 'uno-3');
  assert.equal(await exerciseId(), appliedId, 'Escape preserves the exercise');
  assert.equal(await page.locator('.count-slot').first().textContent(), answer);
  await open();
  await dialog.getByRole('tab', { name: 'UIL Sight Reading', exact: true }).click();
  assert.equal(await dialog.locator('.rhythm-preset-card').count(), 4);
  const generalFigures = await dialog.locator('[data-preset-id="uil-1"] .rhythm-preset-symbol').count();
  await dialog.getByRole('combobox', { name: 'UIL instrument scope', exact: true }).selectOption('percussion');
  assert.ok(await dialog.locator('[data-preset-id="uil-1"] .rhythm-preset-symbol').count() > generalFigures);
  await dialog.getByRole('button', { name: 'UIL I', exact: true }).click(); await use();
  assert.equal((await read()).teachingPreset.scope, 'percussion');
  // Looking at Custom, by mouse, keyboard or pencil, is not an edit.
  const level = await read();
  const hint = dialog.locator('.rhythm-preset-panel > .setting-hint');
  for (const visit of [
    () => dialog.getByRole('tab', { name: 'Custom', exact: true }).click(),
    async () => { await dialog.getByRole('tab', { name: 'UIL Sight Reading', exact: true }).focus(); await page.keyboard.press('ArrowRight'); },
    async () => { await dialog.getByRole('button', { name: 'Customize UIL I', exact: true }).focus(); await page.keyboard.press('Enter'); },
  ]) {
    await open(); await visit();
    const tab = dialog.getByRole('tab', { name: 'Custom', exact: true });
    assert.equal(await tab.getAttribute('aria-selected'), 'true');
    assert.ok(await tab.evaluate(node => node === document.activeElement), 'focus follows to the Custom tab');
    assert.match(await hint.textContent(), /^UIL I, unchanged\./);
    assert.equal(await dialog.evaluate(d => d.scrollWidth <= d.clientWidth + 1), true);
    await use();
    assert.deepEqual(await read(), level, 'visiting Custom keeps the level and its rules');
  }
  await open();
  if (!runWorked) await checkSelectedCard(page);
  await dialog.getByRole('tab', { name: 'Custom', exact: true }).click();
  const ties = dialog.locator('[data-setting="ties"]');
  await ties.focus(); await page.keyboard.press('Space');
  assert.match(await hint.textContent(), /^Based on UIL I, customized\./);
  assert.ok(await ties.evaluate(node => node === document.activeElement), 'an edit keeps focus');
  await dialog.locator('[name="exercise-length"][value="3"]').check();
  assert.ok(await dialog.getByRole('button', { name: 'Use these rhythms', exact: true }).isEnabled());
  assert.match(await hint.textContent(), /^Based on UIL I, customized\./);
  await dialog.getByRole('button', { name: 'Cancel', exact: true }).click();
  assert.deepEqual(await read(), level);
  await open();
  await dialog.getByRole('tab', { name: 'Custom', exact: true }).click();
  await dialog.locator('[data-meter]:checked').uncheck();
  assert.equal(await dialog.getByRole('button', { name: 'Use these rhythms', exact: true }).isDisabled(), true);
  await dialog.getByRole('button', { name: 'Cancel rhythm selection', exact: true }).click();
  assert.equal((await read()).teachingPreset.customized, false);
  await page.reload();
  assert.equal((await read()).teachingPreset.id, 'uil-1');
  await open();
  assert.equal(await dialog.getByRole('combobox', { name: 'UIL instrument scope', exact: true }).inputValue(), 'percussion');
  await dialog.getByRole('tab', { name: 'Custom', exact: true }).focus();
  await page.keyboard.press('Home');
  assert.equal(await dialog.getByRole('tab', { name: 'Uno’s Choice', exact: true }).getAttribute('aria-selected'), 'true');
  await page.keyboard.press('Escape');
  // Uno1 and Custom with the same vocabulary must teach the same passage.
  await open(); await uno();
  await dialog.getByRole('button', { name: 'Uno1', exact: true }).click();
  await preview();
  const sample = step.locator('.counting-preview-strip');
  const notation = () => sample.locator('[data-event]').evaluateAll(nodes => nodes.map(n => n.outerHTML));
  const presetMusic = await notation();
  assert.ok(await step.locator('.rest-style-field').isVisible());
  assert.equal(await sample.locator('input, button, [tabindex], .active-count').count(), 0);
  const back = () => step.getByRole('button', { name: 'Back', exact: true }).click();
  await back();
  await dialog.getByRole('tab', { name: 'Custom', exact: true }).click();
  await preview();
  assert.deepEqual(await notation(), presetMusic);
  await back();
  await dialog.locator('[data-ingredient="quarter-rest"]').uncheck();
  await preview();
  const beginner = await notation();
  assert.deepEqual(await sample.locator('[data-example-count]').allTextContents(), ['1', '2', '3', '4']);
  assert.equal(await sample.locator('[data-connection]').count(), 1);
  assert.deepEqual(await step.locator('.settings-pill-field:visible legend').allTextContents(), ['Long Notes', 'Connecting line']);
  await step.locator('[data-subdivision-style="none"]').check();
  assert.deepEqual(await notation(), beginner);
  assert.equal(await sample.locator('[data-example-count]').count(), 3);
  await back();
  assert.equal(await dialog.locator('[data-ingredient="quarter-rest"]').isChecked(), false);
  await preview();
  assert.equal(await step.locator('[data-subdivision-style="none"]').isChecked(), true);
  await step.getByRole('button', { name: 'Start practice' }).click();
  assert.equal((await read()).teachingPreset.customized, true);
  assert.doesNotMatch(await page.locator('#style-detail').innerText(), /[+&]|te/);
  assert.ok((await music()).every(([type, kind]) => ['quarter', 'half'].includes(type) && kind === 'note'));
  const current = await exerciseId();
  await page.locator('.count-slot').first().focus(); await page.keyboard.press('1');
  const style = page.getByRole('button', { name: 'Counting style', exact: true });
  await style.click();
  await page.locator('[data-subdivision-style="above"]').check();
  await page.getByRole('button', { name: 'Cancel', exact: true }).click();
  assert.equal(await exerciseId(), current);
  assert.equal(await page.locator('.count-slot').first().textContent(), '1');
  assert.ok(await style.evaluate(b => b === document.activeElement));
  await style.click();
  assert.equal(await page.locator('[data-subdivision-style="none"]').isChecked(), true);
  await page.keyboard.press('Escape');
  if (runWorked) await checkWorkedAnswers(page);
  console.log(`Preset picker passed at ${width}×${height}`);
  for (const { width: w, height: h } of extraSizes) {
    await page.setViewportSize({ width: w, height: h });
    await open(); await uno();
    assert.equal(await dialog.locator('.rhythm-preset-card').count(), 5);
    const cardBoxes = await dialog.locator('.rhythm-preset-card').evaluateAll(nodes => nodes.map(n => { const r = n.getBoundingClientRect(); return { x: r.x, right: r.right, y: r.y, bottom: r.bottom }; }));
    assert.ok(cardBoxes.every((b, i) => b.x === cardBoxes[0].x && b.right === cardBoxes[0].right && (!i || b.y >= cardBoxes[i - 1].bottom)), 'one column at every width');
    assert.equal(await dialog.evaluate(d => d.scrollWidth <= d.clientWidth + 1), true);
    await dialog.getByRole('tab', { name: 'Custom', exact: true }).click();
    assert.equal(await dialog.evaluate(d => d.scrollWidth <= d.clientWidth + 1), true);
    await dialog.getByRole('button', { name: 'Cancel', exact: true }).click();
    console.log(`Preset picker layout passed at ${w}×${h}`);
  }
  assert.deepEqual(errors, []);
  await page.close();
}

// Every part of the selected level must be readable against its fill, in every theme.
async function checkSelectedCard(page) {
  for (const { id } of THEMES) {
    const ratios = await page.evaluate(theme => {
      const root = document.documentElement, previous = root.dataset.theme;
      root.dataset.theme = theme;
      const context = document.createElement('canvas').getContext('2d', { willReadFrequently: true });
      const luminance = color => {
        context.fillStyle = color; context.fillRect(0, 0, 1, 1);
        const [r, g, b] = [...context.getImageData(0, 0, 1, 1).data].map(v => (v /= 255) <= 0.04045 ? v / 12.92 : ((v + 0.055) / 1.055) ** 2.4);
        return 0.2126 * r + 0.7152 * g + 0.0722 * b;
      };
      const card = document.querySelector('.rhythm-preset-card.is-selected');
      const fill = luminance(getComputedStyle(card.querySelector('.rhythm-preset-select')).backgroundColor);
      const result = ['heading', 'check', 'symbol', 'meta', 'edit'].map(part => {
        const ink = luminance(getComputedStyle(card.querySelector('.rhythm-preset-' + part)).color);
        return [part, (Math.max(ink, fill) + 0.05) / (Math.min(ink, fill) + 0.05)];
      });
      if (previous) root.dataset.theme = previous; else delete root.dataset.theme;
      return result;
    }, id);
    for (const [part, ratio] of ratios) assert.ok(ratio >= 4.5, `${id} ${part}: ${ratio.toFixed(2)}:1`);
  }
}

// Read the actual SVG answers, including the marks around each inferred unit.
// Grade those values with the same evaluator that checks student submissions.
async function checkWorkedAnswers(page) {
  const key = 'tuno.rhythm-walk.preferences.v1';
  for (const config of [
    {ingredients:['quarter','half']},
    {ingredients:['quarter','quarter-rest','eighth']},
    {ingredients:['quarter','sixteenth']},
    {ingredients:['quarter','eighth','dotted-quarter']},
    {ingredients:['quarter'],ties:true},
    {ingredients:['quarter','eighth'],ties:true},
    {ingredients:['quarter','triplet-eighth']},
    {ingredients:['eighth','dotted-quarter','eighth-rest'],meters:['6/8']},
  ]) {
    const generation = { ...defaultGeneration(), ...config };
    const counting = { ...defaultCountingPreferences, dotted:true, vocabulary:'syllables' };
    await page.evaluate(({key,generation,counting}) => localStorage.setItem(key,
      JSON.stringify({version:1,generation,counting})), {key,generation,counting});
    await page.reload();
    await page.getByRole('button',{name:'Counting style',exact:true}).click();
    const { source, options } = countingExample(generation);
    const plan = buildCountingPlan(source, counting);
    const sample = page.locator('.counting-preview-strip');
    const answer = await sample.evaluate(strip => ({
      counts: Object.fromEntries([...strip.querySelectorAll('[data-example-count]')].map(el => [el.dataset.exampleCount, el.textContent])),
      units: Object.fromEntries([...strip.querySelectorAll('[data-example-unit]')].map(el =>
        [el.dataset.exampleUnit, {restMarked:el.textContent.includes('('),durationIndicated:!!el.querySelector('[data-connection]')}]))
    }));
    for (const result of Object.values(evaluateAnswer(plan,answer))) assert.notEqual(result.verdict,'incorrect');
    assert.equal(await page.locator('.counting-style-field').isVisible(),options.vocabulary);
    assert.equal(await page.locator('.rest-style-field').isVisible(),options.rests);
    assert.equal(await page.locator('.dotted-subdivision-field').isVisible(),options.dotted);
    assert.equal(await page.locator('.subdivision-position-field').isVisible(),options.long);
    assert.equal(await page.locator('.connection-position-field').isVisible(),options.long || options.dotted);
    if (options.sixteenths) {
      assert.deepEqual(await page.locator('.counting-style-field input').evaluateAll(inputs => inputs.map(i => i.getAttribute('aria-label'))),
        ['1 e & a','1 e + a','1 ti te ta']);
    }
    await page.getByRole('button',{name:'Cancel',exact:true}).click();
    await page.waitForURL(url => !url.hash);
  }
}
