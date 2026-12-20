import { portrait } from '../src/official/shared/ui/buddies.ts';
import { createYardActors } from '../src/official/apps/tunotes/ui/yard-guard-actors.ts';
import { buddies } from '../src/shared/theme/buddy.ts';
import { type ClickSound } from '../src/music/click-sounds.ts';
import { identities, type Rules } from './formats.ts';
import { Parallel, type Device } from './parallel.ts';
import { Projector } from './pulse.ts';
import { clock, seconds, arrange, paintSeat } from './view.ts';
import { groupData, groupReport, saveLocal } from './group-report.ts';
import type { Config } from './config.ts';
import type { mountGroup } from './group-student.ts';
import type { Settings } from './student.ts';

type Options = Settings & {
  audio: boolean;
  rapid: boolean;
  split: boolean;
  sound: ClickSound | 'off';
  volume: number;
};
const colors = ['#076854', '#824119', '#214f97', '#8a3565', '#534399', '#7b5a02'];
let emblems: string[] = [];
function artwork() {
  if (emblems.length) return emblems;
  const canvas = document.createElement('canvas');
  canvas.width = canvas.height = 160;
  const c = canvas.getContext('2d')!;
  c.translate(85, 105);
  c.scale(2, 2);
  createYardActors().squirrel(c, 0, false);
  emblems = [...buddies.map((id) => portrait(id, true)), canvas.toDataURL()];
  return emblems;
}
export function arena(config: Config, options: Rules, device?: Device, prefs?: Options) {
  const m = new Parallel(config, options, device),
    d = document.createElement('dialog');
  d.className = 'rehearsal arena';
  d.setAttribute('aria-label', 'Group rehearsal');
  document.body.append(d);
  const marks = artwork();
  d.innerHTML = `<div class="deck">
 <select aria-label="View" id="groupView">${device ? '<option>Student</option><option>Split</option>' : ''}<option>Observer</option><option>Projector</option></select>
 <button id="pauseRound">Pause</button><button id="audioRound">Mute</button>
 ${device ? '<button id="fastRound">Rapid</button><button id="jumpRound">Skip to my next turn</button>' : '<select aria-label="Speed" id="watchSpeed"><option value="1">1×</option><option value="5">5×</option><option value="20">20×</option></select><button id="finishRound">Finish</button>'}
 <span id="groupRate" role="status"></span><span class="grow"></span><button id="fullRound">Fullscreen</button><button id="reviewRound">End & review</button></div>
 <div class="workspace"><iframe title="Group student"></iframe><div class="board">
 <div class="leader"><div><small id="stage"></small><h2 id="track"></h2></div><div id="beats"></div><strong id="remainingTime"></strong></div>
 <div id="lanes"></div><div class="lab-hall"><div class="stage"><svg id="arenaRows" viewBox="0 0 1000 420" preserveAspectRatio="none"></svg><div id="arenaSeats"></div><div class="stand">♬ Conductor</div></div>
 <div id="seatInfo"></div><div id="arenaKey"></div></div></div>
 <div id="curtain" hidden><button class="primary">Resume</button></div></div>`;
  const get = (id: string) => d.querySelector<HTMLButtonElement>('#' + id)!;
  const frame = d.querySelector('iframe')!,
    view = d.querySelector('select')!;
  view.value = device ? (prefs?.split ? 'Split' : 'Student') : 'Observer';
  let inspected = m.human ?? m.seats[0]!,
    old = view.value;
  const hall = (key: string) => get('arena' + key[0]!.toUpperCase() + key.slice(1));
  arrange(
    m,
    (s) => {
      inspected = s;
      draw(true);
    },
    hall,
  );
  const projector = new Projector({
    accent: true,
    clickSound: prefs?.sound && prefs.sound !== 'off' ? prefs.sound : 'wood',
    clickVolume: prefs?.volume ?? 48,
  });
  const events = new AbortController(),
    opts = { signal: events.signal };
  let paused = false,
    ready = !device,
    ended = false,
    rapid = prefs?.rapid ?? false,
    audio = prefs ? prefs.audio && prefs.sound !== 'off' : true;
  let speed = 1,
    last = performance.now(),
    running = 0,
    flash = '',
    until = 0,
    drawn = -Infinity,
    lastCards = '';
  let screen: ReturnType<typeof mountGroup> | undefined;
  function notify(text: string) {
    flash = text;
    until = performance.now() + 2000;
  }
  function sound() {
    if (audio && speed === 1)
      projector.enable((state) => {
        if (state !== 'running') {
          m.flag('Audio ' + state);
          projector.cancel(m.now);
          notify('Audio interrupted');
        }
      });
    else projector.close(m.now);
    get('audioRound').textContent = speed !== 1 ? 'Silent' : audio ? 'Mute' : 'Enable click';
    get('audioRound').disabled = speed !== 1;
  }
  function draw(force = false) {
    const onBoard = view.value === 'Projector',
      split = view.value === 'Split',
      student = view.value === 'Student';
    d.dataset.view = view.value;
    frame.hidden = !student && !split;
    get('curtain').hidden = !paused;
    get('pauseRound').textContent = paused ? 'Resume' : 'Pause';
    if (device) {
      const reason = m.skipReason;
      get('jumpRound').disabled = !!reason || paused;
      get('jumpRound').textContent = reason || 'Skip to my next turn';
      get('fastRound').setAttribute('aria-pressed', String(rapid));
      get('fastRound').disabled = !m.controller?.enabled;
    }
    get('groupRate').textContent =
      performance.now() < until
        ? flash
        : paused
          ? 'Paused'
          : (rapid && m.controller?.enabled ? 'Rapid · ' : '') + speed + '× · ' + m.bpm + ' BPM';
    if (student || (!force && m.now - drawn < 90)) return;
    drawn = m.now;
    const stage = m.stage + ' · ' + m.bpm + ' BPM';
    get('stage').textContent = stage;
    d.dataset.showdown = String(m.stage === 'Showdown');
    get('track').textContent =
      m.timed && m.rules.scoring === 'Cooperative'
        ? 'Class · ' + m.goalProgress + '%  /  Goal ' + options.goal + '%'
        : m.turn
          ? 'Window ' + m.turn + '  ·  Lap ' + (m.rotation + 1)
          : 'Get ready';
    if (m.cue) get('track').textContent = m.cue;
    get('remainingTime').textContent = Number.isFinite(m.stop)
      ? clock(Math.max(0, m.stop - m.now) + 999) + ' left'
      : clock(m.now);
    const beat = m.grid.opens ? Math.floor((m.now - m.opens) / m.beat) : -1;
    get('beats').innerHTML = Array.from(
      { length: m.grid.beats },
      (_, i) =>
        '<span class="' +
        (beat === i ? 'lit' : '') +
        '">' +
        (i === options.beats ? '→' : i + 1) +
        '</span>',
    ).join('');
    const cards = m.lanes
      .map((l) => {
        const color = colors[l.id] ?? '#133946';
        const finished = l.finished !== undefined;
        const next = m.upcoming(l);
        const score = options.series
          ? m.display(l)
          : m.timed
            ? l.points(options) +
              (options.scoring === 'Accuracy'
                ? '%'
                : options.scoring === 'Lives'
                  ? ' + ' + l.lives + ' lives'
                  : ' pts')
            : l.live.length + ' in';
        return `<div class="lane" data-out="${finished}" style="--team:${color}"><div><img src="${l.id}" alt=""><b>${identities[l.id] ?? 'Championship'}</b><strong>${score}</strong></div>
      <h3>${finished ? (l.live.length ? 'Finalist ready' : 'On the Sidelines') : (l.active?.p.name ?? 'Ready')}</h3>
      <p>${l.cheerUntil > m.now ? '👏 Cheers from the Sidelines' : finished ? '' : next ? 'Next · ' + next.p.name : 'Representing again'}</p>
      ${onBoard ? '' : '<small>' + l.opportunities + ' resolved · ' + (m.timed ? l.bonus + ' bonus' : l.pending.length + ' queued') + '</small>'}</div>`;
      })
      .join('');
    if (cards !== lastCards) {
      lastCards = cards;
      get('lanes').innerHTML = cards.replace(
        /src="(\d)"/g,
        (_, i) => 'src="' + (marks[Number(i)] ?? marks[0]) + '"',
      );
    }
    if (onBoard) return;
    m.seats.forEach((s, i) => {
      const b = hall('seats').children[i] as HTMLButtonElement;
      paintSeat(b, s, m.human ?? inspected);
      const team = m.teams.find((t) => t.members.includes(s))!;
      b.style.borderBottom = '5px solid ' + colors[team.id];
      b.title = identities[team.id] + ' · ' + s.p.name + ' · ' + s.status;
      b.setAttribute('aria-label', b.title);
      b.textContent =
        (s === m.human ? '★' : s.status === 'active' ? '▶' : s.status === 'next' ? '»' : '') +
        (team.id + 1) +
        ' ' +
        s.p.code;
    });
    const l = m.bySeat.get(inspected)!;
    get('seatInfo').textContent =
      inspected.p.name +
      ' · ' +
      (identities[l.id] ?? 'Championship') +
      ' · ' +
      inspected.status +
      ' · ' +
      inspected.turns +
      ' turns · ' +
      seconds(m.now - (inspected.lastTurn ?? 0)) +
      ' since opening';
  }
  function sync() {
    if (!ready || paused || ended) return false;
    const t = performance.now(),
      elapsed = t - last;
    last = t;
    const gap = elapsed > 180 && speed === 1;
    if (gap) m.flag('Timing gap');
    running += elapsed;
    const before = m.opportunities.length;
    m.advance(m.now + elapsed * speed);
    // A stalled tab can cross an entire opening before the next callback.
    if (gap)
      for (const op of m.opportunities.slice(before))
        if (op.human && !op.invalid.includes('Timing gap')) op.invalid.push('Timing gap');
    return !m.end;
  }
  function jump() {
    if (!sync() || m.skipReason) return;
    projector.cancel(m.now);
    m.act({ kind: 'skip' });
    last = performance.now();
    const skip = m.skips.at(-1)!;
    notify('Skipped ' + seconds(skip.to - skip.from));
  }
  function refresh() {
    if (!ready || ended) return;
    if (rapid && !paused && !m.skipReason) jump();
    if (m.end) {
      finish();
      return;
    }
    if (!paused && speed === 1) projector.tick(m.now, m.grid);
    screen?.update(paused);
    draw();
  }
  function pause() {
    if (ended || !ready) return;
    if (paused) {
      if (document.hidden) return;
      last = performance.now();
      if (audio) sound();
    } else {
      sync();
      m.flag('Pause');
      projector.cancel(m.now);
    }
    paused = !paused;
    refresh();
  }
  function finish() {
    if (ended) return;
    sync();
    ended = true;
    clearInterval(timer);
    events.abort();
    screen?.dispose();
    projector.close(m.now);
    const data = groupData(m);
    d.className = 'personalReport';
    d.innerHTML =
      '<div class="heading"><h2>Group report</h2><button id="roundJSON">Save JSON</button><button id="roundCSV">Save CSV</button><button id="again">Restart</button><button id="exitRound">Done</button></div><article>' +
      (device && options.series
        ? '<details class="reflection" open><summary>Optional reflection · stored only in your JSON</summary>' +
          [
            'Play again tomorrow?',
            'Did your contributions matter?',
            'Did you follow teammates?',
            'Did you feel tension?',
            'Did it feel fair?',
            'Was the ending satisfying?',
          ]
            .map(
              (q) =>
                '<label>' +
                q +
                '<select data-question="' +
                q +
                '"><option value="">Skip</option><option>Yes</option><option>Unsure</option><option>No</option></select></label>',
            )
            .join('') +
          '</details>'
        : '') +
      groupReport(data, running) +
      '<label>Optional anonymous observation<input id="remark" maxlength="400"></label></article>';
    get('roundJSON').onclick = () =>
      saveLocal('group-session', {
        ...data,
        prefs,
        running,
        reflection: Object.fromEntries(
          [...d.querySelectorAll<HTMLSelectElement>('[data-question]')]
            .filter((node) => node.value)
            .map((node) => [node.dataset.question, node.value]),
        ),
        annotation: get('remark').value,
      });
    get('roundCSV').onclick = () =>
      saveLocal(
        'group-turns',
        [
          'alias,team,turn,opens,bpm,human,correct,timeout,latency,invalid',
          ...m.opportunities.map((t) =>
            [
              t.name,
              t.team,
              t.turn,
              t.at,
              t.bpm,
              t.human,
              t.correct,
              t.timeout,
              t.timeout || !t.resolved ? '' : t.resolved - t.at,
              t.invalid.join(' / '),
            ].join(','),
          ),
        ].join('\n'),
        true,
      );
    get('again').onclick = () => {
      d.close();
      arena(config, options, device, prefs);
    };
    if (document.fullscreenElement) void document.exitFullscreen();
    get('exitRound').onclick = () => d.close();
    d.oncancel = null;
  }
  function mount() {
    const host = frame.contentWindow as Window & { mountGroup: typeof mountGroup };
    screen = host.mountGroup(m, prefs!, sync, refresh);
    host.focus();
  }
  view.onchange = () => {
    sync();
    const enable = ['Student', 'Split'].includes(view.value);
    if (device && enable !== m.controller!.enabled) {
      if (!m.act({ kind: 'control', enabled: enable })) {
        view.value = old;
        notify('Switch while waiting');
        return;
      }
      if (enable) mount();
      else {
        screen?.dispose();
        screen = undefined;
      }
    }
    old = view.value;
    draw(true);
    refresh();
    if (enable) frame.contentWindow?.focus();
  };
  if (device) {
    view.disabled = true;
    get('fastRound').onclick = () => {
      rapid = !rapid;
      refresh();
    };
    get('jumpRound').onclick = () => {
      jump();
      refresh();
    };
    frame.onload = () => {
      if (ended) return;
      frame.contentWindow?.addEventListener(
        'blur',
        () =>
          queueMicrotask(() => {
            if (!document.hasFocus()) m.flag('Focus lost');
          }),
        opts,
      );
      mount();
      ready = true;
      view.disabled = false;
      last = performance.now();
      if (document.hidden) pause();
      refresh();
    };
    frame.src = '/student';
  } else {
    get('watchSpeed').onchange = () => {
      sync();
      speed = Number(get('watchSpeed').value);
      sound();
    };
    get('finishRound').onclick = () => {
      projector.cancel(m.now);
      m.advance();
      finish();
    };
  }
  get('audioRound').onclick = () => {
    audio = !audio;
    sound();
  };
  get('fullRound').hidden = !document.fullscreenEnabled;
  get('fullRound').onclick = () =>
    document.fullscreenElement ? document.exitFullscreen() : document.documentElement.requestFullscreen();
  d.addEventListener('click', (e) => {
    if (!ended && !paused && m.controller?.enabled && (e.target as Element).closest('.deck button'))
      frame.contentWindow?.focus();
  });
  get('reviewRound').onclick = finish;
  get('pauseRound').onclick = pause;
  get('curtain').querySelector('button')!.onclick = pause;
  document.addEventListener(
    'visibilitychange',
    () => {
      m.flag('Visibility ' + document.visibilityState);
      if (document.hidden && !paused) pause();
    },
    opts,
  );
  window.addEventListener(
    'blur',
    () =>
      queueMicrotask(() => {
        if (!document.hasFocus()) m.flag('Focus lost');
      }),
    opts,
  );
  window.addEventListener('pagehide', finish, opts);
  d.onclose = () => d.remove();
  d.oncancel = (e) => {
    e.preventDefault();
    if (!paused) pause();
  };
  d.showModal();
  sound();
  draw(true);
  const timer = setInterval(() => {
    if (ready && !paused) {
      sync();
      refresh();
    }
  }, 20);
}
