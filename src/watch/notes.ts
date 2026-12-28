import { notesClips, type Clip } from './clips.ts';
import { answerButton, readStaff } from './staff.ts';

import { isolate, button, wait, until, pointer } from './controls.ts';
import { trumpet } from './trumpet.ts';
import { rhythm, SilentClock } from './rhythm.ts';

async function choose(label: string, option: string) {
  const select = await until(label, () => Array.from(document.querySelectorAll('select')).find(node =>
    node.ariaLabel === label && node.getClientRects().length && !node.disabled));
  const choice = Array.from(select.options).find(item => item.text === option && !item.disabled);
  if (!choice) throw Error(label + ': ' + option);
  if (choice.selected) return;
  select.value = choice.value;
  select.dispatchEvent(new Event('change', { bubbles: true }));
}

async function setup(clip: Clip) {
  await until('Tug setup', () => document.querySelector('.tug-inline'));
  if (clip.exercise === 'Challenge') {
    (await button('Challenge')).click();
    (await button('Goal')).click();
  }
  await choose('Part', clip.part);
  if (clip.preset) {
    (await button('Presets and Custom')).click();
    (await button(clip.preset)).click();
    (await button('Keep this range')).click();
  }
  await choose('Answer method', clip.input);
  (await button('Start ' + clip.exercise)).click();
  if (clip.exercise === 'Challenge') (await button('Ready')).click();
}

async function play() {
  const counts = location.pathname === '/watch/rhythm/';
  isolate(counts ? SilentClock : undefined);
  const app = document.createElement('script');
  app.src = counts ? '../rhythm-app.js' : '../notes-app.js';
  document.body.append(app);
  if (counts) return rhythm();
  if (location.hash === '#hand') return trumpet();
  const clip = notesClips.find(item => item.id === location.hash.slice(1));
  if (!clip) throw Error('Unknown clip');
  await setup(clip);
  const staff = () => document.querySelector('.practice-play:not([hidden]) .staff-panel > .staff')?.getAttribute('aria-label');
  if (clip.exercise === 'Challenge') {
    await until('countdown', () => document.querySelector('.challenge-scene[data-phase=playing]'), 5500);
  }
  await until('staff', staff);
  const { cursor, press } = pointer();
  parent.postMessage('playing', '*');
  for (let attempt = 1; attempt <= 11; attempt++) {
    await wait(attempt === 1 ? 360 : attempt === 5 ? 1350 : 770);
    const note = readStaff(await until('question', staff));
    // F and A are playable in all three presets, including the restricted piano keys.
    const name = attempt === 4 ? (note === 'F' ? 'A' : 'F') : note;
    await press(answerButton(name, clip.input));
    const correct = attempt < 4 ? attempt : attempt - 1;
    if (clip.exercise === 'Challenge') {
      if (correct === 10) break;
      const streak = attempt < 4 ? attempt : attempt - 4;
      await until('challenge answer ' + attempt, () => document.querySelector('#challenge-stats')?.textContent
        === `${correct} / 10 correct · ${streak} in a row`);
    } else {
      await until('answer ' + attempt, () => document.querySelector('#practice-counts')?.textContent
        .startsWith(`${correct} correct / ${attempt} attempts`));
    }
  }
  if (clip.exercise === 'Practice') {
    await wait(2000);
    await press('Finish');
    await until('rope results', () => document.querySelector('.tug-outro[open] .tug-yard svg')?.getClientRects().length);
  } else {
    await until('challenge results', () => document.querySelector('.challenge-outro[open]') || document.querySelector('#challenge-result:not([hidden]) #challenge-correct')?.textContent === '10');
  }
  cursor.remove();
}

if (self !== parent) void play().then(() => parent.postMessage('finished', '*')).catch(error => parent.postMessage({ error: String(error) }, '*'));
