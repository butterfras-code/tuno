import QRCode from 'qrcode';
import { numberInput, select } from '../shared/ui/components.ts';
import { alarmSounds, destination, elapsed, nextAlarm, type AlarmSound, type Of } from './model.ts';
import { actionButton, btn, icon, el, input, labeled, quick, row, sym, type View } from './ui.ts';

let chime: AudioContext | undefined;
export function arm(preview?: AlarmSound) {
  try {
    chime ??= new AudioContext();
    void chime
      .resume()
      .then(() => {
        if (preview) ring(preview);
      })
      .catch(() => {});
  } catch {
    /* Visual cues always work. */
  }
}
const patterns = {
  Chime: { pitches: [659, 880, 1109], gap: 0.12, length: 0.55 },
  Bells: { pitches: [988, 784, 988, 784], gap: 0.35, length: 0.88 },
  Beep: { pitches: [880, 880, 880], gap: 0.23, length: 0.14 },
};
export function ring(sound: AlarmSound = 'Chime') {
  if (!chime || chime.state !== 'running') return;
  const ac = chime;
  const { pitches, gap, length } = patterns[sound];
  pitches.forEach((hz, i) => {
    const note = ac.createOscillator(),
      g = ac.createGain(),
      at = ac.currentTime + i * gap;
    if (sound === 'Bells') note.type = 'triangle';
    note.frequency.value = hz;
    g.gain.setValueAtTime(0.001, at);
    g.gain.exponentialRampToValueAtTime(0.11, at + 0.012);
    g.gain.exponentialRampToValueAtTime(0.001, at + length);
    note.connect(g).connect(ac.destination);
    note.start(at);
    note.stop(at + length + 0.01);
  });
}
export function timer(t: Of<'timer'>, view: View) {
  const { body, changed, controls, edit, dispose } = view;
  view.onHide = () => {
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
    if (t.since && !t.up && remaining <= 0) {
      t.since = 0;
      if (t.alarm) fired = true;
      else t.elapsed = t.duration;
      if (audible && !document.hidden) ring(t.sound);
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
    const cue = !t.bell ? 'Silent' : t.since && !audible ? 'Silent after restore' : (t.sound ?? 'Chime');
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
  const silence = () => {
    audible = false;
  };
  window.addEventListener('pagehide', silence);
  update(false);
  dispose(() => {
    clearInterval(interval);
    clearTimeout(refreshDay);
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

export function picker(d: Of<'picker'>, { body, controls, edit: editor, dispose, changed }: View) {
  const name = el('strong', 'picked'),
    status = el('span', 'pick-status');
  name.role = 'status';
  // Let a longer section name use multiple lines at the largest size that fits.
  function fitName() {
    if (!name.clientHeight) return;
    let lo = 14,
      hi = Math.min(name.clientHeight, 320);
    while (hi - lo > 1) {
      const mid = Math.floor((lo + hi) / 2);
      name.style.fontSize = mid + 'px';
      if (name.scrollHeight > name.clientHeight + 1 || name.scrollWidth > name.clientWidth + 1) hi = mid;
      else lo = mid;
    }
    name.style.fontSize = lo + 'px';
  }
  const observer = new ResizeObserver(fitName);
  observer.observe(name);
  dispose(() => observer.disconnect());
  function show() {
    repeat.ariaPressed = String(!d.avoid);
    repeat.dataset.hint = d.avoid ? 'No repeats · Allow repeats' : 'Repeats allowed · Avoid repeats';
    const last = d.used.at(-1);
    name.textContent = last === undefined ? 'Who’s next?' : d.names[last]!;
    name.style.setProperty('--length', String(Math.max(6, name.textContent.length)));
    status.textContent = d.avoid
      ? d.used.length === d.names.length
        ? 'Everyone picked'
        : d.names.length - d.used.length + ' left'
      : '';
    pick.textContent = d.avoid && d.used.length === d.names.length ? 'New round' : 'Pick a name';
    body.replaceChildren(
      ...(d.names.length
        ? [
            name,
            status,
            row(
              pick,
              btn('Reset', () => {
                d.used = [];
                show();
                changed();
              }),
            ),
          ]
        : [actionButton('primary', 'Add names', edit)]),
    );
    fitName();
  }
  const pick = actionButton('primary', 'Pick a name', () => {
    if (!d.avoid || d.used.length === d.names.length) d.used = [];
    const pool = d.names.map((_, i) => i).filter((i) => !d.used.includes(i));
    d.used.push(pool[Math.floor(Math.random() * pool.length)]!);
    show();
    changed();
    pick.focus();
    if (!matchMedia('(prefers-reduced-motion: reduce)').matches)
      name.animate(
        [
          { opacity: 0, transform: 'scale(.75)' },
          { opacity: 1, transform: 'scale(1)' },
        ],
        320,
      );
  });
  function edit() {
    const list = el('textarea', 'ui-control');
    list.ariaLabel = 'Names';
    list.spellcheck = false;
    list.rows = 7;
    list.maxLength = 51000;
    list.value = d.names.join('\n');
    list.placeholder = 'Paste a column or comma-separated list';
    const preview = el('p');

    const parse = () =>
      list.value
        .split(/[\n,\t]+/)
        .map((s) => s.trim())
        .filter(Boolean);
    const panel = editor('Edit names', el('small', '', 'One per line · Changes start a new round'), list, preview);
    const save = actionButton('primary', 'Save list', () => {
      const names = parse();
      if (JSON.stringify(names) !== JSON.stringify(d.names)) d.used = [];
      d.names = names;

      show();
      changed();
      panel.close();
    });
    function check() {
      const names = parse();
      save.disabled = names.length > 500 || names.some((s) => s.length > 100);
      preview.textContent = save.disabled
        ? 'Use up to 500 entries, 100 characters each.'
        : names.length + ' entries';
    }
    list.oninput = check;
    list.onpaste = (e) => {
      const s = e.clipboardData?.getData('text/plain');
      if (!s) return;
      e.preventDefault();
      list.setRangeText(
        s.slice(0, 51000).replace(/[,\t\r\n]+/g, '\n'),
        list.selectionStart,
        list.selectionEnd,
        'end',
      );
      check();
    };
    panel.append(
      row(
        btn('Preview lines', () => {
          list.value = parse().join('\n');
          check();
        }),
        save,
      ),
    );
    check();
    list.focus();
  }
  const repeat = sym('Allow repeats', 'repeat', () => {
    d.avoid = !d.avoid;
    d.used = [];
    show();
    changed();
  });
  const list = sym('Edit names', 'list', edit);
  controls.append(repeat, list);
  show();
}

export function qr(d: Of<'qr'>, { body, controls, edit: editor, changed }: View) {
  function edit() {
    const label = input('Label', d.label, 80),
      url = input('HTTPS link', d.url, 512);
    url.type = 'url';
    url.placeholder = 'https://…';
    const panel = editor('Link & QR', labeled('Label', label), labeled('HTTPS link', url));
    panel.append(
      actionButton('primary', 'Create QR code', () => {
        const href = destination(url.value.trim());
        url.setCustomValidity(href ? '' : 'Enter an HTTPS address without a username or password.');
        if (!url.reportValidity()) return;
        d.label = label.value.trim();
        d.url = href;
        show();
        changed();
        panel.close();
      }),
    );
    url.oninput = () => url.setCustomValidity('');
    label.focus();
  }
  function show() {
    if (!d.url) {
      body.replaceChildren(actionButton('primary', 'Add link', edit));
      return;
    }
    const a = el('a', 'qr-label', d.label || new URL(d.url).hostname);
    a.href = destination(d.url);
    a.target = '_blank';
    a.rel = 'noopener noreferrer';
    a.title = 'Open ' + a.href + ' in a new tab';
    const canvas = el('canvas');
    canvas.ariaLabel = 'QR code for ' + a.textContent;
    canvas.role = 'img';
    void QRCode.toCanvas(canvas, a.href, { margin: 4, scale: 10, errorCorrectionLevel: 'M' });
    body.replaceChildren(a, canvas);
  }
  controls.append(sym('Edit link', 'whiteboard', edit));
  show();
}
