import { clips, type Clip } from './clips.ts';
import { answerButton, readStaff } from './staff.ts';

// Only run inside an opaque sandbox. A direct visit or missing guard cannot boot the app.
function isolate() {
  if (self === parent || self.origin !== 'null') throw Error('Missing sandbox');
  for (const key of ['localStorage', 'sessionStorage']) {
    const values = new Map<string, string>();
    Object.defineProperty(window, key, { value: {
      getItem: (name: string) => values.get(name) ?? null,
      setItem: (name: string, value: string) => values.set(name, String(value)),
      removeItem: (name: string) => values.delete(name),
      clear: () => values.clear(),
    } });
  }
  // Use the app's memory-only session. No database or lock survives a killed tab.
  for (const key of ['indexedDB', 'AudioContext', 'webkitAudioContext', 'WebSocket', 'fetch']) {
    Object.defineProperty(window, key, { value: undefined });
  }
  for (const key of ['locks', 'mediaDevices']) Object.defineProperty(navigator, key, { value: undefined });
  Reflect.deleteProperty(Navigator.prototype, 'serviceWorker');
  if ('serviceWorker' in navigator) throw Error('Worker still available');
  HTMLMediaElement.prototype.play = async () => {};
  Object.defineProperty(HTMLElement.prototype, 'autofocus', { get: () => false, set() {} });
  HTMLElement.prototype.focus = () => {};
}

const wait = (ms: number) => new Promise(resolve => setTimeout(resolve, ms));
async function until<T>(step: string, find: () => T, timeout = 2500) {
  const end = performance.now() + timeout;
  do {
    const found = find();
    if (found) return found;
    await wait(30);
  } while (performance.now() < end);
  throw Error(step);
}

// Setup buttons include hidden metadata and labelled staff illustrations.
function label(node: Node): string {
  if (!(node instanceof Element)) return node.textContent?.trim() ?? '';
  if (node.ariaHidden === 'true') return '';
  return node.ariaLabel ?? Array.from(node.childNodes, label).filter(Boolean).join(' ');
}

function button(name: string) {
  return until('button ' + name, () => Array.from(document.querySelectorAll('button')).find(node =>
    !node.disabled && node.getAttribute('aria-disabled') !== 'true' && node.getClientRects().length &&
    getComputedStyle(node).visibility === 'visible' && label(node) === name));
}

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
  isolate();
  const app = document.createElement('script');
  app.src = '/notes/app.js';
  document.body.append(app);
  const clip = clips.find(item => item.id === location.hash.slice(1));
  if (!clip) throw Error('Unknown clip');
  await setup(clip);
  const staff = () => document.querySelector('.practice-play:not([hidden]) .staff-panel > .staff')?.getAttribute('aria-label');
  if (clip.exercise === 'Challenge') {
    await until('countdown', () => document.querySelector('.challenge-scene[data-phase=playing]'), 5500);
  }
  await until('staff', staff);
  const cursor = document.createElement('div');
  cursor.id = 'watch-cursor';
  cursor.append(document.createElement('span'));
  document.body.append(cursor);
  let target: HTMLButtonElement | undefined;
  function point() {
    if (!target) return;
    const box = target.getBoundingClientRect();
    cursor.style.transform = `translate(${box.x + box.width * .62}px, ${box.y + box.height * .62}px)`;
  }
  window.addEventListener('resize', () => requestAnimationFrame(point));
  async function press(name: string) {
    target = await button(name);
    point();
    await wait(410);
    cursor.classList.add('down');
    target.click();
    await wait(140);
    cursor.classList.remove('down');
  }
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
    await until('challenge results', () => document.querySelector('#challenge-result:not([hidden]) #challenge-correct')?.textContent === '10');
  }
  cursor.remove();
  parent.postMessage('finished', '*');
}

if (self !== parent) void play().catch(error => parent.postMessage({ error: String(error) }, '*'));
