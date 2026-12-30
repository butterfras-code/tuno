import test from 'node:test';
import assert from 'node:assert/strict';
import { LATE_CLICK_LIMIT, MetronomeRenderer } from '../src/audio/metronome-renderer.ts';
import type { ClickSamples, MetronomeSettings } from '../src/audio/metronome-renderer.ts';

// Impulses expose exact audio sample positions independently of click synthesis.
const samples = Object.fromEntries(['click', 'wood', 'beep', 'drum'].map(sound => [sound,
  { accent: new Float32Array([0.75]), beat: new Float32Array([0.5]), part: new Float32Array([0.25]) },
])) as ClickSamples;
const defaults: MetronomeSettings = { tempo: 120, beats: 2, subdivision: 3, clickSound: 'click', clickVolume: 50, beatAccents: [true, false] };

for (const rate of [44100, 48000]) {
  test(`audio-thread pulses stay on time without UI callbacks at ${rate} Hz`, () => {
    const engine = new MetronomeRenderer(rate, 0.05, samples, defaults);
    const onsets: number[] = [], levels: number[] = [];
    const output = new Float32Array(128);
    // Over a minute of audio, without a single UI/settings/position message.
    for (let frame = 0; frame < rate * 65; frame += output.length) {
      engine.render(output, frame / rate);
      output.forEach((sample, index) => { if (sample) { onsets.push((frame + index) / rate); levels.push(sample); } });
    }
    assert.equal(onsets.length, 390);
    onsets.forEach((time, index) => assert.ok(Math.abs(time - (0.05 + index / 6)) <= 0.51 / rate));
    assert.deepEqual(levels.slice(0, 7), [0.75, 0.25, 0.25, 0.5, 0.25, 0.25, 0.75]);
    assert.equal(engine.snapshot().length, 64, 'bounded visual history while hidden');
    assert.ok(engine.snapshot().at(-1)!.index > 100, 'returning UI reads current beat identity');
  });
}

test('tempo/subdivision changes wait for a beat boundary; meter changes start a new bar', () => {
  const rate = 48000;
  const engine = new MetronomeRenderer(rate, 0, samples, defaults);
  engine.render(new Float32Array(rate * 0.2), 0);
  engine.settings = { ...defaults, tempo: 60, beats: 3, subdivision: 2 };
  engine.render(new Float32Array(rate * 1.4), 0.2);
  assert.deepEqual(engine.snapshot().map(pulse => [Number(pulse.time.toFixed(6)), pulse.beat, pulse.part]),
    [[0, 0, 0], [0.166667, 0, 1], [0.333333, 0, 2], [0.5, 0, 0], [1, 0, 1], [1.5, 1, 0]]);
  assert.equal(engine.snapshot()[3]!.duration, 1);
  assert.deepEqual(engine.snapshot().map(p => p.barEdge),
    ['first', undefined, undefined, 'first', undefined, undefined]);
});

test('overlapping click tails are mixed and free pulse has no accents', () => {
  const bank = { accent: new Float32Array(60).fill(0.75), beat: new Float32Array(60).fill(0.5), part: new Float32Array(60).fill(0.25) };
  const engine = new MetronomeRenderer(1000, 0, { ...samples, click: bank }, { ...defaults, tempo: 240, beats: 0, subdivision: 7 });
  const output = new Float32Array(100);
  engine.render(output, 0);
  assert.equal(output[0], 0.5);
  assert.equal(output[40], 0.75);
  assert.ok(engine.snapshot().every(pulse => !pulse.accented && !pulse.barEdge));
});

test('only full beats mark the bar, even with the first click unaccented', () => {
  for (const beats of [2, 3, 4, 5, 6, 7]) {
    const rate = 48000;
    const engine = new MetronomeRenderer(rate, 0, samples, {
      ...defaults, beats, beatAccents: [false, true],
    });
    engine.render(new Float32Array(rate * beats / 2 + 1), 0);
    const marks = engine.snapshot().filter(p => p.barEdge);
    assert.deepEqual(marks.map(p => [p.barEdge, p.beat, p.part, p.index]),
      [['first', 0, 0, 0], ['last', beats - 1, 0, beats - 1], ['first', 0, 0, beats]]);
    assert.equal(marks[0]?.accented, false);
    assert.ok(engine.snapshot().some(p => p.beat === 1 && p.accented));
  }
});

test('a brief render gap plays one late pulse and keeps subsequent subdivisions on the original grid', () => {
  const rate = 48000;
  for (const late of [64, 128]) {
    const engine = new MetronomeRenderer(rate, 0, samples, { ...defaults, tempo: 240 });
    engine.render(new Float32Array(4000 - (128 - late)), 0);
    const output = new Float32Array(4001);
    engine.render(output, (4000 + late) / rate);
    assert.equal(output[0], 0.25);
    assert.equal(output[4000 - late], 0.25);
    assert.equal(output.filter(Boolean).length, 2);
  }
});

for (const rate of [44100, 48000]) {
  // The first click plays at 0 and the next is due one sixth of a second later.
  const due = rate / 6, limit = LATE_CLICK_LIMIT * rate;
  const started = () => {
    const engine = new MetronomeRenderer(rate, 0, samples, defaults);
    engine.render(new Float32Array(due - 128), 0);
    return engine;
  };

  test(`a click just inside the 20 ms limit plays late and later clicks stay on time at ${rate} Hz`, () => {
    for (const late of [129, limit - 1]) {
      const output = new Float32Array(due * 2);
      started().render(output, (due + late) / rate);
      const onsets = [...output].flatMap((sample, index) => sample ? [index] : []);
      assert.deepEqual(onsets, [0, due - late, 2 * due - late], 'one late click, then the original grid');
    }
  });

  test(`a click just past the 20 ms limit still interrupts playback at ${rate} Hz`, () => {
    const output = new Float32Array(128), engine = started();
    assert.throws(() => engine.render(output, (due + limit + 1) / rate), /timeline was interrupted/);
    assert.ok(output.every(sample => sample === 0));
  });

  test(`skips never bunch or replay clicks at 240 BPM in sevens at ${rate} Hz`, () => {
    const block = 128, interval = 60 / 240 / 7, settings = { ...defaults, tempo: 240, beats: 4, subdivision: 7 };
    let rode = 0, stopped = 0;
    // Skip 1-30 blocks (up to 87 ms) at every block across three subdivisions.
    for (let skip = 1; skip <= 30; skip++) for (let at = 8; at < 8 + Math.ceil(3 * interval * rate / block); at++) {
      const engine = new MetronomeRenderer(rate, 0, samples, settings), onsets: number[] = [];
      let interrupted = false;
      for (let index = 0; index < 160 && !interrupted; index++) {
        const frame = (index < at ? index : index + skip) * block, output = new Float32Array(block);
        try { engine.render(output, frame / rate); }
        catch { interrupted = true; }
        output.forEach((sample, offset) => { if (sample) onsets.push((frame + offset) / rate); });
      }
      interrupted ? stopped++ : rode++;
      // Every pulse sounds once, in order: on its time, or late by no more than the limit.
      onsets.forEach((time, pulse) => {
        const late = time - pulse * interval;
        assert.ok(late > -0.51 / rate && late <= LATE_CLICK_LIMIT + 0.51 / rate, `skip ${skip} at ${at}: ${late}`);
      });
      assert.ok(onsets.filter((time, pulse) => time - pulse * interval > 0.51 / rate).length <= 1, 'one skip delays at most one click');
      for (let i = 1; i < onsets.length; i++) assert.ok(onsets[i]! - onsets[i - 1]! >= interval - LATE_CLICK_LIMIT - 1.02 / rate);
    }
    assert.ok(rode > 100 && stopped > 100, 'covers both outcomes');
  });
}

test('an audio-clock jump before the first click starts the beat again instead of stopping', () => {
  const rate = 48000, block = 128;
  // Jumps measured in Chromium with the CPU busy: the second block lands 77-365 ms late.
  for (const jump of [0.077, 0.184, 0.365]) {
    const engine = new MetronomeRenderer(rate, 0.05, samples, defaults);
    engine.render(new Float32Array(block), 0);
    const onsets: number[] = [], levels: number[] = [];
    for (let frame = Math.round(jump * rate); frame < (jump + 1) * rate; frame += block) {
      const output = new Float32Array(block);
      engine.render(output, frame / rate);
      output.forEach((sample, index) => { if (sample) { onsets.push((frame + index) / rate); levels.push(sample); } });
    }
    assert.deepEqual(levels.slice(0, 4), [0.75, 0.25, 0.25, 0.5], 'the bar starts on its first beat');
    onsets.forEach((time, index) => assert.ok(Math.abs(time - (jump + 0.05 + index / 6)) <= 1.01 / rate, 'even from the first click'));
    assert.equal(engine.snapshot()[0]!.index, 0);
  }
});

test('an actual audio-clock discontinuity cannot replay missed clicks in a burst', () => {
  const engine = new MetronomeRenderer(48000, 0, samples, defaults);
  engine.render(new Float32Array(128), 0);
  const output = new Float32Array(128);
  assert.throws(() => engine.render(output, 10), /timeline was interrupted/);
  assert.ok(output.every(sample => sample === 0));
});

test('a late Beep still leaves a gap before the next subdivision', () => {
  const rate = 10000, interval = rate / 28;
  const voice = new Float32Array(900).fill(1), bank = { ...samples, beep: { accent: voice, beat: voice, part: voice } };
  const engine = new MetronomeRenderer(rate, 0, bank, { ...defaults, clickSound: 'beep', clickVolume: 100, tempo: 240, subdivision: 7 });
  engine.render(new Float32Array(300), 0);
  const start = Math.floor(interval + LATE_CLICK_LIMIT * rate), next = Math.round(2 * interval) - start;
  const output = new Float32Array(400);
  engine.render(output, start / rate);
  assert.equal(output[0], 1);
  assert.equal(output[next - 10], 0);
  assert.equal(output[next], 1);
});

test('live volume extends Beep on the next pulse without merging fast subdivisions', () => {
  const rate = 10000;
  const voice = new Float32Array(900).fill(1);
  const bank = { ...samples, beep: { accent: voice, beat: voice, part: voice } };
  const settings = { ...defaults, clickSound: 'beep' as const, beats: 0, subdivision: 1 };
  const engine = new MetronomeRenderer(rate, 0, bank, settings);
  const output = new Float32Array(rate / 2);
  engine.render(output, 0);
  assert.equal(output[300], 0);
  engine.settings = { ...settings, clickVolume: 100 };
  engine.render(output, 0.5);
  assert.equal(output[300], 1);
  assert.equal(output[520], 0);
  engine.settings = { ...settings, clickVolume: 100, tempo: 240, subdivision: 7 };
  engine.render(output, 1);
  for (let i = 1; i < 14; i++) {
    const onset = Math.round(i * rate / 28);
    assert.equal(output[onset - 10], 0);
    assert.equal(output[onset], 1);
  }
});
