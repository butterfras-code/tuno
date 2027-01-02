import type { Speakers } from './sound.ts';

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
  const at = (time: number) => stopped ? from.shown : from.shown + Math.max(0, time - from.real) * rate;
  const now = () => at(real.now());
  const mark = () => { const time = real.now(); from = { real: time, shown: at(time) }; };

  interface Timer { run: () => void; due: number; every?: number; handle?: number }
  const timers = new Map<number, Timer>(), frames = new Map<number, FrameRequestCallback>();
  const arm = (id: number, timer: Timer) => {
    timer.handle = real.setTimeout(() => fire(id, timer), Math.max(0, from.real - real.now()) + Math.max(0, (timer.due - now()) / rate));
  };
  const rearm = () => { for (const [id, timer] of timers) { real.clearTimeout(timer.handle); arm(id, timer); } };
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
      if (!stopped) rearm();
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
    now,
    /** Skips `ms` of shown time. Below zero, time stands still until that much has passed. Time never goes back. */
    skip(ms: number) {
      mark();
      if (ms > 0) from.shown += ms; else from.real -= ms / rate;
      if (!stopped) rearm();
    },
    go() {
      if (!stopped) return;
      from = { real: real.now(), shown: from.shown };
      stopped = false;
      document.documentElement.classList.remove('watch-held');
      for (const item of held) item.play();
      held = [];
      rearm();
      ask();
    },
  };
}
export type StoppableClock = ReturnType<typeof stoppableClock>;

/** In shown ms. One stop or start moved the sound by about 20 ms at most on a calm computer, and by 65 ms on an overloaded one.
 * More than this is no pause: the sound stalled, started late or would not stop, and the picture must not wait or leap for that. */
const pauseLimit = 250;

/** Stops the picture and its sound, and lets them go on together. Sound takes a moment to stop and to start, and its
 * clock runs on meanwhile, so every pause would put taps further behind the beat. Each audio clock has a usual distance
 * to the picture. After a pause the picture takes that distance again, so that small errors cannot add up. */
export function pausing(clock: Pick<StoppableClock, 'stop' | 'go' | 'now' | 'skip'>, output?: Pick<Speakers, 'stop' | 'go' | 'clocks'>) {
  let turn = 0, held = false, ahead = 0;
  const usual = new Map<object, number>();
  const gaps = () => (output?.clocks() ?? []).map(({ owner, now }) => ({ owner, gap: now - clock.now() - ahead }));
  /** How far the sound is further ahead than usual. A new clock, or one beyond the limit, makes its distance the usual one. */
  function slip(found = gaps()) {
    const slips = found.flatMap(({ owner, gap }) => {
      const off = gap - (usual.get(owner) ?? Infinity);
      if (Math.abs(off) <= pauseLimit) return off;
      usual.set(owner, gap);
      return [];
    });
    return slips.length ? Math.max(...slips) : 0;
  }
  /** While the picture is held, the sound can only have run on. Looking before and after every start keeps each step small, so
   * that many quick pauses never reach the limit together. The picture catches up when it goes on. */
  const follow = () => { ahead += Math.max(0, slip()); };
  /** An audio clock moves in small steps, and in a larger one when it starts. The middle of some frames is steadier than one look. */
  async function settle(own: number) {
    const seen = new Map<object, number[]>();
    for (let look = 0; look < 15; look++) {
      await new Promise(requestAnimationFrame);
      if (own !== turn) return;
      if (look > 3) for (const { owner, gap } of gaps()) seen.set(owner, [...seen.get(owner) ?? [], gap]);
    }
    const off = slip([...seen].map(([owner, all]) => ({ owner, gap: all.sort((a, b) => a - b)[all.length >> 1]! })));
    if (off) clock.skip(off);
  }
  return {
    /** Learns the usual distances while both run. */
    learn() { if (output) void settle(turn); },
    stop() {
      turn++;
      // While both run, this only learns. The next start corrects what is small.
      if (!held) slip();
      held = true;
      clock.stop();
      output?.stop();
    },
    async go() {
      const own = ++turn;
      follow();
      await output?.go();
      // Paused again while the sound was still starting.
      if (own !== turn) return;
      follow();
      held = false;
      clock.skip(ahead);
      ahead = 0;
      clock.go();
      if (output) void settle(own);
    },
  };
}
