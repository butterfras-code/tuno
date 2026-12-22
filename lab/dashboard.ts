import { formatPanel } from './format-panel.ts';
import { join } from './join.ts';
import { calibration } from './calibration.ts';
import { groups, preset, sections, sizes, speeds, styles, sum, validate, type Config } from './config.ts';
import { Simulation } from './engine.ts';
import { results } from './metrics.ts';
import { arrange, el, paint } from './view.ts';

import { experiments, runReport } from './reports.ts';
import { tasks } from './switching.ts';
el('formats').onclick = () => {
  pause();
  formatPanel(sim.config, following ? undefined : sim.seats.indexOf(selected), () => {
    reset(sim.config);
    el('run').click();
  });
};
el('join').onclick = () => {
  pause();
  join(sim.config, following ? undefined : sim.seats.indexOf(selected));
};
el('calibrate').onclick = () => {
  pause();
  calibration(download);
  dialog('personal').showModal();
};
el('experiments').onclick = () => {
  pause();
  experiments(sim.config);
  dialog('study').showModal();
};
let sim: Simulation,
  selected: Simulation['active'],
  following = true;
let playing = false,
  target = 0,
  last = 0;
const dialog = (id: string) => el(id) as HTMLDialogElement;
const select = (id: string) => el(id) as HTMLSelectElement;
function draw() {
  if (sim.end) playing = false;
  if (following) selected = sim.end === 'natural' ? sim.byName.get(sim.r.remaining[0]!)! : sim.active;
  el('run').textContent = playing ? 'Ⅱ Pause' : sim.now ? '▶ Resume' : '▶ Start';
  for (const id of ['run', 'event', 'turn', 'finish']) (el(id) as HTMLButtonElement).disabled = !!sim.end;
  paint(sim, selected, following);
}
function layout() {
  arrange(sim, (s) => {
    selected = s;
    following = false;
    document.querySelector('article')!.scrollTop = 0;
    draw();
  });
  draw();
}
function reset(c: Config) {
  sim = new Simulation(c);
  playing = false;
  following = true;
  target = 0;
  layout();
}
function pause() {
  playing = false;
  draw();
}
function frame(t: number) {
  if (playing && t - last >= 50) {
    target += (t - last) * Number(select('speed').value);
    last = t;
    sim.advance(target);
    draw();
  }
  requestAnimationFrame(frame);
}
el('run').onclick = () => {
  playing = !playing;
  last = performance.now();
  draw();
};
el('follow').onclick = () => {
  following = !following;
  draw();
};
el('restart').onclick = () => reset(sim.config);
el('new').onclick = () => reset({ ...sim.config, seed: crypto.getRandomValues(new Uint32Array(1))[0]! });
for (const id of ['turn', 'event', 'finish'])
  el(id).onclick = () => {
    playing = false;
    if (id === 'turn') sim.turn();
    else if (id === 'event') sim.step();
    else sim.advance();
    target = sim.now;
    draw();
  };
el('review').onclick = () => {
  pause();
  runReport(sim);
  dialog('details').showModal();
};
document
  .querySelectorAll<HTMLButtonElement>('.close')
  .forEach((b) => (b.onclick = () => b.closest('dialog')!.close()));
function download(name: string, value: unknown) {
  const a = document.createElement('a');
  a.download = name + '.json';
  a.href = URL.createObjectURL(new Blob([JSON.stringify(value, null, 2)], { type: 'application/json' }));
  a.click();
  setTimeout(() => URL.revokeObjectURL(a.href), 1000);
}
el('export').onclick = () =>
  download('relay-' + sim.config.seed, { ...results(sim), history: sim.seats.map((s) => s.history) });
const blocks = [
  [
    'Run',
    'Seconds of observation. Trial changes events within the same class. Custom tempo uses the next section.',
    'seed trial horizon speed doghouse beginner',
  ],
  ['Custom tempo', 'Only for Custom speed. Four beats per turn.', 'start rounds increase maximum'],
  [
    'Teacher pause',
    'One Eyes up pause at a handoff. Zero seconds disables it. Playback pause always freezes time.',
    'pauseAfter pauseSeconds',
  ],
  ['Composition', 'Edit seat counts for a custom band of 2–100.', 'counts'],
  [
    'Waiting & patience',
    'Each weight row totals 100. Thresholds in seconds. Novelty is an unverified early boost.',
    'waiting patience thresholds novelty',
  ],
  [
    'Competitive timing',
    'Prepared medians include reaction time in ms. SDs are log scale. Correlation applies within groups. Legacy restores the full Phase 1 behavior.',
    'legacy medians personSD attemptSD correlation',
  ],
  [
    'Switching',
    'Min and max in ms. Scale 0 disables added delay, 1 is standard, 0.5 low, 2 high. Legacy ignores these values.',
    'switchScale switchMin switchMax',
  ],
  ['Fluency', 'Weights total 100. Low and high values are notes per minute.', 'fluency low high'],
  [
    'Musical responses',
    'Only in legacy mode, latency multiplies the continuous interval. Reaction adds seconds. Remaining values are fractions from 0 to 1.',
    'latency reaction accuracy accuracySpread consistency familiarity edge accidental ledger pressure',
  ],
  [
    'Behavior',
    'Means and spread from 0 to 1. Refocus time in seconds. Recovery is reconsidered every 20 seconds.',
    'competitiveness motivation distractibility resilience awareness variation recovery startRecovery continuePractice',
  ],
] as const;
const labels: Record<string, string> = {
  pauseAfter: 'After turn number',
  pauseSeconds: 'Duration (s)',
  horizon: 'Horizon (s)',
  doghouse: 'Allow re-entry',
  beginner: 'Starter notes',
  start: 'Start BPM',
  rounds: 'Rotations per step',
  maximum: 'Max BPM',
  increase: 'BPM increase',
  startRecovery: 'Start recovery chance',
  continuePractice: 'Continue once eligible',
  recovery: 'Refocus (s)',
  variation: 'Trait spread',
  latency: 'Latency factor',
  reaction: 'Reaction (s)',
  pressure: 'Tempo penalty',
};
const presetLabels: Record<number, string> = {
  9: 'Reference',
  15: 'Beginner clarinets',
  24: 'Ensemble',
  35: 'Ensemble',
  50: 'Concert Band',
  64: 'Stress test',
};
select('preset').innerHTML =
  sizes.map((n) => '<option value="' + n + '">' + n + ' · ' + presetLabels[n] + '</option>').join('') +
  '<option value="0">Custom composition</option>';
function fields(c: Config) {
  el('error').textContent = '';
  const n = sum(c.counts);
  select('preset').value =
    sizes.includes(n) && String(c.counts) === String(preset(n).counts) && c.beginner === preset(n).beginner
      ? String(n)
      : '0';
  el('fields').innerHTML = blocks
    .map(
      ([title, hint, keys], i) =>
        '<details ' +
        (!i ? 'open' : '') +
        '><summary>' +
        title +
        '</summary><p>' +
        hint +
        '</p><div class="controls">' +
        keys
          .split(' ')
          .map((k) => {
            const v = c[k as keyof Config];
            const label = labels[k] ?? (k[0]!.toUpperCase() + k.slice(1)).replace(/[A-Z]/g, ' $&').trim();
            if (Array.isArray(v)) {
              const names = k.startsWith('switch')
                ? tasks
                : k === 'counts'
                  ? sections.map((s) => s[0])
                  : k === 'waiting'
                    ? styles
                    : k === 'patience' || k === 'thresholds'
                      ? ['Impatient', 'Typical', 'Invested']
                      : groups;
              return (
                '<b>' +
                label +
                '</b><div class="inputs">' +
                v
                  .map(
                    (x, j) =>
                      '<label>' +
                      names[j] +
                      '<input type="number" step="any" name="' +
                      k +
                      '" value="' +
                      x +
                      '"></label>',
                  )
                  .join('') +
                '</div>'
              );
            }
            return (
              '<label>' +
              label +
              (k === 'speed'
                ? '<select name="speed">' +
                  speeds
                    .map((x) => '<option ' + (x === v ? 'selected' : '') + '>' + x + '</option>')
                    .join('') +
                  '</select>'
                : '<input name="' +
                  k +
                  '" ' +
                  (typeof v === 'boolean'
                    ? 'type="checkbox" ' + (v ? 'checked' : '')
                    : 'type="number" step="any" value="' + v + '"') +
                  '>') +
              '</label>'
            );
          })
          .join('') +
        '</div></details>',
    )
    .join('');
}
const form = document.querySelector('form')!;
function read() {
  const c = preset();
  for (const key of Object.keys(c) as (keyof Config)[]) {
    if (key === 'version') continue;
    const inputs = Array.from(form.querySelectorAll<HTMLInputElement>('[name="' + key + '"]'));
    const v = c[key],
      first = inputs[0]!;
    Object.assign(c, {
      [key]: Array.isArray(v)
        ? inputs.map((x) => x.valueAsNumber)
        : typeof v === 'boolean'
          ? first.checked
          : typeof v === 'string'
            ? first.value
            : first.valueAsNumber,
    });
  }
  return validate(c);
}
function attempt(fn: () => void) {
  try {
    fn();
  } catch (e) {
    el('error').textContent = String(e);
    el('error').scrollIntoView();
  }
}
el('settings').onclick = () => {
  pause();
  fields(sim.config);
  dialog('drawer').showModal();
  form.scrollTop = 0;
};
el('preset').onchange = () => {
  const n = Number(select('preset').value);
  if (n)
    attempt(() => {
      const { counts, beginner } = preset(n);
      fields({ ...read(), counts, beginner });
    });
  else form.querySelectorAll('details')[3]!.open = true;
};
form.oninput = (e) => {
  if (['counts', 'beginner'].includes((e.target as HTMLInputElement).name)) select('preset').value = '0';
};
form.onsubmit = (e) => {
  e.preventDefault();
  attempt(() => {
    reset(read());
    dialog('drawer').close();
  });
};
el('save').onclick = () => attempt(() => download('classroom', read()));
const file = document.querySelector<HTMLInputElement>('input[type=file]')!;
el('load').onclick = () => file.click();
file.onchange = async () => {
  if (file.files?.length) {
    const raw = await file.files[0]!.text();
    file.value = '';
    attempt(() => fields(validate(JSON.parse(raw))));
  }
};
window.addEventListener('resize', layout);
reset(preset());
requestAnimationFrame(frame);
