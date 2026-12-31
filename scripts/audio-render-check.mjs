import { captureFailure } from './verification-screenshots.mjs';
import assert from 'node:assert/strict';
import { build } from 'esbuild';
import { runIsolatedCases, chromium, firefox } from './test-browsers.mjs';
import { hostBuild } from './test-host.mjs';

// Exercise the same pulse and click modules using the browser's audio renderer.
const bundle = await build({ stdin: {
  contents: `import { createTimeline } from './src/music/rhythm.ts';
import { DEFAULT_CLICK_VOLUME } from './src/shared/audio/click-preferences.ts';
import { scheduleClick } from './src/audio/click.ts';
import { mixedOutput } from './src/shared/audio/mix.ts';
import { prepareMetronome } from './src/audio/metronome.ts';
import { createReferenceTone } from './src/shared/audio/tone.ts';
window.captureMetronome = async (rate) => {
  const ac = new AudioContext({ sampleRate: rate });
  await ac.resume();
  const create = await prepareMetronome(ac);
  const source = new Blob([\`class Recorder extends AudioWorkletProcessor {
    constructor() { super(); this.data = new Float32Array(sampleRate * 3); this.offset = 0; }
    process(inputs, outputs) {
      const input = inputs[0]?.[0], output = outputs[0]?.[0];
      if (input && output) output.set(input);
      if (input) {
        const length = Math.min(input.length, this.data.length - this.offset);
        this.data.set(input.subarray(0, length), this.offset); this.offset += length;
        if (this.offset === this.data.length) {
          this.port.postMessage(this.data, [this.data.buffer]); return false;
        }
      }
      return true;
    }
  } registerProcessor('test-recorder', Recorder);\`], { type: 'text/javascript' });
  const url = URL.createObjectURL(source);
  try {
    await ac.audioWorklet.addModule(url);
    const recorder = new AudioWorkletNode(ac, 'test-recorder', { outputChannelCount: [1] });
    const recorded = new Promise(resolve => { recorder.port.onmessage = event => resolve(event.data); });
    const node = create({ tempo: 120, beats: 2, subdivision: 3, clickSound: 'beep', clickVolume: 100, beatAccents: [true, false] });
    node.connect(recorder).connect(mixedOutput(ac));
    setTimeout(() => { const until = performance.now() + 1000; while (performance.now() < until) {} }, 250);
    const data = await recorded;
    const onsets = [], energies = []; let last = -rate;
    for (let i = 0; i < data.length; i++) {
      if (Math.abs(data[i]) > 0.005 && i - last > rate * 0.08) {
        onsets.push(i / rate); last = i;
        let energy = 0;
        for (let j = i; j < Math.min(i + rate * 0.04, data.length); j++) energy += data[j] ** 2;
        energies.push(energy);
      }
    }
    node.port.postMessage({ type: 'stop' }); node.disconnect(); node.port.close();
    return { onsets, energies, rate: ac.sampleRate };
  } finally { URL.revokeObjectURL(url); await ac.close(); }
};
window.renderTone = async (sampleRate, sound, initialSound = sound, frequency = 110, harmonicCount = 4) => {
  const ac = new OfflineAudioContext(1, sampleRate, sampleRate);
  const voice = createReferenceTone(ac, frequency, initialSound, ac.destination, { bloom: false });
  voice.setSound(sound, 0);
  voice.gain.gain.value = 0.2;
  const data = (await ac.startRendering()).getChannelData(0);
  const start = Math.floor(sampleRate * 0.25);
  const rawLen = sampleRate - start;
  const cycles = Math.floor((rawLen * frequency) / sampleRate);
  const dftLen = Math.round((cycles * sampleRate) / frequency);
  const amplitudes = Array.from({ length: harmonicCount }, (_, idx) => {
    const f = frequency * (idx + 1);
    if (f >= sampleRate * 0.5) return 0;
    let real = 0, imaginary = 0;
    for (let i = 0; i < dftLen; i++) {
      const sample = data[start + i];
      const phase = (2 * Math.PI * f * i) / sampleRate;
      real += sample * Math.cos(phase);
      imaginary += sample * Math.sin(phase);
    }
    return (2 * Math.hypot(real, imaginary)) / dftLen;
  });
  const steady = data.subarray(start);
  const kCtx = new OfflineAudioContext(1, steady.length, sampleRate);
  const buffer = kCtx.createBuffer(1, steady.length, sampleRate);
  buffer.copyToChannel(steady, 0);
  const src = kCtx.createBufferSource();
  src.buffer = buffer;
  const shelf = kCtx.createBiquadFilter();
  shelf.type = 'highshelf'; shelf.frequency.value = 1681; shelf.gain.value = 4.0; shelf.Q.value = 0.7071;
  const hp = kCtx.createBiquadFilter();
  hp.type = 'highpass'; hp.frequency.value = 38; hp.Q.value = 20 * Math.log10(0.50);
  src.connect(shelf); shelf.connect(hp); hp.connect(kCtx.destination);
  src.start(0);
  const kData = (await kCtx.startRendering()).getChannelData(0);
  const kSettle = Math.floor(sampleRate * 0.05);
  let kPower = 0;
  for (let i = kSettle; i < kData.length; i++) kPower += kData[i] * kData[i];
  const kRms = Math.sqrt(kPower / (kData.length - kSettle));
  return { amplitudes, kRms, peak: data.reduce((peak, value) => Math.max(peak, Math.abs(value)), 0) };
};
window.renderClicks = async (sampleRate, sound, volume = DEFAULT_CLICK_VOLUME) => {
  const ac = new OfflineAudioContext(1, sampleRate * 3, sampleRate);
  const timeline = createTimeline(0.1);
  for (let i = 0; i < 12; i++) scheduleClick(ac, timeline.next({ tempo: 120, beats: 2, subdivision: 3 }), { accent: true, clickVolume: volume, clickSound: sound });
  const rendered = await ac.startRendering();
  const data = rendered.getChannelData(0);
  const onsets = [];
  let last = -sampleRate;
  // Beats are 167 ms apart, and one sound can last 60 ms.
  for (let i = 0; i < data.length; i++) {
    if (Math.abs(data[i]) > 0.005 && i - last > sampleRate * 0.08) { onsets.push(i / sampleRate); last = i; }
  }
  const rms = [0, 3, 1].map(i => {
    const start = Math.round((0.1 + i / 6) * sampleRate);
    const samples = data.subarray(start, start + Math.round(0.06 * sampleRate));
    return Math.sqrt(samples.reduce((sum, sample) => sum + sample * sample, 0) / samples.length);
  });
  return { onsets, rms, peak: Math.max(...data.subarray(0, sampleRate)), accents: Array.from({ length: 12 }, (_, i) => {
    const start = Math.floor((0.1 + i / 6) * sampleRate);
    return Math.max(...data.subarray(start, start + Math.floor(0.04 * sampleRate)).map(Math.abs));
  }) };
};
window.renderMixedPeak = async (sampleRate, sound) => {
  const ac = new OfflineAudioContext(1, sampleRate, sampleRate);
  const output = mixedOutput(ac);
  const voice = createReferenceTone(ac, 440, 'rich', output);
  voice.gain.gain.value = 0.2;
  const timeline = createTimeline(0.1);
  for (let i = 0; i < 25; i++) scheduleClick(ac, timeline.next({ tempo: 240, beats: 2, subdivision: 7 }), { accent: true, clickVolume: 100, clickSound: sound }, output);
  const data = (await ac.startRendering()).getChannelData(0);
  let peak = 0;
  for (const sample of data) peak = Math.max(peak, Math.abs(sample));
  return peak;
};`, resolveDir: process.cwd(), loader: 'ts' }, bundle: true, write: false, format: 'iife', platform: 'browser' });
const host = await hostBuild();
const browser = await (process.env.TUNO_BROWSER === 'firefox' ? firefox : chromium).launch();
try {
  // Probe the final mix while moving the actual slider, without restarting.
  const live = await browser.newPage({ viewport: { width: 390, height: 844 }, hasTouch: true });
  await live.addInitScript(() => {
    const connect = AudioNode.prototype.connect;
    AudioNode.prototype.connect = function(target, ...args) {
      if (target === this.context.destination && this.context instanceof AudioContext) {
        const tap = window.beatOutput = this.context.createAnalyser();
        tap.fftSize = 8192;
        connect.call(this, tap);
      }
      return connect.call(this, target, ...args);
    };
  });
  await live.goto(new URL('/tempo/', host.url).href);
  await live.getByRole('button', { name: 'Start metronome', exact: true }).first().tap();
  await live.waitForFunction(() => window.beatOutput);
  await live.locator('.beat-volume button').tap();
  const slider = live.getByLabel('Beat volume', { exact: true });
  await slider.focus();
  const measure = () => live.evaluate(async () => {
    const data = new Float32Array(window.beatOutput.fftSize);
    // Flush any pulse scheduled before the adjustment, then capture a whole beat.
    await new Promise(resolve => setTimeout(resolve, 350));
    let peak = 0, energy = 0;
    for (let i = 0; i < 20; i++) {
      window.beatOutput.getFloatTimeDomainData(data);
      peak = Math.max(peak, ...data.map(Math.abs));
      energy = Math.max(energy, data.reduce((sum, x) => sum + x * x, 0));
      await new Promise(resolve => setTimeout(resolve, 40));
    }
    return { peak, energy };
  });
  assert.equal(await slider.inputValue(), '50');
  const half = await measure();
  await slider.press('End');
  const full = await measure();
  assert.ok(Math.abs(full.peak / half.peak - 2) < 0.02, 'live peak doubles from 50 to 100');
  assert.ok(full.energy > 9 * half.energy, 'live Beep adds sustain above 50%');
  await slider.press('Home');
  assert.equal((await measure()).peak, 0);
  await slider.press('End');
  assert.ok((await measure()).peak > 0.8, 'live playback resumes from mute');
  console.log('Live Beep at 50% and 100%', half, full);
  await live.close();
  await runIsolatedCases([44100, 48000], async sampleRate => {
    const page = await browser.newPage();
    await page.goto(host.url);
    await page.addScriptTag({ content: bundle.outputFiles[0].text });
    const captured = await page.evaluate(rate => window.captureMetronome(rate), sampleRate);
    assert.equal(captured.rate, sampleRate);
    assert.ok(captured.onsets.length >= 16, 'actual audio continues through a one-second main-thread stall');
    captured.onsets.forEach((time, index) => assert.ok(Math.abs(time - captured.onsets[0] - index / 6) < 0.001, 'no gap, burst or phase drift during a UI stall'));
    assert.ok(captured.energies[0] > captured.energies[3] && captured.energies[3] > captured.energies[1], 'worklet retains downbeat/beat/subdivision energy');

    for (const sound of ['click', 'wood', 'beep', 'drum']) {
      const result = await page.evaluate(([rate, sound]) => window.renderClicks(rate, sound), [sampleRate, sound]);
      const full = await page.evaluate(([rate, sound]) => window.renderClicks(rate, sound, 100), [sampleRate, sound]);
      console.log(sampleRate, sound, 'maximum peaks', full.accents.slice(0, 4), 'RMS', full.rms);
      full.accents.forEach((peak, i) => assert.ok(Math.abs(result.accents[i] / peak - 0.5) < 0.01, 'default is half peak'));
      if (sound === 'beep') assert.ok(full.rms[1] > result.rms[1] * 3, 'upper half also increases sustained Beep output');
      assert.ok(full.rms[0] > full.rms[1] && full.rms[1] > full.rms[2], 'accents retain more energy');
      const levels = [1, 0.675 / 0.78, 0.4 / 0.78];
      [0, 3, 1].forEach((index, role) => {
        const peak = full.accents[index];
        assert.ok(peak < 1 && Math.abs(peak / levels[role] - 1) < 0.06,
          `${sound} role ${role} preserves normalized peak gain (${peak})`);
      });
      assert.equal(result.onsets.length, 12);
      result.onsets.forEach((time, index) => assert.ok(Math.abs(time - (0.1 + index / 6)) < 0.001));
      const mixedPeak = await page.evaluate(([rate, sound]) => window.renderMixedPeak(rate, sound), [sampleRate, sound]);
      // A struck sound peaks for an instant, which may fall where the tone pulls the other way.
      assert.ok(mixedPeak > 0.9 && mixedPeak < 1, `${sound}: full-volume clicks and tone do not clip (${mixedPeak})`);
      const silent = await page.evaluate(([rate, sound]) => window.renderClicks(rate, sound, 0), [sampleRate, sound]);
      assert.equal(silent.peak, 0);
      assert.deepEqual(silent.onsets, []);
    }
    const kLevels = [];
    for (const sound of ['sine', 'triangle', 'rich', 'sweet', 'clear']) {
      const { amplitudes: a, kRms, peak } = await page.evaluate(([rate, sound]) => window.renderTone(rate, sound), [sampleRate, sound]);
      assert.ok(peak <= (sound === 'sine' || sound === 'triangle' ? 0.201 : 0.45), `${sound}: bounded output (${peak})`);
      if (sound !== 'sine') kLevels.push({ sound, db: 20 * Math.log10(kRms) });
      if (sound === 'sine') {
        assert.ok(a[0] > 0.18 && a.slice(1).every(value => value < 0.001), 'Sine: pure fundamental');
      }
      if (sound === 'triangle') {
        assert.ok(a[0] > 0.06 && a.slice(1).every(value => value < a[0]), 'Triangle: strongest fundamental');
        assert.ok(a[2] > 0.01 && a[1] < 0.001, 'Triangle: odd overtones only');
      }
      if (sound === 'rich') {
        assert.ok(a[0] > 0.04 && a[1] > 0.05 && a[2] > 0.05 && a[3] > a[0], `Rich: woody 495 Hz bassoon formant (${a.join(', ')})`);
      }
      if (sound === 'sweet') {
        assert.ok(a[0] > 0.06 && a.slice(1).every(value => value < a[0]), 'Sweet: strongest fundamental');
        assert.ok(a[2] > a[1] * 8, `Sweet: dark closed-pipe odd-harmonic ratio (${(a[2] / Math.max(a[1], 1e-6)).toFixed(2)})`);
        const { amplitudes: sweetBb3 } = await page.evaluate(rate => window.renderTone(rate, 'sweet', 'sweet', 233.08, 7), sampleRate);
        assert.ok(sweetBb3[6] / sweetBb3[0] < 0.02, `Sweet @ Bb3: suppressed H7 ring (${(sweetBb3[6] / sweetBb3[0]).toFixed(4)})`);
      }
      if (sound === 'clear') {
        assert.ok(a[0] > 0.06 && a[1] > 0.04 && a[2] > 0.03 && a[3] > 0.02, `Clear: full warm lower harmonics (${a.join(', ')})`);
        const { amplitudes: clearA4 } = await page.evaluate(rate => window.renderTone(rate, 'clear', 'clear', 440, 10), sampleRate);
        assert.ok(clearA4[2] / clearA4[0] > 1.0, `Clear @ A4: focused 1240 Hz singing formant (${(clearA4[2] / clearA4[0]).toFixed(2)})`);
        assert.ok(clearA4[9] / clearA4[0] < 0.03, `Clear @ A4: clean top rolloff (${(clearA4[9] / clearA4[0]).toFixed(4)})`);
      }
      for (const initial of ['rich', 'sweet', 'clear', 'sine']) {
        const switched = await page.evaluate(([rate, target, initial]) => window.renderTone(rate, target, initial), [sampleRate, sound, initial]);
        switched.amplitudes.forEach((value, index) => assert.ok(Math.abs(value - a[index]) < 0.0005, `${initial} → ${sound}: applies selected waveform`));
      }
    }
    const kDbs = kLevels.map(entry => entry.db);
    const kSpread = Math.max(...kDbs) - Math.min(...kDbs);
    console.log(sampleRate, 'K-weighted loudness parity', kLevels.map(e => `${e.sound}=${e.db.toFixed(2)}dB`).join(', '), `spread=${kSpread.toFixed(3)} dB`);
    assert.ok(kSpread <= 0.6, `K-weighted loudness spread exceeded 0.6 dB: ${kSpread.toFixed(3)} dB`);
    await page.close();
  });
  console.log('Real AudioWorklet output survives a one-second main-thread stall at 44.1/48 kHz without gaps or phase drift. Rendered all four clicks at 44.1/48 kHz: onset error <1 ms, correct accents, silent zero volume. All five reference tones match their formant, rolloff, switching, and loudness parity targets.');
} catch (error) {
  await captureFailure(browser, error);
  throw error;
} finally { await browser.close(); await host.close(); }
