import './main.css';
import { names } from '../../shared/brand/names.ts';
import { renderRhythmPattern, renderRhythmSymbol } from '../../apps/rhythm-walk/shared/notation.ts';
import { pattern, written } from './analysis.ts';
import { Capture } from '../../shared/audio/attacks/capture.ts';
import type { AudioInfo } from '../../shared/audio/attacks/capture.ts';
import { schedule, listen } from './audio.ts';
import type { Mode, Schedule, Settings } from './audio.ts';
import type { Observed } from '../../shared/audio/attacks/signal.ts';
import { calibrationText, summary, trial } from './report.ts';
import type { Calibration, Trial } from './report.ts';
import { comparison, draw, review } from './review.ts';

const el = (id: string) => document.getElementById(id)!;
const input = (id: string) => el(id) as HTMLInputElement;
const button = (id: string) => el(id) as HTMLButtonElement;
const canvas = document.querySelector('canvas')!;
const form = document.querySelector('form')!;
const history = el('history') as HTMLSelectElement;
const trials: Trial[] = [];
let active: Capture | undefined;
let previous: Mode | undefined;
let current: Mode | undefined;
let calibration: Calibration | null = null;
let signature = '';
let calibratedOutput: number | undefined;
el('brand').textContent = names.tuno + ' / ' + names.rhythm;
form.onsubmit = event => event.preventDefault();

const choice = input('pattern');
const measures = input('measures');
const score = el('score');
if (new URLSearchParams(location.search).get('rhythm') === 'clap') {
  choice.value = 'example';
  input('sound').value = 'Count-in only';
}
let figures: ReturnType<typeof pattern>;
let preview: AudioContext | undefined;
let frame = 0;
let highlighted: HTMLElement | undefined;
function displayScore() {
  if (!measures.validity.valid) return;
  figures = pattern(measures.valueAsNumber, choice.value);
  score.replaceChildren();
  for (let i = 0; i < figures.length; i += 4) {
    const bar = document.createElement('div');
    bar.className = 'bar';
    const number = document.createElement('small');
    number.textContent = String(i / 4 + 1);
    bar.append(number);
    figures.slice(i, i + 4).forEach((figure, beat) => {
      const cell = document.createElement('span');
      const notes = written(figure);
      cell.append(notes.length === 2 ? renderRhythmPattern(notes) : renderRhythmSymbol(notes[0]!),
        figure === 'rest' ? 'Rest' : String(beat + 1) + (figure === 'pair' ? ' &' : ''));
      bar.append(cell);
    });
    score.append(bar);
  }
}
function highlight(beat: number) {
  const next = beat < 0 ? undefined : score.querySelectorAll('span')[beat];
  if (next === highlighted) return;
  highlighted?.classList.remove('on');
  highlighted = next;
  if (!next) return;
  next.classList.add('on');
  const bar = next.parentElement!;
  const top = bar.getBoundingClientRect().top - score.getBoundingClientRect().top;
  if (top < 0 || top + bar.offsetHeight > score.clientHeight) score.scrollTop += top;
}
choice.onchange = displayScore;
measures.oninput = displayScore;
button('generate').onclick = () => { choice.value = 'generated'; displayScore(); };
displayScore();

function settings(): Settings {
  return { figures, bpm: input('bpm').valueAsNumber, measures: input('measures').valueAsNumber,
    sound: input('sound').value, visual: input('visual').checked,
    sensitivity: input('sensitivity').valueAsNumber, intervalMs: input('interval').valueAsNumber,
    output: input('output').value, processing: input('processing').checked,
    manualMs: input('manual').valueAsNumber, windowMs: input('window').valueAsNumber };
}
function fingerprint(a: AudioInfo) {
  return JSON.stringify([a.sampleRate, a.baseLatency, a.track]);
}
function invalidate() {
  if (calibration) el('calibration').textContent = 'Audio configuration changed. Calibrate again.';
  calibration = null;
}
for (const id of ['output', 'processing', 'interval', 'sensitivity']) el(id).oninput = invalidate;
input('sensitivity').addEventListener('input', () => { el('value').textContent = input('sensitivity').value; });
navigator.mediaDevices?.addEventListener('devicechange', () => {
  invalidate();
  if (active) stop('Audio devices changed. Check the route and restart.');
});

function controls(busy: boolean) {
  form.querySelector('fieldset')!.disabled = busy;
  choice.disabled = busy;
  for (const id of ['start', 'calibrate', 'silence', 'listen', 'generate']) button(id).disabled = busy;
  button('repeat').disabled = busy || !previous;
  button('stop').disabled = !busy;
  history.disabled = busy;
}
function stop(message: string) {
  if (current === 'Calibration' && !calibration)
    el('calibration').textContent = 'Calibration incomplete. No offset available.';
  cancelAnimationFrame(frame);
  if (preview) void preview.close();
  preview = undefined;
  highlight(-1);
  current = undefined;
  active?.stop();
  active = undefined;
  controls(false);
  el('permission').textContent = 'Mic off';
  el('phase').textContent = 'Ready';
  el('status').textContent = message;
  for (const b of el('beats').children) b.classList.remove('on');
  (el('meter') as HTMLMeterElement).value = -90;
  el('level').textContent = 'Input —';
}
function show() {
  const t = trials[history.selectedIndex]!;
  el('results').hidden = false;
  review(el('review'), t);
  el('comparison').replaceChildren(comparison(trials));
  input('notes').value = t.notes;
  el('info').textContent = JSON.stringify(t.audio, null, 2);
  el('copied').textContent = '';
}
const db = (value: number) => Math.max(-90, 20 * Math.log10(value));

button('listen').onclick = async () => {
  if (active || preview || !form.reportValidity()) return;
  const s = settings();
  controls(true);
  score.scrollTop = 0;
  el('status').textContent = 'Listen for four clicks, then the drum. Mic stays off.';
  let context: AudioContext;
  try { context = preview = new AudioContext(); }
  catch { return stop('Web Audio unavailable. Try a recent Chromium or Firefox browser.'); }
  try {
    await context.resume();
    if (context !== preview) return;
    const { first, end } = listen(context, s);
    context.onstatechange = () => {
      if (context === preview && context.state !== 'running') stop('Playback interrupted. Choose Listen to retry.');
    };
    const update = () => {
      if (context !== preview) return;
      const now = context.currentTime;
      if (now >= end + .1) return stop('Your turn. Choose Start to clap the same rhythm.');
      const beat = Math.floor((now - first) * s.bpm / 60);
      el('phase').textContent = beat < 4 ? 'Count in' : 'Listen';
      if (s.visual) highlight(beat - 4);
      Array.from(el('beats').children).forEach((b, i) => b.classList.toggle('on', s.visual && i === beat % 4));
      frame = requestAnimationFrame(update);
    };
    update();
  } catch {
    if (context === preview) stop('Playback unavailable. Check browser audio permissions and try again.');
  }
};

async function run(mode: Mode) {
  if (active || preview || !form.reportValidity()) return;
  score.scrollTop = 0;
  const s = settings();
  if (!s.visual && s.sound === 'Off' && mode === 'Performance') {
    el('status').textContent = 'Enable a visual or audible cue for the count-in.';
    return;
  }
  if (mode === 'Calibration') { calibration = null; el('calibration').textContent = 'Calibration pending. Stay silent.'; }
  current = mode;
  const capture = active = new Capture();
  controls(true);
  el('permission').textContent = 'Requesting microphone access…';
  el('status').textContent = mode === 'Performance' ? 'Wait for four count-in beats, then play.' : 'Stay silent throughout this test.';
  el('hits').textContent = '0 attacks';
  el('floor').textContent = 'Noise floor —';
  draw(canvas, []);
  const candidates: Observed[] = [], ambient: number[] = [];
  const trace: Parameters<typeof draw>[1] = [];
  let plan: Schedule | undefined, attack = false, hits = 0;
  const fail = (message: string) => {
    if (active !== capture) return;
    invalidate();
    stop(message);
  };
  try {
    await capture.open(s, {
      fail,
      ready(info, changed) {
        if (changed || signature !== fingerprint(info)) invalidate();
        el('permission').textContent = 'Mic access granted · listening';
        el('info').textContent = JSON.stringify(info, null, 2);
      },
      attack(event) {
        candidates.push(event);
        if (event.suppressed) return;
        attack = true;
        el('hits').textContent = ++hits + ' attacks';
      },
      meter(m, now) {
        if (!plan) {
          plan = schedule(mode, s, now);
          capture.play(plan.clicks);
        }
        if (m.time < plan.first) ambient.push(m.floor);
        trace.push({ ...m, attack });
        attack = false;
        if (trace.length > 120) trace.shift();
        draw(canvas, trace);
        (el('meter') as HTMLMeterElement).value = db(m.peak);
        el('level').textContent = 'Input ' + Math.round(db(m.peak)) + ' dBFS';
        el('floor').textContent = 'Noise floor ' + Math.round(db(m.floor)) + ' dBFS';
        const beat = Math.floor((now - plan.first) / (mode === 'Calibration' ? .8 : 60 / s.bpm));
        if (mode !== 'Calibration' && s.visual) highlight(beat - 4);
        const phase = beat < 0 ? 'Sampling room' : now >= plan.end ? 'Finishing' :
          mode === 'Calibration' ? 'Click ' + (beat + 1) + ' / 8' : beat < 4 ? 'Count in' :
          (mode === 'Silence' ? 'Stay silent' : 'Play') + ' · bar ' + Math.floor(beat / 4) + ' / ' + s.measures;
        if (el('phase').textContent !== phase) el('phase').textContent = phase;
        Array.from(el('beats').children).forEach((b, i) =>
          b.classList.toggle('on', s.visual && beat >= 0 && now < plan!.end && i === beat % 4));
        const tail = mode === 'Calibration' ? 0 : Math.max(0, (calibration?.offsetMs ?? 0) + s.manualMs) / 1000;
        // Finish from the worklet watermark, after pending correlation windows flush.
        if (m.time < plan.end + tail + .04) return;
        const info = capture.info();
        if (mode !== 'Calibration' && fingerprint(info) !== signature) invalidate();
        const result = trial(mode, s, info, plan, candidates, ambient, calibration);
        if (mode === 'Calibration') {
          signature = fingerprint(info);
          calibratedOutput = info.outputLatency;
          calibration = result.calibration;
          el('calibration').textContent = calibrationText(calibration!);
        }
        if (calibration && calibratedOutput !== info.outputLatency) {
          result.latencyWarning = 'Output latency estimate changed. Verify routing and recalibrate if needed.';
        }
        trials.push(result);
        previous = mode;
        history.add(new Option(`#${trials.length} · ${mode} · ${s.sound} · ${s.output}`));
        history.selectedIndex = trials.length - 1;
        stop(mode + ' complete. Review the trial below.');
        show();
      },
    }, '/labs/mic/worklet.js');
  } catch (error) {
    fail(error instanceof Error && error.name === 'NotAllowedError' ? 'Microphone permission denied. Allow access in site settings.' :
      error instanceof Error && error.name === 'Error' ? error.message : 'Cannot open microphone or worklet. Check device availability and permissions.');
  }
}

button('start').onclick = () => void run('Performance');
button('calibrate').onclick = () => void run('Calibration');
button('silence').onclick = () => void run('Silence');
button('repeat').onclick = () => void run(previous!);
button('stop').onclick = () => stop('Run cancelled.');
window.addEventListener('pagehide', () => stop('Run cancelled.'));
document.addEventListener('visibilitychange', () => {
  if (document.hidden && (active || preview)) stop('Run cancelled while hidden.');
});
history.onchange = show;
input('notes').oninput = () => { trials[history.selectedIndex]!.notes = input('notes').value; };
button('reset').onclick = () => {
  trials.length = 0;
  previous = undefined;
  stop('Session cleared.');
  history.replaceChildren();
  el('results').hidden = true;
  el('review').replaceChildren();
  el('comparison').replaceChildren();
  input('notes').value = '';
  el('info').textContent = 'Start a run to inspect audio settings.';
  el('floor').textContent = 'Noise floor —';
  el('hits').textContent = '0 attacks';
  calibration = null;
  el('calibration').textContent = 'No calibration. Use speakers for eight clicks. Stay silent for both tests.';
  draw(canvas, []);
};
button('copy').onclick = async () => {
  try {
    await navigator.clipboard.writeText(summary(trials[history.selectedIndex]!));
    el('copied').textContent = 'Copied';
  } catch { el('copied').textContent = 'Clipboard unavailable. Select the summary above.'; }
};
button('download').onclick = () => {
  const ua = navigator.userAgent;
  const report = { version: 1, browser: ua.match(/(?:Edg|Firefox|Chrome|Version)\/\d+/g)?.at(-1) ?? 'Unknown',
    platform: ua.match(/Android|CrOS|Windows|iPhone|iPad|Macintosh|Linux/)?.[0] ?? 'Unknown',
    detector: { blockMs: 2, sweepMs: 12, envelopeDecay: .92, similarity: 'absolute normalized correlation' },
    units: 'AudioContext seconds, errors and offsets in ms, output performanceTime in ms, ambientRms linear',
    trials };
  const a = document.createElement('a');
  a.href = URL.createObjectURL(new Blob([JSON.stringify(report, null, 2)], { type: 'application/json' }));
  a.download = 'mic-lab.json';
  a.click();
  setTimeout(() => URL.revokeObjectURL(a.href), 1000);
};
