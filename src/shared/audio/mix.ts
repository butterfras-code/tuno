// Share one output per context so simultaneous clicks and pitched notes are
// limited together. WaveShaper has no lookahead delay to shift the beat.
const outputs = new WeakMap<BaseAudioContext, GainNode>();
// Map two voices into WaveShaper's [-1, 1] domain. The curve restores
// unity gain and only rounds peaks at the digital ceiling.
const OPEN = 0.5;
let muted = false;
const live = new Set<WeakRef<GainNode>>();
/** Silence every shared output, now and in contexts that start later, without stopping what plays through them. */
export function muteMix(on: boolean) {
  muted = on;
  for (const ref of live) {
    const input = ref.deref();
    if (!input) {
      live.delete(ref);
      continue;
    }
    const now = input.context.currentTime;
    input.gain.cancelScheduledValues(now);
    // Too short to hear, long enough not to click.
    input.gain.setTargetAtTime(on ? 0 : OPEN, now, 0.005);
  }
}
export function mixedOutput(context: BaseAudioContext): GainNode {
  const existing = outputs.get(context);
  if (existing) return existing;
  const input = context.createGain();
  input.gain.value = muted ? 0 : OPEN;
  live.add(new WeakRef(input));
  const limiter = context.createWaveShaper();
  limiter.curve = Float32Array.from({ length: 4097 }, (_, i) => {
    const sample = i / 1024 - 2;
    const excess = Math.abs(sample) - 0.999;
    return excess <= 0 ? sample : Math.sign(sample) * (0.999 + 0.00099 * Math.tanh(excess / 0.00099));
  });
  input.connect(limiter);
  limiter.connect(context.destination);
  outputs.set(context, input);
  return input;
}
