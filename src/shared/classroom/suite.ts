import { classActivities, type ClassActivity } from './activities.ts';
import { initTheme } from '../theme/state.ts';
import { describeRules } from '../../apps/tunotes/engine/challenge.ts';
import type { NotesActivity } from '../../apps/tunotes/sharing.ts';
import { renderStaff } from '../../apps/tunotes/ui/staff.ts';
import QRCode from 'qrcode';
import squirrelArt from '../../assets/eyes-up-squirrel.svg';
import { activeRoom, createRoom, remember, namespace, type View } from './connection.ts';
import { button, el, field, select } from '../ui/components.ts';
import './suite.css';

const params = new URLSearchParams(location.search);
const warmupKey = 'tuno.class.warmup';
function link(label: string, href: string) {
  const a = el('a', 'class-link', label);
  a.href = href;
  return a;
}
export function classEntry() {
  const row = el('section', 'suite-entry');
  const status = el('span');
  status.setAttribute('role', 'status');
  const start = button('Start class', async () => {
    start.disabled = true;
    try {
      const code = await createRoom({ mode: 'lobby', warmup: localStorage.getItem(warmupKey) !== 'off' });
      remember(code, 'teacher');
      location.assign('/');
    } catch (error) {
      status.textContent = (error as Error).message;
      start.disabled = false;
    }
  });
  const dialog = el('dialog', 'suite-join'),
    form = el('form'),
    input = el('input');
  input.required = true;
  input.maxLength = 6;
  input.pattern = '[A-Za-z2-9]{6}';
  input.autocapitalize = 'characters';
  input.autocomplete = 'off';
  input.spellcheck = false;
  const join = button('Join class', undefined, true);
  join.type = 'submit';
  form.append(
    el('h2', '', 'Join class'),
    field('Room code', input),
    button('Cancel', () => dialog.close()),
    join,
  );
  form.onsubmit = (event) => {
    event.preventDefault();
    location.assign('/join/?room=' + input.value.toUpperCase());
  };
  dialog.setAttribute('aria-label', 'Join class');
  dialog.append(form);
  const open = () => {
    dialog.showModal();
    input.focus();
  };
  row.append(start, button('Join class', open), status, dialog);
  if (location.pathname.replace(/\/$/, '') === '/join') queueMicrotask(open);
  return row;
}
function qr(url: string) {
  const image = el('img', 'class-qr');
  image.alt = 'Scan to join class';
  void QRCode.toDataURL(url, { width: 224, margin: 4 })
    .then((src) => (image.src = src))
    .catch(() => (image.hidden = true));
  return image;
}
function takeover(role: 'student' | 'projector') {
  // A late join can reach the takeover before the activity initializes its theme.
  initTheme();
  const dialog = el('dialog', 'eyes-up');
  const portrait = el('div', 'eyes-up-portrait');
  const squirrel = el('img');
  squirrel.alt = '';
  squirrel.src = role === 'student' ? squirrelArt + '#look-up' : squirrelArt;
  portrait.append(squirrel);
  dialog.append(portrait, el('h1', '', 'Eyes up!'));
  dialog.setAttribute('aria-label', 'Eyes up!');
  if (role === 'student') {
    const prompt = el('p', '', 'Look at your teacher');
    prompt.id = 'eyes-up-instruction';
    dialog.append(prompt);
    dialog.setAttribute('aria-describedby', prompt.id);
  }
  dialog.oncancel = (e) => e.preventDefault();
  for (const type of ['keydown', 'keyup', 'keypress'])
    window.addEventListener(
      type,
      (e) => {
        if (dialog.open) {
          e.preventDefault();
          e.stopImmediatePropagation();
        }
      },
      true,
    );
  document.body.append(dialog);
  return dialog;
}

// Each app registers its current activity after mounting. The teacher toolbar owns the controls.
let launchSlot: HTMLElement | undefined;
let pendingLaunch: { round: string; activity: ClassActivity; status: HTMLElement } | undefined;
export function setClassActivity(id: ClassActivity | null, capture?: () => unknown) {
  const room = activeRoom();
  if (!launchSlot || room?.role !== 'teacher') return;
  launchSlot.replaceChildren();
  launchSlot.hidden = !id;
  if (!id || !capture) return;
  const activity = classActivities[id],
    live = activity.kind === 'live';
  const range = select([
    { value: 'personal', label: 'Keep student ranges' },
    { value: 'assigned', label: 'Use my range' },
  ]);
  range.setAttribute('aria-label', 'Class note range');
  if (activity.personalRanges) launchSlot.append(range);
  const status = el('span');
  status.setAttribute('role', 'status');
  const launch = (collective: boolean) => {
    try {
      const value = capture();
      const target = live && !collective ? 'rhythm-practice' : id;
      if (collective && activity.kind === 'notes') {
        const notes = value as NotesActivity;
        const detail =
          id === 'practice'
            ? notes.ranges[0]!.source.name + ' · ' + notes.ranges[0]!.source.range.join('–')
            : describeRules(notes.rules);
        if (!confirm('Start round with class?\n' + detail)) return;
      } else if (room.state?.open && !confirm('Close this round and send ' + activity.name + '?')) return;
      const sent = room.send('launch', {
        activity: target,
        collective,
        closeCurrent: !!room.state?.open,
        ...(live && collective ? { exercise: value } : { settings: value }),
        ...(activity.personalRanges
          ? { rangePolicy: collective && id === 'practice' ? 'assigned' : range.value }
          : {}),
      });
      if (!sent) throw new Error('Disconnected. Activity was not sent.');
      pendingLaunch = { round: room.state!.round, activity: target, status };
      status.textContent = 'Sending…';
    } catch (error) {
      status.textContent = (error as Error).message;
    }
  };
  const both = live || activity.kind === 'notes';
  launchSlot.append(button('Send to class', () => launch(false)));
  if (both) launchSlot.append(button('Start round with class', () => launch(true), true));
  launchSlot.append(status);
}

function teacherToolbar(
  room: NonNullable<ReturnType<typeof activeRoom>>,
  join: string,
  liveUrl: string,
  onLive: boolean,
) {
  const code = room.code;
  const toolbar = el('nav', 'suite-toolbar');
  toolbar.setAttribute('aria-label', 'Class controls');
  const menu = el('details', 'suite-menu'),
    summary = el('summary', '', 'Room ' + code);
  const menuBody = el('div', 'suite-menu-body');
  const copied = el('span');
  const enabled = el('input');
  enabled.type = 'checkbox';
  enabled.onchange = () => {
    if (room.send('warmup', { enabled: enabled.checked }))
      localStorage.setItem(warmupKey, enabled.checked ? 'on' : 'off');
  };
  const toggle = el('label');
  toggle.append(enabled, ' Practice notes in lobby');
  menuBody.append(
    qr(join),
    link(join, join),
    button('Copy join link', async () => {
      try {
        await navigator.clipboard.writeText(join);
        copied.textContent = 'Copied.';
      } catch {
        copied.textContent = 'Select the join link to copy it.';
      }
    }),
    copied,
    toggle,
    button('End room', () => {
      if (confirm('End this class and delete all submissions?')) room.send('end');
    }),
  );
  menu.append(summary, menuBody);
  const joined = el('span'),
    pause = button('Eyes up', () => room.send(room.state?.classMode?.paused ? 'resume' : 'pause'), true);
  const projector = link('Open projector ↗', '');
  projector.target = '_blank';
  projector.rel = 'noopener';
  const home = link('tUno', '/'),
    live = link('View round', liveUrl);
  launchSlot = el('div', 'class-launch');
  launchSlot.hidden = true;
  toolbar.append(home, menu, joined, launchSlot, pause, live, projector);
  const results = el('section', 'class-round-results');
  const notation = el('div'),
    answered = el('h3'),
    list = el('ul');
  results.append(notation, answered, list);
  let promptKey = '';
  let init = false;
  function update(s: View) {
    const mode = s.classMode!;
    if (!init) {
      document.body.prepend(toolbar, results);
      menu.open = !s.roster?.length;
      init = true;
    } else if (joined.textContent === '0 joined' && s.roster?.length) menu.open = false;
    joined.textContent = s.roster!.length + ' joined';
    pause.textContent = mode.paused ? 'Resume class' : 'Eyes up';
    live.hidden = mode.mode !== 'rhythm' || onLive;
    projector.href = '/class/?room=' + code + '&display#' + s.projector;
    enabled.checked = mode.warmup;
    results.hidden = !mode.collective;
    if (mode.collective) {
      const p = mode.prompt;
      const roster = s.roster!;
      const key = s.round + '/' + (p?.id ?? '');
      if (key !== promptKey) {
        promptKey = key;
        notation.replaceChildren();
        if (!p) notation.append(el('h2', '', 'tuNotes Challenge results'));
        else
          notation.append(
            el('h2', '', 'Shared range · ' + mode.notes!.ranges[0]!.source.name),
            renderStaff(p.pitch, p.clef, p.key, p.keyless, p.signature),
            button('Next note', () => room.send('nextNote', { prompt: p.id, round: s.round })),
            button('Reveal answer', () => room.send('revealNote', { prompt: p.id, round: s.round })),
          );
      }
      answered.textContent =
        roster.filter((seat) => seat.submitted).length +
        ' of ' +
        roster.length +
        (p ? ' answered' : ' results received');
      list.replaceChildren();
      for (const seat of roster) {
        const r = seat.response;
        const detail =
          typeof r === 'string' && p
            ? r + (r === p.answer ? ' · Correct' : ' · Incorrect')
            : r && typeof r === 'object'
              ? r.range + ' · ' + r.correct + ' of ' + r.attempts + ' correct'
              : p
                ? 'Still working'
                : 'Awaiting result';
        list.append(el('li', '', seat.name + ' · ' + detail));
      }
    }
  }
  return { toolbar, update };
}

export function startWithClass(mount: () => void | Promise<unknown>) {
  const room = activeRoom();
  if (!room) {
    void mount();
    return;
  }
  const code = room.code,
    role = room.role;
  const liveUrl =
    '/rhythm/?room=' + code + (role === 'teacher' ? '&host' : role === 'projector' ? '&display' : '');
  const onLive = location.pathname === '/rhythm/' && params.get('room') === code;
  const join = new URL('/join/?room=' + code, location.href).href;
  let teacher: ReturnType<typeof teacherToolbar> | undefined;
  let studentBar: HTMLElement | undefined;
  const notice = el('p', 'class-connection', 'Connecting to class…');
  notice.setAttribute('role', 'status');
  document.body.prepend(notice);
  let mounted = false,
    overlay: HTMLDialogElement | undefined,
    paused = false;
  let panel: HTMLElement | undefined,
    panelKey = '';
  const mountOnce = () => {
    if (!mounted) {
      mounted = true;
      void mount();
    }
  };
  room.subscribe((event) => {
    if (event.kind === 'ended') {
      overlay?.close();
      teacher?.toolbar.remove();
      document.querySelector('.class-round-results')?.remove();
      studentBar?.remove();
      panel?.remove();
      if (!onLive || !mounted) {
        document.querySelector('#app, main')?.replaceChildren();
        notice.hidden = false;
        notice.replaceChildren(el('span', '', 'Room ended or expired.'), ' ', link('Return to tUno', '/'));
      }
      return;
    }
    if (event.kind === 'notice') {
      if (pendingLaunch) pendingLaunch.status.textContent = '';
      pendingLaunch = undefined;
      notice.hidden = false;
      notice.textContent = event.message;
      return;
    }
    notice.hidden = true;
    const s = event.state,
      mode = s.classMode;
    if (!mode) {
      if (!onLive) location.replace(liveUrl);
      else mountOnce();
      return;
    }
    if (role === 'teacher') {
      teacher ??= teacherToolbar(room, join, liveUrl, onLive);
      teacher.update(s);
      if (pendingLaunch && s.round !== pendingLaunch.round) {
        const accepted = mode.mode === pendingLaunch.activity;
        pendingLaunch.status.textContent = accepted
          ? mode.collective || mode.mode === 'rhythm'
            ? 'Round started.'
            : 'Sent to class.'
          : '';
        pendingLaunch = undefined;
        if (accepted && mode.mode === 'rhythm' && !onLive) {
          sessionStorage.removeItem(namespace(code) + 'settings');
          location.assign(liveUrl);
          return;
        }
      }
      if (onLive && mode.mode !== 'rhythm') {
        location.replace(mode.mode === 'rhythm-practice' ? '/rhythm/' : '/');
        return;
      }
      mountOnce();
      return;
    }
    if (mode.paused) {
      if (!paused) {
        paused = true;
        window.dispatchEvent(new Event('class-pause'));
        overlay ??= takeover(role);
        overlay.showModal();
      }
      return;
    }
    const notes = location.pathname === '/notes/';
    const warmup =
      role === 'student' && mode.mode === 'lobby' && mode.warmup && notes && params.has('warmup');
    if (mode.mode === 'rhythm' && !onLive) {
      location.replace(liveUrl);
      return;
    }
    if (mode.mode !== 'rhythm' && mode.mode !== 'lobby' && (role === 'student' || mode.prompt)) {
      const target = new URL(classActivities[mode.mode].path, location.origin);
      target.searchParams.set('launch', s.round);
      if (location.pathname !== target.pathname || location.search !== target.search) {
        location.replace(target.href);
        return;
      }
    }
    const waiting =
      !mode.prompt && mode.mode !== 'rhythm' && !warmup && (role === 'projector' || mode.mode === 'lobby');
    if (waiting && !['/class', '/class/', '/join', '/join/'].includes(location.pathname)) {
      location.replace('/class/?room=' + code + (role === 'projector' ? '&display' : ''));
      return;
    }
    if (paused) {
      overlay?.close();
      paused = false;
      window.dispatchEvent(new Event('class-resume'));
    }
    if (!waiting) {
      panel?.remove();
      if (role === 'student' && !onLive && !studentBar) {
        studentBar = el('header', 'class-student-bar', s.name + ' · Room ' + code);
        document.body.prepend(studentBar);
      }
      mountOnce();
      return;
    }
    const key = [mode.mode, mode.warmup, s.name].join('/');
    if (panelKey === key) return;
    panelKey = key;
    panel?.remove();
    panel = el('section', 'class-lobby');
    const root = document.querySelector('#app, main')!;
    if (role === 'projector') {
      panel.append(
        el('h2', '', mode.mode === 'lobby' ? 'Join class' : classActivities[mode.mode].name),
        el('h1', 'class-code', code),
        qr(join),
        link(location.host + '/join', join),
      );
    } else {
      panel.append(
        el('h1', '', s.name),
        el('p', '', 'You’ve joined room ' + code + '. Waiting for an activity.'),
      );
      if (mode.warmup) panel.append(link('Practice notes while you wait', '/notes/?warmup=1'));
    }
    root.replaceChildren(panel);
  });
}
