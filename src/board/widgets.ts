import { alarm, arm } from './alarm.ts';
import { faces } from './faces.ts';
import { messageEditor } from './message.ts';
import { BOLD, ITALIC } from './rich-text.ts';
import { community } from '../shared/brand/names.ts';
import { getBuddy } from '../shared/theme/buddy.ts';
import { timeDigits } from './digits.ts';
import { select } from '../shared/ui/components.ts';
import { alarmSounds, elapsed, missedQuietly, nextAlarm, timeOfDay, type Of } from './model.ts';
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
  // The time now, worded the way this device writes it.
  const timeNow = el('div', 'clock-now'),
    hours = el('span'),
    separator = el('span', 'clock-separator'),
    minutesNow = document.createTextNode(''),
    right = el('span'),
    half = el('small'),
    today = el('div', 'clock-day'),
    until = el('span', 'until');
  right.append(minutesNow, half);
  timeNow.append(hours, separator, right);
  // The minutes left change on their own. Only the alarm itself is worth announcing.
  until.ariaLive = 'off';
  const wording = new Intl.DateTimeFormat([], { hour: 'numeric', minute: '2-digit' });
  function showClock(time: number) {
    const parts = wording.formatToParts(time);
    const period = parts.find((part) => part.type === 'dayPeriod')?.value ?? '';
    // Anchor the device's separator even when the hour gains a digit.
    const hour = parts.findIndex((part) => part.type === 'hour');
    const minute = parts.findIndex((part) => part.type === 'minute');
    const between = parts.slice(hour + 1, minute).map((part) => part.value).join('');
    if (hours.textContent !== parts[hour]!.value) hours.textContent = parts[hour]!.value;
    if (separator.textContent !== between) separator.textContent = between;
    if (minutesNow.data !== parts[minute]!.value) minutesNow.data = parts[minute]!.value;
    if (half.textContent !== period) half.textContent = period;
    const day = new Date(time).toLocaleDateString([], { weekday: 'long', month: 'long', day: 'numeric' });
    if (today.textContent !== day) today.textContent = day;
    const minutes = target ? Math.ceil((target.getTime() - time) / 60000) : 0;
    const left =
      t.since && minutes > 0
        ? ' · in ' + (minutes < 60 ? minutes + ' min' : Math.floor(minutes / 60) + ' h ' + (minutes % 60) + ' min')
        : '';
    if (until.textContent !== left) until.textContent = left;
  }
  // The clock and its alarm are one tool. The quick times count from now. A teacher can also name a time.
  let naming = false;
  const quickAlarms = el('div', 'quick-alarms');
  quickAlarms.role = 'group';
  quickAlarms.ariaLabel = 'Set an alarm';
  const bell = el('span', 'quick-label', 'Alarm in');
  bell.prepend(icon('bell'));
  quickAlarms.append(
    bell,
    ...[5, 10, 20].map((minutes) => {
      const chip = btn(minutes + ' min', () => {
        t.alarm = clock.value = timeOfDay(new Date(Date.now() + minutes * 60000));
        begin();
        start.focus({ preventScroll: true });
      });
      chip.ariaLabel = 'Alarm in ' + minutes + ' min';
      return chip;
    }),
  );
  const name = btn('At…', () => {
    naming = true;
    fired = false;
    update(false);
    clock.focus();
  });
  name.ariaLabel = 'Alarm at…';
  quickAlarms.append(name);
  const unname = sym('Back to quick alarms', 'close', () => {
    naming = false;
    fired = false;
    update(false);
    name.focus({ preventScroll: true });
  });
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
    if (t.since) {
      fired = false;
      t.elapsed = t.alarm ? 0 : elapsed(t);
      t.since = 0;
      update();
    } else begin();
  });
  function begin() {
    fired = false;
    if (!t.up && t.elapsed >= t.duration) t.elapsed = 0;
    t.since = Date.now();
    audible = !t.up && t.bell;
    if (audible) arm();
    update();
  }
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
  const actions = row(start, resetButton, unname);
  actions.classList.add('timer-actions');
  body.append(presets, timeNow, today, face, note, quickAlarms, clock, actions);
  const mode = quick(
    'Timer mode',
    select([
      { label: 'Count down', value: 'down' },
      { label: 'Count up', value: 'up' },
      { label: 'Clock & alarm', value: 'alarm' },
    ]),
    'Timer mode · countdown, stopwatch or clock with alarm',
  );
  mode.onchange = () => {
    fired = false;
    t.up = mode.value === 'up';
    if (mode.value === 'alarm') t.alarm = clock.value ||= timeOfDay(new Date(Date.now() + 5 * 60000));
    else delete t.alarm;
    reset();
    view.reshaped?.();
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
    if (t.alarm) showClock(now);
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
    const setting = alarm && naming && !t.since;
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
      // Without an alarm running, the clock turns over with each minute.
      if (!t.since) refreshDay = window.setTimeout(() => update(false), 60000 - (now % 60000) + 10);
      const time = target.toLocaleTimeString([], { hour: 'numeric', minute: '2-digit' });
      note.textContent = fired
        ? 'Alarm!'
        : !t.since && !clock.validity.valid
          ? 'Choose a time'
          : t.since
            ? 'Alarm at ' + time + ' · ' + cue
            : setting
              ? day + ' · ' + cue
              : '';
      if (t.since) note.append(until);
    } else {
      note.textContent = done ? 'Time’s up!' : empty ? 'Set a time' : t.up ? 'Counting up' : t.bell ? cue : '';
    }
    timeNow.hidden = today.hidden = !alarm;
    face.hidden = alarm;
    clock.hidden = unname.hidden = !setting;
    quickAlarms.hidden = !alarm || naming || !!t.since;
    start.hidden = alarm && !naming && !t.since;
    body.classList.toggle('countdown', countdown);
    body.classList.toggle('clock', alarm);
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
    else if (t.alarm && !t.since) update(false);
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

/** A heading's size beside the words under it. The same number is in styles.css. */
const headingSize = 1.4;
export function announcement(d: Of<'announcement'>, { body, changed, controls, dispose }: View) {
  const editor = messageEditor(d, {
    changed: () => {
      fit();
      changed();
    },
    caret: () => paint(),
    restored: () => update(false),
  });
  const text = editor.node;
  body.append(text);
  function fit() {
    text.style.textAlign = d.align;
    if (!body.clientWidth) return;
    // Leave one pixel for rounding a fractional panel height, including at compact zoom.
    const height = body.clientHeight - parseFloat(getComputedStyle(body).paddingBottom) - 1;
    // Measure at full width. A scrollbar during the 1px height probe can wrap
    // the last word and keep itself visible even after the panel grows back.
    text.style.overflow = 'hidden';
    // Auto keeps words whole. Only a long run such as a web address may break.
    text.style.overflowWrap = d.size || /\S{25}/.test(d.text) ? '' : 'normal';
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
      const lines = editor.doc().lines.reduce((n, kind) => n + (kind === 'heading' ? headingSize : 1), 0);
      text.style.height = '1px';
      // Leave the last line room for its descenders.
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
    text.style.removeProperty('overflow');
  }
  const observer = new ResizeObserver(fit);
  observer.observe(body);
  dispose(() => {
    observer.disconnect();
    editor.dispose();
  });
  void document.fonts.ready.then(fit);
  const bold = sym('Bold', 'bold', () => editor.mark(BOLD));
  const italic = sym('Italic', 'italic', () => editor.mark(ITALIC));
  bold.dataset.hint = 'Bold · Ctrl or ⌘ B';
  italic.dataset.hint = 'Italic · Ctrl or ⌘ I';
  const kinds = (['heading', 'bullet', 'number'] as const).map((kind) => {
    const names = { heading: 'Heading', bullet: 'Bulleted list', number: 'Numbered list' };
    const b = sym(names[kind], kind === 'bullet' ? 'list' : kind, () => editor.lines(kind));
    b.dataset.kind = kind;
    return b;
  });
  const align = sym('Alignment', d.align, () => {
    editor.remember();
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
        editor.remember();
        d.size = Number(v);
        update();
      },
    ),
    'Text size · Auto fits the panel',
  );
  const undo = sym('Undo message change', 'undo', editor.undo);
  undo.dataset.hint = 'Undo · Ctrl or ⌘ Z';
  // One row where it fits. A narrow panel keeps these behind a button, on a line of their own under the header.
  const tools = el('div', 'text-tools');
  tools.append(...kinds, align, size, undo);
  const more = sym('More text options', 'text', () => {
    const open = tools.classList.toggle('open');
    more.ariaExpanded = String(open);
  });
  more.classList.add('text-more');
  more.ariaExpanded = 'false';
  controls.append(bold, italic, more, tools);
  controls.addEventListener('keydown', editor.shortcuts);
  // A press on a button leaves the selection, and a phone's keyboard, where they are.
  for (const button of [bold, italic, more, align, undo, ...kinds])
    button.addEventListener('mousedown', (e) => e.preventDefault());
  // The selection lasts while the teacher goes to these controls, and not beyond.
  for (const part of [text, controls])
    part.addEventListener('focusout', (e) => {
      const to = e.relatedTarget as Node | null;
      if (!text.contains(to) && !controls.contains(to) && document.activeElement !== e.target) editor.leave();
    });
  /** Show the style of the selected words. */
  function paint() {
    const now = editor.state();
    bold.ariaPressed = String(now.bold);
    italic.ariaPressed = String(now.italic);
    for (const b of kinds) b.ariaPressed = String(b.dataset.kind === now.line);
    undo.ariaDisabled = String(!editor.canUndo());
  }
  function update(save = true) {
    align.ariaLabel = 'Align ' + nextAlignment();
    align.replaceChildren(icon(d.align));
    size.value = String(d.size);
    paint();
    fit();
    if (save) changed();
  }
  update(false);
}
