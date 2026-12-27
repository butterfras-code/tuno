import { readStaff } from './staff.ts';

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
async function until<T>(step: string, find: () => T) {
  const end = performance.now() + 2500;
  do {
    const found = find();
    if (found) return found;
    await wait(30);
  } while (performance.now() < end);
  throw Error(step);
}

function button(name: string) {
  return until('button ' + name, () => Array.from(document.querySelectorAll('button')).find(node =>
    !node.disabled && node.getAttribute('aria-disabled') !== 'true' && node.getClientRects().length &&
    getComputedStyle(node).visibility === 'visible' && (node.ariaLabel ?? node.textContent).trim() === name));
}

async function play() {
  isolate();
  const app = document.createElement('script');
  app.src = '/notes/app.js';
  document.body.append(app);
  await until('Tug setup', () => document.querySelector('.tug-inline'));
  (await button('Start Practice')).click();
  const staff = () => document.querySelector('.practice-play:not([hidden]) .staff')?.getAttribute('aria-label');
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
    const miss = attempt === 4;
    const name = miss ? 'BCDEFGA'['ABCDEFG'.indexOf(note)]! : note;
    await press(name);
    const correct = attempt < 4 ? attempt : attempt - 1;
    await until('answer ' + attempt, () => document.querySelector('#practice-counts')?.textContent
      .startsWith(`${correct} correct / ${attempt} attempts`));
  }
  await wait(2000);
  await press('Finish');
  cursor.remove();
  await until('rope results', () => document.querySelector('.tug-outro[open] .tug-yard svg')?.getClientRects().length);
  parent.postMessage('finished', '*');
}

if (self !== parent) void play().catch(error => parent.postMessage({ error: String(error) }, '*'));
