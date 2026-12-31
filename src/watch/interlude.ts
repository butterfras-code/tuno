import { announcers } from '../official/watch/booth/announcers.ts';
import { getTheme } from '../shared/theme/state.ts';

export interface Before {
  /** The one that just played to its end. */
  last?: string;
  /** Watch opens with this one. Its controls may be locked. */
  opening?: 'free' | 'locked';
}
/** An edition's own hosts. They draw a moment that they are given and keep no time themselves. */
export interface Announcers {
  node: HTMLElement;
  /** They have something to say about this journey. */
  knows(id: string): boolean;
  /** They have something to say after this lesson finishes. */
  knowsOutro?(id: string): boolean;
  /** What they will say before this one, and how long it takes. */
  announce(next: { id: string; title: string }, before: Before): number;
  /** What they will say after a lesson finishes, and how long it takes. */
  outro?(done: { id: string; title: string }): number;
  /** True once everything has been said. `rate` is how fast the time goes. */
  draw(time: number, how: { still: boolean; theme: string; rate: number }): boolean;
  /** The player only hands the hosts a running audio context. */
  sound?(audio: AudioContext | undefined): void;
  /** The time stops or jumps, so whatever they are saying stops at once. */
  hush?(): void;
}

/** Never faster than people can read, whatever speed the demonstrations have. */
const FASTEST = 1.5;
/** Their idle movement repeats after this long, so skipping ahead by a multiple of it never shows. */
const SWAY = 4000;
const calm = matchMedia('(prefers-reduced-motion: reduce)');

/** The hosts before a demonstration. The next one loads behind them, and they stay until it is there. */
export function interlude(stage: HTMLElement, { rate, said }: { rate: () => number; said: () => void }) {
  let hosts: Announcers | undefined, request = 0, time = 0, length = 0, last = 0, held = false, talking = false, on = false;
  const known = (id: string) => Boolean(announcers && (hosts ??= announcers()).knows(id));
  const knownOutro = (id: string) => Boolean(announcers && (hosts ??= announcers()).knowsOutro?.(id));
  const how = () => ({ still: calm.matches, theme: getTheme(), rate: Math.min(FASTEST, rate()) });
  function tick(now: number) {
    // Their lines keep to real time on a slow computer. A longer gap than this is a computer that slept.
    time += Math.min(250, now - last) * how().rate;
    last = now;
    const done = hosts!.draw(time, how());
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
    knowsOutro: knownOutro,
    /** They are on screen. */
    get on() { return on; },
    /** They have not finished, so nothing may take their place. */
    get talking() { return talking; },
    open(next: { id: string; title: string }, before: Before) {
      if (!known(next.id)) return;
      length = hosts!.announce(next, before);
      time = 0; talking = on = true;
      hosts!.draw(0, how());
      hosts!.node.id = 'interlude';
      hosts!.node.classList.remove('leaving');
      stage.append(hosts!.node);
      run();
    },
    openOutro(done: { id: string; title: string }) {
      if (!knownOutro(done.id) || !hosts?.outro) return false;
      length = hosts.outro(done);
      if (!length) return false;
      time = 0; talking = on = true;
      hosts.draw(0, how());
      hosts.node.id = 'interlude';
      hosts.node.classList.remove('leaving');
      stage.append(hosts.node);
      run();
      return true;
    },
    sound(audio: AudioContext | undefined) { if (announcers) (hosts ??= announcers()).sound?.(audio); },
    hold(value: boolean) { held = value; if (held) hosts?.hush?.(); run(); },
    /** Someone would rather go on. */
    skip() { hosts?.hush?.(); if (talking) time += SWAY * Math.ceil(Math.max(0, length - time) / SWAY); finish(); },
    close({ gently = false } = {}) {
      if (!on) return;
      on = talking = false;
      cancelAnimationFrame(request);
      hosts!.hush?.();
      const { node } = hosts!;
      if (!gently || calm.matches) { node.remove(); return; }
      node.classList.add('leaving');
      setTimeout(() => { if (!on) node.remove(); }, 260);
    },
  };
}
