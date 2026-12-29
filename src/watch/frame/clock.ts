/** Time that can stop. Pausing holds the app where it is: its timers, animation, transitions and performance clock.
 * Install it before the app loads. */
export function stoppableClock() {
  const real = {
    setTimeout: window.setTimeout.bind(window), clearTimeout: window.clearTimeout.bind(window),
    frame: window.requestAnimationFrame.bind(window), now: performance.now.bind(performance), date: Date.now.bind(Date),
  };
  const stamp = Object.getOwnPropertyDescriptor(Event.prototype, 'timeStamp')!.get!;
  let lost = 0, stoppedAt: number | undefined, last = 0, queued = false, held: Animation[] = [];
  const now = () => (stoppedAt ?? real.now()) - lost;

  interface Timer { run: () => void; due: number; every?: number; handle?: number }
  const timers = new Map<number, Timer>(), frames = new Map<number, FrameRequestCallback>();
  const arm = (id: number, timer: Timer) => { timer.handle = real.setTimeout(() => fire(id, timer), Math.max(0, timer.due - now())); };
  function fire(id: number, timer: Timer) {
    if (timer.every === undefined) timers.delete(id);
    else { timer.due = Math.max(now(), timer.due + timer.every); arm(id, timer); }
    timer.run();
  }
  const start = (repeat: boolean) => (task: TimerHandler, delay = 0, ...details: unknown[]) => {
    const wait = Math.max(repeat ? 4 : 0, Number(delay) || 0), id = ++last;
    const timer: Timer = { run: () => { if (typeof task === 'function') task(...details); }, due: now() + wait, ...(repeat ? { every: wait } : {}) };
    timers.set(id, timer);
    if (stoppedAt === undefined) arm(id, timer);
    return id;
  };
  const clear = (id?: number) => { real.clearTimeout(timers.get(id!)?.handle); timers.delete(id!); };
  function paint(time: number) {
    queued = false;
    if (stoppedAt !== undefined) return;
    const due = [...frames];
    for (const [id, draw] of due) if (frames.delete(id)) draw(time - lost);
  }
  const ask = () => { if (!queued && stoppedAt === undefined && frames.size) { queued = true; real.frame(paint); } };

  Object.assign(window, {
    setTimeout: start(false), setInterval: start(true), clearTimeout: clear, clearInterval: clear,
    requestAnimationFrame: (draw: FrameRequestCallback) => { frames.set(++last, draw); ask(); return last; },
    cancelAnimationFrame: (id: number) => { frames.delete(id); },
  });
  Object.defineProperty(performance, 'now', { value: now });
  Date.now = () => Math.round((stoppedAt === undefined ? real.date() : real.date() - (real.now() - stoppedAt)) - lost);
  Object.defineProperty(Event.prototype, 'timeStamp', { get(this: Event) { return stamp.call(this) - lost; } });

  return {
    stop() {
      if (stoppedAt !== undefined) return;
      stoppedAt = real.now();
      for (const timer of timers.values()) real.clearTimeout(timer.handle);
      document.documentElement.classList.add('watch-held');
      // The class holds animations made in CSS. Transitions and scripted animations are held one by one.
      held = document.getAnimations().filter(item => !(item instanceof CSSAnimation) && item.playState === 'running');
      for (const item of held) item.pause();
    },
    go() {
      if (stoppedAt === undefined) return;
      lost += real.now() - stoppedAt;
      stoppedAt = undefined;
      document.documentElement.classList.remove('watch-held');
      for (const item of held) item.play();
      held = [];
      for (const [id, timer] of timers) arm(id, timer);
      ask();
    },
  };
}
export type StoppableClock = ReturnType<typeof stoppableClock>;
