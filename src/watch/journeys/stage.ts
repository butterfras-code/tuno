/** What a journey can do. Two stages exist: the Watch frame acts it out for a person, and a browser check performs it
 * in the ordinary app. A journey cannot tell which one it has, so it uses real controls and reads real results. */
export interface Stage {
  /** One detail of the chosen variant. */
  setting(name: string): string;
  /** Raise the curtain. Everything before this is setup that nobody needs to watch. */
  open(): Promise<void>;
  /** Let the app's time run this many times faster until the curtain rises, so that a game reaches a good moment by being
   * played there. The catalog says which journeys begin under way. */
  rush(times: number): Promise<void>;
  /** What the page shows now, one entry for every match. */
  see(selector: string): Promise<Seen[]>;
  /** Press a visible button by its accessible name. Quiet hides the pointer. Keyboard activates a handle without dragging it. */
  press(name: string, how?: { center?: boolean; keyboard?: boolean; quiet?: boolean; within?: string }): Promise<void>;
  /** Pick an option from a labelled menu. */
  choose(label: string, option: string): Promise<void>;
  /** Tick a labelled box, if it is not ticked yet. */
  tick(label: string): Promise<void>;
  /** Whether the visitor asked for less motion. Some things then have no moving version to show. */
  calm(): Promise<boolean>;
  /** Take hold of something that can be dragged. Quick is for a hand that is already there. */
  grab(selector: string, how?: { quick?: boolean }): Promise<Grip>;
  /** Rest fingertips on something that senses a hand. */
  rest(selector: string, tips: readonly Spot[]): Promise<{ lift(): Promise<void> }>;
  /** Rest a hand on these buttons. The keys below play them. */
  hands(names: readonly string[]): Promise<void>;
  hold(key: Key): Promise<void>;
  release(key: Key): Promise<void>;
  /** The simulated musician slides to this pitch, or stops playing. */
  tone(hz: number | null, ms: number): Promise<void>;
  /** Time for a person to look. A check skips it. */
  linger(ms: number): Promise<void>;
  /** Time that the app itself needs, such as a beat. */
  pass(ms: number): Promise<void>;
  now(): number;
  /** A named moment in the catalog. The app has already shown that it happened. */
  reach(milestone: string): Promise<void>;
}
export type Script = (stage: Stage) => Promise<void>;
/** A letter or digit as it is typed, or a key's own name. */
export type Key = string;
export interface Grip {
  /** Move to this far from where it was picked up, in CSS pixels. */
  move(x: number, y: number, ms: number): Promise<void>;
  drop(): Promise<void>;
}
/** A place on the screen, in CSS pixels. */
export interface Spot { x: number; y: number }
export interface Seen {
  text: string;
  label: string;
  shown: boolean;
  enabled: boolean;
  value: string;
  pressed: boolean;
  classes: string[];
  data: Record<string, string>;
  /** Its middle, and its width. */
  x: number;
  y: number;
  width: number;
}

/** Runs inside the page for both stages, so it may not use anything outside itself. */
export function describe(nodes: readonly Element[]): Seen[] {
  return nodes.map(node => {
    const box = node.getBoundingClientRect();
    return {
      text: node.textContent.trim(),
      label: node.getAttribute('aria-label') ?? '',
      shown: node.getClientRects().length > 0 && getComputedStyle(node).visibility === 'visible',
      enabled: !(node as HTMLButtonElement).disabled,
      value: String((node as HTMLInputElement).value ?? ''),
      pressed: node.getAttribute('aria-pressed') === 'true',
      classes: [...node.classList],
      data: { ...(node as HTMLElement).dataset } as Record<string, string>,
      x: box.x + box.width / 2,
      y: box.y + box.height / 2,
      width: box.width,
    };
  });
}

/** Fingertips that land on something or leave it. Runs inside the page for both stages, because a browser under test has
 * only one mouse. */
export function touch(on: Element, [type, tips]: readonly ['pointerdown' | 'pointerup', readonly Spot[]]) {
  tips.forEach(({ x, y }, i) => on.dispatchEvent(new PointerEvent(type, { bubbles: true, cancelable: true, composed: true,
    pointerId: 100 + i, pointerType: 'touch', isPrimary: !i, button: 0, buttons: type === 'pointerdown' ? 1 : 0, clientX: x, clientY: y, width: 24, height: 24 })));
}

/** Replaces chance in one page. Runs inside the page for both stages. Idle characters use chance too, at moments that
 * depend on the computer, so drawing has a sequence of its own. That includes a timer of three seconds or more: a character
 * waits that long to blink again, and it may blink while the app still reads its storage after a press. Every press starts the app's sequence again, before the
 * app hears of it. The stage calls the returned function once for each press it means to make: a browser under test may
 * need a second try when the page moves, and that is still the same press. */
export function seedChance(seed: number) {
  let app = seed >>> 0, art = ~seed >>> 0, presses = 0, drawing = false;
  const next = (state: number) => Math.imul(state, 1664525) + 1013904223 >>> 0;
  const restart = () => { app = Math.imul(seed + presses * 7919, 2654435761) >>> 0; };
  Math.random = () => (drawing ? art = next(art) : app = next(app)) / 2 ** 32;
  const frame = requestAnimationFrame.bind(window);
  const idly = <Rest extends unknown[]>(act: (...rest: Rest) => void) => (...rest: Rest) => {
    drawing = true;
    try { act(...rest); } finally { drawing = false; }
  };
  window.requestAnimationFrame = draw => frame(idly(draw));
  const later = setTimeout.bind(window) as (act: TimerHandler, ms?: number, ...rest: unknown[]) => number;
  window.setTimeout = ((act: TimerHandler, ms?: number, ...rest: unknown[]) =>
    later(typeof act === 'function' && Number(ms) >= 3000 ? idly(act as (...rest: unknown[]) => void) : act, ms, ...rest)) as typeof window.setTimeout;
  for (const type of ['pointerdown', 'pointerup', 'click']) addEventListener(type, restart, true);
  return () => { presses++; };
}

/** Wait for something the app shows. The name says what was missing if it never comes. */
export async function until<T>(stage: Stage, what: string, find: () => Promise<T | false | null | undefined | ''>, timeout = 4000): Promise<T> {
  const end = stage.now() + timeout;
  for (;;) {
    const found = await find();
    if (found) return found;
    if (stage.now() > end) throw Error(what);
    await stage.pass(30);
  }
}
export const shown = (stage: Stage, what: string, selector: string, timeout?: number) =>
  until(stage, what, async () => (await stage.see(selector)).find(item => item.shown), timeout);
