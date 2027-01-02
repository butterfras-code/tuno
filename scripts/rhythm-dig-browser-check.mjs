/** The dig: choosing Uno234's rhythms by digging down to them. */
import assert from 'node:assert/strict';
import { chromium, firefox } from './test-browsers.mjs';
import { names, community } from './built-brand.mjs';
import { hostBuild } from './test-host.mjs';
import { primaryViewports } from './viewport-profiles.mjs';
import { captureFailure } from './verification-screenshots.mjs';

const host = await hostBuild();
const browser = await ({ chromium, firefox })[process.env.TUNO_BROWSER || 'chromium'].launch();
const key = 'tuno.rhythm-walk.preferences.v1';

/** Input reaches Firefox pages a moment after the click call returns. */
async function soon(read, expected) {
  for (let i = 0; i < 80; i++) {
    const now = await read(); if (expected instanceof RegExp ? expected.test(now) : now === expected) return;
    await new Promise(done => setTimeout(done, 50));
  }
  const now = await read(); if (expected instanceof RegExp) assert.match(now, expected); else assert.equal(now, expected);
}
async function visit({ viewport = { width: 1366, height: 650 }, saved, motion = 'reduce', path = '/rhythm/' } = {}) {
  const context = await browser.newContext({ viewport, reducedMotion: motion, serviceWorkers: 'block' });
  if (saved) await context.addInitScript(([k, v]) => { if (!sessionStorage.seeded) { sessionStorage.seeded = 1; localStorage.setItem(k, v); } }, [key, JSON.stringify(saved)]);
  const page = await context.newPage(); page.setDefaultTimeout(8000);
  const errors = []; page.on('pageerror', error => errors.push(error.message));
  await page.goto(new URL(path, host.url).href);
  // Late letters and pictures move the page under a tap.
  await page.evaluate(async () => { await document.fonts.ready; await Promise.all([...document.images].filter(i => i.offsetParent).map(i => i.decode().catch(() => {}))); await new Promise(done => requestAnimationFrame(() => requestAnimationFrame(done))); });
  const dig = page.locator('#rhythm-dig'), hole = page.getByRole('slider', { name: 'Rhythm level' });
  return {
    page, dig, hole, errors,
    find: name => dig.getByRole('button', { name, exact: true }),
    start: async () => {
      const small = await page.evaluate(() => matchMedia('(max-width:700px)').matches);
      await dig.getByRole('button', { name: small ? `Start ${await dig.locator('.dig-sentence strong').textContent()}` : 'Start Practice', exact: true }).click();
    },
    chip: page.getByRole('button', { name: /^Change rhythms: / }),
    stored: () => page.evaluate(k => JSON.parse(localStorage.getItem(k)), key),
    exercise: () => page.locator('.passage').getAttribute('data-exercise-id'),
    name: () => dig.locator('.dig-sentence strong').textContent(),
    said: () => dig.locator('.dig-said').textContent(),
    async close() { assert.deepEqual(errors, []); await context.close(); },
  };
}

const who = names.character;
const checks = {
  async 'a newcomer lands on the dig at the second layer, then goes straight to music'() {
    const v = await visit();
    await soon(v.name, `${who}2`); assert.equal(await v.hole.getAttribute('aria-valuenow'), '2');
    const width = () => v.dig.locator('.dig-digger').evaluate(n => n.getBoundingClientRect().width);
    const full = await width();
    await v.hole.press('Home');
    assert.equal(await width(), full, 'The pair stays full size in shallow dirt');
    await v.hole.press('ArrowDown');
    assert.equal(await v.page.locator('.passage').isVisible(), false);
    assert.equal(await v.dig.evaluate(node => node.getAnimations({ subtree: true }).length), 0, 'Reduced motion stops every animation');
    assert.equal(await v.dig.getByRole('button', { name: 'Back to your rhythm' }).isVisible(), false);
    await v.start();
    await v.page.locator('.passage').waitFor(); assert.equal(await v.dig.isVisible(), false);
    const saved = await v.stored(); assert.equal(saved.generation.teachingPreset.id, 'uno-2');
    await v.page.reload(); await v.page.locator('.passage').waitFor();
    assert.equal(await v.dig.isVisible(), false, 'The dig shows once');
    await v.close();
  },
  async 'scoops, chevrons, layers and keys all move the hole, and the text says so'() {
    const v = await visit(), box = await v.hole.boundingBox();
    const tapUno = async () => { const b = await v.page.locator('.dig-digger').boundingBox(); await v.page.mouse.click(b.x + b.width / 2, b.y + b.height * .75); };
    await v.page.evaluate(() => document.querySelector('.dig-digger').scrollIntoView({ block: 'nearest' }));
    await tapUno(); await soon(v.said, `2 more scoops to ${who}3.`);
    await tapUno(); await tapUno(); await soon(v.name, `${who}3`); await soon(v.said, /dug down to .*3/);
    await v.page.locator('.dig-up').click(); await soon(v.name, `${who}2`); await soon(v.said, /^\S+ and \S+ helped .* up to .*2\.$/);
    await v.page.locator('.dig-down').click(); await soon(v.name, `${who}3`);
    await v.find(`Dig to ${who}5`).click(); await soon(v.name, `${who}5`);
    await v.hole.focus(); await v.page.keyboard.press('Home'); await soon(v.name, `${who}1`);
    await v.page.keyboard.press('ArrowDown'); assert.equal(await v.hole.getAttribute('aria-valuetext'), `${who}2`);
    assert.ok(box.width > 60);
    await v.close();
  },
  async 'a pull digs, and Start steps aside on a phone and comes back'() {
    const v = await visit({ viewport: { width: 390, height: 844 }, motion: 'no-preference' });
    const start = v.dig.locator('.dig-start');
    await v.page.evaluate(() => scrollTo(0, 9999));
    const b = await v.page.locator('.dig-digger').boundingBox(), x = b.x + b.width / 2, y = b.y + b.height * .75;
    await v.page.mouse.move(x, y); await v.page.mouse.down(); await v.page.mouse.move(x, y + 60, { steps: 5 }); await v.page.mouse.move(x, y + 110, { steps: 5 });
    await soon(() => start.evaluate(n => n.classList.contains('is-aside')), true);
    await v.page.mouse.up();
    await v.page.waitForFunction(() => !document.querySelector('.dig-start').classList.contains('is-aside'));
    await v.page.waitForFunction(() => /[34]/.test(document.querySelector('.dig-sentence strong').textContent) && /dug down/.test(document.querySelector('.dig-said').textContent));
    await v.close();
  },
  async 'tunnels make a custom mix, Undo clears it, and one time signature stays'() {
    const v = await visit({ motion: 'no-preference' });
    await v.find('Ties').click(); await soon(v.name, `${who}2 custom`); assert.equal(await v.find('Ties').getAttribute('aria-pressed'), 'true');
    await v.page.waitForFunction(neutral => {
      const pair = document.querySelector('.dig-digger');
      if (document.querySelector('.dig-runner').hidden) return false;
      if (neutral) return pair.hidden;
      const ink = x => pair.getContext('2d').getImageData(x, 0, pair.width / 3, pair.height).data.some(Boolean);
      return !pair.hidden && ink(0) && !ink(pair.width * 2 / 3);
    }, community);
    await v.page.waitForFunction(() => document.querySelector('.dig-runner').hidden && !document.querySelector('.dig-digger').hidden);
    await v.start(); await v.page.locator('.passage').waitFor();
    assert.equal((await v.stored()).generation.ties, true);
    assert.equal(await v.chip.locator('.dig-chip-name').textContent(), `${who}2 custom`);
    await v.chip.click(); await soon(v.name, `${who}2 custom`);
    await v.dig.getByRole('button', { name: 'Undo my changes' }).click(); await soon(v.name, `${who}2`);
    await v.dig.locator('[data-key="meter:4/4"]').click(); await soon(v.said, /Keep at least one time signature/);
    await v.close();
  },
  async 'going back and changing nothing keeps the exercise and its answers'() {
    const v = await visit(); await v.start();
    await v.page.locator('.count-slot').first().focus(); await v.page.keyboard.press('1');
    const id = await v.exercise();
    const kept = async () => { assert.equal(await v.exercise(), id); assert.equal(await v.page.locator('.count-slot').first().textContent(), '1'); assert.equal(new URL(v.page.url()).hash, ''); };
    await v.chip.click(); await v.dig.getByRole('button', { name: 'Keep Practicing' }).click(); await v.page.waitForFunction(() => !location.hash); await kept();
    await v.chip.click(); await v.dig.getByRole('button', { name: 'Back to your rhythm' }).click(); await v.page.waitForFunction(() => !location.hash); await kept();
    await v.chip.click(); await v.page.goBack(); await v.page.locator('.passage').waitFor(); await kept();
    await v.chip.click(); await v.find(`Dig to ${who}3`).click(); await v.start(); await v.page.waitForFunction(() => !location.hash);
    assert.notEqual(await v.exercise(), id);
    await v.close();
  },
  async 'Custom has groups instead of levels, and one tap digs or buries'() {
    const v = await visit({ motion: 'no-preference' }), pill = name => v.dig.locator('.dig-pill').getByRole('button', { name, exact: true });
    assert.ok(await v.dig.locator('.dig-window .dig-pill').isVisible(), 'The pill stands over the yard');
    await pill('Custom').click(); await soon(v.name, 'Custom');
    assert.deepEqual(await v.dig.locator('.dig-rows [role=group]').evaluateAll(all => all.map(n => n.getAttribute('aria-label'))), ['Notes', 'Dotted notes', 'Rests', 'Sixteenths', 'Ties and syncopation', 'Time signatures']);
    assert.equal(await v.hole.count(), 0); assert.equal(await v.dig.locator('button.dig-layer, .dig-grip:visible').count(), 0, 'No depth to change');
    assert.equal(await v.dig.locator('[data-key]').count(), 25);
    assert.equal(await v.find('Eighth notes').getAttribute('aria-pressed'), 'true', 'It starts with what was dug out');
    const tunnels = () => v.dig.locator('.dig-tunnels').first().locator('path').count();
    const starting = await v.dig.locator('.dig-find[aria-pressed=true]').count();
    assert.equal(await tunnels(), starting);
    await v.find('Syncopation').press('Enter'); await soon(v.said, `${who} dug out syncopation.`);
    await v.page.waitForFunction(count => document.querySelector(".dig-tunnels").querySelectorAll("path").length === count, starting + 1);
    await v.page.waitForFunction(() => document.querySelector('.dig-runner').hidden);
    assert.equal(await tunnels(), starting + 1, 'The new branch stays open when the dog returns');
    await v.find('Half notes').click(); await soon(v.said, `${who} buried half notes.`);
    await v.page.waitForFunction(() => document.querySelector('.dig-runner').hidden);
    await v.page.waitForFunction(() => ['rule:syncopation', 'ingredient:half', 'rule:ties'].map(k => getComputedStyle(document.querySelector(`[data-key="${k}"]`)).opacity).join() === '1,1,1'
      && getComputedStyle(document.querySelector('[data-key="rule:syncopation"]'), '::after').opacity === '1' && getComputedStyle(document.querySelector('[data-key="ingredient:half"]'), '::after').opacity === '0');
    assert.equal(await tunnels(), starting, 'Burying a first-row note closes its branch');
    await v.find('4/4 time').click();
    while (await v.dig.locator('[data-key^="meter:"][aria-pressed=true]').count() > 1) await v.dig.locator('[data-key^="meter:"][aria-pressed=true]').last().click();
    await v.dig.locator('[data-key^="meter:"][aria-pressed=true]').click(); await soon(v.said, /Keep at least one time signature/);
    await pill(`${who}’s Choice`).click(); await soon(v.name, `${who}2`); assert.equal(await v.find('Syncopation').getAttribute('aria-pressed'), 'false');
    await pill('Custom').click(); assert.equal(await v.find('Syncopation').getAttribute('aria-pressed'), 'true', 'Custom kept its own choices');
    await v.start(); await v.page.locator('.passage').waitFor();
    const { generation } = await v.stored(); assert.equal(generation.teachingPreset, undefined); assert.equal(generation.syncopation, true); assert.ok(!generation.ingredients.includes('half'));
    await v.page.reload(); await v.page.locator('.passage').waitFor(); assert.equal(await v.chip.locator('.dig-chip-name').textContent(), 'Custom');
    await v.chip.click(); await soon(v.name, 'Custom'); assert.equal(await v.find('Syncopation').getAttribute('aria-pressed'), 'true');
    for (const key of await v.dig.locator('[data-key^="ingredient:"][aria-pressed=true]').evaluateAll(all => all.map(n => n.dataset.key))) await v.dig.locator(`[data-key="${key}"]`).click();
    await soon(() => v.dig.locator('.dig-problem').textContent(), /Not enough|needs at least/); assert.ok(await v.dig.locator('.dig-start').isDisabled());
    await v.dig.getByRole('button', { name: 'Undo my changes' }).click(); await v.dig.getByRole('button', { name: 'Keep Practicing' }).waitFor();
    await v.close();
  },
  async 'the yard keeps its place and size on every pill'() {
    await Promise.all([...primaryViewports.map(p => p.viewport), { width: 360, height: 640 }].map(async viewport => {
      const v = await visit({ viewport }), seen = [];
      for (const name of [`${who}’s Choice`, 'UIL', 'Custom', 'UIL', `${who}’s Choice`]) {
        await v.dig.locator('.dig-pill').getByRole('button', { name, exact: true }).click();
        await v.page.evaluate(() => new Promise(done => requestAnimationFrame(() => requestAnimationFrame(done))));
        seen.push(await v.dig.evaluate(node => { const box = q => node.querySelector(q).getBoundingClientRect(), yard = box('.dig-yard'), pill = box('.dig-pill'), hole = box('.dig-digger');
          return { top: Math.round(box('.dig-window').top + scrollY), height: Math.round(yard.height), pill: Math.round(pill.left), clear: pill.left > hole.right || pill.bottom < hole.top, inside: pill.left >= yard.left && pill.right <= yard.right,
            over: document.documentElement.scrollWidth - innerWidth, spill: Math.max(...[...node.querySelectorAll('.dig-find')].map(n => Math.max(n.getBoundingClientRect().right - yard.right, n.getBoundingClientRect().bottom - yard.bottom))) > 0,
            small: [...node.querySelectorAll('.dig-find, .dig-pill button')].filter(n => n.offsetHeight < 44 || n.offsetWidth < 44).length }; }));
      }
      for (const now of seen) assert.deepEqual(now, { ...seen[0], clear: true, inside: true, over: 0, spill: false, small: 0 }, JSON.stringify(viewport));
      await v.close();
    }));
  },
  async 'UIL layers keep official figures and any allowed time signatures'() {
    const v = await visit(); await v.dig.getByRole('button', { name: 'UIL', exact: true }).click();
    await v.find('Dig to UIL III').click(); await soon(v.name, /UIL III/);
    await v.dig.locator('[data-key^="figure:"][aria-pressed=true]').first().click(); await soon(v.said, /official figures/);
    await v.dig.locator('[data-key="meter:3/4"]').click();
    assert.doesNotMatch(await v.name(), /custom/i);
    await v.start(); await v.page.locator('.passage').waitFor();
    const { generation } = await v.stored(); assert.equal(generation.teachingPreset.id, 'uil-3'); assert.equal(generation.teachingPreset.customized, false);
    await v.page.reload(); await v.page.locator('.passage').waitFor();
    assert.deepEqual((await v.stored()).generation, generation);
    await v.close();
  },
  async 'a UIL level takes in extra notes, and says it goes beyond the official figures'() {
    const v = await visit(); await v.dig.getByRole('button', { name: 'UIL', exact: true }).click();
    await v.hole.press('End'); await soon(v.name, 'UIL IV'); assert.equal(await v.hole.getAttribute('aria-valuemax'), '3');
    await v.find('Ties').click(); await soon(v.name, 'UIL IV custom'); assert.match(await v.said(), /beyond the official figures/);
    await v.find('Ties').click(); await soon(v.name, 'UIL IV');
    await v.hole.press('Home'); await v.find('Dotted quarter and eighth note').click(); await soon(v.name, 'UIL I–II custom');
    await v.start(); await v.page.locator('.passage').waitFor();
    const { generation } = await v.stored(); assert.equal(generation.teachingPreset.id, 'uil-1'); assert.equal(generation.teachingPreset.customized, true);
    assert.ok(generation.ingredients.includes('dotted-quarter')); assert.equal(generation.figureProfile, undefined);
    await v.page.reload(); await v.chip.click(); await soon(v.name, 'UIL I–II custom');
    await v.dig.getByRole('button', { name: 'Undo my changes' }).click(); await soon(v.name, 'UIL I–II');
    await v.close();
  },
  async 'counts and symbols cycle in place, and dismissing the selector keeps the last choice'() {
    for (const viewport of [...primaryViewports.map(p => p.viewport), { width: 360, height: 640 }, { width: 320, height: 568 }]) {
      const v = await visit({ viewport });
      const panel = v.dig.locator('.dig-counting'), pick = panel.locator('.dig-part');
      const zone = part => v.dig.locator(`.dig-zone:not(.dig-symbol)[data-part="${part}"]`).first();
      const selected = () => panel.locator('.dig-options [aria-pressed=true]').textContent();
      const top = () => v.dig.locator('.dig-yard').evaluate(node => node.getBoundingClientRect().top + scrollY);
      const before = await top(), counts = () => v.dig.locator('.counting-preview-strip').getAttribute('aria-label');
      const original = await counts();
      await zone('syllable').press('Enter'); await soon(() => pick.inputValue(), 'syllable');
      await soon(selected, '&');
      await v.page.keyboard.press('Space'); await soon(selected, 'te');
      await v.page.keyboard.press('Escape'); await panel.waitFor({ state: 'hidden' });
      assert.ok(await zone('syllable').evaluate(node => node === document.activeElement));
      assert.notEqual(await counts(), original);
      await zone('syllable').click(); await soon(counts, original);
      await v.dig.locator('.dig-top').click({ position: { x: 3, y: 3 } });
      const half = v.dig.locator('.dig-symbol[data-part=long]').first();
      for (const label of ['Below', 'Level', 'Off', 'Above']) {
        await half.click(); await soon(selected, label);
        assert.equal(await pick.inputValue(), 'long');
        assert.equal(await top(), before);
      }
      await v.dig.locator('.dig-symbol[data-part=rest]').first().click();
      await soon(() => pick.inputValue(), 'rest');
      const slash = await counts();
      await v.dig.locator('.dig-top').click({ position: { x: 3, y: 3 } }); await panel.waitFor({ state: 'hidden' });
      assert.equal(await counts(), slash);
      await zone('rest').click(); await soon(selected, 'Blank');
      await zone('rest').click(); await soon(counts, original);
      for (const name of ['Off', 'Above', 'Below', 'Beside']) {
        await zone('line').click(); await panel.waitFor();
        assert.equal(await pick.inputValue(), 'line');
        assert.equal(await top(), before);
        assert.ok(await panel.evaluate(node => {
          const paper = node.parentElement.getBoundingClientRect(), box = node.getBoundingClientRect();
          const note = node.parentElement.querySelector('[data-hollow=true]').getBoundingClientRect();
          return box.bottom < note.top && box.left >= paper.left && box.right <= paper.right && box.bottom <= paper.bottom &&
            [...node.querySelectorAll('button,select')].every(b => b.offsetWidth >= 44 && b.offsetHeight >= 44 && b.scrollWidth <= b.clientWidth);
        }), JSON.stringify(viewport));
        await panel.getByRole('button', { name, exact: true }).click();
        await panel.waitFor({ state: 'hidden' });
        assert.equal(await v.dig.locator('.dig-example').evaluate(node => node.querySelector('[data-connection]')?.getAttribute('data-connection') ?? null), name === 'Off' ? null : name.toLowerCase());
      }
      await v.find('Counting options').click(); await soon(() => pick.inputValue(), 'style');
      await panel.getByRole('button', { name: 'Numbers and ampersand' }).click();
      await panel.waitFor({ state: 'hidden' }); assert.notEqual(await counts(), original);
      await v.start(); await v.page.locator('.passage').waitFor();
      await v.close();
    }
  },
  async 'a shared link opens its exercise with a way to change it'() {
    const v = await visit(); await v.find(`Dig to ${who}3`).click();
    await v.page.getByRole('button', { name: /Share activity/ }).first().click();
    const link = await v.page.locator('dialog[open] input[readonly], dialog[open] textarea').first().inputValue();
    const other = await visit({ path: link.replace(new URL(link).origin, '') });
    await other.page.locator('.passage').waitFor(); assert.equal(await other.dig.isVisible(), false);
    await other.chip.click(); assert.equal(await other.name(), `${who}3`);
    await other.close(); await v.close();
  },
  async 'the whole example is drawn at every level and size, with a triplet’s 3'() {
    const sizes = [...primaryViewports.map(p => p.viewport), { width: 390, height: 844 }, { width: 1440, height: 900 }];
    await Promise.all(sizes.map(async viewport => {
      const v = await visit({ viewport }), cut = [];
      let threes = 0;
      for (const set of [who, 'UIL']) {
        if (set === 'UIL') await v.dig.getByRole('button', { name: 'UIL', exact: true }).click();
        await v.hole.press('Home');
        for (let level = 1, last = Number(await v.hole.getAttribute('aria-valuemax')); level <= last; level++) {
          await soon(() => v.hole.getAttribute('aria-valuenow'), String(level));
          const seen = await v.dig.locator('.dig-example').evaluate(example => {
            const pen = document.createElement('canvas').getContext('2d');
            // Browsers disagree on the box around text, so letters are measured by their ink.
            const extent = node => {
              const r = node.getBoundingClientRect();
              if (node.tagName !== 'text' || !node.textContent) return r;
              const css = getComputedStyle(node), at = node.getStartPositionOfChar(0).matrixTransform(node.getScreenCTM()), scale = node.getScreenCTM().a;
              pen.font = `${css.fontStyle} ${css.fontWeight} ${css.fontSize} ${css.fontFamily}`;
              const ink = pen.measureText(node.textContent);
              return { left: r.left, right: r.right, top: at.y - ink.actualBoundingBoxAscent * scale, bottom: at.y + ink.actualBoundingBoxDescent * scale };
            };
            return [...example.querySelectorAll('svg')].flatMap(svg => {
              const box = svg.getBoundingClientRect();
              return [...svg.querySelectorAll('path, text, line, rect, ellipse, circle, polygon')].map(node => {
                const r = extent(node);
                return { what: `${node.tagName} ${node.textContent}`.trim(), three: node.tagName === 'text' && node.textContent === '3' && r.bottom < box.top + box.height / 4,
                  inside: r.top >= box.top - 1 && r.bottom <= box.bottom + 1 && r.left >= box.left - 1 && r.right <= box.right + 1 };
              });
            });
          });
          assert.ok(seen.length); threes += seen.filter(s => s.three).length;
          cut.push(...seen.filter(s => !s.inside).map(s => `${set} ${level}: ${s.what}`));
          if (level < last) await v.hole.press('ArrowDown');
        }
      }
      assert.deepEqual(cut, [], JSON.stringify(viewport)); assert.ok(threes, 'A level shows a triplet');
      await v.close();
    }));
  },
  async 'on an upright phone the example stays in sight as a strip, and a tap goes back to it'() {
    const strip = page => page.evaluate(() => { const node = document.querySelector('.dig-strip'), box = node.getBoundingClientRect(), css = getComputedStyle(node);
      return { shown: css.display !== 'none' && css.visibility === 'visible' && !node.inert && box.top === 0, height: Math.round(box.height) }; });
    for (const [width, height, phone] of [[390, 844, true], [393, 660, true], [360, 600, true], [844, 390, false], [1366, 650, false]]) {
      const v = await visit({ viewport: { width, height } }), yard = () => v.page.evaluate(() => Math.round(document.querySelector('.dig-window').getBoundingClientRect().top + scrollY));
      assert.equal((await strip(v.page)).shown, false, 'Not while the example is in sight'); const was = await yard();
      // Just past the paper's edge, before a note is cut off.
      await v.page.evaluate(() => scrollBy(0, document.querySelector('.dig-paper').getBoundingClientRect().top + 1));
      await v.page.waitForTimeout(100);
      if (!phone) { assert.equal((await strip(v.page)).shown, false, `${width}x${height}`); await v.close(); continue; }
      await soon(async () => (await strip(v.page)).shown, true); assert.equal((await strip(v.page)).height, 88); assert.equal(await yard(), was, 'Nothing below moves');
      assert.ok(await v.page.evaluate(() => Math.min(...[...document.querySelectorAll('.dig-example svg *:not(.dig-zone):not(.dig-ghost)')].filter(n => n.getBoundingClientRect().height).map(n => n.getBoundingClientRect().top)) >= -1), 'It comes before a note is cut off');
      assert.equal(await v.page.locator('.dig-strip .dig-zone').count(), 0);
      const words = q => v.page.locator(q).evaluateAll(all => all.map(n => n.textContent).join(' ')); assert.equal(await words('.dig-strip svg text:not(.dig-ghost)'), await words('.dig-example svg text:not(.dig-ghost)'));
      for (const go of ['tap', 'Enter', 'Space']) {
        await v.page.evaluate(() => scrollTo(0, 400)); await soon(async () => (await strip(v.page)).shown, true);
        const back = v.dig.getByRole('button', { name: 'Back to the counting example' }); if (go === 'tap') await back.click(); else await back.press(go);
        await soon(async () => (await strip(v.page)).shown, false); assert.ok(await v.page.evaluate(() => document.activeElement.matches('.dig-example') && document.querySelector('.dig-paper').getBoundingClientRect().top >= 0), go);
      }
      await v.close();
    }
  },
  async 'digging deeper or adding a note lights what is new in the example and the strip'() {
    for (const motion of ['reduce', 'no-preference']) {
      const v = await visit({ viewport: { width: 390, height: 844 }, motion }), lit = async () => (await Promise.all(['.dig-example', '.dig-strip'].map(q => v.page.locator(`${q} .dig-fresh`).count()))).join();
      const inSight = () => v.page.evaluate(() => ['.dig-example', '.dig-strip-music'].every(q => { const box = document.querySelector(q).getBoundingClientRect(), r = document.querySelector(`${q} .dig-fresh`)?.getBoundingClientRect(); return r && r.left >= box.left - 1 && r.left < box.right - 20; }));
      await v.page.evaluate(() => document.querySelector('.dig-yard').scrollIntoView({ block: 'end' }));
      assert.equal(await lit(), '0,0');
      const b = await v.page.locator('.dig-digger').boundingBox(), x = b.x + b.width / 2, y = b.y + b.height * .75, at = await v.page.evaluate(() => scrollY);
      await v.page.mouse.move(x, y); await v.page.mouse.down(); await v.page.mouse.move(x, y + 75, { steps: 6 });
      await soon(v.name, `${who}3`); await soon(lit, '3,3'); assert.equal(await v.page.evaluate(() => scrollY), at, 'The page holds still during a pull');
      if (motion === 'reduce') assert.equal(await v.dig.evaluate(node => node.getAnimations({ subtree: true }).length), 0);
      await soon(inSight, true); await v.page.mouse.up(); await soon(v.name, `${who}3`);
      const notes = () => v.page.locator('.counting-preview-notation').evaluateAll(bars => bars.map(bar => {
        const copy = bar.cloneNode(true);
        copy.querySelectorAll('[data-example-unit],.dig-zone,.dig-ghost,.dig-fresh').forEach(n => n.remove());
        return copy.innerHTML;
      }).join(''));
      const was = await notes();
      await v.find('Counting options').click(); await v.page.locator('.dig-options button').nth(1).click(); assert.equal(await notes(), was);
      await v.page.waitForTimeout(3100); assert.equal(await lit(), '0,0', 'It goes out by itself');
      await v.page.locator('.dig-up').click(); await soon(v.name, `${who}2`); assert.equal(await lit(), '0,0', 'Going up adds nothing');
      await v.find('Ties').click(); await soon(lit, '1,1'); await soon(inSight, true);
      await v.find('Ties').click(); await soon(lit, '0,0');
      await v.close();
    }
  },
  async 'a note that cannot fit says so once, without moving the yard'() {
    for (const viewport of [{ width: 360, height: 640 }, { width: 390, height: 844 }, { width: 1366, height: 650 }]) {
      const v = await visit({ viewport }), top = () => v.page.evaluate(() => Math.round(document.querySelector('.dig-window').getBoundingClientRect().top + scrollY));
      const words = () => v.page.locator('.dig-strip-words').textContent(), was = await top();
      await v.hole.press('Home'); await soon(v.name, `${who}1`);
      await v.find('Dotted quarter notes').click();
      await soon(v.said, 'That can’t fit yet. Add eighth notes to use it.'); assert.equal(await words(), `${who} dug out dotted quarter notes. That can’t fit yet. Add eighth notes to use it.`);
      assert.equal(await v.dig.getByRole('status').filter({ hasText: 'can’t fit' }).count(), 1); assert.equal(await v.page.locator('.dig-strip-words').getAttribute('aria-hidden'), 'true');
      assert.equal(await top(), was, JSON.stringify(viewport)); await soon(words, ''); assert.equal(await top(), was);
      await v.find('Half rests').click(); await soon(v.said, 'That needs at least 4 measures.'); assert.equal(await top(), was);
      // With too few notes left, the strip gives the reason and keeps it.
      for (const key of await v.dig.locator('[data-key^="ingredient:"][aria-pressed=true]').evaluateAll(all => all.map(n => n.dataset.key))) await v.dig.locator(`[data-key="${key}"]`).click();
      const reason = await v.dig.locator('.dig-problem').textContent(); assert.ok(reason); assert.equal(await words(), reason); assert.equal(await top(), was);
      await v.close();
    }
  },
  async 'rest glyphs fit their cards in both single and mixed figures'() {
    for (const viewport of [{ width: 360, height: 640 }, { width: 1366, height: 650 }]) {
      const v = await visit({ viewport });
      for (const tab of ['Custom', 'UIL']) {
        await v.find(tab).click();
        const cards = await v.dig.locator('.dig-find').evaluateAll(all => all.filter(n => /rest/i.test(n.title)).map(n => {
          const svg = n.querySelector('svg'), box = svg.viewBox.baseVal, ink = svg.getBBox();
          return { name: n.title, inside: ink.y >= box.y && ink.y + ink.height <= box.y + box.height };
        }));
        assert.ok(cards.length > 0);
        assert.deepEqual(cards.filter(c => !c.inside), []);
      }
      await v.close();
    }
  },
  async 'tunnels stay clear of every name and note, whatever is dug out'() {
    await Promise.all([...primaryViewports.map(p => p.viewport), { width: 360, height: 640 }].map(async viewport => {
      const v = await visit({ viewport }), touching = [];
      for (const set of [`${who}’s Choice`, 'UIL', 'Custom']) for (const half of [0, 1]) {
        await v.dig.locator('.dig-pill').getByRole('button', { name: set, exact: true }).click();
        if (set !== 'Custom') { await v.hole.press('Home'); await soon(() => v.hole.getAttribute('aria-valuenow'), '1'); }
        const undo = v.dig.getByRole('button', { name: 'Undo my changes' }); if (await undo.isVisible()) await undo.click();
        // Every other buried note, then the rest, so that each one is seen beside its neighbors' tunnels.
        await v.dig.evaluate((node, half) => [...node.querySelectorAll('.dig-find[aria-pressed=false]')].filter((_, i) => i % 2 === half).map(n => n.dataset.key).forEach(key => node.querySelector(`[data-key="${key}"][aria-pressed=false]`)?.click()), half);
        const seen = await v.dig.evaluate(node => {
          const soil = node.querySelector('.dig-soil'), at = soil.getBoundingClientRect(), walls = [...node.querySelector('.dig-tunnels').querySelectorAll('path')], hit = [];
          const boxes = [...node.querySelectorAll('.dig-layer')].map(n => { const range = document.createRange(); range.selectNodeContents(n); return [n.textContent, range.getBoundingClientRect()]; });
          // A Custom tunnel ends behind its own card. Check every other tunnel against that card too.
          const chosen = [...node.querySelectorAll('.is-flat .dig-find[aria-pressed=true]')];
          for (const find of node.querySelectorAll('.dig-find:not(.is-mine)')) for (const ink of find.querySelectorAll('path, text, line, ellipse')) boxes.push([find.title, ink.getBoundingClientRect(), chosen.indexOf(find)]);
          for (const [name, r, own] of boxes) scan: for (let x = r.left; x <= r.right; x += 3) for (let y = r.top; y <= r.bottom; y += 3) {
            const point = soil.createSVGPoint(); point.x = x - at.left; point.y = y - at.top;
            if (walls.some((wall, i) => i !== own && wall.isPointInFill(point))) { hit.push(name); break scan; }
          }
          return { tunnels: walls.length, hit };
        });
        assert.ok(seen.tunnels > 4); touching.push(...seen.hit.map(name => `${set}: ${name}`));
      }
      assert.deepEqual(touching, [], JSON.stringify(viewport)); await v.close();
    }));
  },
  async 'friends help Uno up without a crumb on Uno, and stop at once'() {
    for (const viewport of [{ width: 360, height: 640 }, { width: 390, height: 844 }, { width: 1366, height: 900 }]) {
      const v = await visit({ viewport, motion: 'no-preference' });
      const look = () => v.dig.evaluate(node => {
        const canvas = node.querySelector('.dig-clods'), hole = node.querySelector('.dig-hole').getBoundingClientRect(), at = canvas.getBoundingClientRect(), k = canvas.width / at.width, layer = n => Number(getComputedStyle(n).zIndex), friends = [...node.querySelectorAll('.dig-friend')].filter(n => n.getClientRects().length);
        const dirt = (x, y, w, h) => { const { data } = canvas.getContext('2d').getImageData(x * k, y * k, w * k, h * k); let n = 0; for (let i = 3; i < data.length; i += 4) if (data[i]) n++; return n; };
        return { all: dirt(0, 0, at.width, at.height), uno: dirt(hole.left - at.left + 5 + (hole.width - 10) * .2, 0, (hole.width - 10) * .6, at.height), behind: layer(node.querySelector('.dig-digger')) > layer(canvas), faces: friends.every(n => layer(n) > layer(canvas)), moving: friends.some(n => n.classList.contains('is-kicking')),
          sides: friends.map(n => { const r = n.getBoundingClientRect(); return Math.sign(r.left + r.width / 2 - hole.left - hole.width / 2); }).sort().join() };
      });
      const settled = () => v.page.waitForFunction(() => { const c = document.querySelector('.dig-clods'); return !c.getContext('2d').getImageData(0, 0, c.width, c.height).data.some(Boolean); });
      const sprinkled = () => v.page.waitForFunction(() => { const c = document.querySelector('.dig-clods'); return document.querySelector('.dig-friend.is-kicking') && c.getContext('2d').getImageData(0, 0, c.width, c.height).data.some(Boolean); });
      await v.hole.press('End'); await v.page.waitForTimeout(200); { const now = await look(); assert.ok(now.faces, 'Dirt from digging down passes behind the friends'); assert.equal(now.sides, viewport.width > 700 ? '-1,1' : '1', 'One friend on each side, and only on the right of a phone’s narrow hole'); }
      await soon(v.name, `${who}5`); await v.page.waitForTimeout(400); await settled();
      await v.hole.press('Home'); await sprinkled();
      await v.page.waitForFunction(() => document.querySelector('.dig-said').textContent.includes('helped'));
      assert.ok(await v.dig.evaluate(n => n.querySelector('.dig-said').textContent.endsWith(n.querySelector('.dig-sentence strong').textContent + '.')));
      for (let i = 0; i < 6; i++) { const now = await look(); if (now.all) assert.deepEqual({ uno: now.uno, behind: now.behind, faces: now.faces }, { uno: 0, behind: true, faces: true }); await v.page.waitForTimeout(110); }
      await soon(v.name, `${who}1`); await settled();
      // A finger on the hole ends the help, and a second tap goes one further.
      await v.hole.press('End'); await soon(v.name, `${who}5`); await v.page.waitForTimeout(400); await settled();
      await v.page.locator('.dig-up').click(); await sprinkled();
      // Clicking the chevron can scroll the yard. Press the visible part of the hole.
      const b = await v.hole.boundingBox();
      const y = (Math.max(0, b.y) + Math.min(viewport.height, b.y + b.height)) / 2;
      await v.page.mouse.move(b.x + b.width / 2, y); await v.page.mouse.down(); await v.page.evaluate(() => new Promise(done => requestAnimationFrame(() => requestAnimationFrame(done))));
      assert.ok(await v.hole.evaluate(n => n.classList.contains('is-held')));
      const held = await look(); assert.deepEqual([held.all, held.moving], [0, false]); await v.page.mouse.up();
      await v.close();
    }
    const v = await visit(); await v.hole.press('End'); await v.hole.press('Home'); await soon(v.name, `${who}1`);
    assert.equal(await v.dig.locator('.dig-friend').evaluateAll(all => all.some(n => n.classList.contains('is-kicking'))), false, 'Still with reduced motion'); await v.close();
  },
  async 'the friends are only decoration, whole and out of the way'() {
    await Promise.all([...primaryViewports.map(p => p.viewport), { width: 360, height: 640 }].map(async viewport => {
      const v = await visit({ viewport });
      await v.page.waitForFunction(() => { const yard = document.querySelector('.dig-yard').getBoundingClientRect(); return [...document.querySelectorAll('.dig-friend')].every(n => n.getContext('2d').getImageData(0, 0, n.width, n.height).data.some(Boolean) && n.getBoundingClientRect().width < yard.width / 4); });
      const cast = await v.dig.evaluate(node => ({
        facing: [...node.querySelectorAll('.dig-friend')].map(n => Math.sign(new DOMMatrix(getComputedStyle(n).transform).a)),
        // The top quarter of the drawing is empty.
        clear: (({ top, height }) => node.querySelector('.dig-up').getBoundingClientRect().bottom <= top + height * .26)(node.querySelector('.dig-digger').getBoundingClientRect()),
      }));
      assert.deepEqual(cast, { facing: [1, -1], clear: true });
      const seen = await v.dig.evaluate(node => { const hits = (a, b) => a.left < b.right - 1 && b.left < a.right - 1 && a.top < b.bottom - 1 && b.top < a.bottom - 1, box = n => n.getBoundingClientRect(), yard = box(node.querySelector('.dig-yard'));
        const words = n => { const range = document.createRange(); range.selectNodeContents(n); return range.getBoundingClientRect(); };
        return [...node.querySelectorAll('.dig-friend')].filter(n => n.getClientRects().length).map(n => {
          // Only the drawing counts, without its empty margins.
          const size = 80, canvas = document.createElement('canvas'), r = box(n); canvas.width = canvas.height = size; const pen = canvas.getContext('2d'), fit = size / Math.max(n.width, n.height), w = n.width * fit, h = n.height * fit;
          if (new DOMMatrix(getComputedStyle(n).transform).a < 0) { pen.translate(size, 0); pen.scale(-1, 1); } pen.drawImage(n, (size - w) / 2, (size - h) / 2, w, h);
          const { data } = pen.getImageData(0, 0, size, size), xs = [], ys = []; for (let i = 0; i < size * size; i++) if (data[i * 4 + 3] > 100) { xs.push(i % size); ys.push(Math.floor(i / size)); }
          const k = r.width / w, ink = { left: r.left + Math.min(...xs) * k, right: r.left + (Math.max(...xs) + 1) * k, top: r.top + (Math.min(...ys) - (size - h) / 2) * k, bottom: r.top + (Math.max(...ys) + 1 - (size - h) / 2) * k };
          return { hidden: n.ariaHidden === 'true', taps: getComputedStyle(n).pointerEvents, whole: ink.left >= yard.left - 1 && ink.right <= yard.right + 1, covers: [...node.querySelectorAll('.dig-find, .dig-pill'), ...node.querySelectorAll('.dig-layer')].filter(other => hits(ink, other.matches('.dig-layer') ? words(other) : box(other))).length };
        }); });
      assert.deepEqual(seen, (viewport.width > 700 ? [0, 1] : [1]).map(() => ({ hidden: true, taps: 'none', whole: true, covers: 0 })), JSON.stringify(viewport)); await v.close();
    }));
  },
  async 'notes buried by hand look unlike the ones dug out by hand'() {
    const v = await visit(), of = name => v.find(name).evaluate(n => [n.classList.contains('is-mine'), n.classList.contains('is-covered'), getComputedStyle(n, '::after').content !== 'none'].join());
    await v.find('Half notes').click(); await v.find('Ties').click();
    await soon(() => of('Half notes'), 'false,true,true'); await soon(() => of('Ties'), 'true,false,false'); assert.equal(await of('Dotted quarter notes'), 'false,false,false');
    await v.close();
  },
  async 'on a phone a tap on a level’s name or on its bare dirt selects only the level'() {
    await Promise.all([390, 360, 320].map(async width => {
      const v = await visit({ viewport: { width, height: width === 390 ? 844 : width === 360 ? 640 : 568 } });
      for (const track of [`${who}’s Choice`, 'UIL']) {
        await v.dig.locator('.dig-pill').getByRole('button', { name: track, exact: true }).click();
        const levels = v.dig.locator('button.dig-layer');
        const count = track === 'UIL' ? 3 : 5;
        assert.equal(await levels.count(), count);
        for (let i = 0; i < count; i++) {
          const level = levels.nth(i), label = await level.textContent();
          const find = () => level.evaluate(button => {
            button.scrollIntoView({ block: 'center', behavior: 'instant' });
            const r = button.getBoundingClientRect(), x = r.left + r.width / 2, y = r.top + r.height / 2;
            // The cards above and below lie over the target's edges. What is left between them must still take a finger.
            let free = 0; for (let at = r.top; at < r.bottom; at++) if (document.elementFromPoint(r.left + 12, at) === button) free++;
            const row = button.parentElement, last = [...row.querySelectorAll('.dig-finds')].at(-1).getBoundingClientRect(), dirt = { x: last.right - 6, y: last.top + 20 };
            return { x, y, free, ok: r.height >= 44 && button.contains(document.elementFromPoint(x, y)), dirt: document.elementFromPoint(dirt.x, dirt.y) === row ? dirt : undefined };
          });
          const center = await find();
          assert.ok(center.ok && center.free >= 24, `${width}px: ${label} must have a clear tap target, not ${center.free}px`);
          for (const pick of [at => at, at => at.dirt]) {
            await v.hole.press(i ? 'Home' : 'End');
            const spot = pick(await find()); if (!spot) continue;
            await v.page.mouse.click(spot.x, spot.y);
            await soon(() => v.hole.getAttribute('aria-valuenow'), String(i + 1));
            assert.equal(await v.name(), label);
          }
        }
      }
      await v.close();
    }));
  },
  async 'clap opens Perform with the microphone ready, and tap puts it away again'() {
    const v = await visit(), how = v.page.getByLabel('How to answer'), mic = v.page.locator('.mic-choice');
    await how.selectOption('clap'); await v.dig.locator('.dig-start').click(); assert.equal(await mic.getAttribute('aria-pressed'), 'true');
    await v.page.locator('.dig-chip').click(); assert.equal(await how.inputValue(), 'clap');
    await how.selectOption('tap'); await v.dig.locator('.dig-start').click(); assert.equal(await mic.getAttribute('aria-pressed'), 'false');
    await v.close();
  },
  async 'a phone shows every level of Uno’s Choice at once, with Start and two short instructions'() {
    const v = await visit({ viewport: { width: 390, height: 844 } });
    const seen = () => v.dig.evaluate(node => { const box = q => node.querySelector(q).getBoundingClientRect(), shown = q => node.querySelector(q).getClientRects().length > 0;
      const finds = [...node.querySelectorAll('.dig-find')].map(n => n.getBoundingClientRect().bottom);
      return { inSight: Math.max(...finds) <= box('.dig-start').top && box('.dig-start').bottom <= innerHeight && scrollY === 0, hint: shown('.dig-hint'), ask: getComputedStyle(node.querySelector('.dig-ask')).visibility,
        lines: Math.round(box('.dig-sentence').height / 44), words: node.querySelector('.dig-start').textContent }; });
    assert.deepEqual(await seen(), { inSight: true, hint: true, ask: 'visible', lines: 1, words: `Start ${who}2` });
    // A message takes the question's place for a moment, and nothing moves.
    const top = () => v.dig.locator('.dig-yard').evaluate(n => n.getBoundingClientRect().top), was = await top();
    await v.find(`Dig to ${who}5`).click(); await soon(v.said, /dug down to/); assert.deepEqual(await seen(), { inSight: true, hint: true, ask: 'hidden', lines: 1, words: `Start ${who}5` }); assert.equal(await top(), was);
    await v.page.waitForTimeout(6200); assert.equal((await seen()).ask, 'visible'); assert.equal(await top(), was);
    // Only the friend beside the hole is thanked.
    await v.find(`Dig to ${who}1`).click(); await soon(v.said, new RegExp(`^\\S+ helped ${who} up to ${who}1\\.$`));
    await v.dig.getByRole('button', { name: 'UIL', exact: true }).click(); assert.equal((await seen()).lines, 1);
    await v.dig.locator('.dig-yard').getByRole('combobox', { name: 'UIL instruments' }).selectOption('percussion');
    await v.page.setViewportSize({ width: 1366, height: 650 });
    await v.dig.locator('.dig-sentence').getByRole('combobox', { name: 'UIL instruments' }).waitFor(); await v.dig.getByRole('button', { name: 'Start Practice', exact: true }).waitFor();
    await v.close();
  },
  async 'on a short, wide screen the ground scrolls in its window, follows Uno down, and the page stays still'() {
    const v = await visit({ viewport: { width: 1366, height: 650 } });
    const seen = () => v.dig.evaluate(node => { const box = q => node.querySelector(q).getBoundingClientRect(), view = box('.dig-window'), deep = [...node.querySelectorAll('.dig-row')].at(-1).getBoundingClientRect();
      return { page: scrollY, whole: view.bottom <= innerHeight, uno: box('.dig-digger').bottom <= view.bottom + 8, last: deep.bottom <= view.bottom + 1, pill: box('.dig-pill').top >= view.top, up: box('.dig-up').top >= box('.dig-roof').bottom };
    });
    assert.deepEqual(await seen(), { page: 0, whole: true, uno: true, last: false, pill: true, up: true });
    await v.hole.focus(); await v.page.keyboard.press('End'); await soon(async () => (await seen()).last, true);
    assert.deepEqual(await seen(), { page: 0, whole: true, uno: true, last: true, pill: true, up: true });
    await v.page.keyboard.press('Home'); await soon(() => v.dig.locator('.dig-scroll').evaluate(n => n.scrollTop), 0);
    await v.close();
  },
  async 'every primary size fits, with 44 px targets around the hole'() {
    await Promise.all(primaryViewports.map(async ({ viewport }) => {
      const v = await visit({ viewport });
      const layout = await v.dig.evaluate(node => ({ over: document.documentElement.scrollWidth - innerWidth,
        small: [...node.querySelectorAll('.dig-find, .dig-grip, .dig-start, .dig-layer, .dig-pill button, select')].filter(n => n.offsetParent && (n.offsetHeight < 44 || n.offsetWidth < 44)).map(n => n.className || n.textContent),
        outside: [...node.querySelectorAll('.dig-find')].filter(n => n.getBoundingClientRect().right > node.querySelector('.dig-yard').getBoundingClientRect().right + 1).length }));
      assert.deepEqual(layout, { over: 0, small: [], outside: 0 }, JSON.stringify(viewport));
      await v.close();
    }));
  },
};

const wanted = process.argv[2];
const queue = Object.entries(checks).filter(([name]) => !wanted || name.includes(wanted)), results = [];
// Firefox slows animation in pages behind the front one, so it takes them in turn.
await Promise.all((process.env.TUNO_BROWSER === 'firefox' ? [1] : [1, 2, 3]).map(async () => { for (let next; (next = queue.shift());) results.push(await attempt(next)); }));
async function attempt([name, run]) {
  try { await run(); console.log(`✓ ${name}`); return true; } catch (error) { await captureFailure(browser, error); console.error(`✗ ${name}\n${error.stack}`); return false; }
}
await browser.close(); await host.close();
if (results.includes(false)) process.exitCode = 1;
