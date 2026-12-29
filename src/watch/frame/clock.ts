/** Time that can stop, and run faster or slower. It covers the app's timers, animation, transitions and performance clock.
 * Install it before the app loads. */
export function stoppableClock() {
  const real = {
    setTimeout: window.setTimeout.bind(window), clearTimeout: window.clearTimeout.bind(window),
    frame: window.requestAnimationFrame.bind(window), now: performance.now.bind(performance), date: Date.now.bind(Date),
  };
  const stamp = Object.getOwnPropertyDescriptor(Event.prototype, 'timeStamp')!.get!;
  // Shown time and real time agreed at the last change. From there, shown time runs at `rate`.
  let from = { real: real.now(), shown: real.now() }, rate = 1, stopped = false, hurried = false;
  const epoch = real.date() - from.shown;
  let last = 0, queued = false, pacing = false, held: Animation[] = [];
  const at = (time: number) => stopped ? from.shown : from.shown + (time - from.real) * rate;
  const now = () => at(real.now());
  const mark = () => { const time = real.now(); from = { real: time, shown: at(time) }; };

  interface Timer { run: () => void; due: number; every?: number; handle?: number }
  const timers = new Map<number, Timer>(), frames = new Map<number, FrameRequestCallback>();
  const arm = (id: number, timer: Timer) => { timer.handle = real.setTimeout(() => fire(id, timer), Math.max(0, (timer.due - now()) / rate)); };
  function fire(id: number, timer: Timer) {
    if (timer.every === undefined) timers.delete(id);
    else { timer.due = Math.max(now(), timer.due + timer.every); arm(id, timer); }
    timer.run();
  }
  const start = (repeat: boolean) => (task: TimerHandler, delay = 0, ...details: unknown[]) => {
    const wait = Math.max(repeat ? 4 : 0, Number(delay) || 0), id = ++last;
    const timer: Timer = { run: () => { if (typeof task === 'function') task(...details); }, due: now() + wait, ...(repeat ? { every: wait } : {}) };
    timers.set(id, timer);
    if (!stopped) arm(id, timer);
    return id;
  };
  const clear = (id?: number) => { real.clearTimeout(timers.get(id!)?.handle); timers.delete(id!); };
  function paint(time: number) {
    queued = false;
    if (stopped) return;
    const due = [...frames];
    for (const [id, draw] of due) if (frames.delete(id)) draw(at(time));
  }
  const ask = () => {
    if (queued || stopped || !frames.size) return;
    queued = true;
    // Nobody sees a hurried picture, so it need not wait for the screen. Games then take small steps through a long time.
    if (hurried) real.setTimeout(() => paint(real.now())); else real.frame(paint);
  };

  Object.assign(window, {
    setTimeout: start(false), setInterval: start(true), clearTimeout: clear, clearInterval: clear,
    requestAnimationFrame: (draw: FrameRequestCallback) => { frames.set(++last, draw); ask(); return last; },
    cancelAnimationFrame: (id: number) => { frames.delete(id); },
  });
  Object.defineProperty(performance, 'now', { value: now });
  Date.now = () => Math.round(epoch + now());
  Object.defineProperty(Event.prototype, 'timeStamp', { get(this: Event) { return at(stamp.call(this)); } });

  /** Animations have clocks of their own, and new ones begin at any time. */
  const pace = () => {
    for (const item of document.getAnimations()) if (item.playbackRate !== rate) item.playbackRate = rate;
    pacing = rate !== 1;
    if (pacing) real.frame(pace);
  };

  return {
    /** 2 is twice as fast. Hurry behind the curtain only. */
    speed(value: number, hurry = false) {
      hurried = hurry;
      if (value === rate) return;
      mark();
      rate = value;
      if (!stopped) for (const [id, timer] of timers) { real.clearTimeout(timer.handle); arm(id, timer); }
      if (!pacing) pace();
    },
    stop() {
      if (stopped) return;
      mark();
      stopped = true;
      for (const timer of timers.values()) real.clearTimeout(timer.handle);
      document.documentElement.classList.add('watch-held');
      // The class holds animations made in CSS. Transitions and scripted animations are held one by one.
      held = document.getAnimations().filter(item => !(item instanceof CSSAnimation) && item.playState === 'running');
      for (const item of held) item.pause();
    },
    go() {
      if (!stopped) return;
      from.real = real.now();
      stopped = false;
      document.documentElement.classList.remove('watch-held');
      for (const item of held) item.play();
      held = [];
      for (const [id, timer] of timers) arm(id, timer);
      ask();
    },
  };
}
export type StoppableClock = ReturnType<typeof stoppableClock>;
