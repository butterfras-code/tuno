import assert from 'node:assert/strict';
import { practiceResult, choosePreset, notesMode, openCustom, openData, openRange, readyForAnswer, saveCustom, setToggle, startPractice } from './notes-setup-helpers.mjs';
import { readNotesData, waitNotesSaved } from './notes-storage-helpers.mjs';

const title = page => page.locator('.preset-name:visible,.tug-inline:visible .tug-top strong').first().innerText();
const button = (page, name) => page.getByRole('button', {name, exact:true});

export async function checkProfileChoices(page) {
  await choosePreset(page, 'keyboards-one-octave');
  await openData(page);
  await button(page, 'Add profile').click();
  await page.locator('#profile-preset').click();
  const dialog = page.locator('.preset-dialog:visible');
  await button(dialog,'Clef').click();
  await button(dialog,'Bass').click();
  await dialog.locator('[data-preset-id="bass-lines-and-spaces"]').click();
  await waitNotesSaved(page);
  await page.reload();
  assert.match(await title(page), /Bass — Lines/);
  await openData(page);
  await button(page,'Add profile').click();
  await page.locator('#profile-preset').click();
  await button(dialog,'Clef').click();
  await button(dialog,'Treble').click();
  await dialog.locator('[data-preset-id="treble-spaces"]').click();
  await notesMode(page,'Practice');
  assert.match(await title(page), /Treble — Spaces/);
  await choosePreset(page,'flute-starter');
  await openData(page);
  await button(page,'Previous profile').click();
  await notesMode(page,'Practice');
  assert.match(await title(page), /Bass — Lines/);
  await openData(page);
  await button(page,'Next profile').click();
  await waitNotesSaved(page);
  await page.reload();
  assert.match(await title(page), /Treble — Spaces/);
  await setToggle(page,'remember-progress',false);
  await notesMode(page,'Practice');
  assert.equal(await title(page),'Mallet Percussion — 1 octave');
  await button(page,'Continue').waitFor();
}

export async function checkCustomIdentity(page) {
  const idKey = 'tunotes:class-personal-preset-id';
  await openCustom(page);
  await saveCustom(page,'First copy');
  await page.evaluate(key => localStorage.removeItem(key), idKey);
  await page.reload();
  assert.equal(await title(page),'First copy', 'a unique legacy match is safe');
  await openCustom(page);
  await saveCustom(page,'Second copy');
  const {customPresets:[first,second]} = await readNotesData(page);
  assert.notEqual(first.id,second.id);
  assert.equal(await page.evaluate(key => localStorage.getItem(key), idKey),second.id);
  assert.equal(await page.evaluate(() => JSON.parse(localStorage.getItem('tunotes:class-personal-range')).source.id),'custom-shared');
  await page.evaluate(key => localStorage.removeItem(key), idKey);
  await page.reload();
  assert.doesNotMatch(await title(page),/First copy|Second copy/, 'ambiguous legacy ranges stay anonymous');
  await page.evaluate(([key,id]) => localStorage.setItem(key,id), [idKey,second.id]);
  await page.reload();
  assert.equal(await title(page),second.name);
  await openData(page);
  await button(page,'Add profile').click();
  if (await page.locator('.tug-inline').count()) {
    // Saving to My Presets in Tug does not change a new profile's default.
    await page.locator('#profile-preset').click();
    const picker = page.locator('.preset-dialog:visible');
    await picker.locator(`[data-preset-id="${second.id}"]`).click();
  }
  await startPractice(page);
  await readyForAnswer(page);
  await page.locator('.practice-play .answer:visible:enabled').first().click();
  await button(page,'Finish').click();
  await practiceResult(page,'Edit setup').click();
  const before = await readNotesData(page);
  assert.equal(JSON.parse(before.profiles[0].results[0].context)[0], second.id);
  assert.equal(JSON.parse(before.profiles[0].contexts[0].fingerprint)[0], second.id);
  await page.reload();
  assert.equal(await title(page),second.name);
  await openRange(page);
  await button(page,'Forget my note choices').click();
  // The app reloads itself. The page being replaced already shows Start Practice, so wait for the new one.
  await Promise.all([page.waitForEvent('load'), button(page,'Forget choices').click()]);
  await button(page,'Start Practice').waitFor();
  const after = await readNotesData(page);
  assert.deepEqual(after.profiles,before.profiles);
  assert.deepEqual(after.customPresets,before.customPresets);
  assert.equal(after.configuration.remember,false);
  assert.equal(await page.evaluate(key => localStorage.getItem(key), idKey),null);
  await setToggle(page,'remember-progress',true);
  await notesMode(page,'Practice');
  assert.equal(await title(page),second.name);
}
