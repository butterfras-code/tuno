import { describe, touch, until, type Key, type Stage } from '../journeys/stage.ts';

const codeOf = (key: Key) => /^[a-z]$/.test(key) ? 'Key' + key.toUpperCase() : /^\d$/.test(key) ? 'Digit' + key : key;
// Before the app's clock is installed. Hurrying the game must not shorten its setup deadlines.
const realNow = performance.now.bind(performance);
const calm = matchMedia('(prefers-reduced-motion: reduce)');

/** A button's name as a screen reader says it. Some hold hidden details or a labelled drawing. */
function nameOf(node: Node): string {
  if (!(node instanceof Element)) return node.textContent?.trim() ?? '';
  if (node.ariaHidden === 'true') return '';
  return node.ariaLabel ?? Array.from(node.childNodes, nameOf).filter(Boolean).join(' ');
}
const usable = (node: Element) => node.getClientRects().length > 0 && getComputedStyle(node).visibility === 'visible';

/** Acts a journey out with a pointer that people can follow, at a pace they can read. */
export function watchStage(settings: Readonly<Record<string, string>>, { pace, still }: { pace: number; still: boolean }, tell: {
  ready: () => Promise<void>; rush: (times: number) => void; tone: (hz: number | null, ms: number) => void; reached: (milestone: string) => void; step: (words: string) => void; press: () => void;
}): Stage {
  const cursor = document.createElement('div');
  cursor.id = 'watch-cursor';
  cursor.popover = 'manual';
  cursor.append(document.createElement('span'));
  let open = false, target: Element | undefined;
  const wait = (ms: number) => new Promise<void>(done => setTimeout(done, Math.max(0, ms)));
  const place = (x: number, y: number) => { cursor.style.transform = `translate(${x}px, ${y}px)`; };
  const point = () => {
    if (!target?.isConnected) return;
    const box = target.getBoundingClientRect();
    const x = box.x + box.width * .62, y = box.y + box.height * .62;
    place(x, y);
    // The board brings its faded controls back when a pointer moves.
    target.dispatchEvent(new PointerEvent('pointermove', { clientX: x, clientY: y, screenX: x, screenY: y, pointerId: 1, isPrimary: true, button: -1, bubbles: true }));
  };
  addEventListener('resize', () => requestAnimationFrame(point));
  let above: Element | null | undefined;
  /** Dialogs and menus open above everything else, so the pointer has to come up after them. */
  const rise = (node: Element) => {
    const layer = node.closest('dialog:modal, :popover-open');
    if (above === layer) return;
    above = layer;
    if (cursor.matches(':popover-open')) cursor.hidePopover();
    cursor.showPopover();
    cursor.getBoundingClientRect(); // Settle where it was, so that it travels from there.
  };
  const find = <T extends Element>(what: string, pick: () => T | undefined) => until(stage, what, async () => pick());
  const button = (name: string, within = '*') => find('press ' + name, () => Array.from(document.querySelectorAll('button')).find(node =>
    !node.disabled && node.ariaDisabled !== 'true' && usable(node) && nameOf(node) === name && node.closest(within)));

  const stage: Stage = {
    setting: name => settings[name] ?? '',
    async open() {
      tell.step('open');
      await tell.ready();
      open = true;
      document.body.append(cursor);
      // The title is on screen now, and the controls are about to leave.
      if (!still) await wait(1150 * pace);
    },
    async rush(times) { tell.rush(times); },
    see: async selector => describe([...document.querySelectorAll(selector)]),
    async press(name, { center, quiet, within } = {}) {
      tell.step('press ' + name);
      tell.press();
      const node = await button(name, within);
      node.scrollIntoView({ block: center ? 'center' : 'nearest', inline: 'nearest' });
      if (!open || quiet) { node.click(); return; }
      target = node;
      rise(node);
      point();
      await wait(400 * pace);
      cursor.classList.add('down');
      node.click();
      await wait(140);
      cursor.classList.remove('down');
    },
    async choose(label, option) {
      tell.step(`choose ${option} for ${label}`);
      const select = await find(`the ${label} menu`, () => Array.from(document.querySelectorAll('select')).find(node =>
        node.ariaLabel === label && usable(node) && !node.disabled));
      const choice = Array.from(select.options).find(item => item.text === option && !item.disabled);
      if (!choice) throw Error(`${label} has no ${option}`);
      if (choice.selected) return;
      select.value = choice.value;
      select.dispatchEvent(new Event('change', { bubbles: true }));
    },
    async tick(label) {
      tell.step('tick ' + label);
      tell.press();
      const box = await find(`the ${label} box`, () => Array.from(document.querySelectorAll<HTMLInputElement>('input[type=checkbox]')).find(node =>
        usable(node) && !node.disabled && (node.ariaLabel ?? node.labels?.[0]?.textContent?.trim()) === label));
      if (!box.checked) box.click();
    },
    calm: async () => calm.matches,
    async grab(selector, { quick } = {}) {
      tell.step('hold ' + selector);
      tell.press();
      const node = await find(selector, () => Array.from(document.querySelectorAll(selector)).find(usable));
      if (!quick) node.scrollIntoView({ block: 'center' });
      const box = node.getBoundingClientRect(), from = { x: box.x + box.width / 2, y: box.y + box.height / 2 };
      let at = { x: 0, y: 0 };
      const send = (type: string) => {
        const here = { clientX: from.x + at.x, clientY: from.y + at.y };
        place(here.clientX, here.clientY);
        node.dispatchEvent(new PointerEvent(type, { ...here, pointerId: 1, isPrimary: true, button: type === 'pointermove' ? -1 : 0,
          buttons: type === 'pointerup' ? 0 : 1, bubbles: true, cancelable: true }));
      };
      target = undefined;
      rise(node);
      place(from.x, from.y);
      await wait((quick ? 170 : 420) * pace);
      cursor.classList.add('down', 'holding');
      send('pointerdown');
      return {
        async move(x, y, ms) {
          tell.step(`drag to ${Math.round(x)}, ${Math.round(y)}`);
          const start = at, began = performance.now(), length = calm.matches ? 0 : ms * pace;
          for (;;) {
            const part = length ? Math.min(1, (performance.now() - began) / length) : 1, eased = part * part * (3 - 2 * part);
            at = { x: start.x + (x - start.x) * eased, y: start.y + (y - start.y) * eased };
            send('pointermove');
            if (part === 1) return;
            await new Promise(requestAnimationFrame);
          }
        },
        async drop() {
          send('pointerup');
          node.dispatchEvent(new MouseEvent('click', { bubbles: true, detail: 1 }));
          cursor.classList.remove('down', 'holding');
        },
      };
    },
    async rest(selector, tips) {
      tell.step('rest fingertips on ' + selector);
      tell.press();
      const node = await find(selector, () => Array.from(document.querySelectorAll(selector)).find(usable));
      const hand = document.createElement('div');
      if (open) {
        hand.id = 'watch-hand';
        hand.popover = 'manual';
        // On a phone lying on its side the hand comes from the right.
        hand.classList.toggle('watch-side', Math.abs(tips[0]!.y - tips.at(-1)!.y) > Math.abs(tips[0]!.x - tips.at(-1)!.x));
        for (const { x, y } of tips) {
          const tip = document.createElement('span');
          tip.style.left = x + 'px';
          tip.style.top = y + 'px';
          hand.append(tip);
        }
        document.body.append(hand);
        hand.showPopover();
        hand.getBoundingClientRect(); // Start from outside, so that it travels from there.
        hand.classList.add('down');
        await wait(calm.matches ? 0 : 320);
      }
      touch(node, ['pointerdown', tips]);
      return {
        async lift() {
          tell.step('lift the hand');
          touch(node, ['pointerup', tips]);
          hand.classList.remove('down');
          if (open && !calm.matches) await wait(220);
          hand.remove();
        },
      };
    },
    async hands(names) {
      tell.step('rest a hand');
      const pads = await Promise.all(names.map(name => button(name)));
      const parentOfPads = pads[0]!.parentElement!;
      const align = () => {
        const a = pads[0]!.getBoundingClientRect(), b = pads.at(-1)!.getBoundingClientRect();
        for (const pad of pads) pad.classList.toggle('watch-side', Math.abs(a.y - b.y) > Math.abs(a.x - b.x));
      };
      align();
      // Turned the right way first, so that no finger swings into place.
      for (const pad of pads) pad.classList.add('watch-finger');
      new ResizeObserver(align).observe(parentOfPads);
      cursor.hidden = true;
    },
    async hold(key) {
      tell.step('hold ' + key);
      cursor.classList.add('down');
      send(key, 'keydown');
    },
    async release(key) {
      tell.step('release ' + key);
      cursor.classList.remove('down');
      send(key, 'keyup');
    },
    async tone(hz, ms) { tell.tone(hz, ms); },
    linger: ms => wait(ms * pace),
    pass: wait,
    now: () => open ? performance.now() : realNow(),
    async reach(milestone) { tell.step('reach ' + milestone); tell.reached(milestone); },
  };
  const send = (key: Key, type: string) => document.body.dispatchEvent(new KeyboardEvent(type, { key: key === 'Space' ? ' ' : key, code: codeOf(key), bubbles: true, cancelable: true }));
  return stage;
}
