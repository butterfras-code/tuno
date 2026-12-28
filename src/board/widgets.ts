import { alarm, arm } from './alarm.ts';
import { faces } from './faces.ts';
import { community } from '../shared/brand/names.ts';
import { getBuddy } from '../shared/theme/buddy.ts';
import { timeDigits } from './digits.ts';
import { select } from '../shared/ui/components.ts';
import { alarmSounds, elapsed, missedQuietly, nextAlarm, type Of } from './model.ts';
import { actionButton, btn, icon, el, quick, row, sym, type View } from './ui.ts';

export function timer(t: Of<'timer'>, view: View) {
  const { body, changed, controls, dispose } = view;
  let alert: ReturnType<typeof alarm> | undefined;
  view.onHide = () => {
    alert?.stop();
    if (!t.since) return;
    t.elapsed = t.alarm ? 0 : elapsed(t);
    t.since = 0;
    update(false);
  };
  let fired = !!t.alarm && !!t.missedAt;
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
  // Saved and restored countdowns that ended before the board opened are old news.
  const opened = Date.now();
  const digits = timeDigits(change, () => start.focus());
  const face = digits.node,
    note = el('span', 'timer-status');
  note.role = 'status';
  // Paused partway, a change moves the time left and Reset still returns to the full time set.
  let full: number | undefined;
  // Stepped or typed down to 00:00. The last usable time stays saved until there is a new one.
  let empty = false;
  function change(seconds: number) {
    const left = seconds * 1000;
    if (!left) empty = t.elapsed < t.duration;
    else {
      empty = false;
      if (!t.elapsed) t.duration = left;
      else {
        full ??= t.duration;
        // More than the full time needs a longer duration. One spent millisecond keeps it paused.
        t.duration = left < full ? full : left;
        t.elapsed = left < full ? full - left : 1;
      }
    }
    update();
  }
  // Extra time is for this run only.
  function restore() {
    t.duration = full ?? t.duration;
    full = undefined;
    empty = false;
  }
  const start = actionButton('transport', 'Start', () => {
    digits.commit();
    if (empty) return;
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
    restore();
    t.elapsed = t.since = 0;
    update();
  };
  const presets = row(
    ...[1, 2, 5, 10].map((m) =>
      btn(m + ' min', () => {
        full = undefined;
        t.duration = m * 60000;
        reset();
      }),
    ),
  );
  presets.classList.add('presets');
  const resetButton = btn('Reset', reset);
  resetButton.classList.add('reset');
  const actions = row(start, resetButton);
  actions.classList.add('timer-actions');
  body.append(presets, clock, face, note, actions);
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
  // The buddy who brings the news when time is up.
  const friend = () => (community ? 'Uno' : (t.buddy ?? getBuddy()));
  faces(view, 'timer', friend, (id) => {
    if (id !== 'off') t.buddy = id;
    changed();
  });
  let target: Date | undefined;
  let refreshDay = 0;
  function missed(due: number) {
    const end = new Date(due);
    const date = end.toLocaleDateString([], { weekday: 'short', month: 'short', day: 'numeric' });
    const time = end.toLocaleTimeString([], { hour: 'numeric', minute: '2-digit' });
    const stamp = end.toDateString() === new Date(Date.now()).toDateString() ? time + ' · ' + date : date + ' · ' + time;
    return alarm({
      message: (t.alarm ? 'Alarm' : 'Time’s up!') + ' · ' + stamp,
      buddy: friend(),
      due,
      acknowledge() {
        delete t.missedAt;
        changed();
      },
    });
  }
  function tick() {
    const now = Date.now();
    const passed = elapsed(t, now);
    const remaining = target ? target.getTime() - now : t.duration - passed;
    const done = t.alarm ? fired : !t.up && remaining <= 0;
    // Every finish waits for the teacher to return to this tab.
    if (t.since && !t.up && remaining <= 0 && !document.hidden) {
      t.since = 0;
      if (t.alarm) fired = true;
      else {
        restore();
        t.elapsed = t.duration;
      }
      const due = now + remaining;
      if (due > opened && audible && missedQuietly(-remaining)) {
        t.missedAt = due;
        alert = missed(due);
      } else if (due > opened) {
        const today = target?.toDateString() === new Date(now).toDateString();
        const time = target?.toLocaleTimeString([], {
          hour: 'numeric',
          minute: '2-digit',
          ...(today ? {} : { weekday: 'short' }),
        });
        alert = alarm({
          message: time ? 'Alarm · ' + time : 'Time’s up!',
          buddy: friend(),
          sound: audible ? (t.sound ?? 'Chime') : undefined,
        });
      }
      update();
      return;
    }
    digits.show(empty ? 0 : t.up ? Math.floor(passed / 1000) : Math.ceil(Math.max(0, remaining) / 1000));
    body.classList.toggle('done', done);
  }
  function update(save = true) {
    clearInterval(interval);
    clearTimeout(refreshDay);
    const now = Date.now();
    target = t.alarm ? nextAlarm(t.alarm, t.since || now) : undefined;
    const alarm = !!t.alarm;
    const countdown = !alarm && !t.up;
    const done = countdown && t.elapsed >= t.duration;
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
      note.textContent = done ? 'Time’s up!' : empty ? 'Set a time' : t.up ? 'Counting up' : t.bell ? cue : '';
    }
    clock.hidden = !alarm || !!t.since;
    face.hidden = !clock.hidden;
    body.classList.toggle('countdown', countdown);
    digits.lock(!countdown || !!t.since);
    start.disabled = empty;
    mode.value = alarm ? 'alarm' : t.up ? 'up' : 'down';
    sound.hidden = t.up;
    sound.value = t.bell ? (t.sound ?? 'Chime') : 'Silent';
    resetButton.hidden = alarm;
    // In a countdown the presets keep their place, so that Start and the digits never move.
    presets.hidden = !countdown;
    presets.classList.toggle('away', !!t.since || !!t.elapsed);
    tick();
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
  if (t.missedAt) alert = missed(t.missedAt);
  dispose(() => {
    clearInterval(interval);
    clearTimeout(refreshDay);
    digits.dispose();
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
    // Whole pixels only: with a fractional limit the midpoint rounds back to `lo` and the search never ends.
    let lo = 16,
      hi = Math.floor(Math.min(360, height, body.clientWidth / 3));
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
