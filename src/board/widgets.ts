import { alarm, arm } from './alarm.ts';
import { numberInput, select } from '../shared/ui/components.ts';
import { alarmSounds, elapsed, missedQuietly, nextAlarm, type Of } from './model.ts';
import { actionButton, btn, icon, el, labeled, quick, row, sym, type View } from './ui.ts';

export function timer(t: Of<'timer'>, view: View) {
  const { body, changed, controls, edit, dispose } = view;
  let alert: ReturnType<typeof alarm> | undefined;
  view.onHide = () => {
    alert?.stop();
    if (!t.since) return;
    t.elapsed = t.alarm ? 0 : elapsed(t);
    t.since = 0;
    update(false);
  };
  let fired = false;
  const clock = el('input', 'alarm-clock');
  clock.type = 'time';
  clock.required = true;
  clock.ariaLabel = 'Alarm time';
  clock.value = t.alarm ?? '';
  clock.oninput = () => {
    fired = false;
    if (clock.validity.valid && clock.value) t.alarm = clock.value;
    update();
  };
  let audible = false,
    interval = 0;
  const face = el('button', 'time'),
    note = el('span', 'timer-status');
  note.role = 'status';
  face.type = 'button';
  face.onclick = configure;
  face.dataset.hint = 'Edit duration';
  const start = actionButton('transport', 'Start', () => {
    if (t.alarm && !t.since && !clock.reportValidity()) return;
    fired = false;
    if (t.since) {
      t.elapsed = t.alarm ? 0 : elapsed(t);
      t.since = 0;
    } else {
      if (!t.up && t.elapsed >= t.duration) t.elapsed = 0;
      t.since = Date.now();
      audible = !t.up && t.bell;
      if (audible) arm();
    }
    update();
  });
  const reset = () => {
    t.elapsed = t.since = 0;
    update();
  };
  const presets = row(
    ...[1, 2, 5, 10].map((m) =>
      btn(m + ' min', () => {
        t.duration = m * 60000;
        t.up = false;
        reset();
      }),
    ),
    btn('Custom', configure),
  );
  const resetButton = btn('Reset', reset);
  body.append(presets, clock, face, note, row(start, resetButton));
  const mode = quick(
    'Timer mode',
    select([
      { label: 'Count down', value: 'down' },
      { label: 'Count up', value: 'up' },
      { label: 'Alarm', value: 'alarm' },
    ]),
    'Timer mode · countdown, stopwatch or alarm',
  );
  mode.onchange = () => {
    fired = false;
    t.up = mode.value === 'up';
    if (mode.value === 'alarm') {
      const later = new Date(Date.now() + 5 * 60000);
      clock.value ||= [later.getHours(), later.getMinutes()].map((n) => String(n).padStart(2, '0')).join(':');
      t.alarm = clock.value;
    } else delete t.alarm;
    reset();
    if (t.alarm) clock.focus();
  };
  const sound = quick(
    'Alarm sound',
    select(['Silent', ...alarmSounds].map((value) => ({ value, label: value }))),
    'Alarm sound · select to preview',
  );
  sound.onchange = () => {
    const selected = alarmSounds.find((name) => name === sound.value);
    audible = t.bell = !!selected;
    if (selected) {
      t.sound = selected;
      arm(selected);
    }
    update();
  };
  controls.append(mode, sound);
  function configure() {
    const min = numberInput(0, 1439, Math.floor(t.duration / 60000)),
      sec = numberInput(0, 59, (t.duration / 1000) % 60);
    const d = edit('Set duration', row(labeled('Minutes', min), labeled('Seconds', sec)));
    d.append(
      actionButton('primary', 'Apply', () => {
        const duration = (min.valueAsNumber * 60 + sec.valueAsNumber) * 1000;
        if (!min.reportValidity() || !sec.reportValidity()) return;
        if (!duration) {
          sec.setCustomValidity('Enter at least one second.');
          sec.reportValidity();
          sec.setCustomValidity('');
          return;
        }
        t.duration = duration;
        reset();
        d.close();
      }),
    );
    min.focus();
    min.select();
  }
  let target: Date | undefined;
  let refreshDay = 0;
  function tick() {
    const passed = elapsed(t);
    const remaining = target ? target.getTime() - Date.now() : t.duration - passed;
    const done = t.alarm ? fired : !t.up && remaining <= 0;
    // A finish with sound waits for the teacher to return to this tab.
    if (t.since && !t.up && remaining <= 0 && !(audible && document.hidden)) {
      t.since = 0;
      if (t.alarm) fired = true;
      else t.elapsed = t.duration;
      if (audible) {
        const today = target?.toDateString() === new Date(Date.now()).toDateString();
        const time = target?.toLocaleTimeString([], {
          hour: 'numeric',
          minute: '2-digit',
          ...(today ? {} : { weekday: 'short' }),
        });
        // Long after the time, such as the next morning, show the pop-up without startling anyone.
        const heard = missedQuietly(-remaining) ? undefined : (t.sound ?? 'Chime');
        alert = alarm(heard, time ? 'Alarm · ' + time : 'Time’s up!');
      }
      update();
      return;
    }
    const s = t.up ? Math.floor(passed / 1000) : Math.ceil(Math.max(0, remaining) / 1000);
    const parts =
      s >= 3600 ? [Math.floor(s / 3600), Math.floor(s / 60) % 60, s % 60] : [Math.floor(s / 60), s % 60];
    const value = parts.map((n) => String(n).padStart(2, '0')).join(':');
    if (face.textContent !== value) {
      face.ariaLabel = value + (t.up || t.since ? '' : ' · Edit duration');
      face.textContent = value;
      face.style.setProperty('--digits', String(value.length));
    }
    body.classList.toggle('done', done);
  }
  function update(save = true) {
    clearInterval(interval);
    clearTimeout(refreshDay);
    const now = Date.now();
    target = t.alarm ? nextAlarm(t.alarm, t.since || now) : undefined;
    const alarm = !!t.alarm;
    const done = !alarm && !t.up && t.elapsed >= t.duration;
    if (alarm) start.textContent = t.since ? 'Cancel alarm' : 'Set alarm';
    else start.textContent = t.since ? 'Pause' : done ? 'Restart' : t.elapsed ? 'Resume' : 'Start';
    start.ariaPressed = String(!!t.since);
    const cue = !t.bell
      ? 'Silent'
      : t.since && !audible
        ? 'Silent after restore'
        : (t.sound ?? 'Chime') + ' if on screen';
    if (target) {
      const day = target.toDateString() === new Date(now).toDateString() ? 'Today' : 'Tomorrow';
      // Refresh the day label if the teacher leaves an unset alarm on screen.
      if (!t.since && !fired) {
        const midnight = new Date(now).setHours(24, 0, 0, 0);
        refreshDay = window.setTimeout(() => update(false), Math.min(midnight, target.getTime()) - now + 10);
      }
      const time = target.toLocaleTimeString([], { hour: 'numeric', minute: '2-digit' });
      note.textContent = fired
        ? 'Alarm!'
        : !t.since && !clock.validity.valid
          ? 'Choose a time'
          : (t.since ? 'Alarm at ' + time : day) + ' · ' + cue;
    } else {
      note.textContent = done ? 'Time’s up!' : t.up ? 'Counting up' : t.bell ? cue : '';
    }
    clock.hidden = !alarm || !!t.since;
    face.hidden = !clock.hidden;
    face.disabled = !!t.since || t.up;
    mode.value = alarm ? 'alarm' : t.up ? 'up' : 'down';
    sound.hidden = t.up;
    sound.value = t.bell ? (t.sound ?? 'Chime') : 'Silent';
    resetButton.hidden = alarm;
    presets.hidden = !!t.since || !!t.elapsed || t.up || alarm;
    tick();
    face.ariaLabel = face.textContent + (face.disabled ? '' : ' · Edit duration');
    if (t.since) interval = window.setInterval(tick, 150);
    if (save) changed();
  }
  // Leaving acknowledges a ringing alarm, not a quiet pop-up. One that came due while away appears
  // on return, a frame later so that it lands above the next-class offer and after any full-screen exit.
  const visibility = () => {
    if (document.hidden) alert?.leave();
    else if (t.since) requestAnimationFrame(tick);
  };
  const silence = () => {
    alert?.leave();
    audible = false;
  };
  document.addEventListener('visibilitychange', visibility);
  window.addEventListener('pagehide', silence);
  update(false);
  dispose(() => {
    clearInterval(interval);
    clearTimeout(refreshDay);
    alert?.stop();
    document.removeEventListener('visibilitychange', visibility);
    window.removeEventListener('pagehide', silence);
  });
}

export function announcement(d: Of<'announcement'>, { body, changed, controls, dispose }: View) {
  const text = el('textarea');
  text.ariaLabel = 'Announcement';
  text.placeholder = 'Write a message…';
  text.spellcheck = false;
  text.maxLength = 4000;
  text.value = d.text;
  body.append(text);
  function fit() {
    text.style.textAlign = d.align;
    text.style.fontWeight = d.bold ? '900' : '600';
    text.style.fontStyle = d.italic ? 'italic' : 'normal';
    if (!body.clientWidth) return;
    const height = body.clientHeight - parseFloat(getComputedStyle(body).paddingBottom);
    text.style.height = height + 'px';
    let lo = 16,
      hi = Math.min(360, height, body.clientWidth / 3);
    while (hi - lo > 1 && !d.size) {
      const mid = Math.floor((lo + hi) / 2);
      text.style.fontSize = mid + 'px';
      if (text.scrollHeight > height || text.scrollWidth > text.clientWidth) hi = mid;
      else lo = mid;
    }
    // Honor a teacher's explicit short lines when a small reduction avoids
    // an isolated final word or page number.
    if (!d.size && d.text.includes('\n')) {
      const lines = d.text.split('\n').length;
      text.style.height = '1px';
      // Textareas reserve a small descent below the final line.
      let left = Math.max(16, Math.ceil(lo * 0.8)),
        right = lo;
      while (left <= right) {
        const size = Math.floor((left + right) / 2);
        text.style.fontSize = size + 'px';
        if (text.scrollHeight <= Math.ceil((lines + 0.2) * size * 1.12)) {
          lo = size;
          left = size + 1;
        } else right = size - 1;
      }
    }
    text.style.fontSize = (d.size || lo) + 'px';
    text.style.height = '1px';
    text.style.height = Math.min(height, text.scrollHeight + 1) + 'px';
  }
  text.oninput = () => {
    d.text = text.value;
    fit();
    changed();
  };
  const observer = new ResizeObserver(fit);
  observer.observe(body);
  dispose(() => observer.disconnect());
  void document.fonts.ready.then(fit);
  const bold = sym('Bold', 'bold', () => {
    d.bold = !d.bold;
    update();
  });
  const italic = sym('Italic', 'italic', () => {
    d.italic = !d.italic;
    update();
  });
  const align = sym('Alignment', d.align, () => {
    d.align = nextAlignment();
    update();
  });
  function nextAlignment() {
    return d.align === 'left' ? 'center' : d.align === 'center' ? 'right' : 'left';
  }
  const size = quick(
    'Text size',
    select(
      [0, 24, 40, 64, 96].map((value) => ({ label: value ? String(value) : 'Auto', value })),
      (v) => {
        d.size = Number(v);
        update();
      },
    ),
    'Text size · Auto fits the panel',
  );
  size.value = String(d.size);
  function update(save = true) {
    bold.ariaPressed = String(d.bold);
    italic.ariaPressed = String(d.italic);
    align.ariaLabel = 'Align ' + nextAlignment();
    align.replaceChildren(icon(d.align));
    fit();
    if (save) changed();
  }
  controls.append(bold, italic, align, size);
  update(false);
}
