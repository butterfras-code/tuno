import { captureFailure, reviewScreenshot } from './verification-screenshots.mjs';
import { viewportProfiles } from './viewport-profiles.mjs';
import { checkMalletPicker } from './mallet-scenarios.mjs';
import { checkAutoEvery } from "./notes-auto-every-scenarios.mjs";
import { readNotesData } from './notes-storage-helpers.mjs';
import assert from 'node:assert/strict';
import { chromium, firefox } from './test-browsers.mjs';
import { hostBuild } from './test-host.mjs';
import { openRange, applyDraft, notesMode, startPractice, setPacing, openIntro, tugOnScreen } from './notes-setup-helpers.mjs';
import { emptySnapshot } from '../src/apps/tunotes/persistence/store.ts';
import { keySignature } from '../src/apps/tunotes/domain/notation.ts';

const browser = await ({chromium,firefox})[process.env.TUNO_BROWSER || 'chromium'].launch();
const host = await hostBuild();
const errors = [];
try {
  const themes = ['sunny','under','wonderland','classic'];
  for (const theme of themes) await checkMalletPicker(browser,host.url,theme);
  for (const theme of themes) {
    const page = await browser.newPage({reducedMotion:'reduce'});
    await page.goto(new URL('/notes/?theme=' + theme, host.url).href);
    await openRange(page);
    for (const name of ['Band instruments','Flute'])
      await page.getByRole('button',{name,exact:true}).click();
    const tile = page.locator('[data-preset-id="flute-starter"]');
    const staff = tile.locator('.range-preset-staff');
    const ink = () => staff.evaluate(svg => getComputedStyle(svg).color);
    await page.mouse.move(0,0);
    const normal = await ink();
    for (const {id,viewport} of viewportProfiles) {
      await page.setViewportSize(viewport);
      await tile.hover();
      assert.equal(await ink(),normal,theme + ' ' + id + ' hovered staff');
      await reviewScreenshot(page, {path:'dist/validation/range-ink/' + theme + '-' + id + '.png'});
    }
    await page.mouse.move(0,0);
    await tile.focus();
    await page.keyboard.press('Tab');
    await page.keyboard.press('Shift+Tab');
    assert(await tile.evaluate(el => el.matches(':focus-visible')));
    assert.equal(await ink(),normal,theme + ' keyboard-focused staff');
    await page.close();
  }
  await checkAutoEvery(browser,host);
  for (const [width,height] of [[320,667],[375,667],[390,844],[1024,768],[1366,600]]) {
    // Repeat the full editing rules on the narrowest phone and the laptop.
    // Every size opens the picker, checks the controls, drags a note at the
    // rendered scale, cancels, saves a custom range and starts practice.
    const checkEdits = width === 320 || width === 1366;
    const page = await browser.newPage({viewport:{width,height},hasTouch:true});
    page.on('pageerror',error => errors.push(error.message));
    await page.goto(new URL('/notes/',host.url).href);
    await page.locator('.activity-setup-toolbar').waitFor();
    assert.equal(await page.getByRole('button',{name:/^(Choose preset…|Select range|Customize…)$/}).count(),0,'redundant setup buttons are removed');
    if (width===375 || width===1366) await reviewScreenshot(page, {path:`dist/validation/notes-entry-${browser.browserType().name()}-${width}.png`});
    assert.equal(await page.getByRole('tab',{name:'Practice settings',exact:true}).count(),0);
    const actions = await page.locator('.activity-setup-toolbar > .practice-setup-tabs > button:not([hidden]), .activity-setup-toolbar > .start-split').evaluateAll(nodes=>nodes.filter(n=>n.getClientRects().length).map(n=>{const r=n.getBoundingClientRect();return {left:r.left,right:r.right,width:r.width,height:r.height,top:r.top};}));
    if (await tugOnScreen(page)) { assert.equal(actions.length,1,'one Start button'); assert.ok(actions[0].right > width*.75); }
    else { assert.equal(actions.length,2); assert.ok(actions[0].right<=actions[1].left+1 && actions[1].width>=actions[0].width); assert.ok(Math.abs(actions[0].height-actions[1].height)<=1); assert.ok(Math.abs(actions[0].top-actions[1].top)<=1); }
    const modes = page.getByRole('group',{name:'Practice Mode',exact:true});
    assert.equal(await modes.getByRole('button',{name:'Normal',exact:true}).getAttribute('aria-pressed'),'true');
    assert.equal(await modes.getByRole('button',{name:'Auto Every',exact:true}).isDisabled(),false);
    assert.equal(await modes.getByRole('combobox').count(),0,'Timing controls appear only when Auto Every is selected');
    await modes.getByRole('button',{name:'Correct Only',exact:true}).click();
    assert.equal(await modes.getByRole('button',{name:'Correct Only',exact:true}).getAttribute('aria-pressed'),'true');
    assert.equal(await readNotesData(page, data => data.configuration.continueAfter),'correct');
    await modes.getByRole('button',{name:'Normal',exact:true}).click();
    const summary = page.locator('#preset-summary');
    const original = await summary.textContent();
    const open = async (name = 'Choose Notes') => {
      await openRange(page); await page.getByRole('button',{name:'Custom',exact:true}).click();
    };
    const notesTab = page.getByRole('button',{name:await page.locator('.tug-inline:visible').count() ? 'Presets and Custom' : 'Choose Notes',exact:true});
    await openRange(page);
    const badges = page.locator('.range-picker-home .range-badge:visible');
    assert.equal(await badges.count(),5);
    assert(await badges.evaluateAll(nodes => nodes.every(badge => {
      const rim = badge.getBoundingClientRect(), icon = badge.firstElementChild.getBoundingClientRect();
      return Math.abs(icon.x + icon.width/2 - rim.x - rim.width/2) < 1 &&
        Math.abs(icon.y + icon.height/2 - rim.y - rim.height/2) < 1;
    })), 'range icons stay centered in their rims');
    await page.keyboard.press('Escape');
    assert.equal(await notesTab.evaluate(n=>document.activeElement===n),true,'closing returns focus to Notes');
    await open();
    const dialog = page.locator('.range-picker-dialog[open]');
    if (width <= 600) {
      const layout = await dialog.evaluate(d => ({scroll:d.scrollHeight,height:d.clientHeight,
        saveBottom:d.querySelector('.visual-range-actions').getBoundingClientRect().bottom,
        clefs:[...d.querySelectorAll('.practice-clef-button')].map(n=>({y:n.getBoundingClientRect().y,overflows:n.scrollWidth>n.clientWidth}))}));
      await dialog.getByRole('button',{name:'Accept',exact:true}).scrollIntoViewIfNeeded();
      assert.ok(await dialog.getByRole('button',{name:'Accept',exact:true}).isVisible());
      assert.ok(layout.clefs.every(c=>Math.abs(c.y-layout.clefs[0].y)<1 && !c.overflows),'four mobile clefs share a compact row');
    }
    if (width >= 1000) {
      const layout = await dialog.evaluate(d => ({top:d.getBoundingClientRect().top,scroll:d.scrollHeight,height:d.clientHeight,
        saveBottom:d.querySelector('.visual-range-actions').getBoundingClientRect().bottom}));
      assert.equal(layout.top,12,'desktop chooser sits near viewport top');
      await dialog.getByRole('button',{name:'Accept',exact:true}).scrollIntoViewIfNeeded();
      assert.ok(await dialog.getByRole('button',{name:'Accept',exact:true}).isVisible(),'Accept is reachable');
    }
    const practiceClefs = dialog.getByRole('group',{name:'Practice clefs',exact:true});
    const selectedClefs = () => practiceClefs.locator('[aria-pressed="true"]').evaluateAll(nodes=>nodes.map(n=>n.getAttribute('aria-label')));
    assert.deepEqual(await selectedClefs(),['Treble']);
    assert.equal(await practiceClefs.locator('svg line').count(),20,'every clef preview includes a staff');
    if (checkEdits) {
      await dialog.getByRole('button',{name:'Lowest note clef: Treble. Change clef',exact:true}).click();
      assert.deepEqual(await selectedClefs(),['Treble','Bass'],'initial practice clefs follow endpoint union');
      await dialog.getByRole('button',{name:'Highest note clef: Treble. Change clef',exact:true}).click();
      assert.deepEqual(await selectedClefs(),['Bass'],'union drops clefs no longer used by endpoints');
      await practiceClefs.getByRole('button',{name:'Bass',exact:true}).click();
      assert.equal(await dialog.getByRole('button',{name:'Accept',exact:true}).isDisabled(),true,'empty clef selection disables Save');
      assert.match(await dialog.textContent(),/Select at least one clef/);
      await practiceClefs.getByRole('button',{name:'Alto',exact:true}).click();
      await dialog.getByRole('button',{name:'Lowest note clef: Bass. Change clef',exact:true}).click();
      await dialog.getByRole('button',{name:'Highest note clef: Bass. Change clef',exact:true}).click();
      await dialog.getByRole('button',{name:'Highest note clef: Alto. Change clef',exact:true}).click();
      assert.deepEqual(await selectedClefs(),['Alto'],'manual practice-clef choices survive endpoint changes');
      await dialog.getByRole('button',{name:'Close range selection',exact:true}).click();
      await open();
      assert.deepEqual(await selectedClefs(),['Treble'],'cancel discards practice-clef draft');
    }
    const keyOptions = dialog.getByRole('group',{name:'Key signature',exact:true});
    assert.equal(await keyOptions.getByRole('button',{name:'No Key',exact:true}).getAttribute('aria-pressed'),'true','Custom preserves the unkeyed clef exercise');
    if (checkEdits) {
      await keyOptions.getByRole('button',{name:'No Key',exact:true}).click();
      await keyOptions.getByRole('button',{name:'Key',exact:true}).click();
      const keyPicker = page.getByRole('dialog',{name:'Choose a key',exact:true});
      assert.equal(await keyPicker.locator('.key-picker-choice').count(),15,'every major key');
      assert.equal(await keyPicker.locator('[data-key="C"] .key-accidental').count(),0);
      assert.equal(await keyPicker.locator('[data-key="E"] .key-accidental').count(),4);
      assert.equal(await keyPicker.locator('[data-key="Bb"] .key-accidental').count(),2);
      assert.equal(await keyPicker.locator('svg').first().getAttribute('data-clef'),'treble');
      assert.equal(await keyPicker.getByRole('button',{name:'D/b',exact:true}).count(),1,'natural minor b retains its letter');
      await keyPicker.getByRole('button',{name:'Close key selection',exact:true}).click();
      assert.equal(await keyOptions.getByRole('button',{name:'No Key',exact:true}).getAttribute('aria-pressed'),'true','closing picker preserves No Key');
      await keyOptions.getByRole('button',{name:'Key',exact:true}).click();
      await keyPicker.getByRole('button',{name:'E/c♯',exact:true}).click();
      assert.equal(await keyOptions.getByRole('button',{name:'Key',exact:true}).getAttribute('aria-pressed'),'true');
      await keyOptions.getByRole('button',{name:'No Key',exact:true}).click();
    }
    const spellings = dialog.getByRole('group',{name:'Additional spellings',exact:true});
    const spellingButtons = ['Sharp','Flat','Natural'].map(name => spellings.getByRole('button',{name,exact:true}));
    const spellingBoxes = await Promise.all(spellingButtons.map(button => button.boundingBox()));
    assert.ok(spellingBoxes.every(box => Math.abs(box.y-spellingBoxes[0].y)<1),'accidentals share a row');
    assert.ok(spellingBoxes[0].y >= (await keyOptions.boundingBox()).y+(await keyOptions.boundingBox()).height,'accidentals sit below key choices');
    for (const button of spellingButtons) assert.equal(await button.getAttribute('aria-pressed'),'false');
    if (checkEdits) {
      await spellingButtons[0].focus(); await page.keyboard.press('Space');
      assert.equal(await spellingButtons[0].getAttribute('aria-pressed'),'true');
      assert.equal(await spellingButtons[1].getAttribute('aria-pressed'),'false','accidental toggles are independent');
      await spellingButtons[1].click(); await spellingButtons[2].click();
      await keyOptions.getByRole('button',{name:'No Key',exact:true}).click();
      for (const button of spellingButtons) {
        assert.equal(await button.getAttribute('aria-pressed'),'true','key setting preserves added spellings');
        await button.click();
      }
    }
    const content = dialog.getByRole('group',{name:'Staff content',exact:true});
    const lines = content.getByRole('button',{name:'Lines',exact:true});
    const spaces = content.getByRole('button',{name:'Spaces',exact:true});
    assert.equal(await lines.getAttribute('aria-pressed'),'true');
    assert.equal(await spaces.getAttribute('aria-pressed'),'true');
    const selectedBackground = await lines.evaluate(n => getComputedStyle(n).backgroundColor);
    assert.equal(selectedBackground,await content.evaluate(n => getComputedStyle(n.closest('dialog').querySelector('.visual-range-pair')).backgroundColor),'selected content keeps its light background');
    const lineBox = await lines.boundingBox(), spaceBox = await spaces.boundingBox();
    assert.ok(spaceBox.x>lineBox.x && Math.abs(lineBox.y-spaceBox.y)<1,'content toggles share one row');
    await lines.click();
    assert.equal(await lines.evaluate(n => getComputedStyle(n).backgroundColor),selectedBackground,'checkmark carries selection without changing background');
    assert.equal(await lines.getAttribute('aria-pressed'),'false');
    assert.equal(await spaces.getAttribute('aria-pressed'),'true','content toggles are independent');
    await spaces.click();
    assert.equal(await dialog.getByRole('button',{name:'Accept',exact:true}).isDisabled(),true,'empty inclusion disables Save');
    assert.match(await dialog.textContent(),/Turn on Lines or Spaces/);
    await lines.click(); await spaces.click();
    assert.equal(await dialog.getByRole('button',{name:'Accept',exact:true}).isEnabled(),true);
    const low = dialog.getByRole('slider',{name:'Lowest note',exact:true});
    const high = dialog.getByRole('slider',{name:'Highest note',exact:true});
    assert.equal(await low.isVisible(),true); assert.equal(await high.isVisible(),true);
    const lowBox = await low.boundingBox(), highBox = await high.boundingBox();
    assert.ok(highBox.x > lowBox.x && Math.abs(highBox.y-lowBox.y)<1,'staves remain side by side');
    const up = await dialog.getByRole('button',{name:'Lowest note: move up',exact:true}).boundingBox();
    const down = await dialog.getByRole('button',{name:'Lowest note: move down',exact:true}).boundingBox();
    assert.ok(up.y+up.height <= lowBox.y+1 && down.y >= lowBox.y+lowBox.height-1,'chevrons sit above and below their staff');
    assert.equal(await dialog.evaluate(n => n.scrollWidth <= n.clientWidth),true,`${width}: dialog overflows horizontally`);
    const accidental = dialog.locator('.visual-range-endpoint').first().locator('.range-accidental-cycle');
    assert.equal(await dialog.locator('.range-accidental-cycle').count(),2,'one accidental per staff');
    assert.equal(await accidental.textContent(),'♮');
    const appearance = await accidental.evaluate(n => {
      const style=getComputedStyle(n); return {border:style.borderTopWidth,background:style.backgroundColor};
    });
    assert.equal(appearance.border,'0px');
    assert.equal(appearance.background,'rgba(0, 0, 0, 0)','accidental stays unboxed');
    await dialog.getByRole('button',{name:'Lowest note: move up',exact:true}).click();
    assert.match(await low.getAttribute('aria-valuetext'),/^F 4/);
    await dialog.getByRole('button',{name:'Lowest note: move down',exact:true}).click();
    assert.match(await low.getAttribute('aria-valuetext'),/^E 4/);
    await accidental.click(); // E sharp is unsupported, so natural cycles straight to flat.
    assert.match(await low.getAttribute('aria-valuetext'),/^E flat 4/);
    assert.match(await high.getAttribute('aria-valuetext'),/^F 5/,'other accidental is independent');
    await accidental.click();
    assert.match(await low.getAttribute('aria-valuetext'),/^E 4/);
    if (checkEdits) {
      await dialog.getByRole('button',{name:'Lowest note: move down',exact:true}).click();
      for (const [symbol,pitch] of [['♯','D sharp 4'],['♭','D flat 4'],['♮','D 4']]) {
        await accidental.click();
        assert.equal(await accidental.textContent(),symbol);
        assert.ok((await low.getAttribute('aria-valuetext')).startsWith(pitch));
      }
      await accidental.focus(); await page.keyboard.press('Space');
      assert.match(await low.getAttribute('aria-valuetext'),/^D sharp 4/,'keyboard cycles accidental');
      await page.keyboard.press('Enter'); await page.keyboard.press('Enter');
      assert.match(await low.getAttribute('aria-valuetext'),/^D 4/);
      await dialog.getByRole('button',{name:'Lowest note: move up',exact:true}).click();
      for (const clef of ['Treble','Bass','Alto','Tenor']) {
        await dialog.getByRole('button',{name:`Lowest note clef: ${clef}. Change clef`,exact:true}).click();
        assert.match(await high.getAttribute('aria-valuetext'),/^F 5, treble clef$/,'other clef stays independent');
      }
      assert.match(await low.getAttribute('aria-valuetext'),/^E 4, treble clef$/);
    }
    // Drag the rendered notehead using the live SVG scale.
    await low.scrollIntoViewIfNeeded();
    const drag = await low.evaluate(n => {
      const svg=n.querySelector('svg'), m=svg.getScreenCTM();
      const point=new DOMPoint(230,140).matrixTransform(m);
      return {x:point.x,y:point.y,unit:10*m.d};
    });
    await page.mouse.move(drag.x,drag.y); await page.mouse.down();
    await page.mouse.move(drag.x,drag.y-2*drag.unit,{steps:5}); await page.mouse.up();
    assert.match(await low.getAttribute('aria-valuetext'),/^G 4/,'drag moves two staff positions');
    await low.focus(); await page.keyboard.press('PageDown');
    const ledgerBounds = await low.evaluate(n => {
      const svg=n.querySelector('svg'), box=svg.viewBox.baseVal;
      return {top:box.y,bottom:box.y+box.height};
    });
    assert.equal(ledgerBounds.top,60,'upper chevron stays at the staff when no note exceeds it');
    assert.ok(ledgerBounds.bottom>140,'lower chevron extends for the ledger note');
    await page.keyboard.press('End');
    assert.match(await low.getAttribute('aria-valuetext'),/^F 5/,'cannot cross highest note');
    await page.keyboard.press('ArrowDown');
    assert.match(await low.getAttribute('aria-valuetext'),/^E 5/);
    await dialog.getByRole('button',{name:'Close range selection',exact:true}).click();
    assert.equal(await summary.textContent(),original,'close discards draft');
    await open();
    assert.match(await low.getAttribute('aria-valuetext'),/^E 4/,'reopening reloads committed range');
    await dialog.getByRole('button',{name:'Lowest note: move up',exact:true}).click();
    assert.match(await low.getAttribute('aria-valuetext'),/^F 4/,'draft starts on the first space');
    if (checkEdits) {
      await dialog.getByRole('button',{name:'Accept',exact:true}).click(); await applyDraft(page);
      assert.match(await summary.textContent(),/F4–F5/);
      await open('Change notes');
      assert.match(await low.getAttribute('aria-valuetext'),/^F 4/,'configurator receives applied draft');
    }
    await spaces.click();
    await practiceClefs.getByRole('button',{name:'Bass',exact:true}).click();
    await dialog.getByRole('button',{name:'Accept',exact:true}).click(); await applyDraft(page);
    assert.match(await summary.textContent(),/G4–F5 · Lines · /,'excluding spaces moves the first playable note from F4 to G4');
    assert.match(await summary.textContent(),/Treble \/ Bass/,'practice clefs apply');
    await open('Change notes');
    assert.deepEqual(await selectedClefs(),['Treble','Bass'],'saved practice clefs reload');
    await dialog.getByRole('button',{name:'Close range selection',exact:true}).click();
    await startPractice(page);
    const clefsSaved = await readNotesData(page, data => data.customPresets.find(p=>p.id==='custom-current'));
    assert.deepEqual(clefsSaved.availableClefs,['treble','bass']);
    await page.close();
  }
  // Editing only the range preserves the custom options that have not migrated.
  const saved = {id:'saved-range',name:'Saved range',editorVersion:2,clef:'treble',
    availableClefs:['treble'],endpointClefs:['treble','treble'],range:['D4','G5'],
    content:'spaces',key:keySignature('G'),modifiers:['key','flat'],accidentals:'key-only'};
  const data = emptySnapshot(); data.customPresets.push(saved); data.configuration.presetId = saved.id;
  const page = await browser.newPage();
  await page.addInitScript(value => localStorage.setItem('tunotes:data:v1',JSON.stringify(value)),data);
  await page.goto(new URL('/notes/',host.url).href);
  await openRange(page);
  await page.getByRole('button',{name:'Custom',exact:true}).click();
  const content = page.locator('.range-picker-dialog[open]').getByRole('group',{name:'Staff content',exact:true});
  assert.equal(await content.getByRole('button',{name:'Lines',exact:true}).getAttribute('aria-pressed'),'false','existing content loads');
  assert.equal(await content.getByRole('button',{name:'Spaces',exact:true}).getAttribute('aria-pressed'),'true');
  assert.equal(await page.getByRole('group',{name:'Key signature',exact:true}).getByRole('button',{name:'Key',exact:true}).getAttribute('aria-pressed'),'true','saved key setting loads');
  assert.equal(await page.getByRole('group',{name:'Additional spellings',exact:true}).getByRole('button',{name:'Flat',exact:true}).getAttribute('aria-pressed'),'true','saved accidental inclusion loads');
  await page.getByRole('button',{name:'Lowest note: move up',exact:true}).click();
  await page.getByRole('button',{name:'Accept',exact:true}).click(); await applyDraft(page);
  assert.match(await page.locator('#preset-summary').textContent(),/G Major.*Spaces.*flats/);
  await startPractice(page);
  const persisted = await readNotesData(page, data => data.customPresets.find(p=>p.id==='custom-current'));
  assert.equal(persisted.content,'spaces'); assert.equal(persisted.key.fifths,1);
  assert.deepEqual(persisted.modifiers,['key','flat']); assert.deepEqual(persisted.range,['E4','G5']);
  await page.close();
  const keyPage = await browser.newPage({viewport:{width:390,height:844}});
  keyPage.on('pageerror',error => errors.push(error.message));
  await keyPage.goto(new URL('/notes/',host.url).href);
  const openCustom = async (name = 'Choose Notes') => {
    await openRange(keyPage); await keyPage.getByRole('button',{name:'Custom',exact:true}).click();
  };
  await openCustom();
  const range = keyPage.locator('.range-picker-dialog[open]');
  for (const endpoint of ['Lowest','Highest']) await range.getByRole('button',{name:`${endpoint} note clef: Treble. Change clef`,exact:true}).click();
  const keyOptions = range.getByRole('group',{name:'Key signature',exact:true});
  await keyOptions.getByRole('button',{name:'Key',exact:true}).click();
  const keyPicker = keyPage.getByRole('dialog',{name:'Choose a key',exact:true});
  assert.deepEqual(await keyPicker.locator('svg').evaluateAll(nodes=>[...new Set(nodes.map(n=>n.dataset.clef))]),['bass'],'key preview follows selected range clefs');
  await keyPage.keyboard.press('Escape');
  assert.equal(await range.isVisible(),true,'Escape closes only the key popover');
  await keyOptions.getByRole('button',{name:'Key',exact:true}).click();
  await keyPicker.getByRole('button',{name:'B♭/g',exact:true}).click();
  await range.getByRole('button',{name:'Accept',exact:true}).click(); await applyDraft(keyPage);
  assert.match(await keyPage.locator('#preset-summary').textContent(),/B♭ Major/,'chosen key applies');
  await openCustom('Change notes');
  assert.match(await keyOptions.textContent(),/B♭\/g/,'chosen key reloads');
  await keyOptions.getByRole('button',{name:'No Key',exact:true}).click();
  for (const name of ['Sharp','Flat','Natural']) await range.getByRole('group',{name:'Additional spellings',exact:true}).getByRole('button',{name,exact:true}).click();
  await keyOptions.getByRole('button',{name:'Key',exact:true}).click();
  assert.equal(await keyPicker.getByRole('button',{name:'B♭/g',exact:true}).count(),1);
  await keyPage.keyboard.press('Escape');
  assert.equal(await keyOptions.getByRole('button',{name:'No Key',exact:true}).getAttribute('aria-pressed'),'true');
  await range.getByRole('button',{name:'Accept',exact:true}).click(); await applyDraft(keyPage);
  assert.match(await keyPage.locator('#preset-summary').textContent(),/No key signature/);
  await startPractice(keyPage);
  const keySaved = await readNotesData(keyPage, data => data.customPresets.find(p=>p.id==='custom-current'));
  assert.deepEqual([...keySaved.modifiers].sort(),['flat','natural','sharp'],'accidental inclusions persist without a key');
  assert.equal(keySaved.key.fifths,-2,'No Key retains selected key for re-enabling');
  await keyPage.close();
  const previewPage = await browser.newPage({viewport:{width:390,height:844},reducedMotion:'reduce'});
  previewPage.on('pageerror',error => errors.push(error.message));
  await previewPage.goto(new URL('/notes/',host.url).href);
  await openRange(previewPage);
  assert.deepEqual(await previewPage.locator('.range-picker-choice[data-ensemble] strong').allTextContents(),['Band','Orchestra'],'Band and Orchestra have individual cards');
  await previewPage.getByRole('button',{name:'Orchestra instruments',exact:true}).click();
  assert.equal(await previewPage.getByRole('button',{name:'Orchestra',exact:true}).getAttribute('aria-pressed'),'true','Orchestra shortcut opens Orchestra catalog');
  assert.equal(await previewPage.getByRole('button',{name:'Violin',exact:true}).isVisible(),true);
  await previewPage.getByRole('button',{name:'Back to range options',exact:true}).click();
  await previewPage.getByRole('button',{name:'Band instruments',exact:true}).click();
  await previewPage.getByRole('button',{name:'Flute',exact:true}).click();
  const fluteCards = previewPage.locator('.range-picker-dialog[open] .range-picker-presets button');
  assert.equal(await fluteCards.count(),5);
  const notation = previewPage.getByRole('group',{name:'Accidentals',exact:true});
  const eachNote = notation.getByRole('button',{name:'On each note',exact:true});
  const signature = notation.getByRole('button',{name:'Key Signature',exact:true});
  assert.equal(await eachNote.getAttribute('aria-pressed'),'true','accidentals on notes is the default');
  assert.equal(await signature.locator('.preset-notation-mark').textContent(),'','inactive exclusive option has no plus');
  assert.equal(await fluteCards.locator('.key-accidental').count(),0,'preset cards default to accidentals on notes');
  const originalPreviews = await fluteCards.locator('svg').evaluateAll(nodes=>nodes.map(n=>n.outerHTML));
  assert.ok((await fluteCards.first().boundingBox()).height<180,'mobile preset cards are compact');
  await signature.click();
  assert.equal(await signature.getAttribute('aria-pressed'),'true');
  assert.equal(await eachNote.getAttribute('aria-pressed'),'false');
  assert.equal(await eachNote.locator('.preset-notation-mark').textContent(),'');
  assert.notDeepEqual(await fluteCards.locator('svg').evaluateAll(nodes=>nodes.map(n=>n.outerHTML)),originalPreviews,'notation selection redraws preset previews');
  for (const card of await fluteCards.all()) {
    const isBb = (await card.getAttribute('data-preset-id')) === 'flute-starter-bb';
    assert.equal(await card.locator('.key-accidental').count(),isBb ? 2 : 1,'Flute presets show their assigned key signatures');
    assert.match(await card.locator('svg').getAttribute('aria-label'),isBb ? /B flat major/ : /F major/);
    const spacing = await card.locator('svg').evaluate(svg => {
      const right=Math.max(...[...svg.querySelectorAll('.key-accidental')].map(n=>n.getBoundingClientRect().right));
      const notes=[...svg.querySelectorAll('.notehead')].map(n=>n.getBoundingClientRect());
      const labels=[...svg.querySelectorAll('.range-preset-note-label')].map(n=>n.getBoundingClientRect());
      return {clear:notes[0].left>right,aligned:notes.every((n,i)=>Math.abs((n.left+n.width/2)-(labels[i].left+labels[i].width/2))<1)};
    });
    assert.ok(spacing.clear && spacing.aligned,'signature clears notes and endpoint labels stay aligned');
  }
  await fluteCards.first().click();
  await previewPage.getByRole('button',{name:'Keep this range',exact:true}).click(); await applyDraft(previewPage);
  assert.equal(await readNotesData(previewPage, data => data.configuration.showKeySignature),true,'notation applies with chosen preset');
  assert.equal(await previewPage.locator(':is(.preset-preview,.tug-score):visible .key-accidental').count(),await previewPage.locator('.tug-inline:visible').count() ? 1 : 2,'overview uses chosen notation');
  const openFlute = async () => {
    await openRange(previewPage);
    await previewPage.getByRole('button',{name:'Band instruments',exact:true}).click();
    await previewPage.getByRole('button',{name:'Flute',exact:true}).click();
  };
  await openFlute();
  assert.equal(await signature.getAttribute('aria-pressed'),'true','notation preference is remembered');
  await eachNote.click();
  assert.deepEqual(await fluteCards.locator('svg').evaluateAll(nodes=>nodes.map(n=>n.outerHTML)),originalPreviews,'On each note restores accidentals beside notes in every preview');
  await previewPage.getByRole('button',{name:'Close range selection',exact:true}).click();
  assert.equal(await readNotesData(previewPage, data => data.configuration.showKeySignature),true,'cancel preserves notation preference');
  await openFlute(); await eachNote.click(); await fluteCards.first().click();
  await previewPage.getByRole('button',{name:'Keep this range',exact:true}).click(); await applyDraft(previewPage);
  assert.equal(await readNotesData(previewPage, data => data.configuration.showKeySignature),false);
  assert.equal(await previewPage.locator(':is(.preset-preview,.tug-score):visible .key-accidental').count(),0,'selected preset overview follows accidentals on notes');
  await openRange(previewPage);
  await previewPage.getByRole('button',{name:'Clef',exact:true}).click();
  await previewPage.getByRole('button',{name:'Treble',exact:true}).click();
  assert.equal(await notation.isVisible(),false,'selector hides when presets have no nonzero key signatures');
  await previewPage.getByRole('button',{name:'Close range selection',exact:true}).click();
  if (await previewPage.locator('.tug-inline:visible').count()) await openIntro(previewPage,previewPage.url(),'flute-starter');
  else await previewPage.getByRole('button',{name:'Start Practice',exact:true}).click();
  const intro = previewPage.locator('.note-preview:visible');
  await intro.waitFor();
  assert.equal(await intro.locator('.key-accidental').count(),0,'practice uses accidentals on notes');
  for (let i=0;i<3;i++) await intro.getByRole('button',{name:'Next',exact:true}).click();
  assert.equal(await intro.locator('.preview-note[data-label="B♭"]').count(),1,'Flute Big 5 still includes B-flat');
  assert.equal(await intro.locator('.note-accidental').count(),1,'B-flat is written on the note during practice');
  await previewPage.close();
  const modesPage = await browser.newPage();
  modesPage.on('pageerror',error=>errors.push(error.message));
  await modesPage.goto(new URL('/notes/',host.url).href);
  await notesMode(modesPage,'Options');
  assert.equal(await modesPage.getByRole('button',{name:/^(Show Intro|Adapt Range)$/}).count(),0,'redundant intro and adaptation toggles are removed');
  await notesMode(modesPage,'Practice');
  await setPacing(modesPage,'Correct Only');
  await modesPage.reload();
  assert.equal(await modesPage.getByRole('button',{name:'Correct Only',exact:true}).getAttribute('aria-pressed'),'true','practice mode persists');
  await startPractice(modesPage);
  const liveStaff = modesPage.locator('.practice-play .staff');
  const retryPitch = await liveStaff.getAttribute('aria-label');
  const positions = ['first line','first space','second line','second space','third line','third space','fourth line','fourth space','fifth line'];
  const correctLetter = 'efgabcdef'[positions.findIndex(value => retryPitch.includes(value))];
  assert.ok(correctLetter, retryPitch);
  const wrongLetter = correctLetter === 'a' ? 'B' : 'A';
  await modesPage.getByRole('button', {name: wrongLetter, exact: true}).first().click();
  assert.match(await modesPage.locator('#practice-counts').textContent(), /0 correct \/ 1 attempts/);
  await modesPage.waitForTimeout(900);
  assert.equal(await liveStaff.getAttribute('aria-label'),retryPitch,'Correct Only keeps the missed note');
  await modesPage.keyboard.press(correctLetter);
  await modesPage.waitForTimeout(300);
  assert.notEqual(await liveStaff.getAttribute('aria-label'),retryPitch,'Correct Only advances after correct answer');
  for (const mode of ['Challenge','Multi Player']) {
    await notesMode(modesPage,mode);
    const notes = modesPage.getByRole('button',{name:await modesPage.locator('.tug-inline:visible').count() ? 'Presets and Custom' : /^Choose Notes(?: — .+)?$/});
    await openRange(modesPage);
    assert.equal(await modesPage.locator('.range-picker-dialog[open]').count(),1,`${mode}: Notes opens range chooser`);
    await modesPage.getByRole('button',{name:'Close range selection',exact:true}).click();
    assert.equal(await notes.evaluate(n=>document.activeElement===n),true,`${mode}: focus returns to Notes`);
  }
  await modesPage.close();
  assert.deepEqual(errors,[]);
  console.log('Visual custom range: clefs, accidentals, dragging, chevrons, keyboard, bounds, cancel/apply, Notes entry in all modes and mobile layout passed.');
} catch (error) {
  await captureFailure(browser, error);
  throw error;
} finally { await browser.close(); await host.close(); }
