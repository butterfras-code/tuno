type Devices = { getUserMedia: () => Promise<unknown>; addEventListener: () => void };
export interface Musician { devices: Devices; glide(hz: number, ms: number): void; rest(): void }

/** Someone to play for the tuner, with no microphone anywhere. The app asks the browser to listen and gets this sound
 * as samples. Its own detector finds the pitch, so every reading on the page is a real one.
 * Runs inside the page for both stages, so it may not use anything outside itself. */
export function musician(Context: { prototype: object }, peak = 0): Musician {
  // Between two moments the pitch slides evenly, as an ear hears it.
  let from = { at: 0, hz: 0 }, to = { at: 0, hz: 0 }, playing = false;
  const pitch = () => {
    const part = to.at > from.at ? Math.min(1, (performance.now() - from.at) / (to.at - from.at)) : 1;
    return from.hz * (to.hz / from.hz) ** part;
  };
  const analyser = () => ({
    fftSize: 2048, connect() {}, disconnect() {},
    getFloatTimeDomainData(samples: Float32Array) {
      if (!playing) { samples.fill(0); return; }
      // Nobody holds a note perfectly still.
      const hz = pitch() * 2 ** (1.4 * Math.sin(performance.now() / 290) / 1200);
      for (let i = 0; i < samples.length; i++) samples[i] = .16 * Math.sin(2 * Math.PI * hz * i / rate);
    },
  });
  let rate = 48_000;
  Object.assign(Context.prototype, {
    createMediaStreamSource(this: { sampleRate: number }) { rate = this.sampleRate; return { connect() {}, disconnect() {} }; },
    createAnalyser: analyser,
  });
  const track = { onended: null, stop() {} };

  let voice: { audio: AudioContext; tone: OscillatorNode; volume: GainNode } | undefined;
  function speak(hz: number, ms: number) {
    if (!peak) return;
    if (!voice) {
      const audio = new AudioContext(), tone = audio.createOscillator(), volume = audio.createGain();
      tone.type = 'sine';
      volume.gain.value = 0;
      tone.connect(volume).connect(audio.destination);
      tone.start();
      voice = { audio, tone, volume };
    }
    const now = voice.audio.currentTime;
    voice.tone.frequency.cancelScheduledValues(now);
    voice.tone.frequency.setValueAtTime(pitch(), now);
    voice.tone.frequency.exponentialRampToValueAtTime(hz, now + Math.max(.01, ms / 1000));
    voice.volume.gain.setTargetAtTime(peak, now, .04);
  }
  return {
    devices: { getUserMedia: async () => ({ getTracks: () => [track], getAudioTracks: () => [track] }), addEventListener() {} },
    glide(hz, ms) {
      const now = performance.now();
      from = { at: now, hz: playing ? pitch() : hz };
      to = { at: now + ms, hz };
      playing = true;
      speak(hz, ms);
    },
    rest() {
      playing = false;
      voice?.volume.gain.setTargetAtTime(0, voice.audio.currentTime, .05);
    },
  };
}
