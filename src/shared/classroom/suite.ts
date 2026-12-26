import { canCollect } from './lessons.ts';
import { preparingLesson, lessonEditor } from './lesson-editor.ts';
import { names as brandNames } from '../brand/names.ts';
import { connectNotesStore } from '../../apps/tunotes/persistence/session.ts';
import { personalRange } from '../../apps/tunotes/persistence/class-range.ts';
import { addSeatRemoval, responseStatus, teacherRosterFilters, updatingNote, updatingStatus } from './teacher-roster.ts';
import { shellBar, classMenu } from '../ui/shell.ts';
import { createAppFooter } from '../ui/app-footer.ts';
import { projectorDemoUrl } from './projector-demo.ts';
import type { RelaySettings } from '../../apps/tunotes/arcade-sharing.ts';
import '../../apps/rhythm-craft/blueprint.css';
import { renderBlueprint } from '../../apps/rhythm-craft/blueprint.ts';
import { craftPlaybackPlan, createCraftPlayer } from '../../apps/rhythm-craft/playback.ts';
import { chosenMeter, shortLevelLabel } from '../../apps/rhythm-walk/shared/teaching-presets.ts';
import type { RhythmActivity } from '../../apps/rhythm-walk/sharing.ts';
import { describeRhythmCraft, hydrateCraftPuzzle, type RhythmCraftActivity } from '../../apps/rhythm-craft/sharing.ts';
import { classActivities, type ClassActivity } from './activities.ts';
import { mountLandscape } from '../../official/site/landscape.ts';
import { initTheme } from '../theme/state.ts';
import { createThemeControl } from '../theme/control.ts';
import { describeRules } from '../../apps/tunotes/engine/challenge.ts';
import { rangeSpan } from '../../apps/tunotes/domain/presets.ts';
import { classNotes, classNotesLeftOut, type NotesActivity } from '../../apps/tunotes/sharing.ts';
import { requireSendable } from '../sharing/activity-link.ts';
import { renderStaff } from '../../apps/tunotes/ui/staff.ts';
import QRCode from 'qrcode';
import squirrelArt from '../../official/assets/eyes-up-squirrel.svg';
import { activeRoom, createRoom, remember, namespace, participating, reportStudentStatus, type RhythmCraftResult, type View } from './connection.ts';
import { button, el, field, select } from '../ui/components.ts';
import { receiveActivity, runsTeamSurvival } from './receive.ts';
import { heldInvitation, isHere, launchUrl, reloaded, updateInstalledCopy, waitsFor } from './held.ts';
import { confirmClassAction, endRoomButton, joinActions, leaveClassButton } from './dialog.ts';
import { survivalDesk } from './survival-desk.ts';
import './suite.css';

const params = new URLSearchParams(location.search);
const warmupKey = 'tuno.class.warmup';
function link(label: string, href: string) {
  const a = el('a', 'class-link', label);
  a.href = href;
  return a;
}
export function classEntry(startExercise?: () => Promise<void>) {
  const row = el('section', 'suite-entry');
  const status = el('span');
  status.setAttribute('role', 'status');
  const start = button('Start class', async () => {
    start.disabled = true;
    try {
      if (startExercise) return await startExercise();
      const code = await createRoom({ mode: 'lobby', warmup: localStorage.getItem(warmupKey) !== 'off' });
      remember(code, 'teacher');
      location.assign('/');
    } catch (error) {
      status.textContent = error instanceof TypeError ? 'Connect to the internet to start a class.' : (error as Error).message;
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
    el('p', '', 'Stay online to join and follow your teacher’s activities.'),
    ...(params.has('released') ? [el('p', '', 'Your spot is no longer active. Enter the room code to join again.')] : []),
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
  const join = button('Join class', open);
  row.append(start, join, status, dialog);
  dialog.addEventListener('close', () => {
    const trigger = row.querySelector<HTMLButtonElement>('.shell-class');
    if (trigger && !trigger.hidden) trigger.focus();
  });
  if (location.pathname.replace(/\/$/, '') === '/join') queueMicrotask(open);
  return classMenu(row);
}
function qr(url: string, width = 224) {
  const image = el('img', 'class-qr');
  image.alt = 'Scan to join class';
  void QRCode.toDataURL(url, { width, margin: 4 })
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
let launchActions: HTMLElement | undefined;
let liveActions: HTMLElement | undefined;

// The activity owns the button's label, enabled state and handler, including on reconnect.
export function registerLiveAction(action: HTMLButtonElement) {
  liveActions?.replaceChildren(action);
}
let launchSlot: HTMLElement | undefined;
let endTeacherDemo: (() => void) | undefined;
let stageTeacherNext: (() => void) | undefined;
let stopLaunchSummary: (() => void) | undefined;
let refreshLaunchSummary: (() => void) | undefined;
/** After a change in a dialog, which is outside the activity that the launch panel listens to. */
export const refreshClassLaunch = () => refreshLaunchSummary?.();
let pendingLaunch: { round: string; activity: ClassActivity; status: HTMLElement; control: HTMLButtonElement } | undefined;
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
export interface TeacherActivityOptions {
  host?: HTMLElement;
  demo?: () => void;
  endDemo?: () => void;
  prepare?: () => void;
  commit?: () => void | Promise<void>;
}
export function setClassActivity(id: ClassActivity | null, capture?: (collective?: boolean) => unknown, options: TeacherActivityOptions = {}) {
  const room = activeRoom();
  if (!room && preparingLesson) return lessonEditor(id,capture);
  if (!launchSlot || room?.role !== 'teacher') return;
  const slot = launchSlot;
  stopLaunchSummary?.(); stopLaunchSummary = undefined;
  refreshLaunchSummary = undefined;
  endTeacherDemo = options.endDemo;
  stageTeacherNext = options.prepare;
  slot.replaceChildren();
  launchActions?.replaceChildren();
  slot.hidden = false;
  document.body.dataset.teacherDelivery = 'live';
  document.body.dataset.teacherActivity = id ?? '';
  const mount = () => {
    if (options.host) options.host.prepend(slot);
    else {
      const header = document.querySelector('.suite-header');
      if (header) header.after(slot);
      else document.querySelector('#app, main')?.prepend(slot);
    }
  };
  mount();
  queueMicrotask(mount);
  if (!id || !capture) {
    slot.append(el('p', 'teacher-capability', 'This view is for your device. Your class stays connected and continues its current activity.'));
    return;
  }
  const activity = classActivities[id], live = activity.kind === 'live';
  const both = canCollect(id) && (id !== 'hot-dog' || runsTeamSurvival(room.state));
  type Delivery = 'live' | 'independent' | 'demo';
  let delivery: Delivery = both ? 'live' : 'independent';
  const sendable = (collective?: boolean) => { const value = capture(collective); requireSendable(value); return activity.kind === 'notes' ? classNotes(value as NotesActivity) : value; };
  const heading = el('h2', '', 'Teach ' + activity.name);
  const choices = el('div', 'teacher-delivery');
  choices.setAttribute('aria-label', 'How students participate');
  const range = select([
    { value: 'personal', label: 'Keep each student’s range' },
    { value: 'assigned', label: 'Use the range selected here' },
  ], value => saveRangePolicy(room.code, value === 'assigned' ? 'assigned' : 'personal'));
  range.value = savedRangePolicy(room.code);
  const rangeField = field('Note range on student devices', range);
  const description = el('p', 'teacher-launch-description');
  const status = el('p', 'teacher-launch-status');
  const selectionSummary = el('p', 'teacher-launch-summary');
  status.setAttribute('role', 'status');
  let launching = false;
  const action = button('', async () => {
    if (action.disabled) return;
    if (delivery === 'demo') { options.demo?.(); return; }
    const collective = delivery === 'live';
    try {
      const value = sendable(collective);
      const target = live && !collective ? 'rhythm-practice' : id;
      const round = room.state?.round;
      let detail = description.textContent ?? '';
      if (collective && id === 'hot-dog') {
        const settings = value as RelaySettings;
        detail = (range.value === 'personal' ? 'Each student’s range' : 'Shared range · ' + settings.seats[0]!.source.name) + ' · Team Survival · five minutes. Only ready players join.';
      } else if (activity.kind === 'notes') {
        const notes = value as NotesActivity;
        detail = (id === 'challenge' ? describeRules(notes.rules) + ' · ' : '') +
          (collective && id === 'practice' || range.value === 'assigned' ? 'Your range · ' + notes.ranges[0]!.source.name + ' · ' + rangeSpan(notes.ranges[0]!.source, notes.ranges[0]!.pool) : 'Each student’s range');
      } else if (id === 'rhythm-craft') detail = describeRhythmCraft(value as RhythmCraftActivity);
      else if (id === 'rhythm') detail = shortLevelLabel((value as RhythmActivity).preferences.generation) + ' · ' + detail;
      const current = room.state?.classMode;
      const replacing = current?.mode !== 'lobby';
      if (replacing) detail += current?.collective || current?.held?.collective || current?.mode === 'rhythm'
        ? ' This ends the current round and clears its responses and results.'
        : ' This replaces the current activity, including unfinished practice.';
      if (!await confirmClassAction(collective ? 'Start live round?' : 'Send independent activity?', detail, collective ? 'Start round' : 'Send activity', replacing ? 'transition' : 'launch')) return;
      launching = true;
      action.disabled = true;
      await options.commit?.();
      if (!room.send('launch', { activity: target, round, collective, closeCurrent: !!room.state?.open,
        ...(live && collective ? { exercise: value } : { settings: value }),
        ...(activity.personalRanges ? { rangePolicy: collective && id === 'practice' ? 'assigned' : range.value } : {}),
      })) throw new Error('Disconnected. Activity was not sent.');
      action.disabled = true;
      pendingLaunch = { round: round!, activity: target, status, control: action };
      status.textContent = 'Sending…';
    } catch (error) { status.textContent = (error as Error).message; }
    finally { launching = false; action.disabled = !!pendingLaunch || !room.connected; }
  }, true);
  const projectDemo = button('Show demo on projector', () => {
    try {
      if (!room.send('projectorDemo', { activity: id, settings: sendable() })) throw new Error('Disconnected. Demo was not sent.');
      status.textContent = 'Sending a demo snapshot to the projector. Students keep their activity.';
    } catch (error) { status.textContent = (error as Error).message; }
  });
  const buttons: { mode: Delivery; control: HTMLButtonElement }[] = [];
  function describeSelection() {
    try {
      const value = sendable(id === 'hot-dog' && delivery === 'live' ? true : undefined);
      if (activity.kind === 'notes') {
        const notes = value as NotesActivity, selected = notes.ranges[0]!;
        selectionSummary.textContent = delivery !== 'demo' && !(delivery === 'live' && id === 'practice') && range.value === 'personal'
          ? 'Each student chooses their own range.'
          : ['Range · ' + selected.source.name + ' · ' + rangeSpan(selected.source, selected.pool), classNotesLeftOut(capture!() as NotesActivity)].filter(Boolean).join(' · ');
      } else if (id === 'rhythm') {
        const { generation } = (value as RhythmActivity).preferences;
        selectionSummary.textContent = chosenMeter(generation) ? 'Rhythms · ' + shortLevelLabel(generation) : '';
      } else selectionSummary.textContent = '';
      action.disabled = launching || !!pendingLaunch || !room?.connected;
    } catch (error) {
      selectionSummary.textContent = (error as Error).message;
      action.disabled = true;
    }
    selectionSummary.hidden = !selectionSummary.textContent;
  }
  const summaryHost = options.host ?? document;
  const refreshSummary = () => queueMicrotask(() => { if (stopLaunchSummary === cleanupSummary) describeSelection(); });
  const cleanupSummary = () => {
    summaryHost.removeEventListener('click', refreshSummary);
    summaryHost.removeEventListener('change', refreshSummary);
    summaryHost.removeEventListener('input', refreshSummary);
  };
  summaryHost.addEventListener('click', refreshSummary);
  summaryHost.addEventListener('change', refreshSummary);
  summaryHost.addEventListener('input', refreshSummary);
  stopLaunchSummary = cleanupSummary;
  refreshLaunchSummary = describeSelection;
  function update() {
    document.body.dataset.teacherDelivery = delivery;
    const workspaceState = document.querySelector('.teacher-workspace-state');
    if (workspaceState) workspaceState.textContent = document.querySelector('.suite-toolbar.show-live') ? 'Your screen · Live controls' : delivery === 'demo' ? 'Your screen · Demonstration' : 'Your screen · Preparation';
    for (const choice of buttons) choice.control.setAttribute('aria-pressed', String(choice.mode === delivery));
    rangeField.hidden = !activity.personalRanges || delivery === 'demo' || delivery === 'live' && id === 'practice';
    description.textContent = delivery === 'demo'
      ? 'Only your screen changes. The projector changes only when you choose Show demo on projector; it opens an independent copy of these settings.'
      : delivery === 'live' ? id === 'practice'
        ? 'Everyone reads the same note from your selected range. Choose Next note to advance.'
        : id === 'challenge' ? 'Follow live correct and incorrect responses, then review final results.'
        : id === 'rhythm-craft' ? 'One shared puzzle. Collect student completion and accuracy scores.'
        : id === 'hot-dog' ? 'Team Survival · Score one point per correct note. Miss? Get five right to return. Last team standing wins. At five minutes, fewest missing wins, then points.'
        : 'One exercise for the class. Collect student counts and review responses privately.'
      : activity.kind === 'tools' ? 'Open this tool on student devices with your settings.'
        : 'Students start when ready. Responses and scores stay on their devices.';
    action.textContent = delivery === 'demo' ? 'Start demo on my screen' : delivery === 'live' ? id === 'hot-dog' ? 'Open class relay' : 'Start with class' : 'Send to class';
    action.hidden = delivery === 'demo' && !options.demo;
    projectDemo.hidden = delivery !== 'demo';
    describeSelection();
  }
  for (const [mode, label] of [...(both ? [['live', id === 'hot-dog' ? 'Whole-class relay' : 'Live together']] : []), ['independent', 'Independent practice'], ['demo', 'Demo on my screen']] as [Delivery, string][]) {
    const control = button(label, () => { if (delivery === 'demo' && mode !== 'demo') options.endDemo?.(); delivery = mode; update(); });
    buttons.push({ mode, control }); choices.append(control);
  }
  const actions = el('div', 'teacher-launch-actions');
  actions.append(projectDemo);
  launchActions?.append(action);
  slot.append(heading, choices, description, rangeField, selectionSummary, actions, status);
  update();
}

function teacherToolbar(
  room: NonNullable<ReturnType<typeof activeRoom>>,
  join: string,
  onLive: boolean,
) {
  const code = room.code;
  document.body.classList.add('teacher-mode');
  initTheme();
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
    el('strong', '', 'Room ' + code),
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
    endRoomButton(() => room.send('end')),
  );
  menu.append(summary, menuBody);
  menu.addEventListener('keydown', event => {
    if (event.key === 'Escape' && menu.open) {
      menu.open = false;
      summary.focus();
    }
  });
  const joined = el('span', 'teacher-joined'),
    pause = button('Eyes up', () => room.send(room.state?.classMode?.paused ? 'resume' : 'pause'));
  const projector = link('Open projector ↗', '');
  projector.target = '_blank';
  projector.rel = 'noopener';
  const primary = el('div', 'teacher-primary');
  launchActions = primary;
  const livePrimary = el('div', 'teacher-primary shell-actions');
  liveActions = livePrimary;
  const title = el('strong', 'shell-title');
  const bar = shellBar(title, primary, 'teacher');
  primary.before(menu);
  primary.after(livePrimary);
  const live = button('Live class', () => choose(true));
  const prepare = button('Change exercise', () => {
    if (onLive && room.state?.exercise) {
      if (!sessionStorage.getItem(namespace(code) + 'settings'))
        sessionStorage.setItem(namespace(code) + 'settings', JSON.stringify(room.state.exercise.preferences));
      location.assign('/rhythm/?prepare=' + code);
    } else choose(false);
  });
  prepare.title = 'Prepare privately. Students keep their current activity until you start with class.';
  const browseHint = el('span', 'teacher-browse-hint', 'Browse privately · your class keeps working');
  const endRound = button('End round', async () => {
    const round = room.state?.round;
    if (await confirmClassAction('Return class to the waiting room?',
      'This clears the round’s responses and results. Everyone stays connected in the waiting room.',
      'End round', 'transition')) room.send('endRound', { round });
  });
  endRound.title = 'Return students to the waiting room';
  const joinInfo = button('Show join info', () => room.send('joinInfo', {visible: !room.state?.classMode?.showJoin}));
  menuBody.append(joinInfo);
  launchSlot = el('div', 'class-launch');
  launchSlot.hidden = true;
  const context = el('div', 'teacher-context');
  const currentActivity = el('span'), projectorState = el('span'), workspaceState = el('span', 'teacher-workspace-state');
  context.append(currentActivity, projectorState, workspaceState);
  const pausedBanner = el('aside', 'teacher-paused');
  pausedBanner.setAttribute('role', 'status');
  pausedBanner.append(el('strong', '', 'Class paused · Eyes up is on'), button('Resume class', () => room.send('resume')));
  const workspaceNav = el('div', 'teacher-workspace-nav');
  workspaceNav.append(live, prepare);
  toolbar.append(bar, joined, pause, projector, workspaceNav, context, pausedBanner);
  context.append(browseHint);
  const stopDemo = button('Return projector to class', () => room.send('clearProjectorDemo'));
  menuBody.append(stopDemo);
  const danger = el('div', 'teacher-danger');
  const endRoom = [...menuBody.querySelectorAll('button')].find(control => control.textContent === 'End room')!;
  danger.append(endRoom); menuBody.append(danger);
  const filters = teacherRosterFilters(() => update(room.state!));
  const results = el('section', 'class-round-results');
  const liveHeading = el('h2');
  const notation = el('div'), answered = el('h3'), summaryDetail = el('p', 'teacher-summary-detail'), updating = el('p', 'teacher-updating'), list = el('ul');
  const rhythmHost = el('div');
  const lobbyInfo = el('section', 'teacher-lobby');
  lobbyInfo.append(el('h1', '', 'Your class is gathering'), el('p', '', 'Join at ' + location.host + ' · ' + code), qr(join), button('Choose an activity', () => choose(false), true));
  updating.setAttribute('role', 'status');
  results.append(liveHeading, lobbyInfo, notation, answered, summaryDetail, updating, filters.node, list, rhythmHost);
  if (onLive) toolbar.insertBefore(endRound, projector);
  else notation.after(endRound);
  const app = document.querySelector<HTMLElement>('#app, main')!;
  const viewKey = namespace(code) + 'workspace:' + location.pathname + ':' + (params.get('game') ?? '') + ':' + (params.get('prepare') ?? '');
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
  let disposeRhythm: (() => void) | undefined;
  let mountingRhythm = false;
  let rhythmStyle: HTMLLinkElement | undefined;
  function choose(show: boolean, userAction = true) {
    if (show && userAction && !showingLive) {
      try { stageTeacherNext?.(); }
      catch (error) { workspaceState.textContent = (error as Error).message; return; }
    }
    if (document.body.dataset.teacherDelivery === 'demo' && (userAction && !show || show && !showingLive)) endTeacherDemo?.();
    const changed = showingLive !== show;
    showingLive = show;
    if (!show) craftPlayer.stop();
    if (changed) window.dispatchEvent(new CustomEvent('class-live-change', { detail: { live: show } }));
    if (userAction) { try { sessionStorage.setItem(viewKey, show ? 'live' : 'prepare'); } catch { /* Keep the current view in memory. */ } }
    workspaceState.textContent = show ? 'Your screen · Live controls' : document.body.dataset.teacherDelivery === 'demo' ? 'Your screen · Demonstration' : 'Your screen · Preparation';
    live.setAttribute('aria-pressed', String(show));
    prepare.setAttribute('aria-pressed', String(!show));
    results.hidden = !show || onLive;
    const mode = room.state?.classMode;
    endRound.hidden = !show || !(mode?.collective || mode?.held?.collective || mode?.mode === 'rhythm');
    app.hidden = show && !onLive;
    toolbar.classList.toggle('show-live', show);
    primary.hidden = show;
    livePrimary.hidden = !show;
    title.textContent = show ? (mode && mode.mode !== 'lobby' ? classActivities[mode.mode].name : 'Lobby') :
      document.querySelector('.suite-header h1, .launcher-brand h1, .worksheet-app h1')?.textContent ?? brandNames.tuno;
    title.classList.toggle('shell-repeated', (!show && !params.has('game')) || title.textContent === bar.querySelector('[aria-current]')?.textContent);
    if (rhythmStyle) rhythmStyle.disabled = !show;
    if (show && !pendingLaunch && !onLive && room.state?.classMode?.mode === 'rhythm' && !rhythmHost.firstChild && !mountingRhythm) {
      mountingRhythm = true;
      const style = location.pathname !== '/rhythm/' ? el('link') : undefined;
      rhythmStyle = style;
      if (style) { style.disabled = !showingLive; style.rel = 'stylesheet'; style.href = '/rhythm/app.css'; document.head.append(style); }
      void import('../../apps/rhythm-walk/classroom.ts').then(({ openClassroom }) => {
        mountingRhythm = false;
        if (room.state?.classMode?.mode !== 'rhythm') { style?.remove(); return; }
        const cleanup = openClassroom(rhythmHost, code, true);
        if (typeof cleanup === 'function') disposeRhythm = () => { cleanup(); style?.remove(); rhythmStyle = undefined; };
      });
    }
  }
  const badge = el('strong', 'class-answer');
  badge.setAttribute('role', 'status');
  let desk: ReturnType<typeof survivalDesk> | undefined;
  let promptKey = '';
  let init = false;
  let wasConnected = true;
  function connectionChanged(connected: boolean) {
    pause.disabled = endRound.disabled = !connected;
    livePrimary.inert = !connected;
    results.inert = !connected;
    app.inert = showingLive && onLive && !connected;
    if (!connected) {
      joined.textContent = 'Reconnecting…';
      launchActions?.querySelector<HTMLButtonElement>('button')?.setAttribute('disabled', '');
    } else if (!wasConnected) refreshLaunchSummary?.();
    wasConnected = connected;
  }
  function rosterItem(seat: NonNullable<View['roster']>[number], style: string, label: string) {
    const item = el('li', style);
    item.append(el('span', '', label));
    addSeatRemoval(item, seat);
    return item;
  }
  function update(s: View) {
    connectionChanged(true);
    const mode = s.classMode!;
    if (!mode.relay && desk) { desk.dispose(); desk = undefined; }
    if (mode.mode !== 'rhythm-craft' || !mode.collective) {
      craftPlayer.stop();
      craftPlayBtn = undefined;
    }
    if (!init) {
      showingLive = onLive || location.pathname === '/' && (mode.mode === 'lobby' && !params.has('choose') || params.has('controls'));
      try {
        const navigation = performance.getEntriesByType('navigation')[0] as PerformanceNavigationTiming | undefined;
        const savedView = sessionStorage.getItem(viewKey);
        if (!onLive && navigation?.type === 'reload' && savedView) showingLive = savedView === 'live';
      } catch { /* A fresh navigation starts in preparation without hijacking it. */ }
      document.body.prepend(toolbar, results);
      menu.open = false;
      init = true;
    } else if (joined.textContent === '0 joined' && s.roster?.length) menu.open = false;
    const connected = s.roster!.filter(seat => seat.connected !== false).length;
    const offline = s.roster!.length - connected;
    joined.textContent = connected + ' connected' + (offline ? ' · ' + offline + ' offline' : '');
    currentActivity.textContent = 'Students · ' + (mode.paused ? 'Eyes up' : mode.mode === 'lobby' ? 'Waiting room' : classActivities[mode.mode].name + (mode.held ? '' : mode.collective || mode.mode === 'rhythm' ? ' · Live' : ' · Independent'));
    projectorState.textContent = 'Projector · ' + (mode.paused ? 'Eyes up' : mode.projectorDemo ? classActivities[mode.projectorDemo.activity].name + ' demo' : mode.mode === 'lobby' ? 'Join information' : mode.mode === 'rhythm' ? s.displaying === 'answer' ? 'Anonymous student response' : s.displaying === 'expected' ? 'Expected counts' : 'Rhythm' : mode.revealed ? 'Note answer' : classActivities[mode.mode].name);
    stopDemo.hidden = !mode.projectorDemo;
    pausedBanner.hidden = !mode.paused;
    pause.setAttribute('aria-pressed', String(mode.paused));
    lobbyInfo.hidden = mode.mode !== 'lobby';
    filters.node.hidden = !mode.collective || !!mode.relay;
    if (!filters.node.hidden) filters.update(s);
    const coordinated = !!mode.collective || mode.mode === 'rhythm';
    if (pendingLaunch && pendingLaunch.round !== s.round && coordinated) showingLive = true;
    if (mode.mode !== 'rhythm' && rhythmHost.firstChild) { disposeRhythm?.(); disposeRhythm = undefined; rhythmHost.replaceChildren(); }
    choose(showingLive, false);
    liveHeading.textContent = mode.mode === 'lobby' ? 'Waiting room' : classActivities[mode.mode].name;
    if (mode.mode === 'metronome' && mode.tools) liveHeading.append(' · ' + mode.tools.tempo + ' BPM');
    if (mode.mode === 'rhythm-craft' && mode.rhythmCraft) liveHeading.append(' · ' + describeRhythmCraft(mode.rhythmCraft));
    if (mode.independentRhythm) liveHeading.append(' · ' + shortLevelLabel(mode.independentRhythm.preferences.generation));
    liveHeading.hidden = onLive || !!mode.collective;
    notation.hidden = answered.hidden = summaryDetail.hidden = !mode.collective;
    list.hidden = mode.mode === 'rhythm';
    if (!mode.collective && mode.mode !== 'rhythm') {
      list.replaceChildren(...s.roster!.map(seat => rosterItem(seat, 'teacher-seat teacher-seat--' + responseStatus(seat, s), seat.name + ' · ' +
        (seat.connected === false ? 'Disconnected' : mode.mode === 'lobby' ? 'Connected'
          : updatingStatus(seat, s) ?? (seat.readiness === 'loading' ? 'Loading activity'
          : seat.readiness === 'choosing-range' ? 'Choosing range'
          : seat.readiness === 'working' ? 'Working' : seat.readiness === 'ready' ? 'Ready' : 'Connected')))));
    }
    joinInfo.textContent = mode.showJoin ? 'Hide join info' : 'Show join info';
    pause.textContent = 'Eyes up';
    projector.href = '/class/?room=' + code + '&display#' + s.projector;
    enabled.checked = mode.warmup;
    const note = updatingNote(s, () => { if (room.state && !room.ended) update(room.state); });
    if (updating.textContent !== note) updating.textContent = note;
    updating.hidden = !note;

    if (mode.relay) {
      summaryDetail.hidden = true;
      desk ??= survivalDesk(room, notation, answered, list);
      desk.update(s);
    } else if (mode.collective && mode.mode === 'rhythm-craft' && mode.rhythmCraft?.puzzle) {
      summaryDetail.hidden = true;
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
        header.append(el('h2', '', `${brandNames.craft} · ` + describeRhythmCraft(craft)), playBtn);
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
        if (!filters.matches(seat)) continue;
        const r = seat.response as RhythmCraftResult | undefined;
        let detail = updatingStatus(seat, s) ?? 'Still working';
        if (r && typeof r === 'object') {
          const pct = r.total > 0 ? Math.round((r.correct / r.total) * 100) : 0;
          const sec = Math.max(0, Math.round(r.activeMs / 1000));
          const time = sec >= 60 ? `${Math.floor(sec / 60)}m ${String(sec % 60).padStart(2, '0')}s` : `${sec}s`;
          const tries = r.attempts > 1 ? ` · Try ${r.attempts}` : '';
          detail = `${r.solved ? '✓ Solved' : 'Submitted'} · ${pct}% (${r.correct}/${r.total}) · ${time}${tries}`;
        }
        list.append(
          rosterItem(
            seat,
            'teacher-seat teacher-seat--' + responseStatus(seat, s),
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
        if (!p) notation.append(el('h2', '', `${brandNames.tunotes} Challenge results`));
        else {
          const staff = el('div', 'class-staff');
          staff.append(renderStaff(p.pitch, p.clef, p.key, p.keyless, p.signature), badge);
          notation.append(
            el('h2', '', 'Shared range · ' + mode.notes!.ranges[0]!.source.name),
            staff,
            button('Next note', () => room.send('nextNote', { prompt: p.id, round: s.round })),
            el('span', 'class-action-note', 'Next note clears these answers.'),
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
      if (p) {
        const correct = roster.filter(seat => seat.submitted && seat.response === p.answer).length;
        const submitted = roster.filter(seat => seat.submitted).length;
        summaryDetail.textContent = correct + ' correct · ' + (submitted - correct) + ' need review';
      } else if (mode.notes) summaryDetail.textContent = describeRules(mode.notes.rules);
      list.replaceChildren();
      for (const seat of roster) {
        if (!filters.matches(seat)) continue;
        const r = seat.response ?? seat.progress;
        const detail =
          typeof r === 'string' && p
            ? r + (r === p.answer ? ' · Correct' : ' · Incorrect')
            : r && typeof r === 'object' && 'range' in r
              ? r.range + ' · ' + r.correct + ' correct · ' + (r.attempts - r.correct) + ' incorrect' +
                (mode.notes?.rules.goal === 'target' ? ' · ' + (r.activeMs / 1000).toFixed(1) + 's elapsed' : '') +
                (seat.submitted ? ' · ' + (r.end === 'timeout' ? 'Time expired' : 'Complete') : ' · Working')
              : updatingStatus(seat, s) ?? (seat.readiness === 'loading' ? 'Loading activity'
                : seat.readiness === 'choosing-range' ? 'Choosing range'
                : seat.readiness === 'ready' ? 'Ready'
                : p ? 'Working' : 'Awaiting result');
        const rules = mode.notes?.rules;
        const goal = rules?.goal === 'target' && typeof r === 'object' && 'range' in r ? ' · Goal ' + r.correct + '/' + rules.target : '';
        const item = rosterItem(seat, 'teacher-seat teacher-seat--' + responseStatus(seat, s), seat.name + ' · ' + (seat.connected === false ?
          (seat.submitted || seat.progress ? detail + ' · ' : '') + 'Disconnected' : detail) + goal);
        list.append(item);
      }
    }
  }
  function syncShell() {
    const footer = app.querySelector('.suite-footer');
    if (footer) app.after(footer);
    const share = app.querySelector('.suite-header > .activity-share');
    if (share) menuBody.insertBefore(share, danger);
    const utilities = app.querySelector('.suite-header > .practice-utilities');
    if (utilities) menuBody.insertBefore(utilities, danger);
    if (params.has('game')) {
      menuBody.insertBefore(projector, danger);
      menuBody.insertBefore(context, danger);
    }
    choose(showingLive, false);
  }
  function dispose() {
    disposeRhythm?.();
    desk?.dispose();
    craftPlayer.stop();
    document.removeEventListener('visibilitychange', stopCraftWhenHidden);
    window.removeEventListener('pagehide', craftPlayer.stop);
    stopLaunchSummary?.();
    stopLaunchSummary = refreshLaunchSummary = undefined;
    app.inert = false;
    launchActions = liveActions = undefined;
    document.body.classList.remove('teacher-mode');
    delete document.body.dataset.teacherDelivery;
    delete document.body.dataset.teacherActivity;
    launchSlot?.remove();
  }
  return { toolbar, update, connectionChanged, syncShell, dispose };
}

const endedNoticeKey = 'tuno.class.ended-notice';
function classEndedToast(message: string) {
  const notice = el('p', 'class-toast', message);
  notice.setAttribute('role', 'status');
  document.body.append(notice);
  window.setTimeout(() => notice.remove(), 6500);
}

function lobbyPractice(notesArt?: () => HTMLImageElement, held = '') {
  const group = el('div', 'lobby-practice');
  const choose = link('', '/notes/?warmup=1&choose' + held);
  choose.classList.add('lobby-choice');
  if (notesArt) choose.append(notesArt());
  const copy = el('span', 'lobby-choice-copy');
  const action = el('span', 'lobby-action', 'Choose my notes');
  const arrow = el('span', '', ' →');
  arrow.setAttribute('aria-hidden', 'true');
  action.append(arrow);
  const detail = el('span', '', 'Pick your instrument and range.');
  copy.append(el('strong', '', 'Practice while you wait'), detail, action);
  choose.append(copy);
  group.append(choose);
  void connectNotesStore(localStorage, navigator.locks).then(session => {
    try {
      const selection = personalRange(session.store);
      if (!selection || !group.isConnected) return;
      const { name, range: pitches } = selection.source;
      detail.textContent = 'Saved: ' + name + ' · ' + pitches.join('–');
      const change = link('Change instrument or range', choose.href);
      change.classList.add('lobby-change');
      choose.href = '/notes/?warmup=1' + held;
      action.replaceChildren('Practice my notes', arrow);
      group.append(change);
    } finally { session.close(); }
  });
  return group;
}

export function startWithClass(mount: () => void | Promise<unknown>, notesArt?: () => HTMLImageElement) {
  const room = activeRoom();
  if (!room) {
    if (params.has('class-demo')) document.documentElement.dataset.classDemo = 'true';
    let endedNotice: string | null = null;
    try {
      endedNotice = sessionStorage.getItem(endedNoticeKey);
      if (endedNotice) sessionStorage.removeItem(endedNoticeKey);
    } catch { /* Solo activities also work without session storage. */ }
    if (endedNotice) classEndedToast(endedNotice);
    void mount();
    return;
  }
  room.receive = receiveActivity;
  const code = room.code,
    role = room.role;
  const liveUrl =
    '/rhythm/?room=' + code + (role === 'teacher' ? '&host' : role === 'projector' ? '&display' : '');
  const onLive = location.pathname === '/rhythm/' && params.get('room') === code;
  const join = new URL('/join/?room=' + code, location.href).href;
  let teacher: ReturnType<typeof teacherToolbar> | undefined;
  let demoFrame: HTMLIFrameElement | undefined, demoId = '';
  function clearDemo() { demoId = ''; demoFrame?.remove(); demoFrame = undefined; }
  function studentHeader(activity: string, name: string) {
    const actions = el('div');
    actions.append(el('span', 'student-room', name + ' · Room ' + code), leaveClassButton(() => room!.send('leaveClass')));
    const header = el('header', 'class-student-bar');
    header.append(shellBar(activity, actions, 'student'));
    return header;
  }
  let studentBar: HTMLElement | undefined;
  const projectorCount = el('span', 'projector-count');
  const lobbyCount = el('span', 'projector-count');
  const lobbyConnection = el('span');
  let projectorJoin: HTMLElement | undefined;
  let projectorControl: HTMLButtonElement | undefined;
  let lastShowJoin: boolean | undefined;
  const notice = el('p', 'class-connection', 'Connecting to class…');
  notice.setAttribute('role', 'status');
  document.body.prepend(notice);
  // For someone who warms up while held, and for a teacher tab that cannot show the activity.
  const heldBar = el('aside', 'class-held');
  let heldKey = '';
  let mounted = false,
    openRound: string | undefined,
    overlay: HTMLDialogElement | undefined,
    paused = false;
  let panel: HTMLElement | undefined,
    panelKey = '';
  const mountOnce = () => {
    if (!mounted) {
      mounted = true;
      const round = room.state?.round;
      void new Promise(resolve => resolve(mount())).then(() => {
        // Live Uno234 binds a new editor per round without remounting the suite.
        if (!onLive) reportStudentStatus('ready', round);
        if (role === 'projector' || params.has('embedded') || room.ended) return;
        const root = document.querySelector('#app, main')!;
        if (!root.querySelector('.suite-footer')) root.append(createAppFooter());
        teacher?.syncShell();
        const guide = teacher?.toolbar ?? studentBar;
        if (guide && !document.querySelector('canvas.landscape')) mountLandscape(guide);
      }).catch(error => {
        // Never leave a student in front of an empty page.
        console.error(error);
        if (role === 'teacher' || room.ended) return;
        reportStudentStatus('cannot-open', round);
        const message = el('p', '', 'This activity didn’t open. Refresh to try again. Your place in class is saved.');
        message.setAttribute('role', 'alert');
        // Its own element: the held bar goes away with the next message that is not held.
        const failed = el('section', 'class-held');
        failed.append(message, button('Refresh', () => location.reload(), true));
        if (role === 'student') { const solo = link('Open solo practice in a new tab', '/'); solo.target = '_blank'; solo.rel = 'noopener'; failed.append(solo); }
        document.querySelector('#app, main')?.replaceChildren(failed);
      });
    }
  };
  room.subscribe((event) => {
    if (event.kind === 'ended') {
      overlay?.close();
      clearDemo();
      teacher?.dispose();
      teacher?.toolbar.remove();
      document.querySelector('.class-round-results')?.remove();
      studentBar?.remove();
      projectorJoin?.remove();
      projectorControl?.remove();
      heldBar.remove();
      panel?.remove();
      if (event.removed) {
        location.replace('/join/?released');
        return;
      }
      if (event.left) {
        location.replace('/');
        return;
      }
      const last = room.state?.classMode;
      const independent = role === 'student' && mounted && !onLive && (!last?.collective || last.mode === 'rhythm-craft');
      if (independent) {
        if (paused) window.dispatchEvent(new Event('class-resume'));
        notice.remove();
        const brand = document.querySelector<HTMLElement>('.suite-header .brand');
        if (brand) {
          const header = brand.parentElement!;
          header.prepend(shellBar(brand, classEntry()));
        }
        classEndedToast('Class has ended. You can finish your current activity.');
      } else if (role === 'student' && last) {
        sessionStorage.setItem(endedNoticeKey, 'Class has ended. Choose an activity to continue.');
        location.replace(last.mode === 'rhythm' ? '/rhythm/' : last.mode === 'rhythm-craft' ? '/rhythm/?game=rhythm-craft' : last.collective ? '/notes/' : '/');
      } else if (!onLive || !mounted) {
        const root = document.querySelector<HTMLElement>('#app, main');
        if (root) root.hidden = false;
        document.querySelector('#app, main')?.replaceChildren();
        notice.hidden = false;
        notice.replaceChildren(el('span', '', 'Room ended or expired.'), ' ', link(`Return to ${brandNames.tuno}`, '/'));
        if (role === 'teacher') notice.append(' ', link(brandNames.board, '/board/'));
      }
      return;
    }
    if (event.kind === 'notice') {
      if (pendingLaunch) { pendingLaunch.status.textContent = ''; pendingLaunch.control.disabled = !room.connected; }
      pendingLaunch = undefined;
      teacher?.connectionChanged(room.connected);
      notice.hidden = false;
      notice.textContent = event.message;
      if (!room.connected) {
        lobbyConnection.textContent = 'Disconnected from room ' + code;
        // A separate tab without an opener starts solo without inheriting this room.
        const solo = link('Open solo practice in a new tab', '/');
        solo.target = '_blank';
        solo.rel = 'noopener';
        notice.append(' ', solo);
      }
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
    if (!mode.held) { heldKey = ''; heldBar.remove(); }
    if (role === 'teacher') {
      if (params.has('embedded') && (onLive || params.get('prepare') === code)) {
        if (mode.mode === 'rhythm') mountOnce();
        return;
      }
      teacher ??= teacherToolbar(room, join, onLive);
      teacher.update(s);
      if (mode.held && heldKey !== s.round) {
        heldKey = s.round;
        const message = el('p', '', `This tab needs a refresh to show ${classActivities[mode.held.mode].name}. Your class keeps going.`);
        message.setAttribute('role', 'status');
        heldBar.replaceChildren(message, button('Refresh', () => location.reload(), true));
        teacher.toolbar.after(heldBar);
      }
      if (pendingLaunch && s.round !== pendingLaunch.round) {
        pendingLaunch.control.disabled = false;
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
        projectorJoin.append(el('strong', 'class-code', code), projectorCount, qr(join), link(location.host + '/join', join));
        projectorControl = button('Join info', () => showJoin(!!projectorJoin!.hidden));
        projectorControl.classList.add('projector-toggle');
        document.body.append(projectorJoin, projectorControl);
      }
      function showJoin(show: boolean) {
        projectorJoin!.hidden = !show;
        projectorControl!.setAttribute('aria-expanded', String(show));
      }
      lobbyCount.textContent = projectorCount.textContent = s.connected === undefined ? '' : s.connected + ' connected';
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
    if (role === 'projector' && mode.projectorDemo) {
      if (paused) { overlay?.close(); paused = false; }
      const demo = mode.projectorDemo;
      if (demoId !== demo.id) {
        clearDemo(); demoId = demo.id;
        demoFrame = el('iframe', 'class-demo-display');
        demoFrame.title = 'Teacher demonstration · ' + classActivities[demo.activity].name;
        document.body.append(demoFrame);
        const frame = demoFrame;
        void projectorDemoUrl(demo).then(url => { if (demoId === demo.id) frame.src = url; }).catch(() => {
          if (demoId === demo.id) { clearDemo(); notice.hidden = false; notice.textContent = 'Demo could not be opened. Return to the class activity.'; }
        });
      }
      return;
    }
    clearDemo();
    const resumeScreen = () => {
      if (!paused) return;
      overlay?.close();
      paused = false;
      window.dispatchEvent(new Event('class-resume'));
    };
    if (mode.held?.refused) reportStudentStatus('cannot-open', s.round);
    const heldUrl = mode.held && launchUrl(mode.held.mode, s.round, liveUrl);
    if (heldUrl && !(waitsFor(s.round) && (panel || mounted || !reloaded()))) {
      if (!isHere(heldUrl)) location.replace(heldUrl.href);
      // Never take away an activity that is already open in this round. Live rhythm keeps one address for all rounds.
      else if (mounted && openRound === s.round) resumeScreen();
      else location.replace('/class/?room=' + code + (role === 'projector' ? '&display' : '') + '&held=' + s.round);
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
      const target = launchUrl(mode.mode, s.round, liveUrl);
      if (!isHere(target)) {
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
    resumeScreen();
    if (!waiting) {
      panel?.remove();
      if (role === 'student' && !studentBar) {
        studentBar = studentHeader(mode.mode === 'lobby' ? brandNames.tunotes : classActivities[mode.mode].name, s.name!);
        document.body.prepend(studentBar);
      }
      if (heldUrl && heldKey !== s.round) {
        heldKey = s.round;
        const { message, join } = heldInvitation(code, s, heldUrl);
        heldBar.replaceChildren(message, join);
        studentBar?.after(heldBar);
        updateInstalledCopy(heldUrl);
      }
      if (!heldUrl) openRound = s.round;
      mountOnce();
      return;
    }
    lobbyConnection.textContent = 'Connected to room ' + code;
    const key = [mode.mode, mode.warmup, s.name, heldUrl?.href].join('/');
    if (panelKey === key) return;
    panelKey = key;
    panel?.remove();
    panel = el('section', 'class-lobby');
    const root = document.querySelector('#app, main')!;
    const held = heldUrl && heldInvitation(code, s, heldUrl);
    if (heldUrl) updateInstalledCopy(heldUrl);
    if (role === 'projector') {
      if (mode.mode === 'challenge') panel.append(el('h2', '', `${brandNames.tunotes} Challenge`), el('p', '', describeRules(mode.notes!.rules)));
      else {
        panel.classList.add('projector-lobby');
        const heading = el('header', 'projector-heading');
        heading.append(el('h1', '', 'Join class'));
        const board = el('div', 'projector-board');
        board.append(
          el('h2', 'class-code', code),
          link(location.host + '/join', join),
          qr(join, 1024),
        );
        const note = el('div', 'class-held');
        if (held) note.append(held.message, held.join);
        panel.append(heading, board, held ? note : lobbyCount, createThemeControl());
        root.replaceChildren(panel);
        mountLandscape(heading);
        return;
      }
    } else {
      initTheme();
      panel.classList.add('student-lobby');
      const welcome = el('header');
      welcome.append(el('h1', '', 'You’re ' + s.name + '!'), held?.message ?? el('p', '', 'Your teacher’s activity will open here automatically.'));
      panel.append(welcome);
      if (held) panel.append(held.join);
      if (mode.warmup) panel.append(lobbyPractice(notesArt, held && '&held=' + s.round));
      panel.append(createThemeControl());
      const identity = el('footer');
      identity.append(lobbyConnection);
      panel.append(identity);
      studentBar ??= studentHeader('Lobby', s.name!);
      document.body.prepend(studentBar);
    }
    root.replaceChildren(panel, createAppFooter());
    if (studentBar && !document.querySelector('canvas.landscape')) mountLandscape(studentBar);
  });
}
