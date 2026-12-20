import { Projector } from './pulse.ts';
import { renderStaff } from '../src/apps/tunotes/ui/staff.ts';
import {
  instrumentPresets,
  instrumentRangePresets,
  type Preset,
} from '../src/apps/tunotes/domain/presets.ts';
import {
  keyAccidental,
  spelling,
  pitchLabel,
  type Clef,
  type WrittenPitch,
} from '../src/apps/tunotes/domain/notation.ts';
import { sections } from './config.ts';
import { el, percent } from './view.ts';
import { table } from './reports.ts';
import { measure, schedule, interruption, trialSummary, type Trial, type TrialResult } from './trials.ts';

type Download = (name: string, value: unknown) => void;
const input = (id: string) => el(id) as HTMLInputElement;
const number = (id: string) => Number(input(id).value);
const options = (names: string[]) =>
  names.map((n, i) => '<option value="' + i + '">' + n + '</option>').join('');
const ms = (v: number | null) => (v === null ? '—' : Math.round(v) + ' ms');
function summary(rows: TrialResult[]) {
  const stats = trialSummary(rows);
  const cells = (s: (typeof stats.byTempo)[number] | (typeof stats.byCondition)[number]) => [
    s.valid,
    s.submitted,
    s.timeout,
    ms(s.times.median),
    ms(s.times.p90),
    percent(s.submitted ? s.correct / s.submitted : null),
    percent(s.valid ? s.correct / s.valid : null),
  ];
  const columns = '|Valid|Sent|Expired|Median|p90|Right / sent|Right / valid';
  return (
    '<h3>Local results · ' +
    rows.length +
    ' trials · ' +
    stats.invalid +
    ' invalid</h3>' +
    '<p>Times use valid submissions. Timeouts stay in right / valid. Differences are descriptive, especially with small samples or unequal timeouts.</p>' +
    table(
      'Condition' + columns + '|vs prepared',
      stats.byCondition.map((s, i) => [s.condition, ...cells(s), ms(stats.versusPrepared[i]!)]),
    ) +
    '<div class="note">Private median minus advance ' +
    ms(stats.advanceSaving) +
    ' · minus minimal notice ' +
    ms(stats.minimalSaving) +
    '. Positive values mean faster responses with notice.</div>' +
    table(
      'Tempo' + columns,
      stats.byTempo.map((s) => [s.bpm, ...cells(s)]),
    )
  );
}
export function calibration(download: Download) {
  const host = el('exercise'),
    dialog = el('personal') as HTMLDialogElement;
  host.innerHTML = `<p>Optional adult exercise · local memory only. These trials never change the student model. Closing clears the session. Save a copy first if needed.</p>
 <form id="session">
 <div class="inputs">
 <label>Instrument<select id="instrument">${options(sections.map((s) => s[0]))}</select></label>
 <label>Clef<select id="clef"><option>treble</option><option>bass</option><option>alto</option><option>tenor</option></select></label>
 <label>Written range<select id="range"></select></label>
 <label>Input<select id="method"><option>Buttons</option><option>Keyboard</option></select></label>
 <label>Start BPM<input id="bpm" required type="number" min="30" max="240" value="60"></label>
 <label>+ BPM per five<input id="step" required type="number" min="0" max="30" value="5"></label>
 <label>Trials<input id="count" required type="number" min="5" max="100" value="35"></label>
 <label>Wait (seconds)<input id="wait" required type="number" min=".5" max="30" step=".1" value="2"></label>
 <label>Advance (seconds)<input id="lead" required type="number" min=".2" max="10" step=".1" value="1"></label>
 <label>Audible beats<input type="checkbox" id="audible"></label></div><p>Each block shuffles five conditions. Wait ready, follow simulated turns, or read private notes until the relay starts. Private trials have no warning, your selected warning or just 100 ms. The yellow relay prompt lasts four beats. Use the displayed letter keys or buttons. Accidentals follow the selected scale.</p>
 <button class="primary">Begin trials</button><p id="warning" role="alert"></p></form>`;
  let ranges: Preset[] = [];
  function update() {
    const id = sections[number('instrument')]![2];
    ranges = [...instrumentPresets, ...instrumentRangePresets].filter((p) => p.instrument === id);
    input('range').innerHTML = options(ranges.map((p) => p.range.join(' – ')));
    input('range').value = String(ranges.findIndex((p) => p.id.endsWith('one-and-half-octaves')));
    input('clef').value = ranges[0]!.clef;
  }
  update();
  input('instrument').onchange = update;
  el('session').onsubmit = (e) => {
    e.preventDefault();
    if (number('lead') > number('wait')) {
      el('warning').textContent = 'Advance time cannot exceed waiting time.';
      return;
    }
    const range = ranges[number('range')]!,
      clef = input('clef').value as Clef;
    const method = input('method').value,
      wait = number('wait') * 1000,
      lead = number('lead') * 1000;
    const plan = schedule(number('count'), number('bpm'), number('step'), Math.random);
    const audible = input('audible').checked;
    const click = new Projector({ accent: true, clickSound: 'wood', clickVolume: 48 });
    if (audible)
      click.enable((state) => {
        if (state !== 'running') pause('Audio ' + state);
      });
    const config = {
      audible,
      instrument: sections[number('instrument')]![0],
      clef,
      range: range.id,
      method,
      wait,
      lead,
      plan,
    };
    const records: TrialResult[] = [];
    const choose = () => range.pool[Math.floor(Math.random() * range.pool.length)]!;
    const letters = Array.from('CDEFGAB').map((letter) =>
      spelling({
        letter: letter as WrittenPitch['letter'],
        accidental: keyAccidental(letter as WrittenPitch['letter'], range.key),
      }),
    );
    host.innerHTML = `<small id="progress"></small><div id="prompt"><h2 id="instruction"></h2><div id="notation"></div><div id="feedback"></div></div>
 <div id="keys">${letters.map((l) => '<button>' + l + '</button>').join('')}</div>
 <div class="toolbar"><button id="hold">Pause</button><button id="endSession">End session</button><button id="saveTrials">Save JSON</button></div><div id="scores"></div>`;
    let current: Trial | undefined, privatePitch: WrittenPitch | undefined, competitive: WrittenPitch;
    let raf = 0,
      last = performance.now(),
      held = false,
      done = false,
      index = 0,
      next = last + 450,
      watch = -1;
    const prompt = el('prompt'),
      notation = el('notation'),
      label = el('instruction'),
      feedback = el('feedback');
    const buttons = Array.from(el('keys').querySelectorAll('button'));
    const showPitch = (p: WrittenPitch) =>
      notation.replaceChildren(renderStaff(p, clef, range.key, false, false, undefined, undefined, 'turn'));
    const message = (text: string) => {
      label.textContent = text;
      notation.replaceChildren();
      prompt.className = '';
      privatePitch = undefined;
    };
    function save() {
      download('personal-calibration', { config, records, summary: trialSummary(records) });
    }
    function end() {
      click.close(performance.now());
      done = true;
      cancelAnimationFrame(raf);
      message('Session complete');
      el('keys').hidden = true;
      el('hold').hidden = el('endSession').hidden = true;
      el('scores').innerHTML = summary(records);
    }
    function record(now: number, answer: string | null, invalid: string | null = null) {
      if (!current) return;
      click.cancel(now);
      const row = measure(current, now, answer, invalid);
      records.push(row);
      current = undefined;
      message(
        invalid
          ? 'Trial excluded'
          : row.timeout
            ? 'Time expired'
            : row.correct
              ? 'Correct'
              : 'Try again next turn',
      );
      feedback.textContent = invalid ?? 'Expected ' + row.pitch;
      if (!invalid) index++;
      next = now + 550;
      if (index === plan.length) end();
    }
    function pause(why: string) {
      if (done || held) return;
      held = true;
      cancelAnimationFrame(raf);
      record(performance.now(), null, why);
      message('Paused · resume to repeat the interrupted trial');
      el('hold').textContent = 'Resume';
      el('scores').innerHTML = summary(records);
    }
    function begin() {
      const entry = plan[index]!;
      const practice = ['Private', 'Advance', 'Minimal'].includes(entry.condition);
      competitive = choose();
      watch = -1;
      feedback.textContent = '';
      el('progress').textContent =
        'TRIAL ' + (index + 1) + ' / ' + plan.length + ' · ' + entry.bpm + ' BPM · ' + method;
      message(
        practice
          ? 'Private practice'
          : entry.condition === 'Prepared'
            ? 'Ready · wait for your note'
            : 'Watch the relay',
      );
      if (practice) {
        privatePitch = choose();
        showPitch(privatePitch);
      }
      current = {
        ...entry,
        trial: index + 1,
        written: pitchLabel(competitive),
        method,
        previous: practice ? 'practice' : entry.condition === 'Prepared' ? 'prepared' : 'watch',
        interrupted: false,
        started: performance.now(),
        notice: null,
        opened: null,
        pitch: spelling(competitive),
        privateAttempts: 0,
        privateCorrect: 0,
      };
    }
    function frame() {
      if (held || done) return;
      const now = performance.now(),
        fault = interruption(document.hidden, now - last);
      last = now;
      if (fault && current) {
        pause(fault);
        return;
      }
      if (!current && now >= next) begin();
      const t = current;
      if (t) {
        const leadMs = t.condition === 'Advance' ? lead : t.condition === 'Minimal' ? 100 : 0;
        const elapsed = now - t.started;
        if (t.opened !== null) {
          click.tick(now, { opens: t.opened, bpm: t.bpm, turn: records.length });
          if (now - t.opened >= 240000 / t.bpm) record(now, null);
          else
            feedback.textContent = 'Beat ' + (1 + Math.floor(((now - t.opened) * t.bpm) / 60000)) + ' of 4';
        } else if (leadMs && t.notice === null && elapsed >= wait - leadMs) {
          t.interrupted = !!privatePitch;
          message('You’re next');
          feedback.textContent = 'Get ready';
          t.notice = performance.now();
        } else if (elapsed >= wait) {
          if (privatePitch) t.interrupted = true;
          message('Your turn');
          prompt.className = 'competitive';
          showPitch(competitive);
          feedback.textContent = 'Beat 1 of 4';
          t.opened = performance.now();
          click.tick(t.opened, { opens: t.opened, bpm: t.bpm, turn: records.length });
        } else if (t.condition === 'Watching') {
          const i = Math.floor(Math.max(0, elapsed) / 850);
          if (i !== watch) {
            watch = i;
            label.textContent = ['Alto Pug', 'Jazz Lab', 'Disco Corgi'][i % 3] + ' plays';
            showPitch(choose());
            feedback.textContent = 'Follow along · wait for yellow';
          }
        }
      }
      if (!done && !held) raf = requestAnimationFrame(frame);
    }
    function answer(value: string) {
      const now = performance.now(),
        t = current;
      if (!t || held || done) return;
      const fault = interruption(document.hidden, now - last);
      if (fault) {
        pause(fault);
        return;
      }
      if (t.opened !== null) record(now, value);
      else if (privatePitch) {
        t.privateAttempts++;
        const correct = value === spelling(privatePitch);
        feedback.textContent = correct ? 'Correct' : 'Expected ' + pitchLabel(privatePitch);
        if (correct) {
          t.privateCorrect++;
          privatePitch = choose();
          showPitch(privatePitch);
        }
      }
    }
    buttons.forEach((b, i) => {
      b.disabled = method === 'Keyboard';
      b.onpointerdown = (e) => {
        if (method === 'Buttons' && e.button === 0 && e.isPrimary) answer(letters[i]!);
      };
      b.onclick = (e) => {
        if (e.detail === 0) answer(letters[i]!);
      };
    });
    const events = new AbortController(),
      opts = { signal: events.signal };
    document.addEventListener(
      'keydown',
      (e) => {
        if (method !== 'Keyboard' || e.repeat || e.ctrlKey || e.metaKey || e.altKey) return;
        const key = letters.find((l) => l[0] === e.key.toUpperCase());
        if (key) {
          e.preventDefault();
          answer(key);
        }
      },
      opts,
    );
    document.addEventListener(
      'visibilitychange',
      () => {
        if (document.hidden) pause('Hidden tab');
      },
      opts,
    );
    window.addEventListener('blur', () => pause('Focus lost'), opts);
    dialog.addEventListener(
      'close',
      () => {
        click.close(performance.now());
        done = true;
        cancelAnimationFrame(raf);
        events.abort();
        host.replaceChildren();
      },
      { once: true },
    );
    el('hold').onclick = () => {
      if (!held) return pause('Manual pause');
      held = false;
      el('hold').textContent = 'Pause';
      el('scores').replaceChildren();
      message('Ready');
      last = performance.now();
      next = last + 500;
      raf = requestAnimationFrame(frame);
    };
    el('saveTrials').onclick = () => {
      if (!done) pause('Export during trial');
      save();
    };
    el('endSession').onclick = () => {
      if (current) record(performance.now(), null, 'Session ended');
      end();
    };
    message('Ready');
    raf = requestAnimationFrame(frame);
  };
}
