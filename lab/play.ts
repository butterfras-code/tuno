import { Projector } from './pulse.ts';
import { report, csv } from './personal.ts';
import { arrange, clock, paintSeat, seconds } from './view.ts';
import type { Session } from './session.ts';
import type { mount, Settings } from './student.ts';
import type { ClickSound } from '../src/music/click-sounds.ts';

type Options = Settings & {
  sound: ClickSound | 'off';
  volume: number;
  audio: boolean;
  rapid: boolean;
  split: boolean;
};
export function play(session: Session, settings: Options) {
  const m = session.sim,
    d = document.createElement('dialog');
  d.className = 'rehearsal';
  d.setAttribute('aria-label', 'Relay rehearsal');
  document.body.append(d);
  d.innerHTML = `<div class="deck">
    <select id="perspective" aria-label="View"><option>Student</option><option>Split</option><option>Observer</option></select>
    <button id="freeze">Pause</button><button id="mute"></button>
    <button id="rapid">Rapid</button><button id="skip">Skip to my next turn</button>
    <span id="rate" role="status">1×</span><span class="grow"></span><button id="full">Fullscreen</button><button id="stop">End &amp; review</button>
  </div>
  <div class="workspace"><iframe title="Student workspace"></iframe>
    <div id="gallery"><small>LIVE CLASSROOM</small><h2 id="who"></h2><p id="up"></p>
      <div id="numbers"></div>
      <div class="stage"><svg id="minirows" viewBox="0 0 1000 420" preserveAspectRatio="none" aria-hidden="true"></svg><div id="miniseats"></div><div class="stand">♬ Conductor</div></div>
      <b id="identity"></b><div id="diagnostic"></div><div id="minikey"></div><p id="inspect"></p>
    </div>
    <div id="curtain" hidden><button class="primary">Resume relay</button></div>
  </div>`;
  const btn = (id: string) => d.querySelector<HTMLButtonElement>('#' + id)!;
  const frame = d.querySelector('iframe')!,
    view = d.querySelector('select')!;
  const events = new AbortController(),
    opts = { signal: events.signal };
  const projector = new Projector({
    accent: true,
    clickSound: settings.sound === 'off' ? 'wood' : settings.sound,
    clickVolume: settings.volume,
  });
  let audio = settings.audio && settings.sound !== 'off',
    rapid = settings.rapid,
    paused = false,
    finished = false,
    ready = false;
  let base = 0,
    last = 0,
    started = 0,
    running = 0,
    flashUntil = 0,
    lastDraw = -Infinity;
  let noticeUntil = 0,
    full = false;
  let screen: ReturnType<typeof mount> | undefined,
    inspected = session.seat;
  const gallery = (id: string) => btn('mini' + id);
  arrange(
    m,
    (s) => {
      inspected = s;
      lastDraw = -Infinity;
      draw();
    },
    gallery,
  );
  btn('identity').textContent = 'Your seat · ' + session.seat.p.name;
  function sound() {
    btn('mute').textContent = audio ? 'Mute' : 'Enable click';
    if (audio)
      projector.enable((state) => {
        if (finished) return;
        session.record('Audio', state, state !== 'running');
        if (state !== 'running') projector.cancel(m.now);
        if (state !== 'running') btn('mute').textContent = 'Retry click';
      });
    else projector.close(m.now);
  }
  let lastControls = '';
  function draw() {
    const { r, now } = m;
    const observer = !session.device.enabled;
    const reason = session.skipReason;
    const key = [
      view.value,
      observer,
      paused,
      rapid,
      ready,
      reason,
      performance.now() < noticeUntil,
      performance.now() < flashUntil,
      flashUntil,
    ].join('/');
    if (key !== lastControls) {
      lastControls = key;
      btn('gallery').hidden = view.value === 'Student';
      frame.hidden = observer;
      btn('curtain').hidden = !paused;
      btn('freeze').textContent = paused ? 'Resume' : 'Pause';
      btn('rapid').setAttribute('aria-pressed', String(rapid));

      btn('skip').disabled = !!reason || paused || !ready;
      btn('skip').textContent = reason || 'Skip to my next turn';
      btn('rapid').disabled = observer;
      btn('rate').textContent =
        performance.now() < noticeUntil
          ? 'Switch while waiting'
          : paused
            ? 'Paused'
            : performance.now() < flashUntil
              ? 'Skipped ' + seconds(session.skips.at(-1)!.to - session.skips.at(-1)!.from)
              : rapid
                ? 'Rapid · 1×'
                : '1×';
    }
    if (btn('gallery').hidden || now - lastDraw < 180) return;
    lastDraw = now;
    btn('who').textContent = '▶ ' + (r.active ?? 'Finished');
    btn('up').textContent = 'Up next · ' + m.next.p.name;
    btn('numbers').textContent = clock(now) + ' · ' + r.bpm + ' BPM · Rotation ' + r.cycle;
    btn('diagnostic').textContent =
      r.remaining.length +
      ' of ' +
      m.seats.length +
      ' in · ' +
      Object.keys(r.practicing).length +
      ' Doghouse · ' +
      r.pending.length +
      ' queued';
    m.seats.forEach((s, i) => {
      const b = gallery('seats').children[i] as HTMLButtonElement;
      paintSeat(b, s, session.seat);
      if (s === session.seat && !observer) {
        b.title = s.p.name + ' · Your seat · ' + s.status;
        b.setAttribute('aria-label', b.title);
        if (s.status === 'ready') b.textContent = 'You';
      }
    });
    btn('inspect').textContent =
      inspected.p.name +
      ' · ' +
      inspected.p.instrument +
      ' · ' +
      inspected.status +
      ' · ' +
      inspected.turns +
      ' turns';
  }
  function sync() {
    if (!ready || paused || finished) return false;
    const time = performance.now();
    if (time - last > 180) session.record('Timing gap', Math.round(time - last) + ' ms', true);
    last = time;
    session.advance(Math.max(m.now, time - base));
    return !m.end;
  }
  function rebase() {
    last = performance.now();
    base = last - m.now;
  }
  function skip() {
    if (!sync() || session.skipReason) return;
    projector.cancel(m.now);
    session.act({ kind: 'skip' });
    rebase();
    flashUntil = last + 1600;
  }
  function refresh() {
    if (finished || !ready) return;
    if (rapid && !paused && !session.skipReason) skip();
    if (m.end) {
      finish();
      return;
    }
    screen?.update(paused);
    if (paused || m.paused) projector.cancel(m.now);
    else projector.tick(m.now, m.r);
    draw();
  }
  function freeze() {
    if (!ready || finished) return;
    if (paused) {
      if (document.hidden) return;
      rebase();
      started = last;
      session.record('Resume');
      if (audio) sound();
    } else {
      sync();
      running += performance.now() - started;
      session.record('Pause', '', true);
    }
    paused = !paused;
    refresh();
    if (!paused) frame.contentWindow?.focus();
  }
  function finish() {
    if (finished) return;
    if (ready && !paused) {
      sync();
      running += performance.now() - started;
    }
    finished = true;
    session.record('Session stopped', m.end ?? 'Manual');
    clearInterval(timer);
    events.abort();
    projector.close(m.now);
    screen?.dispose();
    const result = session.export();
    d.className = 'personalReport';
    d.innerHTML =
      '<div class="heading"><h2>Session report</h2><button id="json">Save JSON</button><button id="csv">Save CSV</button><button id="done">Done</button></div><article>' +
      report(session, running) +
      '<label>Optional observation · omit names<input id="annotation" maxlength="400"></label></article>';
    const save = (ext: string, text: string) => {
      const a = document.createElement('a');
      a.href = URL.createObjectURL(
        new Blob([text], { type: ext === 'csv' ? 'text/csv' : 'application/json' }),
      );
      a.download = 'local-relay-' + m.config.seed + '.' + ext;
      a.click();
      setTimeout(() => URL.revokeObjectURL(a.href), 1000);
    };
    const annotation = d.querySelector<HTMLInputElement>('#annotation')!;
    btn('json').onclick = () =>
      save(
        'json',
        JSON.stringify({ ...result, settings, runningMs: running, annotation: annotation.value }, null, 2),
      );
    btn('csv').onclick = () => save('csv', csv(session, annotation.value, running));
    btn('done').onclick = () => d.close();
    d.oncancel = null;
    if (full && document.fullscreenElement) void document.exitFullscreen();
  }
  function mountStudent() {
    const host = frame.contentWindow as Window & { mount: typeof mount };
    screen = host.mount(session, settings, sync, refresh);
    ready = true;
    view.disabled = false;
    rebase();
    started = last;
    if (document.hidden) freeze();
    refresh();
    host.focus();
  }
  view.value = settings.split ? 'Split' : 'Student';
  let previous = view.value;
  view.onchange = () => {
    sync();
    if (m.end) {
      finish();
      return;
    }
    if ((view.value === 'Observer') === session.device.enabled) {
      if (!session.act({ kind: 'control', enabled: view.value !== 'Observer' })) {
        view.value = previous;
        noticeUntil = performance.now() + 2000;
        return;
      }
      if (session.device.enabled) {
        const host = frame.contentWindow as Window & { mount: typeof mount };
        screen = host.mount(session, settings, sync, refresh);
      } else {
        screen?.dispose();
        screen = undefined;
      }
    }
    previous = view.value;
    lastDraw = -Infinity;
    refresh();
    if (!paused && session.device.enabled) frame.contentWindow?.focus();
  };
  btn('freeze').onclick = freeze;
  btn('curtain').querySelector('button')!.onclick = freeze;
  btn('mute').onclick = () => {
    audio = btn('mute').textContent === 'Retry click' || !audio;
    session.record('Master audio', audio ? 'Enabled' : 'Muted');
    sound();
  };
  btn('rapid').onclick = () => {
    rapid = !rapid;
    session.record('Rapid', rapid ? 'On' : 'Off');
    refresh();
  };
  btn('skip').onclick = () => {
    skip();
    refresh();
  };
  btn('full').onclick = () => {
    if (document.fullscreenElement) void document.exitFullscreen();
    else {
      full = true;
      void document.documentElement.requestFullscreen();
    }
  };
  btn('full').hidden = !document.fullscreenEnabled;
  btn('stop').onclick = finish;
  d.oncancel = (e) => {
    e.preventDefault();
    if (!paused) freeze();
  };
  d.onclose = () => d.remove();
  document.addEventListener(
    'visibilitychange',
    () => {
      session.record('Visibility', document.visibilityState, document.hidden);
      if (document.hidden && !paused) freeze();
    },
    opts,
  );
  window.addEventListener('pagehide', finish, opts);
  window.addEventListener(
    'blur',
    () =>
      queueMicrotask(() => {
        if (!document.hasFocus()) session.record('Focus lost', '', true);
      }),
    opts,
  );
  window.addEventListener('focus', () => session.record('Focus gained'), opts);
  d.addEventListener('click', (e) => {
    if (
      ready &&
      !paused &&
      !finished &&
      session.device.enabled &&
      (e.target as Element).closest('.deck button')
    )
      frame.contentWindow?.focus();
  });
  frame.onload = () => {
    if (finished) return;
    frame.contentWindow?.addEventListener(
      'blur',
      () =>
        queueMicrotask(() => {
          if (!document.hasFocus()) session.record('Focus lost', '', true);
        }),
      opts,
    );
    mountStudent();
  };
  view.disabled = true;
  frame.src = '/student';
  d.showModal();
  draw();
  sound();
  const timer = setInterval(() => {
    if (ready && !paused) {
      sync();
      refresh();
    }
  }, 20);
}
