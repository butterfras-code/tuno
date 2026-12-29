/** Uno234 times its beats with an audio clock. This one keeps time without a device, a graph or speakers. */
export class SilentClock extends EventTarget {
  state = 'running';
  destination = {};
  get currentTime() { return performance.now() / 1000; }
  async resume() {}
  async suspend() {}
  async close() {}
  createGain() {
    const still = () => {};
    return { connect(next: unknown) { return next; }, disconnect() {}, gain: { value: 1, setValueAtTime: still, setTargetAtTime: still,
      cancelScheduledValues: still, linearRampToValueAtTime: still, exponentialRampToValueAtTime: still } };
  }
  createWaveShaper() { return { connect(next: unknown) { return next; }, disconnect() {} }; }
  createOscillator() { return { frequency: { value: 0 }, connect(next: unknown) { return next; }, disconnect() {}, start() {}, stop() {}, setPeriodicWave() {} }; }
  createPeriodicWave() { return {}; }
}

/** The app's own sounds through one volume. Resolves to nothing where the browser will not play them yet. */
export async function speakers() {
  const Real = window.AudioContext;
  if (!Real) return;
  const made = new Set<{ out: GainNode; hold: () => Promise<void>; go: () => Promise<void> }>();
  let level = 1;
  class Speaker extends Real {
    constructor(options?: AudioContextOptions) {
      super(options);
      const out = this.createGain();
      out.gain.value = level;
      out.connect(super.destination);
      Object.defineProperty(this, 'destination', { value: out });
      const entry = { out, hold: () => super.suspend(), go: () => super.resume() };
      made.add(entry);
      // A pause is the viewer's, so the app never hears that its audio stopped.
      this.addEventListener('statechange', event => { if (holding) event.stopImmediatePropagation(); });
      this.closed = () => made.delete(entry);
    }
    private closed: () => void;
    override close() { this.closed(); return super.close(); }
  }
  let holding = false;
  const trial = new Real();
  const heard = await Promise.race([trial.resume().then(() => trial.state === 'running', () => false),
    new Promise<false>(done => setTimeout(() => done(false), 800))]);
  void trial.close().catch(() => {});
  if (!heard) return;
  return {
    Context: Speaker,
    volume(on: boolean) { level = on ? 1 : 0; for (const { out } of made) out.gain.setTargetAtTime(level, out.context.currentTime, .015); },
    stop() { holding = true; for (const item of made) void item.hold().catch(() => {}); },
    async go() { await Promise.all([...made].map(item => item.go().catch(() => {}))); holding = false; },
  };
}
export type Speakers = NonNullable<Awaited<ReturnType<typeof speakers>>>;
