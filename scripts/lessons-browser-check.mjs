/** The tutorials: the library at /learn/, one demonstration at a time, and the lessons that somebody really does.
 * LESSONS=library,keyboard runs some sections. docs/watch.md#lessons explains how a lesson works. */
import assert from 'node:assert/strict';
import { existsSync } from 'node:fs';
import { mkdir } from 'node:fs/promises';
import { spoken } from '../src/music/spelling.ts';
import { answerButton, readStaff } from '../src/watch/journeys/staff.ts';
import { misfits } from '../studio/commentary/fit.js';
import { bannerOf, lessonCommentary } from '../src/official/watch/booth/commentary.ts';
import { officialNames } from '../src/shared/brand/names.ts';
import { tour } from '../src/watch/library.ts';
import { lessons } from '../src/watch/lessons/catalog.ts';
import { community, names } from './built-brand.mjs';
import { playlist } from './journeys/built-catalog.mjs';
import { saved, watchHost } from './journeys/front.mjs';
import { workers } from './journeys/workers.mjs';
import { chromium, firefox } from './test-browsers.mjs';
import { reviewScreenshot } from './verification-screenshots.mjs';
import { viewportProfiles } from './viewport-profiles.mjs';

const engine = process.env.TUNO_BROWSER || 'chromium', only = process.env.LESSONS?.split(',');
const evidence = `dist/validation/lessons-${engine}`;
await mkdir(evidence, { recursive: true });
/** The catalog here has the official names. This build may call a game something else. */
const called = title => names[Object.keys(officialNames).find(key => officialNames[key] === title)] ?? title;
const profile = id => { const { viewport, hasTouch } = viewportProfiles.find(item => item.id === id); return { viewport, hasTouch }; };
const usual = profile('chromebook');
const front = await watchHost(), { origin } = front;
const address = '/watch/lesson/?lesson=start-practice';
const tuneAddress = '/watch/lesson/?lesson=tune-one-note';
const beatAddress = '/watch/lesson/?lesson=set-your-beat';
const prompts = { sentence: 'Change the sentence to match how you want to practice.', start: 'Ready? Press Start Practice.', away: 'Look around if you like. The lesson waits here.',
  done: 'That’s it. You’re ready to practice.' };
const tunePrompts = { start: 'Start the tuner. No microphone is on.', tune: 'Bring the note in tune.', hold: 'Hold it steady.',
  away: 'Look around if you like. The lesson waits here.', done: 'That’s it. You brought the note in tune.' };
const beatPrompts = { start: 'Start the beat.', speed: 'Change the speed.', beat: 'Hear or see the new speed.',
  away: 'Look around if you like. The lesson waits here.', done: 'That’s it. Your beat is set.' };
const scriptFor = id => lessonCommentary[id].takes[0].before.turns.map(turn => turn.says);

async function learner(browser, options = usual, { expectErrors = false } = {}) {
  const context = await browser.newContext(options), page = await context.newPage(), errors = [], requests = [];
  // Other checks may keep the computer busy.
  page.setDefaultTimeout(20_000);
  page.on('pageerror', error => errors.push(error.message));
  // The app's dialogs name where their focus goes. A browser mentions that for any frame of another origin.
  page.on('console', message => { if (message.type() === 'error' && !message.text().includes('Blocked autofocusing')) errors.push(message.text()); });
  page.on('request', request => requests.push(request.url()));
  await page.addInitScript(() => {
    if (self !== parent) return;
    // Every line the squirrels give, and every prompt, as they appear.
    window.announced = []; window.prompted = [];
    new MutationObserver(() => {
      const line = document.querySelector('#interlude .broadcast-line')?.lastElementChild.textContent.replaceAll('\u2060', ''), words = document.querySelector('#words')?.textContent;
      if (line && line !== window.announced.at(-1)) window.announced.push(line);
      if (words && words !== window.prompted.at(-1)) window.prompted.push(words);
    }).observe(document, { subtree: true, childList: true, characterData: true });
  });
  const app = page.frameLocator('#stage iframe');
  return { context, page, app, errors, requests, async close() { if (!expectErrors) assert.deepEqual(errors, []); await context.close(); } };
}
const go = (page, path) => page.goto(origin + path);
const says = (page, words) => page.waitForFunction(words => document.querySelector('#words').textContent === words, words).catch(async error => {
  throw Error(`Expected “${words}”, not “${await page.locator('#words').textContent()}”`, { cause: error });
});
/** The lesson without the squirrels, at its first step. */
const begin = async (page, more = '&cutscenes=off') => { await go(page, address + more); await says(page, prompts.sentence); };
const tuneBegin = async (page, more = '&cutscenes=off') => { await go(page, tuneAddress + more); await says(page, tunePrompts.start); };
const beatBegin = async (page, more = '&cutscenes=off') => { await go(page, beatAddress + more); await says(page, beatPrompts.start); };
const menu = (app, name) => app.locator(`.tug-who select[aria-label="${name}"]`);
const start = app => app.getByRole('button', { name: 'Start Practice' });
const tunerStart = app => app.locator('.tuner-mic, .wake-uno-button').filter({ visible: true }).first();
const at = page => page.evaluate(() => location.pathname + location.search + location.hash);
const phase = page => page.evaluate(() => document.body.dataset.phase);
const blockAutoplay = page => page.addInitScript(() => {
  if (self !== parent) return;
  let allowed = false;
  addEventListener('click', event => { if (event.isTrusted) allowed = true; }, true);
  addEventListener('keydown', event => { if (event.isTrusted) allowed = true; }, true);
  window.AudioContext = class extends AudioContext {
    get state() { return allowed ? super.state : 'suspended'; }
    resume() { return allowed ? super.resume() : new Promise(() => {}); }
  };
});
const watchAudio = () => {
  const connect = AudioNode.prototype.connect, createAnalyser = BaseAudioContext.prototype.createAnalyser;
  window.sounded = 0;
  AudioNode.prototype.connect = function (to, ...rest) {
    if (to instanceof AudioDestinationNode && !this.context.ear) {
      const ear = this.context.ear = createAnalyser.call(this.context), samples = new Float32Array(ear.fftSize = 1024), silence = this.context.createConstantSource();
      silence.offset.value = 0;
      connect.call(silence, ear); connect.call(ear, to); silence.start();
      setInterval(() => { if (this.context.state !== 'running') return; ear.getFloatTimeDomainData(samples); if (samples.some(value => Math.abs(value) > .001)) window.sounded = performance.now(); }, 15);
    }
    return connect.call(this, to instanceof AudioDestinationNode ? this.context.ear : to, ...rest);
  };
};
async function assertBar(page, step, size, third) {
  const { width, height } = page.viewportSize();
  const bar = await page.locator('#bar').boundingBox();
  assert.ok(bar && bar.y >= third.y + third.height - 1 && bar.y + bar.height <= height + 1, `${step} at ${size}: #bar ${JSON.stringify(bar)} below #third ${JSON.stringify(third)}`);
  for (const node of await page.locator('#bar button:visible').all()) {
    const box = await node.boundingBox();
    assert.ok(box && box.height >= 44 && box.y + box.height <= height + 1 && box.x >= -1 && box.x + box.width <= width + 1, `${step} at ${size}: bar button ${JSON.stringify(box)}`);
  }
}

/** What the staff shows, answered as a student would. A wrong one comes from the same keys. */
async function answer(app, method, right = true) {
  const label = await app.locator('.practice-play .staff-panel > .staff').first().getAttribute('aria-label'), note = readStaff(label);
  const keys = app.locator('.note-entry');
  let name = method === 'Piano keys' ? await pianoKey(keys, note) : method === 'Movable do' ? await movable(app, label, note) : answerButton(note, method);
  if (!right) name = (await keys.getByRole('button', { disabled: false }).evaluateAll(all => all.filter(node => node.getClientRects().length && !node.closest('.interaction-selector, [role=group][aria-label*=system]')).map(node => node.ariaLabel || node.textContent)))
    .filter(other => method === 'Piano keys' ? /^Answer [A-G] \d$/.test(other) && other[7] !== name[7]
      : method === 'Note names' ? /^[A-G]$/.test(other) && other !== name[0] : /^(Do|Re|Mi|Fa|Sol|La|Ti)$/.test(other) && other !== name)[0];
  await keys.getByRole('button', { name, exact: true }).first().click();
}
/** A black key says every name it has here. */
const pianoKey = async (keys, note) => (await keys.locator('.piano-key:not(:disabled), .piano button:not(:disabled)').evaluateAll(all => all.map(node => node.ariaLabel)))
  .find(label => label.replace('Answer ', '').split(' or ').some(name => name.replace(/ \d$/, '') === spoken(note)));
async function movable(app, label, note) {
  const tonic = /, ([A-G])(?: (?:sharp|flat))? major, /.exec(label)[1];
  return ['Do', 'Re', 'Mi', 'Fa', 'Sol', 'La', 'Ti'][('CDEFGAB'.indexOf(note.letter) - 'CDEFGAB'.indexOf(tonic) + 7) % 7];
}
/** The app that opens has the learner's sentence and nothing that they answered. */
async function sentence(page, verb, part, method) {
  await page.waitForURL(url => url.pathname === '/notes/');
  await page.locator('.tug-who').waitFor();
  const shown = name => page.locator(`.tug-who select[aria-label="${name}"]`).evaluate(node => node.selectedOptions[0].textContent);
  assert.deepEqual([await shown('Activity'), await shown('Part'), await shown('Answer method')], [verb, part, method]);
  assert.equal(await page.locator('.practice-view').getAttribute('data-screen'), 'setup');
  assert.equal(await page.getByRole('button', { name: 'Start Practice' }).isEnabled(), true);
}

/** One whole lesson: this sentence, a wrong answer, a right one, and on to the app. */
const finishing = (verb, part, method, prompt, options) => ({ name: `finish with ${verb}, ${part}, ${method}`, async run(browser) {
  const lesson = await learner(browser, options), { page, app } = lesson;
  await begin(page);
  assert.equal(await menu(app, 'Answer method').evaluate(node => node.selectedOptions[0].textContent), 'Note names');
  if (verb !== 'read') {
    await menu(app, 'Activity').selectOption(verb);
    // The menu beside it has just changed, so the sentence is still theirs to finish.
    await says(page, prompts.sentence);
  }
  await menu(app, 'Part').selectOption({ label: part });
  await says(page, prompts.start);
  if (await menu(app, 'Answer method').evaluate(node => node.selectedOptions[0].textContent) !== method) await menu(app, 'Answer method').selectOption({ label: method });
  await start(app).click();
  await says(page, prompt);
  await answer(app, method, false);
  await app.locator('#practice-counts', { hasText: '0 correct / 1 attempts' }).waitFor();
  assert.equal(await phase(page), 'learning', 'A wrong answer does not finish it');
  assert.equal(await page.locator('#words').textContent(), prompt, 'and the lower third gives nothing away');
  await answer(app, method);
  await says(page, prompts.done);
  assert.equal(await page.evaluate(() => document.activeElement.id), 'keep');
  assert.equal(await page.locator('#stage iframe').evaluate(node => node.inert), true);
  assert.match(await page.locator('#keep').getAttribute('href'), /^\/notes\/\?activity=[\w.-]+&sentence=[\w-]+$/);
  await page.getByRole('link', { name: 'Keep practicing' }).click();
  await sentence(page, verb, part, method);
  await lesson.close();
} });

const sections = {
  async library(browser) {
    const visitor = await learner(browser, { viewport: { width: 1366, height: 768 } }), { page } = visitor;
    await go(page, '/learn/');
    await page.locator('.lesson-card').first().waitFor();
    assert.equal(await page.locator('h1').textContent(), names.tutorials);
    assert.equal(await page.locator('.launcher-brand p').textContent(), names.tutorialsLine);
    const cards = await page.locator('.lesson-card').evaluateAll(all => all.map(node => ({ id: node.id, entry: node.dataset.entry, kind: node.querySelector('.lesson-kind').textContent,
      title: node.querySelector('.lesson-title').textContent, about: node.querySelector('p').textContent })));
    // The Tour and a rotating hero lesson share the first row. Below it sit all lessons under Try it yourself, then the Tour's demonstrations.
    const first = lessons[0];
    const expected = [
      { id: tour.id, entry: tour.id, kind: 'Watch', title: tour.title, about: tour.about.replace(officialNames.tuno, names.tuno) },
      { id: 'try-it', entry: first.id, kind: 'You do this one', title: first.title.replace(officialNames.tunotes, names.tunotes), about: first.about },
      ...lessons.map(({ id, title, about }) => ({ id, entry: id, kind: 'You do this one', title: title.replace(officialNames.tunotes, names.tunotes), about })),
      ...playlist('tour').map(({ id, title, about }) => ({ id, entry: id, kind: 'Watch', title: called(title), about })),
    ];
    // Community words two of them without the dogs, so there the order counts.
    if (community) assert.deepEqual(cards.map(({ id, entry, kind }) => [id, entry, kind]), expected.map(({ id, entry, kind }) => [id, entry, kind]));
    else assert.deepEqual(cards, expected);
    const ids = cards.map(card => card.id);
    assert.equal(new Set(ids).size, ids.length, 'Card ids stay unique');
    assert.deepEqual(await page.locator('.lesson-shelf.lessons .lesson-card').evaluateAll(all => all.map(node => node.id)), lessons.map(item => item.id));
    const row = await page.locator('.lesson-lead .lesson-card').evaluateAll(all => all.map(node => { const { top, width } = node.getBoundingClientRect(); return [top, width]; }));
    assert.equal(row.length, 2);
    assert.deepEqual(row[0], row[1], 'They split it evenly');
    const pictures = page.locator('.lesson-picture img');
    assert.equal(await pictures.count(), community ? 0 : cards.length);
    for (const [index, picture] of (await pictures.all()).entries()) {
      const { entry } = cards[index];
      const cover = entry + '.cover.webp';
      const file = existsSync(new URL('../src/official/watch/thumbnails/' + cover, import.meta.url)) ? cover : entry + '.webp';
      if (['start-practice', 'tune-one-note', 'set-your-beat'].includes(entry)) assert.equal(file, cover, entry + ' uses an episode cover');
      assert.equal(await picture.getAttribute('src'), '/watch/thumbnails/' + file);
      assert.equal(await picture.getAttribute('alt'), '');
      await picture.scrollIntoViewIfNeeded();
      await picture.evaluate(node => node.decode());
    }
    for (const nextId of ['tune-one-note', 'set-your-beat', 'start-practice']) {
      await go(page, '/learn/');
      await page.locator('#try-it').waitFor();
      assert.equal(await page.locator('#try-it').getAttribute('data-entry'), nextId, 'Hero lesson rotates across visits');
    }
    const cutscenes = page.getByRole('switch', { name: 'Squirrel cutscenes' });
    if (community) {
      assert.equal(await cutscenes.count(), 0, 'Without squirrels there is nothing to turn off');
      assert.doesNotMatch(await page.locator('body').innerText(), /squirrel|dog|uno/i);
    } else {
      const links = () => page.locator('.lesson-card').evaluateAll(all => all.map(node => new URL(node.href).searchParams.get('cutscenes')));
      assert.equal(await cutscenes.isChecked(), true);
      assert.ok((await links()).every(value => value === null));
      await cutscenes.press('Space');
      assert.ok((await links()).every(value => value === 'off'));
      await go(page, '/learn/');
      assert.equal(await cutscenes.isChecked(), false, 'It is kept on this device');
      // An address that someone kept from before knows it too.
      await go(page, address);
      await says(page, prompts.sentence);
      assert.deepEqual(await page.evaluate(() => window.announced), []);
      await go(page, '/learn/');
      await cutscenes.check();
      assert.ok((await links()).every(value => value === null));
    }
    await visitor.close();
  },
  /** Two ways in, and from everywhere the same way back. */
  async 'ways in'(browser) {
    const visitor = await learner(browser, { viewport: { width: 1366, height: 768 } }), { page } = visitor;
    for (const [from, back] of [['/arcade/', names.arcade], ['/', names.tuno], ['/resources/', 'Teacher Resources']]) {
      await go(page, from);
      await page.getByRole('link', { name: names.tutorials }).click();
      await page.waitForURL(url => url.pathname === '/learn/');
      const way = page.getByRole('link', { name: `Back to ${back}`, exact: true });
      // Into a lesson and out again, then into a demonstration and out again.
      await page.locator('#start-practice').click();
      await page.locator('#skip').click({ timeout: 1500 }).catch(() => {});
      await says(page, prompts.sentence);
      await page.locator('#exit').click();
      await way.waitFor();
      assert.equal(await page.evaluate(() => document.activeElement.id), 'start-practice');
      await page.locator('#mutt-merge').click();
      await page.waitForURL(url => url.pathname === '/watch/');
      // The announcers may have the screen already. Escape leaves at any time.
      await page.locator('body[data-mode], #stage').first().waitFor({ state: 'attached' });
      await page.waitForTimeout(500);
      await page.keyboard.press('Escape');
      await way.waitFor();
      assert.equal(await page.evaluate(() => document.activeElement.id), 'mutt-merge');
      await way.click();
      await page.waitForURL(origin + from);
    }
    // Anything else in the address leads home.
    await go(page, '/learn/?from=https://example.com');
    assert.equal(await page.getByRole('link', { name: `Back to ${names.tuno}`, exact: true }).getAttribute('href'), '/');
    await visitor.close();
  },
  /** Back is the place someone came from, by the page's own control and by the browser's, and never the same page twice. */
  async 'back again'(browser) {
    const visitor = await learner(browser, { viewport: { width: 1366, height: 768 } }), { page, app } = visitor;
    const path = () => page.evaluate(() => location.pathname), arrives = pathname => page.waitForURL(url => url.pathname === pathname);
    const library = async id => { await arrives('/learn/'); await page.locator(`#${id}:focus`).waitFor(); };
    await go(page, '/arcade/');
    const steps = await page.evaluate(() => history.length);
    await page.getByRole('link', { name: names.tutorials }).click();
    await arrives('/learn/');
    if (!community) await page.getByRole('switch').uncheck();
    // A lesson, and the app that it opens.
    await page.locator('#start-practice').click();
    await says(page, prompts.sentence);
    await start(app).click();
    await says(page, 'Name this note.');
    await answer(app, 'Note names');
    await says(page, prompts.done);
    await page.locator('#keep').click();
    await arrives('/notes/');
    const back = page.getByRole('link', { name: `Back to ${names.tutorials}`, exact: true });
    await back.waitFor();
    await page.reload();
    await back.click();
    await library('start-practice');
    // The lesson and the app are ahead now, so the browser's Back is the way they came.
    assert.equal(await page.evaluate(() => document.querySelector('.lesson-back').textContent), `Back to ${names.arcade}`);
    // A game from a demonstration comes back here and not to the Arcade.
    await page.locator('#mutt-merge').click();
    await arrives('/watch/');
    await page.locator('iframe.ready').waitFor({ state: 'attached' });
    await page.evaluate(() => document.querySelector('#turn').click());
    await arrives('/notes/');
    await back.waitFor();
    // A game that has begun still asks before it is left.
    const asks = page.getByRole('dialog', { name: 'Leave this game?' });
    for (const key of ['ArrowLeft', 'ArrowUp', 'ArrowRight', 'ArrowDown']) { await page.keyboard.press(key); await page.waitForTimeout(250); }
    await back.click();
    await asks.waitFor();
    await page.keyboard.press('Escape');
    await page.waitForTimeout(300);
    assert.equal(await path(), '/notes/', 'and stays if the answer is no');
    await back.click();
    await asks.getByRole('button', { name: 'Leave game' }).click();
    await library('mutt-merge');
    // The Tour, from its card.
    await page.locator('#grand-tour').click();
    await arrives('/watch/');
    assert.equal(new URL(page.url()).searchParams.get('mode'), null);
    await page.locator('iframe.ready').waitFor({ state: 'attached' });
    assert.equal(await page.locator('#interlude').count(), 0, 'The switch counts for the Tour as well');
    assert.equal(await page.locator('#exit').getAttribute('aria-label'), `Back to ${names.tutorials}`);
    await page.keyboard.press('Escape');
    await library('grand-tour');
    assert.equal(await page.evaluate(() => history.length), steps + 2, 'One page ahead, and no copies behind');
    await page.goBack();
    await arrives('/arcade/');
    await page.goForward();
    await arrives('/learn/');
    await page.getByRole('link', { name: `Back to ${names.arcade}`, exact: true }).click();
    await arrives('/arcade/');
    // Elsewhere nothing has changed: a game goes back to the Arcade, an app has no Back, and Watch goes home.
    await page.getByRole('link', { name: 'Play ' + names.merge }).click();
    await arrives('/notes/');
    assert.equal(await page.locator('.shell-back').getAttribute('href'), '/arcade/');
    await go(page, '/notes/');
    assert.equal(await page.locator('.shell-back').count(), 0);
    await go(page, '/watch/');
    assert.equal(await page.locator('#exit').getAttribute('href'), '/');
    assert.equal(await path(), '/watch/');
    await visitor.close();
  },
  /** The one that was chosen, and not the rest of the Tour. */
  async 'one demonstration'(browser) {
    const visitor = await learner(browser, { viewport: { width: 1366, height: 768 } }), { page } = visitor;
    const played = async () => page.evaluate(() => [...document.querySelectorAll('iframe')].map(node => new URL(node.src).searchParams.get('journey')));
    await go(page, '/watch/?mode=library&journey=mutt-merge&from=arcade&cutscenes=off&speed=2');
    await page.locator('iframe.ready').waitFor({ state: 'attached' });
    assert.equal(await page.locator('#all').isHidden(), true);
    assert.equal(await page.locator('#exit').getAttribute('aria-label'), `Back to ${names.tutorials}`);
    const seen = new Set();
    while (new URL(page.url()).pathname === '/watch/') {
      for (const id of await played().catch(() => [])) seen.add(id);
      await page.waitForTimeout(150);
    }
    assert.deepEqual([...seen], ['mutt-merge']);
    await page.locator('#mutt-merge:focus').waitFor();
    assert.equal(await at(page), '/learn/?from=arcade' + (community ? '' : '&cutscenes=off') + '#mutt-merge');
    if (!community) {
      await go(page, '/watch/?mode=library&journey=mutt-merge&from=arcade');
      await page.locator('#interlude .broadcast-line:not(:empty)').waitFor();
      await page.waitForTimeout(400);
      assert.equal(await page.locator('#interlude strong').textContent(), names.merge, 'They introduce it, and do not welcome anyone to the Tour');
      await page.evaluate(() => document.querySelector('#next').click());
      await page.locator('iframe.ready').waitFor({ state: 'attached' });
      assert.deepEqual(await played(), ['mutt-merge']);
    }
    await visitor.close();
  },
  async intro(browser) {
    const lesson = await learner(browser), { page } = lesson;
    const cases = [
      ['start-practice', address, prompts.sentence, 'intro.png'],
      ['tune-one-note', tuneAddress, tunePrompts.start, 'intro-tune-one-note-chromebook.png'],
      ['set-your-beat', beatAddress, beatPrompts.start, 'intro-set-your-beat-chromebook.png'],
    ];
    if (community) {
      for (const [, url, prompt] of cases) {
        await go(page, url + '&cutscenes=on');
        await says(page, prompt);
        assert.equal(await page.locator('#interlude').count(), 0);
      }
      return lesson.close();
    }
    for (const [id, url, prompt, shot] of cases) {
      await go(page, url + '&cutscenes=on');
      await page.locator('#interlude .broadcast-line[data-speaker=steph]').waitFor();
      await page.locator('#interlude strong').waitFor();
      await page.waitForTimeout(500);
      await reviewScreenshot(page, { path: `${evidence}/${shot}` });
      if (id !== 'start-practice') {
        await page.locator('#interlude .broadcast-line[data-speaker=carl]').waitFor();
        await page.waitForTimeout(250);
        await reviewScreenshot(page, { path: `${evidence}/intro-${id}-carl-chromebook.png` });
      }
      // Nobody presses anything, so they finish and the lesson begins by itself.
      await page.waitForFunction(() => document.body.dataset.phase === 'learning', undefined, { timeout: 20_000 });
      assert.deepEqual(await page.evaluate(() => window.announced), scriptFor(id), id);
      assert.equal(await page.locator('#skip').isHidden(), true);
      await says(page, prompt);
      await go(page, url + '&cutscenes=on');
      await page.locator('#skip').press('Enter');
      await says(page, prompt);
      assert.ok((await page.evaluate(() => window.announced)).length < 2, id);
    }
    await lesson.close();

    // Check every lesson line and banner fits at every viewport size.
    const fitLesson = await learner(browser, { ...usual, reducedMotion: 'reduce' }), { page: fitPage } = fitLesson;
    await go(fitPage, tuneAddress + '&cutscenes=on');
    const booth = fitPage.locator('#interlude');
    await booth.locator('.broadcast-line[data-speaker=steph]').waitFor();
    await booth.locator('strong').waitFor();
    await fitPage.evaluate(() => { window.requestAnimationFrame = () => 0; });
    const turns = Object.values(lessonCommentary).flatMap(item => item.takes).flatMap(take => [...take.before.turns, ...take.after?.turns ?? []]).filter(turn => turn.says);
    const words = {
      ...Object.fromEntries(['steph', 'carl'].map(who => [who, turns.filter(turn => turn.who === who).map(turn => turn.says)])),
      banners: lessons.map(({ id, title }) => bannerOf(title, lessonCommentary[id])),
    };
    for (const { id, viewport } of [...viewportProfiles, { id: '1366x768', ...usual }]) {
      await fitPage.setViewportSize(viewport);
      assert.deepEqual(await booth.evaluate(misfits, words), [], id);
    }
    await fitLesson.close();

    // Capture phone screenshots of Steph and Carl for both new lesson intros.
    const phoneLesson = await learner(browser, profile('phone')), { page: phonePage } = phoneLesson;
    for (const [id, url] of [['tune-one-note', tuneAddress], ['set-your-beat', beatAddress]]) {
      await go(phonePage, url + '&cutscenes=on');
      await phonePage.locator('#interlude .broadcast-line[data-speaker=steph]').waitFor();
      await phonePage.locator('#interlude strong').waitFor();
      await phonePage.waitForTimeout(250);
      await reviewScreenshot(phonePage, { path: `${evidence}/intro-${id}-phone.png` });
      await phonePage.locator('#interlude .broadcast-line[data-speaker=carl]').waitFor();
      await phonePage.waitForTimeout(250);
      await reviewScreenshot(phonePage, { path: `${evidence}/intro-${id}-carl-phone.png` });
    }
    await phoneLesson.close();
  },
  /** The sentence already works. Next is there for whoever wants it, and Start does not wait for it. */
  async 'no change'(browser) {
    const lesson = await learner(browser), { page, app } = lesson;
    for (const next of [false, true]) {
      await begin(page);
      assert.equal(await start(app).isEnabled(), true);
      if (next) {
        await page.getByRole('button', { name: 'Next' }).click();
        await says(page, prompts.start);
        assert.equal(await app.locator('.start-split-main').evaluate(node => node === document.activeElement), true);
        assert.equal(await app.locator('.start-split').getAttribute('data-lesson-here'), '');
      }
      await start(app).click();
      await says(page, 'Name this note.');
      await answer(app, 'Note names');
      await says(page, prompts.done);
    }
    await page.locator('#keep').click();
    await sentence(page, 'read', 'Treble clef', 'Note names');
    await lesson.close();
  },
  async microphone(browser) {
    const lesson = await learner(browser), { page, app } = lesson;
    await begin(page);
    for (const verb of ['read', 'play', 'sing']) {
      await menu(app, 'Activity').selectOption(verb);
      assert.ok(!(await menu(app, 'Answer method').locator('option').allTextContents()).includes('Mic'), verb);
    }
    await app.locator('.start-split-toggle').click();
    assert.equal(await app.locator('.input-config-popover').getByText('Mic', { exact: true }).isVisible(), false);
    await page.keyboard.press('Escape');
    await start(app).click();
    await app.locator('.practice-play .staff').first().waitFor();
    assert.equal(await app.getByRole('button', { name: /^Mic/ }).filter({ visible: true }).count(), 0);
    assert.equal(await app.locator('body').evaluate(() => navigator.mediaDevices), undefined);
    // The ordinary app keeps it.
    await go(page, '/notes/');
    await page.locator('.tug-who').waitFor();
    assert.ok((await page.locator('.tug-who select[aria-label="Answer method"] option').allTextContents()).includes('Mic'));
    await lesson.close();
  },
  async wandering(browser) {
    const lesson = await learner(browser), { page, app } = lesson, away = async back => {
      await says(page, prompts.away);
      await page.getByRole('button', { name: 'Back to the lesson' }).click();
      await says(page, back);
      assert.equal(await page.locator('#back').isHidden(), true);
    };
    await begin(page);
    for (const tab of ['Challenge', 'Multi Player', 'Options']) { await app.getByRole('button', { name: tab, exact: true }).click(); await away(prompts.sentence); }
    await app.getByRole('button', { name: 'Presets and Custom' }).click();
    await away(prompts.sentence);
    // Coming back alone works as well.
    await app.getByRole('button', { name: 'Challenge', exact: true }).click();
    await says(page, prompts.away);
    await app.getByRole('button', { name: 'Practice', exact: true }).click();
    await says(page, prompts.sentence);
    await start(app).click();
    await says(page, 'Name this note.');
    await app.getByRole('button', { name: 'Pause', exact: true }).click();
    await away('Name this note.');
    await app.getByRole('button', { name: 'Options', exact: true }).click();
    await away('Name this note.');
    await app.getByRole('button', { name: 'Finish', exact: true }).click();
    await away(prompts.start);
    await start(app).click();
    await says(page, 'Name this note.');
    await answer(app, 'Note names');
    await says(page, prompts.done);
    await lesson.close();
  },
  /** From the library to the app without a pointer. */
  async keyboard(browser) {
    const lesson = await learner(browser, { ...usual, reducedMotion: 'reduce' }), { page, app } = lesson;
    await go(page, '/learn/?cutscenes=off');
    await page.locator('#start-practice').press('Enter');
    await says(page, prompts.sentence);
    const inside = () => app.locator(':focus').evaluate(node => node.ariaLabel ?? node.textContent);
    await app.locator('select[aria-label="Activity"]:focus').waitFor();
    await page.keyboard.press('p');
    await page.waitForFunction(() => true);
    if (await menu(app, 'Activity').inputValue() !== 'play') await menu(app, 'Activity').selectOption('play');
    assert.equal(await inside(), 'Activity', 'Focus stays where the learner is');
    await page.keyboard.press('Tab');
    assert.equal(await inside(), 'Part');
    await menu(app, 'Part').selectOption({ label: 'Flute' });
    await says(page, prompts.start);
    // Out of the app to its lower third, and in again.
    await page.locator('#exit').focus();
    await page.keyboard.press('Shift+Tab');
    assert.equal(await page.evaluate(() => document.activeElement.tagName), 'IFRAME');
    await start(app).press('Enter');
    await says(page, 'Name this note.');
    assert.equal(await app.locator('.staff-panel').evaluate(node => getComputedStyle(node).animationName), 'none');
    const note = readStaff(await app.locator('.practice-play .staff-panel > .staff').first().getAttribute('aria-label'));
    if (note.accidental) await page.keyboard.down(note.accidental > 0 ? 'ArrowUp' : 'ArrowDown');
    await page.keyboard.press(note.letter.toLowerCase());
    await says(page, prompts.done);
    assert.equal(await page.evaluate(() => document.activeElement.id), 'keep');
    await page.keyboard.press('Enter');
    await sentence(page, 'play', 'Flute', 'Note names');
    await lesson.close();
  },
  /** Reduced motion is about movement. The squirrels still have their say. */
  async 'reduced motion'(browser) {
    const lesson = await learner(browser, { ...usual, reducedMotion: 'reduce' }), { page, app } = lesson;
    await go(page, address);
    if (!community) {
      await page.locator('#interlude').waitFor();
      await page.waitForFunction(() => window.announced.length === 1);
      await page.locator('#skip').click();
    }
    await says(page, prompts.sentence);
    assert.equal(await app.locator('[data-lesson-here]').evaluate(node => getComputedStyle(node).animationName), 'none');
    await lesson.close();
  },
  /** On a phone with valves, the app asks for the hand first. */
  async hand(browser) {
    const lesson = await learner(browser, profile('phone')), { page, app } = lesson;
    await begin(page);
    await menu(app, 'Activity').selectOption('play');
    await menu(app, 'Part').selectOption({ label: 'B♭ Trumpet' });
    await start(app).click();
    await says(page, 'First, place your fingers. The screen shows how.');
    await app.getByRole('button', { name: 'Place them for me' }).click();
    await app.getByRole('button', { name: 'Play', exact: true }).click();
    await says(page, 'Play this note.');
    await lesson.close();
  },
  /** A practiced setup and a history on this device stay exactly as they are, also after practicing on from the lesson. */
  async 'saved setup'(browser) {
    const lesson = await learner(browser), { page, app } = lesson;
    await go(page, '/notes/');
    await page.locator('.tug-who select[aria-label="Activity"]').selectOption('read');
    await page.locator('.tug-who select[aria-label="Part"]').selectOption({ label: 'Alto clef' });
    await page.locator('.tug-who select[aria-label="Answer method"]').selectOption({ label: 'Piano keys' });
    await page.getByRole('button', { name: 'Start Practice', exact: true }).click();
    await page.locator('.practice-play .staff:visible').first().waitFor();
    await page.getByRole('button', { name: 'Finish', exact: true }).click();
    await page.waitForTimeout(400);
    await go(page, '/watch/notes/');
    const before = await saved(page);
    assert.ok(before.databases['tunotes-progress'].stores.meta[1].length, 'There is a saved setup');
    await begin(page);
    await menu(app, 'Part').selectOption({ label: 'Bass clef' });
    await start(app).click();
    await says(page, 'Name this note.');
    await answer(app, 'Note names');
    await says(page, prompts.done);
    await page.locator('#keep').click();
    await sentence(page, 'read', 'Bass clef', 'Note names');
    await page.getByRole('button', { name: 'Start Practice' }).click();
    await page.locator('.practice-play .staff:visible').first().waitFor();
    assert.match(await page.locator('#practice-counts').textContent(), /^0 correct \/ 0 attempts/, 'No answer came along');
    await answer(page, 'Note names');
    await page.waitForTimeout(500);
    await go(page, '/watch/notes/');
    assert.deepEqual(await saved(page), before);
    await go(page, '/notes/');
    await page.locator('.tug-who').waitFor();
    assert.equal(await page.locator('.tug-who select[aria-label="Part"]').inputValue(), 'alto');
    assert.equal(await page.locator('.tug-who select[aria-label="Answer method"]').inputValue(), 'piano');
    await lesson.close();
  },
  /** The same walls as a demonstration, and real focus inside them. */
  async sealed(browser) {
    const lesson = await learner(browser), { page, app, requests } = lesson;
    await begin(page);
    assert.equal(await page.locator('#stage iframe').getAttribute('sandbox'), 'allow-scripts');
    assert.deepEqual(await app.locator('body').evaluate(() => ({ origin: self.origin, fetch: typeof fetch, socket: typeof WebSocket, database: typeof indexedDB, worker: 'serviceWorker' in navigator, devices: navigator.mediaDevices })),
      { origin: 'null', fetch: 'undefined', socket: 'undefined', database: 'undefined', worker: false, devices: undefined });
    assert.ok(requests.every(url => url.startsWith(origin) || url.startsWith('data:') || url.startsWith('blob:')), 'Everything comes from this site');
    // Not even a link of the app leaves the lesson.
    await app.locator('body').evaluate(() => { const link = document.createElement('a'); link.href = '/tune/'; link.textContent = 'away'; document.body.append(link); link.click(); link.remove(); });
    await page.waitForTimeout(300);
    await says(page, prompts.sentence);
    assert.equal(await menu(app, 'Activity').count(), 1);
    // By itself the frame's page does nothing.
    await go(page, '/watch/notes/?learn=start-practice');
    assert.equal(await page.locator('#app').innerHTML(), '');
    await lesson.close();
  },
  /** Ten minutes with nobody there change nothing. */
  async waiting(browser) {
    const lesson = await learner(browser), { page, app } = lesson;
    await page.clock.install();
    await begin(page);
    await page.clock.fastForward('10:00');
    await start(app).click();
    await says(page, 'Name this note.');
    await page.clock.fastForward('10:00');
    await page.clock.runFor(1000);
    assert.equal(await phase(page), 'learning');
    await answer(app, 'Note names');
    await says(page, prompts.done);
    await lesson.close();
  },
  async failures(browser) {
    const lesson = await learner(browser, usual, { expectErrors: true }), { page, context } = lesson;
    await context.route('**/watch/notes-app.js', route => route.abort());
    await go(page, address + '&cutscenes=off&from=arcade');
    await says(page, 'This lesson isn’t opening right now.');
    assert.equal(await page.locator('#keep').getAttribute('href'), '/notes/');
    assert.equal(await page.locator('#library').isVisible(), true);
    await context.unroute('**/watch/notes-app.js');
    await page.getByRole('button', { name: 'Try again' }).click();
    await says(page, prompts.sentence);
    await go(page, '/watch/lesson/?lesson=nothing&from=arcade');
    await page.waitForURL(url => url.pathname === '/learn/' && url.search === '?from=arcade');
    await lesson.close();
  },
  async 'tune-one-note finish desktop'(browser) { await tuneFinish(browser, usual); },
  async 'tune-one-note finish phone'(browser) { await tuneFinish(browser, profile('phone')); },
  async 'tune-one-note keyboard'(browser) {
    const lesson = await learner(browser, { ...usual, reducedMotion: 'reduce' }), { page, app } = lesson;
    await go(page, '/learn/?cutscenes=off');
    await page.locator('#tune-one-note').press('Enter');
    await says(page, tunePrompts.start);
    await app.locator('.tuner-mic:focus').waitFor();
    assert.equal(await app.locator('[data-lesson-here]').evaluate(node => getComputedStyle(node).animationName), 'none');
    await page.keyboard.press('Space');
    await says(page, tunePrompts.tune);
    await page.locator('#pitch-slider:focus').waitFor();
    for (let i = 0; i < 12; i++) await page.keyboard.press('ArrowLeft');
    await says(page, tunePrompts.hold);
    await says(page, tunePrompts.done);
    assert.equal(await page.evaluate(() => document.activeElement.id), 'keep');
    await page.keyboard.press('Enter');
    await page.waitForURL(url => url.pathname === '/tune/');
    await lesson.close();
  },
  async 'tune-one-note wandering'(browser) {
    const lesson = await learner(browser), { page, app } = lesson;
    await tuneBegin(page);
    await app.getByRole('link', { name: 'Reference tone', exact: true }).click();
    await says(page, tunePrompts.away);
    assert.equal(await page.locator('#pitch').isHidden(), true);
    await page.getByRole('button', { name: 'Back to the lesson' }).click();
    await says(page, tunePrompts.start);
    assert.equal(await page.locator('#back').isHidden(), true);
    await tunerStart(app).click();
    await says(page, tunePrompts.tune);
    assert.equal(await page.locator('#pitch').isVisible(), true);
    await app.getByRole('link', { name: 'Metronome', exact: true }).click();
    await says(page, tunePrompts.away);
    assert.equal(await page.locator('#pitch').isHidden(), true);
    await app.getByRole('link', { name: 'Tuner', exact: true }).click();
    await says(page, tunePrompts.tune);
    assert.equal(await page.locator('#pitch').isVisible(), true);
    await tunerStart(app).click();
    await says(page, tunePrompts.start);
    assert.equal(await page.locator('#pitch').isHidden(), true);
    await tunerStart(app).click();
    await says(page, tunePrompts.tune);
    await page.locator('#pitch-slider').fill('0');
    await says(page, tunePrompts.done);
    await lesson.close();
  },
  async 'tune-one-note sealed'(browser) {
    const lesson = await learner(browser), { page, app, requests } = lesson;
    await go(page, '/tune/');
    await page.locator('.tuner-stage').waitFor();
    await page.evaluate(() => localStorage.setItem('tuno.preferences.v1', JSON.stringify({ a4: 444, tunerView: 'dial', tempo: 112 })));
    await go(page, '/tune/');
    await page.locator('.tuner-stage[data-view="dial"]').waitFor();
    const before = await saved(page);
    requests.length = 0;
    await tuneBegin(page);
    const frame = page.locator('#stage iframe');
    assert.equal(await frame.getAttribute('sandbox'), 'allow-scripts');
    assert.equal(await frame.getAttribute('allow'), "autoplay *; microphone 'none'");
    assert.deepEqual(await app.locator('body').evaluate(() => ({
      origin: self.origin, fetch: typeof fetch, socket: typeof WebSocket, database: typeof indexedDB,
      worker: 'serviceWorker' in navigator, devicesPresent: Boolean(navigator.mediaDevices),
      devicesIsReal: navigator.mediaDevices instanceof EventTarget,
    })), { origin: 'null', fetch: 'undefined', socket: 'undefined', database: 'undefined', worker: false, devicesPresent: true, devicesIsReal: false });
    assert.ok(requests.every(url => url.startsWith(origin) || url.startsWith('data:') || url.startsWith('blob:')), 'Everything comes from this site');
    await tunerStart(app).click();
    await says(page, tunePrompts.tune);
    await page.locator('#pitch-slider').fill('0');
    await says(page, tunePrompts.done);
    await page.locator('#keep').click();
    await page.waitForURL(url => url.pathname === '/tune/');
    await page.locator('.tuner-stage[data-view="dial"]').waitFor();
    assert.equal(await page.evaluate(() => JSON.parse(localStorage.getItem('tuno.preferences.v1')).a4), 444);
    assert.equal(await page.evaluate(() => JSON.parse(localStorage.getItem('tuno.preferences.v1')).tempo), 112);
    assert.deepEqual(await saved(page), before);
    await go(page, '/watch/tune/?learn=tune-one-note');
    assert.equal(await page.locator('#app').innerHTML(), '');
    await lesson.close();
  },
  async 'tune-one-note waiting'(browser) {
    const lesson = await learner(browser), { page, app } = lesson;
    await page.clock.install();
    await tuneBegin(page);
    await page.clock.fastForward('10:00');
    assert.equal(await phase(page), 'learning');
    await tunerStart(app).click();
    await says(page, tunePrompts.tune);
    await page.clock.fastForward('10:00');
    await page.clock.runFor(1000);
    assert.equal(await phase(page), 'learning');
    await lesson.close();
  },
  async 'set-your-beat finish desktop'(browser) { await beatFinish(browser, usual); },
  async 'set-your-beat finish phone'(browser) { await beatFinish(browser, profile('phone')); },
  async 'set-your-beat sound off & reverse order'(browser) {
    const lesson = await learner(browser, usual), { page, app } = lesson;
    await beatBegin(page);
    await app.locator('.beat-volume button').click();
    await app.getByRole('slider', { name: 'Beat volume' }).fill('0');
    await page.keyboard.press('Escape');
    await app.locator('#view-metronome').getByRole('button', { name: '−5', exact: true }).click();
    assert.equal(await app.locator('#view-metronome .tempo-input').inputValue(), '91');
    await says(page, beatPrompts.start);
    await app.locator('.metronome-play').click();
    await says(page, beatPrompts.beat);
    await watchVisibleBeat(app);
    await says(page, beatPrompts.done);
    await page.locator('#keep').click();
    await page.waitForURL(url => url.pathname === '/tempo/');
    assert.equal(await page.locator('#view-metronome .tempo-input').inputValue(), '91');
    await lesson.close();
  },
  async 'set-your-beat keyboard'(browser) {
    const lesson = await learner(browser, { ...usual, reducedMotion: 'reduce' }), { page, app } = lesson;
    await go(page, '/learn/?cutscenes=off');
    await page.locator('#set-your-beat').press('Enter');
    await says(page, beatPrompts.start);
    await app.locator('.metronome-play:focus').waitFor();
    assert.equal(await app.locator('[data-lesson-here]').evaluate(node => getComputedStyle(node).animationName), 'none');
    assert.equal(await app.locator('#view-metronome .pet-tempo').getAttribute('data-tail-motion'), 'edges');
    await page.keyboard.press('Space');
    await says(page, beatPrompts.speed);
    for (let i = 0; i < 10; i++) {
      if (await app.locator('.tempo-controls button:focus').count()) break;
      await page.keyboard.press('Tab');
    }
    await app.locator('.tempo-controls button:focus').waitFor();
    await page.keyboard.press('Enter');
    await says(page, beatPrompts.beat);
    await says(page, beatPrompts.done);
    assert.equal(await page.evaluate(() => document.activeElement.id), 'keep');
    await page.keyboard.press('Enter');
    await page.waitForURL(url => url.pathname === '/tempo/');
    assert.notEqual(await page.locator('#view-metronome .tempo-input').inputValue(), '96');
    await lesson.close();
  },
  async 'set-your-beat wandering'(browser) {
    const lesson = await learner(browser), { page, app } = lesson;
    await beatBegin(page);
    await app.getByRole('link', { name: 'Tuner', exact: true }).click();
    await says(page, beatPrompts.away);
    await page.getByRole('button', { name: 'Back to the lesson' }).click();
    await says(page, beatPrompts.start);
    await app.locator('.metronome-play').click();
    await says(page, beatPrompts.speed);
    await app.getByRole('link', { name: 'Reference tone', exact: true }).click();
    await says(page, beatPrompts.away);
    await app.getByRole('link', { name: 'Metronome', exact: true }).click();
    await says(page, beatPrompts.speed);
    await app.locator('.metronome-play').click();
    await says(page, beatPrompts.start);
    await app.locator('.metronome-play').click();
    await says(page, beatPrompts.speed);
    await app.locator('#view-metronome').getByRole('button', { name: '+5', exact: true }).click();
    await says(page, beatPrompts.done);
    await lesson.close();
  },
  async 'set-your-beat sealed'(browser) {
    const lesson = await learner(browser), { page, app, requests } = lesson;
    await go(page, '/tune/');
    await page.locator('.tuner-stage').waitFor();
    await page.evaluate(() => localStorage.setItem('tuno.preferences.v1', JSON.stringify({ tempo: 72, tunerView: 'dial', a4: 444 })));
    await go(page, '/tune/');
    await page.locator('.tuner-stage[data-view="dial"]').waitFor();
    const before = await saved(page);
    requests.length = 0;
    await beatBegin(page);
    const frame = page.locator('#stage iframe');
    assert.equal(await frame.getAttribute('sandbox'), 'allow-scripts');
    assert.equal(await frame.getAttribute('allow'), "autoplay *; microphone 'none'");
    assert.deepEqual(await app.locator('body').evaluate(() => ({
      origin: self.origin, fetch: typeof fetch, socket: typeof WebSocket, database: typeof indexedDB,
      worker: 'serviceWorker' in navigator, devices: navigator.mediaDevices,
    })), { origin: 'null', fetch: 'undefined', socket: 'undefined', database: 'undefined', worker: false, devices: undefined });
    await app.locator('.metronome-play').click();
    await says(page, beatPrompts.speed);
    await app.locator('#view-metronome').getByRole('button', { name: '+5', exact: true }).click();
    await says(page, beatPrompts.done);
    assert.ok(requests.every(url => url.startsWith(origin) || url.startsWith('data:') || url.startsWith('blob:')), 'Everything comes from this site');
    assert.equal(requests.some(url => url.includes('metronome-worklet')), false, 'No separate worklet fetch inside sealed frame');
    await page.locator('#keep').click();
    await page.waitForURL(url => url.pathname === '/tempo/');
    assert.equal(await page.locator('#view-metronome .tempo-input').inputValue(), '101');
    assert.deepEqual(await saved(page), before);
    await go(page, '/tempo/');
    await page.locator('#view-metronome .tempo-input').waitFor();
    assert.equal(await page.locator('#view-metronome .tempo-input').inputValue(), '72');
    await go(page, '/watch/tune/?learn=set-your-beat');
    assert.equal(await page.locator('#app').innerHTML(), '');
    await lesson.close();
  },
  async 'set-your-beat waiting'(browser) {
    const lesson = await learner(browser), { page, app } = lesson;
    await page.clock.install();
    await beatBegin(page);
    await page.clock.fastForward('10:00');
    assert.equal(await phase(page), 'learning');
    await app.locator('.metronome-play').click();
    await says(page, beatPrompts.speed);
    await page.clock.fastForward('10:00');
    await page.clock.runFor(1000);
    assert.equal(await phase(page), 'learning');
    await lesson.close();
  },
  async sound(browser) {
    const lesson = await learner(browser), { page, app } = lesson;
    await page.addInitScript(watchAudio);
    const talk = async (target, why) => {
      const now = await target.evaluate(() => performance.now());
      await target.waitForFunction(t => window.sounded > t + 60, now, { timeout: 10_000 }).catch(async error => {
        throw Error(`${why}: expected audio output`, { cause: error });
      });
    };
    const quiet = async (target, why) => {
      const now = await target.evaluate(() => performance.now());
      await new Promise(done => setTimeout(done, 900));
      const late = await target.evaluate(t => window.sounded - t, now);
      assert.ok(late < 250, `${why}: still heard after ${Math.round(late)} ms`);
    };

    // 1. Default-on sound in Official intros (start-practice and tune-one-note).
    if (!community) {
      for (const [id, url] of [['start-practice', address], ['tune-one-note', tuneAddress]]) {
        await go(page, url + '&cutscenes=on');
        await page.locator('#interlude').waitFor();
        if (await page.locator('#sound').textContent() === 'Enable sound') {
          assert.equal(await page.evaluate(() => window.sounded), 0, `${id}: silent while blocked`);
          await page.keyboard.press('Tab');
        }
        await page.getByRole('button', { name: 'Mute', exact: true }).waitFor();
        await talk(page, `${id} intro`);
      }
      // Mute silences booth voices and persists in tuno.watch.muted.
      await page.getByRole('button', { name: 'Mute', exact: true }).click();
      assert.equal(await page.locator('#sound').textContent(), 'Unmute');
      assert.equal(await page.evaluate(() => localStorage.getItem('tuno.watch.muted')), '1');
      await quiet(page, 'muted intro');
      await page.getByRole('button', { name: 'Unmute', exact: true }).click();
      assert.equal(await page.evaluate(() => localStorage.getItem('tuno.watch.muted')), null);
      await talk(page, 'unmuted intro');
    }

    // 2. Autoplay-blocked flow: Enable sound -> first trusted press unlocks sound.
    await blockAutoplay(page);
    await go(page, address + '&cutscenes=on');
    assert.equal(await page.locator('#sound').textContent(), 'Enable sound');
    if (!community) {
      await page.locator('#interlude').waitFor();
      await page.waitForFunction(() => window.announced.length > 0);
      assert.equal(await page.evaluate(() => window.sounded), 0, 'Silent while blocked');
    }
    if (community) await page.locator('#words').click();
    else await page.keyboard.press('Tab');
    await page.getByRole('button', { name: 'Mute', exact: true }).waitFor();
    if (!community) await talk(page, 'unlocked intro');
    await lesson.close();

    // 3. Autoplay-permitted browser starts unmuted with zero user clicks or keys.
    const autoplay = await (engine === 'chromium'
      ? chromium.launch({ args: ['--autoplay-policy=no-user-gesture-required'] })
      : firefox.launch({ firefoxUserPrefs: { 'media.autoplay.default': 0 } }));
    try {
      const openLesson = await learner(autoplay);
      await openLesson.page.addInitScript(watchAudio);
      const urls = community ? [address] : [address, tuneAddress];
      for (const url of urls) {
        await go(openLesson.page, url + '&cutscenes=on');
        await openLesson.page.getByRole('button', { name: 'Mute', exact: true }).waitFor();
        if (!community) {
          await openLesson.page.locator('#interlude').waitFor();
          await talk(openLesson.page, `autoplay ${url}`);
        }
      }
      await openLesson.close();
    } finally { await autoplay.close(); }

    // 4. Iframe audio mute in tune-one-note and set-your-beat persists across reloads.
    const framed = await learner(browser);
    await framed.page.addInitScript(watchAudio);
    await tuneBegin(framed.page);
    await tunerStart(framed.app).click();
    await says(framed.page, tunePrompts.tune);
    await framed.page.getByRole('button', { name: 'Mute', exact: true }).waitFor();
    await talk(framed.page.frames().at(-1), 'simulated tone');
    await framed.page.getByRole('button', { name: 'Mute', exact: true }).click();
    assert.equal(await framed.page.evaluate(() => localStorage.getItem('tuno.watch.muted')), '1');
    await quiet(framed.page.frames().at(-1), 'muted simulated tone');
    await framed.page.reload();
    await says(framed.page, tunePrompts.start);
    assert.equal(await framed.page.locator('#sound').textContent(), 'Unmute');
    await tunerStart(framed.app).click();
    await says(framed.page, tunePrompts.tune);
    await quiet(framed.page.frames().at(-1), 'persisted mute on tune-one-note');
    await framed.page.getByRole('button', { name: 'Unmute', exact: true }).click();
    await talk(framed.page.frames().at(-1), 'unmuted simulated tone');

    await beatBegin(framed.page);
    await framed.app.locator('.metronome-play').click();
    await says(framed.page, beatPrompts.speed);
    await framed.page.getByRole('button', { name: 'Mute', exact: true }).waitFor();
    await talk(framed.page.frames().at(-1), 'unmuted metronome');
    await framed.page.getByRole('button', { name: 'Mute', exact: true }).click();
    assert.equal(await framed.page.locator('#sound').textContent(), 'Unmute');
    await quiet(framed.page.frames().at(-1), 'muted metronome');
    await watchVisibleBeat(framed.app);
    await framed.page.getByRole('button', { name: 'Unmute', exact: true }).click();
    assert.equal(await framed.page.evaluate(() => localStorage.getItem('tuno.watch.muted')), null);
    await framed.close();
  },
  async controls(browser) {
    for (const size of ['phone', 'phone-landscape', 'chromebook', 'classroom', 'narrow']) {
      const lesson = await learner(browser, profile(size)), { page, app } = lesson;
      await go(page, tuneAddress + '&cutscenes=on&from=arcade');
      const tab = page.locator('#tab'), speaker = page.locator('#sound'), menu = page.locator('#controls');
      assert.ok(await tab.isVisible(), `${size}: #tab visible during intro/opening`);
      assert.ok(await speaker.isVisible(), `${size}: #sound visible during intro/opening`);
      assert.equal(await tab.getAttribute('aria-expanded'), 'false');
      assert.equal(await tab.getAttribute('aria-label'), 'Show the controls');
      if (!community) {
        await page.locator('#interlude').waitFor();
        await page.locator('#skip').click();
      }
      await says(page, tunePrompts.start);
      // Open via click/tap.
      if (profile(size).hasTouch) await tab.tap(); else await tab.click();
      await menu.waitFor();
      assert.equal(await tab.getAttribute('aria-expanded'), 'true');
      assert.equal(await tab.getAttribute('aria-label'), 'Hide the controls');
      const checkOpen = await page.evaluate(() => {
        const problems = [], dock = document.querySelector('#dock').getBoundingClientRect();
        if (document.documentElement.scrollWidth > innerWidth) problems.push('scrolls sideways');
        if (dock.height > innerHeight * .65) problems.push(`menu takes ${Math.round(dock.height)} of ${innerHeight}`);
        for (const node of document.querySelectorAll('#bar button, #heading :is(button, a)')) {
          const box = node.getBoundingClientRect();
          if (box.width < 44 || box.height < 44) problems.push(`${node.id} is ${Math.round(box.width)}×${Math.round(box.height)}`);
          if (box.left < -1 || box.right > innerWidth + 1 || box.bottom > innerHeight + 1) problems.push(`${node.id} cut off`);
        }
        const current = document.querySelector('#film [aria-current=true]');
        if (!current) problems.push('missing current lesson');
        else {
          const box = current.getBoundingClientRect();
          if (box.left < -1 || box.right > innerWidth + 1) problems.push('current lesson out of view');
        }
        return problems;
      });
      assert.deepEqual(checkOpen, [], `${size} open controls`);
      if (['chromebook', 'phone', 'phone-landscape'].includes(size)) {
        await page.waitForTimeout(350);
        await reviewScreenshot(page, { path: `${evidence}/controls-${size}.png` });
      }
      // Escape closes menu and returns focus to #tab.
      await page.keyboard.press('Escape');
      assert.equal(await menu.isHidden(), true);
      assert.equal(await page.evaluate(() => document.activeElement.id), 'tab');
      // Enter/Space toggle.
      await page.keyboard.press('Enter');
      assert.equal(await menu.isVisible(), true);
      await page.keyboard.press('Space');
      assert.equal(await menu.isHidden(), true);
      // Upward swipe opens it cleanly.
      const box = await tab.boundingBox();
      await page.mouse.move(box.x + 20, box.y + 30);
      await page.mouse.down();
      await page.mouse.move(box.x + 20, box.y - 30);
      await page.mouse.up();
      assert.equal(await tab.getAttribute('aria-expanded'), 'true', `${size} swipe`);
      if (size === 'chromebook') {
        const reels = await page.locator('#film .reel h2').allTextContents();
        assert.deepEqual(reels, ['Try it yourself', 'Watch how it goes']);
        const lessonIds = await page.locator('#film .reel').first().locator('.shot').evaluateAll(all => all.map(n => n.dataset.entry));
        assert.deepEqual(lessonIds, lessons.map(item => item.id));
        const pics = page.locator('#film .still img');
        assert.equal(await pics.count(), community ? 0 : lessonIds.length + playlist('library').length);
        if (community) assert.doesNotMatch(await menu.innerText(), /squirrel|dog|uno/i);
        else {
          for (const pic of await pics.all()) {
            await pic.scrollIntoViewIfNeeded();
            await pic.evaluate(node => node.decode());
          }
        }
        // Replay restarts without intro.
        await tunerStart(app).click();
        await says(page, tunePrompts.tune);
        assert.equal(await tab.getAttribute('aria-expanded'), 'false', 'menu closes on frame interaction');
        await tab.click();
        await page.locator('#replay').click();
        await says(page, tunePrompts.start);
        assert.equal(await page.locator('#interlude').count(), 0);
        // Next / Previous cycle lessons preserving from & cutscenes.
        await tab.click();
        await page.locator('#next-lesson').click();
        await page.waitForURL(url => url.pathname === '/watch/lesson/' && url.searchParams.get('lesson') === 'set-your-beat' && url.searchParams.get('from') === 'arcade');
        await page.locator('#skip').click({ timeout: 1500 }).catch(() => {});
        await says(page, beatPrompts.start);
        await tab.click();
        await page.locator('#previous').click();
        await page.waitForURL(url => url.pathname === '/watch/lesson/' && url.searchParams.get('lesson') === 'tune-one-note' && url.searchParams.get('from') === 'arcade');
        await page.locator('#skip').click({ timeout: 1500 }).catch(() => {});
        await says(page, tunePrompts.start);
        // Open app & Exit links.
        await tab.click();
        assert.equal(await page.locator('#turn').getAttribute('href'), '/tune/');
        await page.locator('#menu-exit').click();
        await page.waitForURL(url => url.pathname === '/learn/' && url.search === '?from=arcade' && url.hash === '#tune-one-note');
      }
      await lesson.close();
    }
  },
};

async function watchVisibleBeat(app) {
  const pet = app.locator('#view-metronome .pet-tempo');
  const first = await pet.getAttribute('data-beat');
  await app.locator(`#view-metronome .pet-tempo[data-beat="${first === 'left' ? 'right' : 'left'}"]`).waitFor();
}

async function beatFinish(browser, options) {
  const lesson = await learner(browser, options), { page, app } = lesson;
  await go(page, beatAddress + '&cutscenes=on&from=arcade');
  if (!community) {
    await page.locator('#interlude').waitFor();
    await page.locator('#skip').click();
  }
  await says(page, beatPrompts.start);
  if (community) assert.deepEqual(await page.evaluate(() => window.announced), []);
  assert.equal(await app.locator('.metronome-play').getAttribute('data-lesson-here'), '');
  assert.equal(await app.locator('#view-metronome .tempo-input').inputValue(), '96');
  await app.locator('.metronome-play').click();
  await says(page, beatPrompts.speed);
  assert.equal(await app.locator('.tempo-controls').getAttribute('data-lesson-here'), '');
  const plus5 = app.locator('#view-metronome').getByRole('button', { name: '+5', exact: true });
  await plus5.click();
  await plus5.click();
  assert.equal(await app.locator('#view-metronome .tempo-input').inputValue(), '106');
  await says(page, beatPrompts.beat);
  await watchVisibleBeat(app);
  await says(page, beatPrompts.done);
  assert.equal(await page.evaluate(() => document.activeElement.id), 'keep');
  assert.equal(await page.locator('#stage iframe').evaluate(node => node.inert), true);
  assert.match(await page.locator('#keep').getAttribute('href'), /^\/tempo\/\?activity=[\w.-]+$/);
  await page.locator('#keep').click();
  await page.waitForURL(url => url.pathname === '/tempo/');
  assert.equal(await page.locator('#view-metronome .tempo-input').inputValue(), '106');
  const back = page.getByRole('link', { name: `Back to ${names.tutorials}`, exact: true });
  await back.waitFor();
  await back.click();
  await page.waitForURL(url => url.pathname === '/learn/' && url.search === '?from=arcade' && url.hash === '#set-your-beat');
  await page.locator('#set-your-beat:focus').waitFor();
  await lesson.close();
}

async function tuneFinish(browser, options) {
  const lesson = await learner(browser, options), { page, app } = lesson;
  await go(page, tuneAddress + '&cutscenes=on&from=arcade');
  if (!community) {
    await page.locator('#interlude').waitFor();
    await page.locator('#skip').click();
  }
  await says(page, tunePrompts.start);
  if (community) assert.deepEqual(await page.evaluate(() => window.announced), []);
  assert.equal(await app.locator('.tuner-stage').getAttribute('data-view'), 'trail');
  assert.equal(await tunerStart(app).getAttribute('data-lesson-here'), '');
  assert.equal(await page.locator('#pitch').isHidden(), true);
  await tunerStart(app).click();
  await says(page, tunePrompts.tune);
  assert.doesNotMatch(await page.locator('#words').textContent(), /higher|lower/i);
  assert.equal(await page.locator('#pitch').isVisible(), true);
  assert.match(await page.locator('.lesson-pitch-note').textContent(), /No microphone is on/);
  await app.locator('.pitch-note', { hasText: 'B♭4' }).waitFor();
  await app.locator('.pitch-detail', { hasText: 'sharp' }).waitFor();
  // Moving the wrong way keeps the lesson going and leaves the prompt neutral.
  await page.locator('#pitch-up').click();
  await page.waitForTimeout(250);
  assert.equal(await phase(page), 'learning');
  assert.equal(await page.locator('#words').textContent(), tunePrompts.tune);
  await app.locator('.pitch-detail', { hasText: 'sharp' }).waitFor();
  // Overshooting flat keeps it going too.
  await page.locator('#pitch-slider').fill('-36');
  await app.locator('.pitch-detail', { hasText: 'flat' }).waitFor();
  assert.equal(await phase(page), 'learning');
  // Bringing it in tune and holding completes the lesson.
  await page.locator('#pitch-slider').fill('0');
  await says(page, tunePrompts.hold);
  // A busy computer can lose the sound for a moment, and the tuner then hears it again.
  await app.locator('.tuner-stage[data-tuned=true]').waitFor();
  await says(page, tunePrompts.done);
  assert.equal(await page.locator('#pitch').isHidden(), true);
  assert.equal(await page.evaluate(() => document.activeElement.id), 'keep');
  assert.equal(await page.locator('#stage iframe').evaluate(node => node.inert), true);
  assert.equal(await page.locator('#keep').getAttribute('href'), '/tune/');
  await page.locator('#keep').click();
  await page.waitForURL(url => url.pathname === '/tune/');
  const back = page.getByRole('link', { name: `Back to ${names.tutorials}`, exact: true });
  await back.waitFor();
  await back.click();
  await page.waitForURL(url => url.pathname === '/learn/' && url.hash === '#tune-one-note');
  await page.locator('#tune-one-note:focus').waitFor();
  await lesson.close();
}
/** Every step where the learner's own controls are all in view above the lower third. */
const layout = size => ({ name: 'layout ' + size, async run(browser) {
  const lesson = await learner(browser, profile(size)), { page, app } = lesson;
  async function fits(step, ...parts) {
    await page.waitForTimeout(300);
    await reviewScreenshot(page, { path: `${evidence}/${step}-${size}.png` });
    const third = await page.locator('#third').boundingBox(), { width } = page.viewportSize();
    assert.equal(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth && document.documentElement.scrollHeight <= innerHeight), true, step);
    for (const part of parts) for (const [index, node] of (await part.filter({ visible: true }).all()).entries()) {
      const box = await node.boundingBox();
      assert.ok(box.y >= -1 && box.y + box.height <= third.y + 1 && box.x >= -1 && box.x + box.width <= width + 1, `${step} at ${size}: ${index} of ${part} at ${JSON.stringify(box)}, above ${third.y}`);
    }
    for (const node of await page.locator('#third :is(button, a):visible').all()) { const box = await node.boundingBox(); assert.ok(box.height >= 44 && box.y + box.height <= page.viewportSize().height, step); }
    await assertBar(page, step, size, third);
  }
  await go(page, '/learn/?from=arcade');
  await page.locator('.lesson-card').first().waitFor();
  assert.equal(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth), true);
  await reviewScreenshot(page, { path: `${evidence}/library-${size}.png`, fullPage: true });
  await begin(page);
  await fits('sentence', menu(app, 'Activity'), menu(app, 'Part'), menu(app, 'Answer method'), app.locator('.start-split'));
  await menu(app, 'Activity').selectOption('play');
  await menu(app, 'Part').selectOption({ label: 'Flute' });
  await says(page, prompts.start);
  await fits('start', menu(app, 'Part'), app.locator('.start-split'));
  await start(app).click();
  await says(page, 'Name this note.');
  await fits('answer', app.locator('.practice-play .staff'), app.locator('.note-entry button'));
  await answer(app, 'Note names', false);
  await fits('missed', app.locator('.note-entry button'));
  await answer(app, 'Note names');
  await says(page, prompts.done);
  await fits('done');
  await begin(page);
  await menu(app, 'Answer method').selectOption({ label: 'Piano keys' });
  await start(app).click();
  await says(page, 'Play this note.');
  await fits('piano', app.locator('.practice-play .staff'), app.locator('.piano-key'));
  await lesson.close();
} });

const tuneLayout = size => ({ name: 'tune-one-note layout ' + size, async run(browser) {
  const lesson = await learner(browser, profile(size)), { page, app } = lesson;
  async function fits(step, ...parts) {
    await page.waitForTimeout(300);
    await reviewScreenshot(page, { path: `${evidence}/${step}-${size}.png` });
    const third = await page.locator('#third').boundingBox(), { width, height } = page.viewportSize();
    assert.equal(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth && document.documentElement.scrollHeight <= innerHeight), true, `${step} at ${size} overflows`);
    for (const part of parts) for (const [index, node] of (await part.filter({ visible: true }).all()).entries()) {
      const box = await node.boundingBox();
      assert.ok(box.y >= -1 && box.y + box.height <= third.y + 1 && box.x >= -1 && box.x + box.width <= width + 1, `${step} at ${size}: ${index} of ${part} at ${JSON.stringify(box)}, above ${third.y}`);
    }
    // All in one moment, because the lesson goes on and changes its controls.
    for (const box of await page.locator('#third :is(button, a, input):visible').evaluateAll(nodes => nodes.map(node => node.getBoundingClientRect().toJSON()))) {
      assert.ok(box.height >= 44 && box.y + box.height <= height + 1 && box.x >= -1 && box.x + box.width <= width + 1, `${step} at ${size}: third control ${JSON.stringify(box)}`);
    }
    await assertBar(page, step, size, third);
  }
  await tuneBegin(page);
  await fits('tune-start', tunerStart(app), app.locator('.tuner-stage'));
  await tunerStart(app).click();
  await says(page, tunePrompts.tune);
  await app.locator('.pitch-detail', { hasText: 'sharp' }).waitFor();
  await page.waitForTimeout(900);
  await fits('tune-out', app.locator('.tuner-stage'));
  await page.locator('#pitch-slider').fill('0');
  await says(page, tunePrompts.hold);
  await fits('tune-hold', app.locator('.tuner-stage'));
  await says(page, tunePrompts.done);
  await fits('tune-done', app.locator('.tuner-stage'));
  await lesson.close();
} });

const beatLayout = size => ({ name: 'set-your-beat layout ' + size, async run(browser) {
  const lesson = await learner(browser, profile(size)), { page, app } = lesson;
  async function fits(step, ...parts) {
    await page.waitForTimeout(300);
    await reviewScreenshot(page, { path: `${evidence}/${step}-${size}.png` });
    const third = await page.locator('#third').boundingBox(), { width, height } = page.viewportSize();
    assert.equal(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth && document.documentElement.scrollHeight <= innerHeight), true, `${step} at ${size} overflows`);
    for (const part of parts) for (const [index, node] of (await part.filter({ visible: true }).all()).entries()) {
      const box = await node.boundingBox();
      assert.ok(box.y >= -1 && box.y + box.height <= third.y + 1 && box.x >= -1 && box.x + box.width <= width + 1, `${step} at ${size}: ${index} of ${part} at ${JSON.stringify(box)}, above ${third.y}`);
    }
    // All in one moment, because the lesson goes on and changes its controls.
    for (const box of await page.locator('#third :is(button, a, input):visible').evaluateAll(nodes => nodes.map(node => node.getBoundingClientRect().toJSON()))) {
      assert.ok(box.height >= 44 && box.y + box.height <= height + 1 && box.x >= -1 && box.x + box.width <= width + 1, `${step} at ${size}: third control ${JSON.stringify(box)}`);
    }
    await assertBar(page, step, size, third);
  }
  await beatBegin(page);
  await fits('beat-start', app.locator('.metronome-play'), app.locator('.tempo-controls'), app.locator('.pulse-friend'));
  await app.locator('.metronome-play').click();
  await says(page, beatPrompts.speed);
  await fits('beat-speed', app.locator('.metronome-play'), app.locator('.tempo-controls'), app.locator('.pulse-friend'));
  await app.locator('#view-metronome').getByRole('button', { name: '+5', exact: true }).click();
  await says(page, beatPrompts.beat);
  await fits('beat-new', app.locator('.metronome-play'), app.locator('.tempo-controls'), app.locator('.pulse-friend'));
  await says(page, beatPrompts.done);
  await fits('beat-done', app.locator('.tempo-controls'), app.locator('.pulse-friend'));
  await lesson.close();
} });

try {
  const jobs = [
    ...Object.entries(sections).map(([name, run]) => ({ name, run })),
    finishing('play', 'Flute', 'Note names', 'Name this note.', profile('phone')),
    finishing('sing', 'Alto', 'Movable do', 'Name this note’s syllable.', usual),
    finishing('read', 'Bass clef', 'Fixed do', 'Name this note’s syllable.', profile('fold8-cover')),
    finishing('play', 'Flute', 'Piano keys', 'Play this note.', usual),
    ...['classroom', 'chromebook', 'phone', 'fold8-cover', 'phone-landscape', 'narrow'].map(layout),
    ...['classroom', 'chromebook', 'phone', 'fold8-cover', 'phone-landscape', 'narrow'].map(tuneLayout),
    ...['classroom', 'chromebook', 'phone', 'fold8-cover', 'phone-landscape', 'narrow'].map(beatLayout),
  ].filter(job => !only || only.some(name => job.name.includes(name)));
  await workers(jobs.map(job => ({ ...job, async run(browser) {
    try { await job.run(browser); }
    catch (error) {
      await Promise.all(browser.contexts().flatMap(context => context.pages()).map((page, index) =>
        page.screenshot({ path: `${evidence}/failed-${job.name.replaceAll(/[ ,♭]+/g, '-')}-${index}.png` }).catch(() => {})));
      throw error;
    } finally { await Promise.all(browser.contexts().map(context => context.close())); }
  } })), () => ({ chromium, firefox })[engine].launch(), { size: 5 });
  console.log(`Lessons passed in ${engine}: ${jobs.length} sections`);
} finally { await front.close(); }
