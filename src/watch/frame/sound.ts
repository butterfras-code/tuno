const still = () => {};
const setting = (value: number) => ({ value, setValueAtTime: still, setTargetAtTime: still, setValueCurveAtTime: still, cancelScheduledValues: still,
  cancelAndHoldAtTime: still, linearRampToValueAtTime: still, exponentialRampToValueAtTime: still });
const part = <T extends object>(more: T) => ({ connect(next: unknown) { return next; }, disconnect() {}, ...more });
/** Uno234 times its beats with an audio clock. This one keeps time without a device, a graph or speakers. */
export class SilentClock extends EventTarget {
  state = 'running';
  sampleRate = 48_000;
  destination = {};
  get currentTime() { return performance.now() / 1000; }
  async resume() {}
  async suspend() {}
  async close() {}
  createGain() { return part({ gain: setting(1) }); }
  createWaveShaper() { return part({}); }
  createBiquadFilter() { return part({ frequency: setting(350), Q: setting(1), gain: setting(0), detune: setting(0) }); }
  createOscillator() { return part({ frequency: setting(440), detune: setting(0), start() {}, stop() {}, setPeriodicWave() {} }); }
  createPeriodicWave() { return {}; }
  createBuffer() { return { copyToChannel: still }; }
  createBufferSource() { return part({ buffer: null, start() {}, stop() {} }); }
}

/** The app's own sounds through one volume. Resolves to nothing where the browser will not play them yet. */
export async function speakers() {
  const Real = window.AudioContext;
  if (!Real) return;
  const made = new Set<{ out: GainNode; hold: () => Promise<void>; go: () => Promise<void>; mark: () => void; owner: object; now: () => number }>();
  let level = 0, rate = 1;
  // The app plans its notes ahead in audio time. At another speed its plans move closer or further apart, and pitch stays.
  const owners = new WeakMap<AudioParam, Speaker>();
  for (const [name, places] of [['setValueAtTime', [1]], ['linearRampToValueAtTime', [1]], ['exponentialRampToValueAtTime', [1]],
    ['setTargetAtTime', [1, 2]], ['setValueCurveAtTime', [1, 2]], ['cancelScheduledValues', [0]]] as const) {
    const real = AudioParam.prototype[name] as (...values: unknown[]) => AudioParam;
    Object.defineProperty(AudioParam.prototype, name, { value(this: AudioParam, ...values: unknown[]) {
      const owner = owners.get(this);
      // The second place is a length and the first a moment.
      if (owner) places.forEach((place, index) => { values[place] = index ? Number(values[place]) / rate : owner.moment(Number(values[place])); });
      return real.apply(this, values);
    } });
  }
  for (const name of ['start', 'stop'] as const) {
    const real = AudioScheduledSourceNode.prototype[name];
    AudioScheduledSourceNode.prototype[name] = function (when = 0) { real.call(this, this.context instanceof Speaker ? this.context.moment(when) : when); };
  }
  class Speaker extends Real {
    constructor(options?: AudioContextOptions) {
      super(options);
      const out = this.createGain();
      out.gain.value = level;
      out.connect(super.destination);
      Object.defineProperty(this, 'destination', { value: out });
      const entry = { out, hold: () => super.suspend(), go: () => super.resume(), owner: this, now: () => this.currentTime * 1000, mark: () => {
        const real = super.currentTime;
        this.from = { real, shown: this.currentTime };
      } };
      made.add(entry);
      // A pause is the viewer's, so the app never hears that its audio stopped.
      this.addEventListener('statechange', event => { if (holding) event.stopImmediatePropagation(); });
      this.closed = () => made.delete(entry);
    }
    private closed: () => void;
    private from?: { real: number; shown: number };
    override get currentTime() { return this.from ? this.from.shown + (super.currentTime - this.from.real) * rate : super.currentTime * rate; }
    /** When the app's moment really comes. */
    moment(shown: number) { return this.from ? Math.max(0, this.from.real + (shown - this.from.shown) / rate) : shown / rate; }
    private own<T extends AudioNode>(node: T): T {
      for (const key in node) { const part: unknown = node[key]; if (part instanceof AudioParam) owners.set(part, this); }
      return node;
    }
    override createGain() { return this.own(super.createGain()); }
    override createOscillator() { return this.own(super.createOscillator()); }
    override createBiquadFilter() { return this.own(super.createBiquadFilter()); }
    override close() { this.closed(); return super.close(); }
  }
  let holding = false, turn = 0;
  const trial = new Real();
  const heard = await Promise.race([trial.resume().then(() => trial.state === 'running', () => false),
    new Promise<false>(done => setTimeout(() => done(false), 800))]);
  void trial.close().catch(() => {});
  if (!heard) return;
  return {
    Context: Speaker,
    /** Notes already planned keep their old time, so the player starts a demonstration with a beat again. */
    speed(value: number) { for (const item of made) item.mark(); rate = value; },
    volume(on: boolean) { level = on ? 1 : 0; for (const { out } of made) out.gain.setTargetAtTime(level, out.context.currentTime, .015); },
    /** Each audio clock, in shown milliseconds. */
    clocks: () => [...made].map(({ owner, now }) => ({ owner, now: now() })),
    stop() { turn++; holding = true; for (const item of made) void item.hold().catch(() => {}); },
    async go() {
      const own = ++turn;
      await Promise.all([...made].map(item => item.go().catch(() => {})));
      // Stopped again meanwhile, so it is still held.
      if (own === turn) holding = false;
    },
  };
}
export type Speakers = NonNullable<Awaited<ReturnType<typeof speakers>>>;
