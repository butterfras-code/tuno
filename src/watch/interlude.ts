import { announcers } from '../official/watch/booth/announcers.ts';
import { getTheme } from '../shared/theme/state.ts';

/** An edition's own hosts. They draw a moment that they are given and keep no time themselves. */
export interface Announcers {
  node: HTMLElement;
  /** They have something to say about this journey. */
  knows(id: string): boolean;
  announce(id: string, title: string, round: number): void;
  /** True once everything has been said. */
  draw(time: number, how: { still: boolean; theme: string }): boolean;
}

/** The lines were timed for four or five words. These are longer, so everyone speaks a little slower, and never faster
 * than people can read, whatever speed the demonstrations have. */
const PACE = .85, FASTEST = 1.5;
/** Their idle movement repeats after this long, so skipping ahead by a multiple of it never shows. */
const SWAY = 4000;
const calm = matchMedia('(prefers-reduced-motion: reduce)');

/** The hosts between two demonstrations. The next one loads behind them, and they stay until it is there. */
export function interlude(stage: HTMLElement, { rate, said }: { rate: () => number; said: () => void }) {
  let hosts: Announcers | undefined, request = 0, time = 0, last = 0, held = false, talking = false, on = false;
  const rounds = new Map<string, number>();
  const known = (id: string) => Boolean(announcers && (hosts ??= announcers()).knows(id));
  function tick(now: number) {
    // Their lines keep to real time on a slow computer. A longer gap than this is a computer that slept.
    time += Math.min(250, now - last) * PACE * Math.min(FASTEST, rate());
    last = now;
    const done = hosts!.draw(time, { still: calm.matches, theme: getTheme() });
    request = requestAnimationFrame(tick);
    if (done) finish();
  }
  function run() {
    cancelAnimationFrame(request);
    if (!on || held) return;
    last = performance.now();
    request = requestAnimationFrame(tick);
  }
  function finish() {
    if (!talking) return;
    talking = false;
    said();
  }
  return {
    knows: known,
    /** They are on screen. */
    get on() { return on; },
    /** They have not finished, so nothing may take their place. */
    get talking() { return talking; },
    open(id: string, title: string) {
      if (!known(id)) return;
      const round = rounds.get(id) ?? 0;
      rounds.set(id, round + 1);
      hosts!.announce(id, title, round);
      time = 0; talking = on = true;
      hosts!.draw(0, { still: calm.matches, theme: getTheme() });
      hosts!.node.id = 'interlude';
      hosts!.node.classList.remove('leaving');
      stage.append(hosts!.node);
      run();
    },
    hold(value: boolean) { held = value; run(); },
    /** Someone would rather go on. */
    skip() { if (talking) time += SWAY * 2; finish(); },
    close({ gently = false } = {}) {
      if (!on) return;
      on = talking = false;
      cancelAnimationFrame(request);
      const { node } = hosts!;
      if (!gently || calm.matches) { node.remove(); return; }
      node.classList.add('leaving');
      setTimeout(() => { if (!on) node.remove(); }, 260);
    },
  };
}
