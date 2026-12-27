import { presets, stringInstruments } from '../src/apps/tunotes/domain/presets.ts';
import { keyAccidental, majorKey, parseSpelling, pitchAt, pitchLabel } from '../src/apps/tunotes/domain/notation.ts';
import { waitNotesSaved } from './notes-storage-helpers.mjs';
export const rangeDialog = page => page.locator('.range-picker-dialog[open]');
/** Whether Chromatic Tug is on the setup screen. The page counts as loaded a moment before tuNotes draws it, so wait for that first. */
export async function tugOnScreen(page) {
  await page.locator('.activity-setup-toolbar:visible').first().waitFor();
  return await page.locator('.tug-inline:visible').count() > 0;
}
export async function startRound(page, style) {
  const start = page.getByRole('button',{name:'Start round',exact:true});
  const inline = await page.locator('.multiplayer-setup .tug-inline:visible').isVisible();
  if (!inline) await start.click();
  const styles = page.getByRole('group',{name:'Play Style',exact:true});
  if (style) await styles.getByRole('button',{name:style,exact:true}).click();
  await styles.locator('[aria-pressed=true]').waitFor();
  await (inline ? start : page.getByRole('button',{name:'Continue to round',exact:true})).click();
}
export async function configureMultiplayerNotes(page) {
  const next = page.getByRole('button',{name:'Start round',exact:true});
  for (let remaining = 8; remaining > 0 && await next.isVisible() && Number(await next.getAttribute('data-notes-remaining')) > 0; remaining--) {
    const adaptive = (await page.locator('.multiplayer-setup .practice-setup-summary').textContent()).includes('Adapt Range on');
    await next.click();
    const dialog = rangeDialog(page);
    await dialog.getByRole('button',{name:'Clef',exact:true}).click();
    await dialog.getByRole('button',{name:'Treble',exact:true}).click();
    await dialog.locator('[data-preset-id="treble-lines-and-spaces"]').click();
    await dialog.getByRole('button',{name:adaptive ? 'Yes, let Uno help' : 'Keep this range',exact:true}).click();
  }
}
export async function openRange(page) {
  if (await rangeDialog(page).isVisible()) return;
  const toolbar = page.locator('.activity-setup-toolbar:visible');
  await toolbar.waitFor();
  if (!await toolbar.getByRole('button',{name:/^Expand notes(?: — .+)?$/}).count()) return expandRange(page);
  await page.locator('.tug-inline:visible .tug-presets').click();
  const dialog = rangeDialog(page);
  for (let i=0; i<2 && await dialog.getAttribute('data-screen') !== 'home'; i++)
    await dialog.getByRole('button',{name:/^Back to /}).click();
  await dialog.locator('.range-picker-home').waitFor();
}
export async function expandRange(page) {
  if (await rangeDialog(page).isVisible()) return;
  await page.locator('.activity-setup-toolbar:visible').getByRole('button',{name:/^(?:Choose Notes|Change notes|Expand notes)(?: — .+)?$/}).click();
}
// Persistence scenarios need an explicit commit without starting a question.
// The classic picker already commits. Tug accepts the same draft in its expanded view.
export async function applyDraft(page) {
  if (await page.locator('.tug-inline:visible').count()) {
    await expandRange(page);
    await page.locator('.chromatic-tug:modal').getByRole('button',{name:'Apply',exact:true}).click();
  }
  await waitNotesSaved(page);
}
export async function choosePreset(page,id,adaptive=false,{commit=true}={}) {
  await notesMode(page,'Practice');
  await openRange(page);
  const dialog = rangeDialog(page);
  if (id === 'custom') { await dialog.getByRole('button',{name:'Custom',exact:true}).click(); return; }
  const preset = presets.find(p => p.id === id);
  if (!preset) throw new Error(`Unknown built-in preset ${id}`);
  if (preset.instrument) {
    const ensemble = stringInstruments.some(i=>i.id===preset.instrument) ? 'Orchestra' : 'Band';
    await dialog.getByRole('button',{name:`${ensemble} instruments`,exact:true}).click();
    await dialog.getByRole('button',{name:preset.name.split(' — ')[0],exact:true}).click();
  } else {
    await dialog.getByRole('button',{name:'Clef',exact:true}).click();
    await dialog.getByRole('button',{name:preset.clef[0].toUpperCase()+preset.clef.slice(1),exact:true}).click();
  }
  await dialog.locator(`[data-preset-id="${id}"]`).click();
  await dialog.getByRole('button',{name:adaptive ? 'Yes, let Uno help' : 'Keep this range',exact:true}).click();
  if (commit) await applyDraft(page);
}
export async function chooseSaved(page,name) {
  await notesMode(page,'Practice');
  await openRange(page);
  const dialog = rangeDialog(page);
  await dialog.getByRole('button',{name:'My Presets',exact:true}).click();
  await dialog.getByRole('button',{name:new RegExp(name)}).click();
  await dialog.getByRole('button',{name:'Keep this range',exact:true}).click();
  await applyDraft(page);
}
export async function openCustom(page) {
  if (await rangeDialog(page).isVisible() && await rangeDialog(page).getAttribute('data-screen') === 'Custom') return;
  await openRange(page);
  await rangeDialog(page).getByRole('button',{name:'Custom',exact:true}).click();
}
export async function setKey(page,value) {
  await openCustom(page);
  await rangeDialog(page).getByRole('group',{name:'Key signature',exact:true}).getByRole('button',{name:'Key',exact:true}).click();
  await page.locator(`.key-picker-dialog[open] [data-key="${value}"]`).click();
  // The dialog's queued close event restores focus to Key. Let it finish before editing a range.
  await rangeDialog(page).locator('[aria-label="Key"][aria-expanded="false"]').waitFor();
}
export async function useRange(page) { await rangeDialog(page).getByRole('button',{name:'Accept',exact:true}).click(); await applyDraft(page); }
export async function saveCustom(page,name) {
  await rangeDialog(page).getByRole('button',{name:'Save Preset',exact:true}).click();
  const dialog = page.getByRole('dialog',{name:'Save Preset',exact:true});
  await dialog.getByLabel('Preset name',{exact:true}).fill(name);
  await dialog.getByRole('button',{name:'Save Preset',exact:true}).click();
  await applyDraft(page);
}
export async function setEndpoint(page,label,pitch) {
  await openCustom(page);
  const [,letter,accidental,octave] = /^([A-G])([b#]?)([0-8])$/.exec(pitch);
  const value = Number(octave)*7+'CDEFGAB'.indexOf(letter);
  const slider = rangeDialog(page).getByRole('slider',{name:label,exact:true});
  await slider.focus();
  for (let attempts=0; attempts<70; attempts++) {
    const delta = value-Number(await slider.getAttribute('aria-valuenow'));
    if (!delta) break;
    await page.keyboard.press(delta >= 7 ? 'PageUp' : delta <= -7 ? 'PageDown' : delta > 0 ? 'ArrowUp' : 'ArrowDown');
  }
  if (Number(await slider.getAttribute('aria-valuenow')) !== value) throw new Error(`${label}: wanted ${value}, got ${await slider.getAttribute('aria-valuetext')}`);
  const target = accidental === '#' ? 'Sharp' : accidental === 'b' ? 'Flat' : 'Natural';
  const cycle = rangeDialog(page).getByRole('button',{name:new RegExp(`^${label} accidental:`)});
  for (let i=0; i<3 && !(await cycle.getAttribute('aria-label')).includes(`: ${target}.`); i++) await cycle.click();
}
export async function setModifiers(page,values) {
  await openCustom(page);
  const dialog = rangeDialog(page);
  const key = dialog.getByRole('group',{name:'Key signature',exact:true});
  if (!values.includes('key')) await key.getByRole('button',{name:'No Key',exact:true}).click();
  else if (await key.getByRole('button',{name:'Key',exact:true}).getAttribute('aria-pressed') !== 'true') await setKey(page,'C');
  for (const [id,label] of [['flat','Flat'],['natural','Natural'],['sharp','Sharp']]) {
    const button = dialog.getByRole('group',{name:'Additional spellings',exact:true}).getByRole('button',{name:label,exact:true});
    if ((await button.getAttribute('aria-pressed') === 'true') !== values.includes(id)) await button.click();
  }
}
export const outro = page => page.locator('.tug-outro[open]');
export function practiceResult(page, action) {
  const title = { 'Edit setup':'Change notes', Retry:'Practice →' }[action];
  return outro(page).getByRole('button',{name:title,exact:true})
    .or(page.getByRole('button',{name:action,exact:true}));
}
export async function notesMode(page, name) {
  if (await outro(page).isVisible()) await outro(page).getByRole('button',{name:'Done',exact:true}).click();
  const control = page.getByRole('navigation',{name:/^(?:tu)?Notes modes$/}).getByRole('button',{name,exact:true});
  await control.click();
  await control.and(page.locator('[aria-pressed="true"]')).waitFor();
}
export async function openData(page) {
  await notesMode(page,'Options');
  if (!await page.locator('.local-data').evaluate(n => n.open)) await page.locator('.local-data summary').click();
}
export async function setToggle(page,id,selected) {
  if (id !== 'remember-progress') throw new Error(`Removed toggle: ${id}`);
  await openData(page);
  const control = page.locator(`#${id}`);
  if ((await control.getAttribute('aria-pressed') === 'true') !== selected) await control.click();
  await waitNotesSaved(page);
}
export async function setPacing(page, label) {
  await notesMode(page,'Practice');
  await page.getByRole('group',{name:'Practice Mode',exact:true}).getByRole('button',{name:label,exact:true}).click();
  await waitNotesSaved(page);
}
export async function selectPracticeBuddy(page, name) {
  await page.locator('.theme-toggle').click();
  await page.locator('.buddy-picker').getByRole('button',{name,exact:true}).click();
}

export async function startPractice(page, { returning = false } = {}) {
  await notesMode(page,'Practice');
  const action = returning ? 'Continue' : 'Start Practice';
  await page.getByRole('button',{name:action,exact:true}).click();
  await page.waitForFunction(() => Boolean(document.querySelector('.practice-play:not([hidden])') || document.querySelector('.note-preview')));
  if (await page.locator('.note-preview').isVisible()) {
    await page.locator('.note-preview').getByRole('button',{name:'Start Practice',exact:true}).click();
  }
  await page.locator('.practice-view[data-screen="playing"] .practice-play').waitFor();
  await page.evaluate(() => document.fonts.ready);
}
export async function readyForAnswer(page) {
  await page.waitForFunction(() => document.querySelector('.practice-play:not([hidden]) .answer:not(:disabled)')?.getAttribute('aria-disabled') === 'false');
}

export async function openPlayers(page) {
 const menu=page.locator('.multiplayer-player-menu');
 if(!await menu.isVisible()) await page.getByRole('button',{name:'Choose player',exact:true}).click();
}
export async function selectPlayer(page,index) {
 const target=page.getByRole('button',{name:`Select Player ${index}`,exact:true,includeHidden:true});
 if(await target.getAttribute('aria-pressed')==='true') return;
 if(!await target.isVisible()) await openPlayers(page);
 await target.click();
}

export async function playerAction(page,name) {
 const target=page.getByRole('button',{name,exact:true,includeHidden:true});
 if(!await target.isVisible()) await openPlayers(page);
 await target.click();
}

// For idle intervals where the next assertion observes a deadline. Keep
// runFor throughout sequences that need every intermediate playback frame.
export async function reachDeadline(page, ms) {
  await page.clock.fastForward(ms - 50);
  await page.clock.runFor(50);
}

/** Reads the current note from the drawing, as a student would: clef, notehead, printed accidental and key. */
export async function printedNote(page, staff = '.practice-play .staff') {
  const seen = await page.locator(staff).first().evaluate(svg => ({
    label: svg.getAttribute('aria-label'),
    y: Number(/translate\(\S+ (\S+)\)/.exec(svg.querySelector('.notehead').getAttribute('transform'))[1]),
    mark: svg.querySelector('.note-accidental')?.getAttribute('d'),
  }));
  const [, clef, key] = /^(\S+) clef, (?:([A-G](?: sharp| flat)?) major|no key signature)/.exec(seen.label);
  const natural = pitchAt(Math.round((140 - seen.y) / 10), clef);
  const signature = key && !seen.label.includes('accidentals on notes') ? majorKey(parseSpelling(key.replace(' sharp', '#').replace(' flat', 'b'))) : undefined;
  const double = /double (sharp|flat) before the note/.exec(seen.label)?.[1];
  const accidental = double ? double === 'sharp' ? 2 : -2 : seen.mark ? seen.mark.startsWith('M -4 -17') ? 1 : seen.mark.startsWith('M -5 -22') ? -1 : 0 : signature ? keyAccidental(natural.letter, signature) : 0;
  return pitchLabel({ ...natural, accidental });
}
/** The accessible name of the button that answers a note: F♯5 is on “F sharp”, E♯5 shares “F or E sharp” and F𝄪5 “G or F double sharp”. */
export const answerName = label => {
  const name = label.replace(/\d$/, ''), partner = { 'E♯': 'F or ', 'B♯': 'C or ', 'C♭': 'B or ', 'F♭': 'E or ', 'C𝄪': 'D or ', 'F𝄪': 'G or ', 'G𝄪': 'A or ', 'B𝄫': 'A or ' }[name] ?? '';
  return partner + name.replace('♯', ' sharp').replace('♭', ' flat').replace('𝄪', ' double sharp').replace('𝄫', ' double flat');
};
