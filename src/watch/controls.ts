// Only run inside an opaque sandbox. A direct visit or missing guard cannot boot the app.
export function isolate(clock?: unknown) {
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
    Object.defineProperty(window, key, { value: key === 'AudioContext' ? clock : undefined });
  }
  for (const key of ['locks', 'mediaDevices']) Object.defineProperty(navigator, key, { value: undefined });
  Reflect.deleteProperty(Navigator.prototype, 'serviceWorker');
  if ('serviceWorker' in navigator) throw Error('Worker still available');
  HTMLMediaElement.prototype.play = async () => {};
  Object.defineProperty(HTMLElement.prototype, 'autofocus', { get: () => false, set() {} });
  HTMLElement.prototype.focus = () => {};
}

export const wait = (ms: number) => new Promise(resolve => setTimeout(resolve, ms));
export async function until<T>(step: string, find: () => T, timeout = 2500) {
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

export function button(name: string) {
  return until('button ' + name, () => Array.from(document.querySelectorAll('button')).find(node =>
    !node.disabled && node.getAttribute('aria-disabled') !== 'true' && node.getClientRects().length &&
    getComputedStyle(node).visibility === 'visible' && label(node) === name));
}

export function pointer() {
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
    target.scrollIntoView({ block: 'nearest', inline: 'nearest' });
    point();
    await wait(410);
    cursor.classList.add('down');
    target.click();
    await wait(140);
    cursor.classList.remove('down');
  }
  return { cursor, press };
}
