// Share one output per context so simultaneous clicks and pitched notes are
// limited together. WaveShaper has no lookahead delay to shift the beat.
const outputs = new WeakMap<BaseAudioContext, GainNode>();
export function mixedOutput(context: BaseAudioContext): GainNode {
  const existing = outputs.get(context);
  if (existing) return existing;
  const input = context.createGain();
  // Map two voices into WaveShaper's [-1, 1] domain. The curve restores
  // unity gain and only rounds peaks at the digital ceiling.
  input.gain.value = 0.5;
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
