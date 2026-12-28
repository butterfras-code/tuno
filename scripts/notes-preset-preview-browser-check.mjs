import { captureFailure } from './verification-screenshots.mjs';
import assert from 'node:assert/strict';
import { chromium, firefox } from './test-browsers.mjs';
import { hostBuild } from './test-host.mjs';
import { tugOnScreen, applyDraft, notesMode, openRange, rangeDialog } from './notes-setup-helpers.mjs';
const engine=process.env.TUNO_BROWSER || 'chromium';
const browser=await ({chromium,firefox})[engine].launch(),host=await hostBuild();
try {
 for(const activity of ['Practice','Challenge','Multi Player']) for(const [width,height] of [[320,667],[768,1024],[1366,768],[844,390]]) {
  const page=await browser.newPage({viewport:{width,height}});const errors=[];page.on('pageerror',e=>errors.push(e.message));await page.goto(new URL('/notes/',host.url).href);await notesMode(page,activity);
  const inline=await tugOnScreen(page);
  const preview=page.locator(inline ? '.tug-inline:visible .tug-score' : '.preset-preview:visible');
  // Tug's staff is the draft itself. The written summary belongs to the older chooser, and stays out of the way.
  if(inline)assert.equal(await page.locator('.preset-summary:visible').count(),0);
  const summary=inline ? preview.locator('.staff') : page.locator('.activity-setup:visible .preset-summary');const said=()=>inline ? summary.getAttribute('aria-label') : summary.textContent(),initial=await said();
  await openRange(page);const dialog=rangeDialog(page);
  await dialog.getByRole('button',{name:'Clef',exact:true}).click();await dialog.getByRole('button',{name:'Bass',exact:true}).click();
  assert.ok(await dialog.locator('.range-picker-presets svg').count()>0);
  const r=await dialog.boundingBox();assert.ok(r.x>=0&&r.y>=0&&r.x+r.width<=width+1&&r.y+r.height<=height+1);
  await dialog.locator('[data-preset-id="bass-spaces"]').click();await page.keyboard.press('Escape');assert.equal(await said(),initial,'unaccepted choice does not mutate setup');
  await openRange(page);await dialog.getByRole('button',{name:'Clef',exact:true}).click();await dialog.getByRole('button',{name:'Bass',exact:true}).click();
  await dialog.locator('[data-preset-id="bass-spaces"]').click();await dialog.getByRole('button',{name:'Keep this range',exact:true}).click();await applyDraft(page);
  assert.match(await said(),inline ? /A 2, C 3, E 3, G 3/ : /Spaces.*Bass clef/);assert.equal(await preview.locator('.notehead').count(),inline ? 4 : 2);
  await openRange(page);
  await dialog.getByRole('button',{name:'Band instruments',exact:true}).click();await dialog.getByRole('button',{name:'Flute',exact:true}).click();
  const starter=dialog.locator('[data-preset-id="flute-starter-bb"]');
  const onNotes=dialog.getByRole('button',{name:'On each note',exact:true}),signature=dialog.getByRole('button',{name:'Key Signature',exact:true});
  async function checkNotation(showSignature) {
   assert.equal(await starter.locator('.key-accidental').count(),showSignature ? 2 : 0);
   assert.equal(await starter.locator('.note-accidental').count(),showSignature ? 0 : 1,'B flat is marked beside the note when the signature is hidden');
   assert.equal(await starter.locator('.range-preset-note-label').first().textContent(),'B♭4');
   assert.equal(await (showSignature ? signature : onNotes).getAttribute('aria-pressed'),'true');
  }
  await checkNotation(false);await signature.click();await checkNotation(true);await onNotes.click();await checkNotation(false);
  await signature.click();await page.keyboard.press('Escape');
  await openRange(page);await dialog.getByRole('button',{name:'Band instruments',exact:true}).click();await dialog.getByRole('button',{name:'Flute',exact:true}).click();
  await checkNotation(false);
  await signature.click();await starter.click();await dialog.getByRole('button',{name:'Keep this range',exact:true}).click();await applyDraft(page);
  assert.equal(await preview.locator('.key-accidental').count(),inline ? 2 : 4);
  await openRange(page);await dialog.getByRole('button',{name:'Band instruments',exact:true}).click();await dialog.getByRole('button',{name:'Flute',exact:true}).click();
  await checkNotation(true);await onNotes.click();await starter.click();await dialog.getByRole('button',{name:'Keep this range',exact:true}).click();await applyDraft(page);
  assert.equal(await preview.locator('.key-accidental').count(),0);
  assert.equal(await preview.locator('.note-accidental').count(),inline ? 2 : 1);
  assert.deepEqual(errors,[]);await page.close();
 }
 console.log(`${engine}: illustrated preset cards, modal bounds, cancel/accept, accidental display toggles and overview in all activities passed.`);
} catch (error) {
  await captureFailure(browser, error);
  throw error;
} finally {await browser.close();await host.close();}
