import QRCode from 'qrcode';
import { numberInput, select } from '../shared/ui/components.ts';
import { destination, elapsed, type Of } from './model.ts';
import { actionButton, btn, dialog, el, input, labeled, row, toggle, type View } from './ui.ts';

let chime: AudioContext | undefined;
export function arm() {
  try {
    chime ??= new AudioContext();
    void chime.resume().catch(() => {});
  } catch {
    /* Visual cues always work. */
  }
}
export function ring() {
  if (!chime || chime.state !== 'running') return;
  const ac = chime;
  [659, 880, 1109].forEach((hz, i) => {
    const note = ac.createOscillator(),
      g = ac.createGain(),
      at = ac.currentTime + i * 0.12;
    note.frequency.value = hz;
    g.gain.setValueAtTime(0.001, at);
    g.gain.exponentialRampToValueAtTime(0.11, at + 0.012);
    g.gain.exponentialRampToValueAtTime(0.001, at + 0.55);
    note.connect(g).connect(ac.destination);
    note.start(at);
    note.stop(at + 0.56);
  });
}
export function timer(t: Of<'timer'>, { body, changed, settings, dispose }: View) {
  let audible = false,
    interval = 0;
  const face = el('strong', 'time'),
    note = el('span', 'timer-status');
  note.role = 'status';
  const start = actionButton('transport', 'Start', () => {
    if (t.since) {
      t.elapsed = elapsed(t);
      t.since = 0;
    } else {
      if (!t.up && t.elapsed >= t.duration) t.elapsed = 0;
      t.since = Date.now();
      audible = t.bell;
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
  body.append(presets, face, note, row(start, btn('Reset', reset)));
  function configure() {
    const min = numberInput(0, 1439, Math.floor(t.duration / 60000)),
      sec = numberInput(0, 59, (t.duration / 1000) % 60);
    const mode = select([
      { label: 'Count down', value: 'down' },
      { label: 'Count up', value: 'up' },
    ]);
    mode.value = t.up ? 'up' : 'down';
    min.disabled = sec.disabled = t.up;
    mode.onchange = () => {
      min.disabled = sec.disabled = mode.value === 'up';
    };
    let bell = t.bell;
    const d = dialog(
      'Timer',
      labeled('Direction', mode),
      row(labeled('Minutes', min), labeled('Seconds', sec)),
      toggle('Chime at zero', bell, (v) => (bell = v)),
    );
    d.append(
      actionButton('primary', 'Apply', () => {
        const duration = (min.valueAsNumber * 60 + sec.valueAsNumber) * 1000;
        if (mode.value === 'down' && (!min.reportValidity() || !sec.reportValidity() || !duration)) {
          if (!duration) {
            sec.setCustomValidity('Enter at least one second.');
            sec.reportValidity();
            sec.setCustomValidity('');
          }
          return;
        }
        const up = mode.value === 'up';
        if (up !== t.up || (!up && duration !== t.duration)) t.elapsed = t.since = 0;
        if (!up) t.duration = duration;
        t.up = up;
        t.bell = bell;
        audible = bell;
        if (bell) arm();
        update();
        d.close();
      }),
    );
  }
  settings('Timer settings', configure);
  function tick() {
    const ms = elapsed(t),
      done = !t.up && ms >= t.duration;
    if (done && t.since) {
      t.since = 0;
      t.elapsed = t.duration;
      if (audible && !document.hidden) ring();
      update();
      return;
    }
    const s = t.up ? Math.floor(ms / 1000) : Math.ceil(Math.max(0, t.duration - ms) / 1000);
    const value = [Math.floor(s / 60), s % 60].map((n) => String(n).padStart(2, '0')).join(':');
    if (face.textContent !== value) {
      face.textContent = value;
      face.style.setProperty('--digits', String(value.length));
    }
    body.classList.toggle('done', done);
  }
  function update(save = true) {
    clearInterval(interval);
    tick();
    const done = !t.up && t.elapsed >= t.duration;
    start.textContent = t.since ? 'Pause' : done ? 'Restart' : t.elapsed ? 'Resume' : 'Start';
    start.ariaPressed = String(!!t.since);
    note.textContent = done
      ? 'Time’s up!'
      : t.up
        ? 'Counting up'
        : t.bell
          ? audible || !t.since
            ? 'Chime on'
            : 'Silent after restore'
          : '';
    presets.hidden = !!t.since || !!t.elapsed || t.up;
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
    window.removeEventListener('pagehide', silence);
  });
}

export function announcement(d: Of<'announcement'>, { body, changed, settings, dispose }: View) {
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
  settings('Format announcement', () => {
    const align = select(
      ['left', 'center', 'right'].map((value) => ({ label: value, value })),
      (v) => {
        d.align = v as typeof d.align;
        update();
      },
    );
    align.value = d.align;
    const size = select(
      [0, 24, 40, 64, 96].map((value) => ({ label: value ? value + ' px' : 'Auto', value })),
      (v) => {
        d.size = Number(v);
        update();
      },
    );
    size.value = String(d.size);
    function update() {
      fit();
      changed();
    }
    dialog(
      'Format announcement',
      row(labeled('Alignment', align), labeled('Text size', size)),
      toggle('Bold', d.bold, (v) => {
        d.bold = v;
        update();
      }),
      toggle('Italic', d.italic, (v) => {
        d.italic = v;
        update();
      }),
    );
  });
}

export function picker(d: Of<'picker'>, { body, settings, changed }: View) {
  const name = el('strong', 'picked'),
    status = el('span', 'pick-status');
  name.role = 'status';
  function show() {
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
    let avoid = d.avoid;
    const parse = () =>
      list.value
        .split(/[\n,\t]+/)
        .map((s) => s.trim())
        .filter(Boolean);
    const modal = dialog(
      'Edit names',
      el('p', '', 'One entry per line. Editing the list starts a new round.'),
      list,
      preview,
      toggle('No repeats until everyone is picked', avoid, (v) => (avoid = v)),
    );
    const save = actionButton('primary', 'Save list', () => {
      const names = parse();
      if (JSON.stringify(names) !== JSON.stringify(d.names) || avoid !== d.avoid) d.used = [];
      d.names = names;
      d.avoid = avoid;
      show();
      changed();
      modal.close();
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
    modal.append(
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
  settings('Edit names', edit);
  show();
}

export function qr(d: Of<'qr'>, { body, settings, changed }: View) {
  function edit() {
    const label = input('Label', d.label, 80),
      url = input('HTTPS link', d.url, 512);
    url.type = 'url';
    url.placeholder = 'https://…';
    const modal = dialog('Link & QR', labeled('Label', label), labeled('HTTPS link', url));
    modal.append(
      actionButton('primary', 'Create QR code', () => {
        const href = destination(url.value.trim());
        url.setCustomValidity(href ? '' : 'Enter an HTTPS address without a username or password.');
        if (!url.reportValidity()) return;
        d.label = label.value.trim();
        d.url = href;
        show();
        changed();
        modal.close();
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
  settings('Edit link', edit);
  show();
}
