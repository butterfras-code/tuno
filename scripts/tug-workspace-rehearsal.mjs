// Real personal views and engines, on a Tug-enabled build or TUNO_URL.
import assert from 'node:assert/strict';
import { activityUrl } from '../src/shared/sharing/activity-link.ts';
import { captureRange, notesAdapter } from '../src/apps/tunotes/sharing.ts';
import { defaultTimed } from '../src/apps/tunotes/engine/challenge.ts';
import { defaultPreset } from '../src/apps/tunotes/domain/presets.ts';
import { chromium, firefox } from './test-browsers.mjs';
import { tugHost } from './test-host.mjs';
import { notesMode, selectPlayer, startPractice, readyForAnswer, printedNote, tryFingerings } from './notes-setup-helpers.mjs';
import { primaryViewports, viewportProfiles } from './viewport-profiles.mjs';

const engine = process.env.TUNO_BROWSER || 'chromium';
const browser = await ({ chromium, firefox })[engine].launch();
const host = await tugHost();
const errors = [];
const button = (scope, name) => scope.getByRole('button', { name, exact: true });
async function open(profile) {
  const page = await browser.newPage({ ...profile, serviceWorkers: 'block', reducedMotion: 'reduce' });
  page.on('pageerror', error => errors.push(error.message));
  page.setDefaultTimeout(9000);
  await page.goto(host.origin + '/notes/');
  const tug = page.locator('.tug-inline:visible');
  await tug.locator('.tug-handle').waitFor();
  const field = name => tug.getByLabel(name, { exact: true });
  const size = field('Range size');
  const staff = () => tug.locator('.staff').getAttribute('aria-label');
  return { page, tug, size, field, staff };
}
try {
  const { page, tug, size, field, staff } = await open(primaryViewports[1]);
  assert.equal(await size.inputValue(), '9');
  await tug.locator('.tug-handle').press('ArrowLeft');
  assert.equal(await size.inputValue(), '8');
  assert.equal(await button(tug,'Major key').innerText(), 'No key');
  const handle = tug.locator('.tug-handle');
  await handle.scrollIntoViewIfNeeded();
  const box = await handle.boundingBox();
  await page.mouse.move(box.x + box.width / 2, box.y + box.height / 2);
  await page.mouse.down();
  await page.mouse.move(box.x + box.width / 2 + 80, box.y + box.height / 2);
  await page.mouse.up();
  assert.ok(Number(await size.inputValue()) > 8);
  await button(tug,'↶ Undo').click();
  assert.equal(await size.inputValue(), '8');
  await field('Activity').selectOption('sing');
  await size.fill('3'); await size.press('Enter');
  assert.equal(await staff(), 'F 4, G 4, A 4');
  assert.equal(await field('Answer method').inputValue(), 'movable-do');
  await button(page,'Auto Every').click();
  await page.getByLabel('Note duration').selectOption('2');
  await notesMode(page,'Challenge');
  assert.equal(await staff(), 'F 4, G 4, A 4');
  assert.equal(await field('Answer method').inputValue(), 'movable-do');
  await button(page,'Goal').click();
  await page.getByLabel('Correct notes',{exact:true}).fill('1');
  await button(page,'Correct Only').click();
  await notesMode(page,'Practice');
  assert.equal(await page.getByLabel('Note duration').inputValue(),'2');
  await button(page,'Normal').click();
  for (const gone of ['Expand notes','Choose Notes','Meet your notes','Try fingerings']) assert.equal(await button(page,gone).isVisible(),false,gone);
  await page.getByRole('button',{name:/^Input method: Solfège, Movable Do/}).click();
  await page.locator('[data-input-tile="names"]:visible').click();
  await button(page,'Close input options').click();
  assert.equal(await field('Answer method').inputValue(), 'names');
  await startPractice(page);
  await readyForAnswer(page);
  assert.equal(await tug.count(),0);
  const pitch = await printedNote(page);
  assert.match(pitch,/^[FGA]4$/);
  await page.keyboard.press(pitch[0].toLowerCase());
  await page.locator('#practice-counts').filter({hasText:'1 correct'}).waitFor();
  await button(page,'Finish').click();
  await button(page.locator('.tug-outro'),'Change notes').click();
  assert.equal(await staff(), 'F 4, G 4, A 4');
  assert.equal(await field('Answer method').inputValue(), 'names');
  await notesMode(page,'Challenge');
  assert.equal(await button(page,'Correct Only').getAttribute('aria-pressed'),'true');
  await button(page,'Start Challenge').click();
  await button(page,'Ready').click();
  await page.locator('.challenge-notation .notehead:visible').first().waitFor();
  await readyForAnswer(page);
  await button(page, (await printedNote(page,'.challenge-notation .staff')).startsWith('F') ? 'G' : 'F').first().click();
  await page.waitForFunction(() => document.querySelector('#practice-counts').textContent.includes('1 attempts'));
  await readyForAnswer(page);
  await page.keyboard.press((await printedNote(page,'.challenge-notation .staff'))[0].toLowerCase());
  await button(page,'Change setup').click();
  assert.equal(await staff(),'F 4, G 4, A 4');
  await notesMode(page,'Multi Player');
  assert.equal(await staff(),'F 4, G 4, A 4');
  await button(page,'Add player').click();
  await button(page.locator('dialog:modal'),'Save').click();
  await button(page,'Copy to all').click();
  const copied = await staff();
  await selectPlayer(page,1);
  assert.equal(await staff(),copied);
  await button(tug,'5').click();
  await selectPlayer(page,2);
  assert.equal(await staff(),copied);
  await selectPlayer(page,1);
  assert.equal(await size.inputValue(),'5');
  await button(page,'Pass and Play').click();
  await button(page,'Goal').click();
  await page.locator('.multiplayer-view').getByLabel('Correct notes',{exact:true}).fill('1');
  await button(page,'Start round').click();
  for (const turn of [1,2]) {
    await page.locator('.multiplayer-round h2').filter({hasText:'Turn '+turn}).waitFor();
    await button(page,'I’m ready!').click();
    await page.locator('.multiplayer-panel[data-phase=playing]').waitFor();
    const note = await printedNote(page,'.multiplayer-panel .staff-panel .staff');
    await page.keyboard.press('Key' + 'QWERTYU'['ABCDEFG'.indexOf(note[0])]);
  }
  await page.locator('.multiplayer-result-row').first().waitFor();
  assert.equal(await page.locator('.multiplayer-result-row').count(),2);
  await notesMode(page,'Practice');
  assert.equal(await staff(),'F 4, G 4, A 4');
  await page.close();

  const phone = await open(primaryViewports[2]);
  if (engine === 'chromium') {
    const handle = phone.tug.locator('.tug-handle');
    await handle.scrollIntoViewIfNeeded();
    const {x,y,width,height} = await handle.boundingBox();
    const client = await phone.page.context().newCDPSession(phone.page);
    for (const type of ['touchStart','touchMove','touchEnd']) {
      const point = { x: x + width/2 + (type === 'touchMove' ? 45 : 0), y: y + height/2 };
      if (type === 'touchEnd') await phone.page.waitForTimeout(150); // Hold the final position before releasing.
      await client.send('Input.dispatchTouchEvent', {type,touchPoints:type === 'touchEnd' ? [] : [point]});
    }
    assert.ok(Number(await phone.size.inputValue()) > 9);
    await client.detach();
  }
  await phone.field('Activity').selectOption('sing');
  await phone.field('Starting pitch').selectOption('G#4');
  await notesMode(phone.page,'Multi Player');
  await phone.tug.locator('.tug-message').filter({hasText:'Practice and Challenge only'}).waitFor();
  assert.equal(await button(phone.page,'Start round').isDisabled(),true);
  await button(phone.tug,'↻ Reset').tap();
  assert.equal(await button(phone.page,'Start round').isEnabled(),true);
  await notesMode(phone.page,'Practice');
  assert.equal(await phone.field('Starting pitch').inputValue(),'G#4');
  await phone.field('Activity').selectOption('play');
  await phone.field('Part').selectOption('trumpet-bb');
  await tryFingerings(phone.page);
  await phone.page.locator('.warm-up').waitFor();
  await button(phone.page,'Skip').tap();
  assert.equal(await phone.field('Part').inputValue(),'trumpet-bb');
  assert.equal(await phone.field('Answer method').inputValue(),'trumpet-bb');
  assert.match(await phone.page.locator('.start-split-toggle').first().getAttribute('aria-label'),/Trumpet/);
  assert.equal(await phone.page.evaluate(() => localStorage.getItem('tunotes:class-personal-range')),null);
  await phone.page.close();

  const auto = await open(primaryViewports[1]);
  await button(auto.page,'Auto Every').click();
  await auto.page.getByLabel('Tempo in BPM').fill('120');
  await auto.page.getByLabel('Tempo in BPM').press('Tab');
  await auto.page.getByLabel('Note duration').selectOption('2');
  await button(auto.page,'Start Practice').click();
  await auto.page.locator('.practice-play .upcoming-note').waitFor();
  assert.equal(await auto.page.locator('.practice-play .staff').first().getAttribute('data-value'),'dotted-half');
  await button(auto.page,'Finish').click();
  await button(auto.page.locator('.tug-outro'),'Done').click();
  assert.equal(await auto.page.getByLabel('Tempo in BPM').inputValue(),'120');
  await auto.page.close();

  const link = await activityUrl(host.origin + '/notes/', notesAdapter, {
    mode:'practice', ranges:[captureRange(defaultPreset,false,false)], pace:'instant',
    intro:false, rules:defaultTimed, format:'turns',
  });
  const shared = await browser.newPage({serviceWorkers:'block'});
  await shared.goto(link);
  await button(shared,'Start Practice').waitFor();
  assert.equal(await shared.locator('.tug-inline').count(),0);
  await button(shared,'Start Practice').click();
  await readyForAnswer(shared);
  await shared.close();
  const layout = await open(primaryViewports[0]);
  for (const profile of [...viewportProfiles, {id:'200% Chromebook',viewport:{width:683,height:325}}]) {
    await layout.page.setViewportSize(profile.viewport);
    for (const mode of ['Practice','Challenge','Multi Player']) {
      await notesMode(layout.page,mode);
      await layout.tug.locator('.tug-handle').waitFor();
      const {width,height} = profile.viewport, start = layout.page.locator(mode === 'Multi Player' ? '.multiplayer-start' : '.start-split:visible');
      await layout.page.evaluate(() => scrollTo(0,0));
      const at = await start.boundingBox(), where = profile.id+' '+mode+' '+JSON.stringify(at);
      // Top right on a computer or tablet, by the thumb on a phone. Always on the first screen.
      assert.ok(at.y >= 0 && at.y+at.height <= height && at.x+at.width/2 > width/2 && at.height >= 44,where);
      if (width < 760) {
        assert.ok(at.y > height/2,where);
        const yard = layout.tug.locator('.tug-yard'); await yard.scrollIntoViewIfNeeded(); const box = await yard.boundingBox();
        await layout.page.mouse.move(box.x+10,box.y+5); await layout.page.mouse.down();
        await layout.page.waitForFunction(node => getComputedStyle(node).pointerEvents === 'none',await start.elementHandle());
        await layout.page.mouse.up();
        await layout.page.waitForFunction(node => getComputedStyle(node).pointerEvents !== 'none',await start.elementHandle());
      } else if (width > height) assert.ok(at.y < height/2,where);
      if (mode === 'Practice' && ['chromebook','phone'].includes(profile.id)) {
        await layout.page.evaluate(() => scrollTo(0,0));
        const box = await layout.page.getByRole('group',{name:'Practice Mode',exact:true}).boundingBox();
        assert.ok(box.y >= 0 && box.y+box.height <= height,profile.id+' pace controls '+JSON.stringify(box));
        const rope = await layout.tug.locator('.tug-yard').boundingBox(); assert.ok(box.y >= rope.y+rope.height-1,'Practice Mode is below the rope');
      }
      assert.ok(await layout.page.evaluate(() => document.documentElement.scrollWidth <= innerWidth + 1),profile.id+' '+mode);
      if (mode === 'Practice' && width < 760) {
        // A longer name must not move the rope, and typing a size must not keep Start away.
        const top = async pitch => { await layout.field('Starting pitch').selectOption(pitch); return layout.tug.locator('.tug-yard').evaluate(node => node.getBoundingClientRect().top + scrollY); };
        await layout.field('Range size').fill('8'); await layout.field('Range size').press('Enter');
        await layout.page.waitForFunction(node => getComputedStyle(node).opacity === '1',await start.elementHandle());
        assert.equal(await top('C4'),await top('Bb3'),where+' the rope stays put');
      }
    }
  }
  assert.deepEqual(errors,[]);
  console.log(engine + ' Tug workspace, rounds, handoffs and layout passed');
} finally { await browser.close(); await host.close(); }
