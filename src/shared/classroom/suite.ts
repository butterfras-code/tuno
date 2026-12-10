import type { RelaySettings } from '../../apps/tunotes/arcade-sharing.ts';
import '../../apps/rhythm-craft/blueprint.css';
import { renderBlueprint } from '../../apps/rhythm-craft/blueprint.ts';
import { craftPlaybackPlan, createCraftPlayer } from '../../apps/rhythm-craft/playback.ts';
import { describeRhythmCraft, hydrateCraftPuzzle, type RhythmCraftActivity } from '../../apps/rhythm-craft/sharing.ts';
import { classActivities, type ClassActivity } from './activities.ts';
import { initTheme } from '../theme/state.ts';
import { describeRules } from '../../apps/tunotes/engine/challenge.ts';
import type { NotesActivity } from '../../apps/tunotes/sharing.ts';
import { renderStaff } from '../../apps/tunotes/ui/staff.ts';
import QRCode from 'qrcode';
import squirrelArt from '../../assets/eyes-up-squirrel.svg';
import { activeRoom, createRoom, remember, namespace, participating, type RhythmCraftResult, type View } from './connection.ts';
import { button, el, field, select } from '../ui/components.ts';
import { confirmClassAction, joinActions } from './dialog.ts';
import { relayClick } from './relay-click.ts';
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
  form.append(
    el('h2', '', 'Join class'),
    field('Room code', input),
    joinActions(form, dialog, 'Join class', projector =>
      location.assign('/join/?room=' + input.value.toUpperCase() + (projector ? '&display' : ''))),
  );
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
let roomRangePolicy: { code: string; value: 'personal' | 'assigned' } | undefined;
function savedRangePolicy(code: string): 'personal' | 'assigned' {
  try {
    const saved = sessionStorage.getItem(namespace(code) + 'rangePolicy');
    if (saved) return saved === 'assigned' ? 'assigned' : 'personal';
  } catch {
    /* Fall back to this session's in-memory range policy. */
  }
  return roomRangePolicy?.code === code ? roomRangePolicy.value : 'personal';
}
function saveRangePolicy(code: string, value: 'personal' | 'assigned') {
  roomRangePolicy = { code, value };
  try {
    sessionStorage.setItem(namespace(code) + 'rangePolicy', value);
  } catch {
    /* Keep the range policy in memory for this session. */
  }
}
function launchButton(
  label: string,
  hint: string,
  tooltip: string,
  onClick: () => void,
  primary: boolean,
  hintId: string,
) {
  const btn = button('', onClick, primary);
  btn.classList.add('class-launch-action');
  btn.setAttribute('aria-label', label);
  btn.title = tooltip;
  btn.append(el('span', 'class-action-label', label));
  if (hint) {
    const sub = el('span', 'class-action-hint', hint);
    sub.id = hintId;
    btn.setAttribute('aria-describedby', hintId);
    btn.append(sub);
  }
  return btn;
}
function launchActionCopy(id: ClassActivity, live: boolean, both: boolean) {
  if (!both) {
    return {
      send: { hint: '', tooltip: 'Open this activity with your current settings on student devices.' },
    };
  }
  if (live) {
    return {
      send: {
        hint: 'Solo practice',
        tooltip: 'Share these rhythm settings for independent practice without collecting answers.',
      },
      round: {
        hint: 'Collect submissions',
        tooltip: 'Send this rhythm as a live round and collect student counts to review.',
      },
    };
  }
  if (id === 'practice') {
    return {
      send: {
        hint: 'Solo practice',
        tooltip: 'Students practice at their own pace. No answers are sent back to you.',
      },
      round: {
        hint: 'Live notes · your range',
        tooltip: 'Show one note at a time to the whole class using your selected range, and see each student’s answer.',
      },
    };
  }
  if (id === 'challenge') {
    return {
      send: {
        hint: 'Solo practice',
        tooltip: 'Students run this challenge on their own. Scores stay on their devices.',
      },
      round: {
        hint: 'Collect final scores',
        tooltip: 'Start a timed class challenge and collect each student’s final score.',
      },
    };
  }
  if (id === 'rhythm-craft') {
    return {
      send: {
        hint: 'Solo practice',
        tooltip: 'Share these Rhythm Craft settings for independent practice without collecting scores.',
      },
      round: {
        hint: 'Shared puzzle · scores',
        tooltip: 'Share this exact Rhythm Craft puzzle with the class and collect each student’s score.',
      },
    };
  }
  return {
    send: {
      hint: 'Play on each device',
      tooltip: 'Open Hot Dog on each student’s device to play locally.',
    },
    round: {
      hint: 'Whole-class relay',
      tooltip: 'Run one shared Hot Dog relay across all ready student devices.',
    },
  };
}
export function setClassActivity(id: ClassActivity | null, capture?: (collective?: boolean) => unknown) {
  const room = activeRoom();
  if (!launchSlot || room?.role !== 'teacher') return;
  launchSlot.replaceChildren();
  launchSlot.hidden = !id;
  if (!id || !capture) return;
  const activity = classActivities[id],
    live = activity.kind === 'live';
  const range = select(
    [
      { value: 'personal', label: 'Keep student ranges' },
      { value: 'assigned', label: 'Use my range' },
    ],
    (value) => saveRangePolicy(room.code, value === 'assigned' ? 'assigned' : 'personal'),
  );
  range.value = savedRangePolicy(room.code);
  range.setAttribute('aria-label', 'Class note range');
  if (activity.personalRanges) launchSlot.append(range);
  const status = el('span');
  status.setAttribute('role', 'status');
  const launch = async (collective: boolean) => {
    try {
      const value = capture(collective);
      const target = live && !collective ? 'rhythm-practice' : id;
      const round = room.state?.round;
      if (collective && id === 'hot-dog') {
        const settings = value as RelaySettings;
        const rangeName = range.value === 'personal' ? 'Each student’s range' : 'Shared range · ' + settings.seats[0]!.source.name;
        if (!await confirmClassAction('Start class Hot Dog?', rangeName + ' · ' + settings.speed +
          ' pace. Students answer with note names. Ready devices fill the roster.', 'Open relay')) return;
      } else if (collective && activity.kind === 'notes') {
        const notes = value as NotesActivity;
        const detail =
          id === 'practice'
            ? 'Your range · ' + notes.ranges[0]!.source.name + ' · ' + notes.ranges[0]!.source.range.join('–')
            : [describeRules(notes.rules), range.value === 'personal' ? 'Each student’s range' : 'Your range · ' + notes.ranges[0]!.source.name].join(' · ');
        if (!await confirmClassAction('Start round with class?', detail, 'Start round')) return;
      } else if (collective && id === 'rhythm-craft') {
        const craft = value as RhythmCraftActivity;
        if (!await confirmClassAction('Start round with class?', describeRhythmCraft(craft), 'Start round')) return;
      } else if (room.state?.open && !await confirmClassAction('Replace the current round?',
        'Submissions will close and students will open ' + activity.name + '.', collective ? 'Start round' : 'Send activity')) return;
      const sent = room.send('launch', {
        activity: target, round,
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
  const both = live || activity.kind === 'notes' || id === 'rhythm-craft' || id === 'hot-dog' && room.state?.classMode?.supportsRelay;
  const copy = launchActionCopy(id, live, !!both);
  launchSlot.append(launchButton('Send to class', copy.send.hint, copy.send.tooltip, () => launch(false), false, 'class-send-hint'));
  if (both && copy.round) {
    launchSlot.append(launchButton('Start round with class', copy.round.hint, copy.round.tooltip, () => launch(true), true, 'class-round-hint'));
  }
  const help = el('details', 'class-action-help');
  const summary = el('summary', '', 'ⓘ');
  summary.setAttribute('aria-label', 'About class actions');
  const helpBody = el('div', 'suite-menu-body');
  const labeledHelp = (heading: string, detail: string) => {
    const p = el('p');
    p.append(el('strong', '', heading + ': '), detail);
    return p;
  };
  helpBody.append(labeledHelp('Send to class', copy.send.tooltip));
  if (both && copy.round) helpBody.append(labeledHelp('Start round with class', copy.round.tooltip));
  if (id === 'hot-dog' && both) helpBody.append(el('p', '', 'Use my range shares the first player’s selected notes.'));
  else if (id === 'practice') helpBody.append(el('p', '', 'A shared note round always uses your selected range.'));
  help.append(summary, helpBody);
  launchSlot.append(help, status);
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
    button('End room', async () => {
      if (await confirmClassAction('End this class?', 'Room responses will be deleted. Independent activities can continue.', 'End room')) room.send('end');
    }),
  );
  menu.append(summary, menuBody);
  const joined = el('span'),
    pause = button('Eyes up', () => room.send(room.state?.classMode?.paused ? 'resume' : 'pause'), true);
  const projector = link('Open projector ↗', '');
  projector.target = '_blank';
  projector.rel = 'noopener';
  const home = link('tUno', '/');
  const live = button('Live class', () => choose(true));
  const prepare = button('Prepare next', () => {
    if (onLive && room.state?.exercise) {
      if (!sessionStorage.getItem(namespace(code) + 'settings'))
        sessionStorage.setItem(namespace(code) + 'settings', JSON.stringify(room.state.exercise.preferences));
      location.assign('/rhythm/?prepare=' + code);
    } else choose(false);
  });
  const endRound = button('End round', () => room.send('endRound'));
  endRound.title = 'Return students to the waiting room';
  const joinInfo = button('Show join info', () => room.send('joinInfo', {visible: !room.state?.classMode?.showJoin}));
  menuBody.append(joinInfo);
  launchSlot = el('div', 'class-launch');
  launchSlot.hidden = true;
  toolbar.append(home, menu, joined, live, prepare, pause, projector, launchSlot);
  const results = el('section', 'class-round-results');
  const liveHeading = el('h2');
  const notation = el('div'), answered = el('h3'), list = el('ul');
  const rhythmHost = el('div');
  results.append(liveHeading, notation, answered, list, rhythmHost);
  if (onLive) toolbar.insertBefore(endRound, projector);
  else liveHeading.after(endRound);
  const app = document.querySelector<HTMLElement>('#app, main')!;
  let showingLive = onLive;
  let craftPlaying = false;
  let craftPlayBtn: HTMLButtonElement | undefined;
  const craftPlayer = createCraftPlayer(() => {
    craftPlaying = false;
    if (craftPlayBtn) {
      craftPlayBtn.textContent = 'Play blueprint';
      craftPlayBtn.setAttribute('aria-pressed', 'false');
    }
  });
  const stopCraftWhenHidden = () => { if (document.hidden) craftPlayer.stop(); };
  document.addEventListener('visibilitychange', stopCraftWhenHidden);
  window.addEventListener('pagehide', craftPlayer.stop);
  function choose(show: boolean) {
    const changed = showingLive !== show;
    showingLive = show;
    if (!show) craftPlayer.stop();
    if (changed) window.dispatchEvent(new CustomEvent('class-live-change', { detail: { live: show } }));
    live.setAttribute('aria-pressed', String(show));
    prepare.setAttribute('aria-pressed', String(!show));
    results.hidden = !show || onLive;
    const mode = room.state?.classMode;
    endRound.hidden = !show || !(mode?.collective || mode?.mode === 'rhythm');
    app.hidden = show && !onLive;
    toolbar.classList.toggle('show-live', show);
    if (show && !pendingLaunch && !onLive && room.state?.classMode?.mode === 'rhythm' && !rhythmHost.firstChild) {
      // Keep the current preparation mounted while Uno234 displays its own private live controls.
      const frame = el('iframe', 'class-live-frame');
      frame.title = 'Live Uno234 round';
      frame.src = liveUrl + '&embedded';
      rhythmHost.append(frame);
    }
  }
  const badge = el('strong', 'class-answer');
  badge.setAttribute('role', 'status');
  let click: ReturnType<typeof relayClick> | undefined;
  let promptKey = '';
  let init = false;
  function update(s: View) {
    const mode = s.classMode!;
    if (!mode.relay && click) { click.dispose(); click = undefined; }
    if (mode.mode !== 'rhythm-craft' || !mode.collective) {
      craftPlayer.stop();
      craftPlayBtn = undefined;
    }
    if (!init) {
      if (mode.relay) showingLive = true;
      document.body.prepend(toolbar, results);
      menu.open = !s.roster?.length;
      init = true;
    } else if (joined.textContent === '0 joined' && s.roster?.length) menu.open = false;
    joined.textContent = s.roster!.filter(seat => seat.connected !== false).length + ' joined';
    const coordinated = !!mode.collective || mode.mode === 'rhythm';
    if (pendingLaunch && pendingLaunch.round !== s.round && coordinated) showingLive = true;
    if (mode.mode !== 'rhythm' && rhythmHost.firstChild) rhythmHost.replaceChildren();
    choose(showingLive);
    liveHeading.textContent = mode.mode === 'lobby' ? 'Waiting room' : classActivities[mode.mode].name;
    if (mode.mode === 'metronome' && mode.tools) liveHeading.append(' · ' + mode.tools.tempo + ' BPM');
    if (mode.mode === 'rhythm-craft' && mode.rhythmCraft) liveHeading.append(' · ' + describeRhythmCraft(mode.rhythmCraft));
    liveHeading.hidden = onLive || !!mode.collective;
    notation.hidden = answered.hidden = !mode.collective;
    list.hidden = mode.mode === 'rhythm';
    if (!mode.collective && mode.mode !== 'rhythm') list.replaceChildren(...s.roster!.map(seat =>
      el('li', '', seat.name + (seat.connected === false ? ' · Disconnected' : ''))));
    joinInfo.textContent = mode.showJoin ? 'Hide join info' : 'Show join info';
    pause.textContent = mode.paused ? 'Resume class' : 'Eyes up';
    projector.href = '/class/?room=' + code + '&display#' + s.projector;
    enabled.checked = mode.warmup;

    if (mode.relay) {
      click ??= relayClick(room);
      const relay = mode.relay;
      const ready = s.roster!.filter(seat => seat.connected && relay.ready.includes(seat.name));
      notation.replaceChildren(el('h2', '', 'Class Hot Dog'));
      if (relay.phase === 'ready') {
        const start = button('Start relay', () => room.send('relayStart', {round: s.round}), true);
        start.disabled = mode.paused || ready.length < 2;
        notation.append(start);
        answered.textContent = ready.length + ' ready · ' + s.roster!.filter(seat => seat.connected).length + ' joined';
      } else if (relay.phase === 'over') {
        answered.textContent = relay.remaining.length ? relay.remaining[0] + ' wins!' : 'Round finished';
        notation.append(button('Rematch', () => room.send('launch', {activity: 'hot-dog', collective: true,
          round: s.round, settings: mode.arcade, rangePolicy: mode.rangePolicy})));
      } else {
        answered.textContent = relay.active + ' has Uno · ' + relay.remaining.length + ' still in';
        const skip = button('Skip this player', () => room.send('relaySkip', {round: s.round, turn: relay.turn}));
        skip.disabled = mode.paused;
        notation.append(el('p', '', 'On deck · ' + relay.next), skip);
      }
      if (relay.phase !== 'over') notation.append(click.control);
      list.replaceChildren(...s.roster!.map(seat => el('li', '', seat.name + ' · ' + (!seat.connected ? 'Disconnected' :
        relay.phase === 'ready' ? relay.ready.includes(seat.name) ? 'Ready' : 'Getting ready' :
        relay.remaining.includes(seat.name) ? 'Still in' : 'Watching'))));
    } else if (mode.collective && mode.mode === 'rhythm-craft' && mode.rhythmCraft?.puzzle) {
      const roster = s.roster!;
      const craft = mode.rhythmCraft;
      const key = s.round + '/craft';
      if (key !== promptKey) {
        craftPlayer.stop();
        promptKey = key;
        const sharedPuzzle = hydrateCraftPuzzle(s.round, craft.config, craft.puzzle!);
        const header = el('div', 'class-craft-header');
        const playBtn = button('Play blueprint', () => {
          if (craftPlaying) {
            craftPlayer.stop();
            return;
          }
          const pending = craftPlayer.play(
            craftPlaybackPlan(sharedPuzzle),
            sharedPuzzle.meter,
            craft.bpm,
            craft.sound,
          );
          craftPlaying = true;
          playBtn.textContent = 'Stop blueprint';
          playBtn.setAttribute('aria-pressed', 'true');
          void pending.catch(() => {
            craftPlayer.stop();
          });
        });
        playBtn.classList.add('class-craft-play');
        playBtn.setAttribute('aria-pressed', 'false');
        craftPlayBtn = playBtn;
        header.append(el('h2', '', 'Rhythm Craft · ' + describeRhythmCraft(craft)), playBtn);
        const blueprintWrap = el('div', 'class-craft-blueprint');
        blueprintWrap.append(renderBlueprint(sharedPuzzle));
        notation.replaceChildren(header, blueprintWrap);
      }
      const submittedCount = roster.filter(seat => seat.submitted).length;
      const solvedCount = roster.filter(seat => {
        const r = seat.response;
        return r && typeof r === 'object' && 'solved' in r && r.solved;
      }).length;
      answered.textContent =
        submittedCount +
        ' of ' +
        roster.filter(participating).length +
        ' submitted' +
        (submittedCount ? ' · ' + solvedCount + ' solved' : '');
      list.replaceChildren();
      for (const seat of roster) {
        const r = seat.response as RhythmCraftResult | undefined;
        let detail = 'Still working';
        if (r && typeof r === 'object') {
          const pct = r.total > 0 ? Math.round((r.correct / r.total) * 100) : 0;
          const sec = Math.max(0, Math.round(r.activeMs / 1000));
          const time = sec >= 60 ? `${Math.floor(sec / 60)}m ${String(sec % 60).padStart(2, '0')}s` : `${sec}s`;
          const tries = r.attempts > 1 ? ` · Try ${r.attempts}` : '';
          detail = `${r.solved ? '✓ Solved' : 'Submitted'} · ${pct}% (${r.correct}/${r.total}) · ${time}${tries}`;
        }
        list.append(
          el(
            'li',
            '',
            seat.name +
              ' · ' +
              (seat.connected === false ? (seat.submitted ? detail + ' · ' : '') + 'Disconnected' : detail),
          ),
        );
      }
    } else if (mode.collective) {
      const p = mode.prompt;
      const roster = s.roster!;
      const key = s.round + '/' + (p?.id ?? '');
      if (key !== promptKey) {
        promptKey = key;
        notation.replaceChildren();
        if (!p) notation.append(el('h2', '', 'tuNotes Challenge results'));
        else {
          const staff = el('div', 'class-staff');
          staff.append(renderStaff(p.pitch, p.clef, p.key, p.keyless, p.signature), badge);
          notation.append(
            el('h2', '', 'Shared range · ' + mode.notes!.ranges[0]!.source.name),
            staff,
            button('Next note', () => room.send('nextNote', { prompt: p.id, round: s.round })),
            button('Reveal answer', () => room.send('revealNote', { prompt: p.id, round: s.round })),
          );
        }
      }
      badge.hidden = !mode.revealed;
      badge.textContent = mode.revealed ? 'Answer · ' + p?.answer : '';
      answered.textContent =
        roster.filter((seat) => seat.submitted).length +
        ' of ' +
        roster.filter(participating).length +
        (p ? ' answered' : ' results received');
      list.replaceChildren();
      for (const seat of roster) {
        const r = seat.response;
        const detail =
          typeof r === 'string' && p
            ? r + (r === p.answer ? ' · Correct' : ' · Incorrect')
            : r && typeof r === 'object' && 'range' in r
              ? r.range + ' · ' + r.correct + '/' + r.attempts + ' correct'
              : p
                ? 'Still working'
                : 'Awaiting result';
        const rules = mode.notes?.rules;
        const goal = rules?.goal === 'target' && typeof r === 'object' && 'range' in r ? ' · Goal ' + r.correct + '/' + rules.target : '';
        list.append(el('li', '', seat.name + ' · ' + (seat.connected === false ?
          (seat.submitted ? detail + ' · ' : '') + 'Disconnected' : detail) + goal));
      }
    }
  }
  return {
    toolbar,
    update,
    dispose() {
      click?.dispose();
      craftPlayer.stop();
      document.removeEventListener('visibilitychange', stopCraftWhenHidden);
      window.removeEventListener('pagehide', craftPlayer.stop);
    },
  };
}

const endedNoticeKey = 'tuno.class.ended-notice';
function classEndedToast(message: string) {
  const notice = el('p', 'class-toast', message);
  notice.setAttribute('role', 'status');
  document.body.append(notice);
  window.setTimeout(() => notice.remove(), 6500);
}

export function startWithClass(mount: () => void | Promise<unknown>) {
  const room = activeRoom();
  if (!room) {
    let endedNotice: string | null = null;
    try {
      endedNotice = sessionStorage.getItem(endedNoticeKey);
      if (endedNotice) sessionStorage.removeItem(endedNoticeKey);
    } catch { /* Solo activities also work without session storage. */ }
    if (endedNotice) classEndedToast(endedNotice);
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
  let projectorJoin: HTMLElement | undefined;
  let projectorControl: HTMLButtonElement | undefined;
  let lastShowJoin: boolean | undefined;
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
      teacher?.dispose();
      teacher?.toolbar.remove();
      document.querySelector('.class-round-results')?.remove();
      studentBar?.remove();
      projectorJoin?.remove();
      projectorControl?.remove();
      panel?.remove();
      const last = room.state?.classMode;
      const independent = role === 'student' && mounted && !onLive && (!last?.collective || last.mode === 'rhythm-craft');
      if (independent) {
        if (paused) window.dispatchEvent(new Event('class-resume'));
        notice.remove();
        classEndedToast('Class has ended. You can finish your current activity.');
      } else if (role === 'student' && last) {
        sessionStorage.setItem(endedNoticeKey, 'Class has ended. Choose an activity to continue.');
        location.replace(last.mode === 'rhythm' ? '/rhythm/' : last.mode === 'rhythm-craft' ? '/rhythm/?game=rhythm-craft' : last.collective ? '/notes/' : '/');
      } else if (!onLive || !mounted) {
        const root = document.querySelector<HTMLElement>('#app, main');
        if (root) root.hidden = false;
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
      if (params.has('embedded') && (onLive || params.get('prepare') === code)) {
        if (mode.mode === 'rhythm') mountOnce();
        return;
      }
      teacher ??= teacherToolbar(room, join, liveUrl, onLive);
      teacher.update(s);
      if (pendingLaunch && s.round !== pendingLaunch.round) {
        const accepted = mode.mode === pendingLaunch.activity;
        pendingLaunch.status.textContent = accepted
          ? mode.collective || mode.mode === 'rhythm'
            ? 'Round started.'
            : mode.rangePolicy === 'assigned'
              ? 'Sent to class (your range).'
              : mode.rangePolicy === 'personal'
                ? 'Sent to class (student ranges).'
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
    if (role === 'projector') {
      if (!projectorJoin) {
        projectorJoin = el('aside', 'projector-join');
        projectorJoin.append(el('strong', 'class-code', code), qr(join), link(location.host + '/join', join));
        projectorControl = button('Join info', () => showJoin(!!projectorJoin!.hidden));
        projectorControl.classList.add('projector-toggle');
        document.body.append(projectorJoin, projectorControl);
      }
      function showJoin(show: boolean) {
        projectorJoin!.hidden = !show;
        projectorControl!.setAttribute('aria-expanded', String(show));
      }
      projectorControl!.hidden = mode.mode === 'lobby';
      if (lastShowJoin !== !!mode.showJoin || mode.mode === 'lobby') showJoin(!!mode.showJoin && mode.mode !== 'lobby');
      lastShowJoin = !!mode.showJoin;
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
    if (mode.mode !== 'rhythm' && mode.mode !== 'lobby' && !(role === 'projector' && mode.collective && mode.mode === 'challenge')) {
      const target = new URL(classActivities[mode.mode].path, location.origin);
      target.searchParams.set('launch', s.round);
      if (location.pathname !== target.pathname || location.search !== target.search) {
        location.replace(target.href);
        return;
      }
    }
    const waiting =
      !mode.prompt && mode.mode !== 'rhythm' && !warmup && (mode.mode === 'lobby' || role === 'projector' && mode.collective === true && mode.mode === 'challenge');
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
      if (mode.mode === 'challenge') panel.append(el('h2', '', 'tuNotes Challenge'), el('p', '', describeRules(mode.notes!.rules)));
      else panel.append(
        el('h2', '', 'Join class'),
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
