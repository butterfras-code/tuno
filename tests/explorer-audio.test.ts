import assert from 'node:assert/strict';
import test from 'node:test';
import { parsePitch } from '../src/apps/tunotes/domain/notation.ts';
import { explorerAudio } from '../src/apps/tunotes/ui/explorer-audio.ts';

test('Explorer unlocks silently, reattacks one string and keeps the other sounding at concert pitch', t => {
  const original = Object.getOwnPropertyDescriptor(globalThis, 'AudioContext');
  t.after(() => {
    if (original) Object.defineProperty(globalThis, 'AudioContext', original);
    else Reflect.deleteProperty(globalThis, 'AudioContext');
  });
  const param = () => ({ value: 0, setValueAtTime() {}, cancelScheduledValues() {},
    exponentialRampToValueAtTime() {}, setTargetAtTime() {} });
  const node = () => ({ connect() {}, disconnect() {} });
  const notes: { frequency: { value: number }; end: number; onended?: () => void }[] = [];
  let resumes = 0, closes = 0;
  class Context {
    state = 'suspended';
    currentTime = 0;
    sampleRate = 48000;
    destination = {};
    async resume() { this.state = 'running'; resumes++; }
    async close() { closes++; }
    createGain() { return { ...node(), gain: param() }; }
    createWaveShaper() { return node(); }
    createBiquadFilter() { return { ...node(), frequency: param(), Q: param(), gain: param() }; }
    createPeriodicWave() { return {}; }
    createOscillator() {
      const osc = { ...node(), frequency: param(), end: 0, start() {}, setPeriodicWave() {},
        stop(at: number) { this.end = at; } };
      notes.push(osc);
      return osc;
    }
  }
  Object.defineProperty(globalThis, 'AudioContext', { configurable: true, value: Context });
  const player = explorerAudio();
  player.enable();
  assert.equal(resumes, 1);
  assert.equal(notes.length, 0);
  player.play(parsePitch('A4'), 0, 'A');
  player.play(parsePitch('A4'), 0, 'D');
  player.play(parsePitch('A4'), 0, 'A');
  assert.deepEqual(notes.map(n => n.frequency.value), [440, 440, 440]);
  assert.ok(notes[0]!.end < .05 && notes[1]!.end > 1 && notes[2]!.end > 1);
  notes[0]!.onended!();
  player.stop();
  assert.ok(notes.every(note => note.end < .05));
  player.play(parsePitch('E2'), 12, 'E');
  assert.ok(Math.abs(notes[3]!.frequency.value - 41.20344) < .0001);
  // Wind: one steady voice, slurred to each new pitch until the air stops.
  player.hold(parsePitch('Bb3'), 0);
  player.hold(parsePitch('F4'), 0);
  assert.equal(notes.length, 5);
  assert.equal(notes[4]!.end, 0, 'no end while the air is on');
  player.release();
  assert.ok(notes[4]!.end > 0 && notes[4]!.end < .2);
  player.hold(parsePitch('Bb3'), 0);
  assert.equal(notes.length, 6);
  player.dispose();
  player.play(parsePitch('A4'), 0, 'A');
  assert.equal(notes.length, 6);
  assert.equal(closes, 1);
});
