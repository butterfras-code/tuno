import { classMenu } from '../ui/shell.ts';
import { activeRoom, createRoom, remember } from './connection.ts';
import { lessonEditor, preparingLesson } from './lesson-editor.ts';
import { joinActions } from './dialog.ts';
import type { ClassActivity } from './activities.ts';
import { button, el, field } from '../ui/components.ts';
import '../../apps/rhythm-craft/blueprint.css';
import './suite.css';

const params = new URLSearchParams(location.search);
const warmupKey = 'tuno.class.warmup';

export const endedNoticeKey = 'tuno.class.ended-notice';
export function classEndedToast(message: string) {
  const notice = el('p', 'class-toast', message);
  notice.setAttribute('role', 'status');
  document.body.append(notice);
  window.setTimeout(() => notice.remove(), 6500);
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

export interface TeacherActivityOptions {
  host?: HTMLElement;
  demo?: () => void;
  endDemo?: () => void;
  prepare?: () => void;
  commit?: () => void | Promise<void>;
}

type Runtime = typeof import('./room-runtime.ts');
let runtime: Runtime | undefined;
let pendingLiveAction: HTMLButtonElement | undefined;
let pendingActivity: { id: ClassActivity | null; capture?: (collective?: boolean) => unknown; options: TeacherActivityOptions } | undefined;

export function registerLiveAction(action: HTMLButtonElement) {
  if (runtime) runtime.registerActiveLiveAction(action);
  else pendingLiveAction = action;
}

export const refreshClassLaunch = () => runtime?.refreshActiveClassLaunch();

export function setClassActivity(id: ClassActivity | null, capture?: (collective?: boolean) => unknown, options: TeacherActivityOptions = {}) {
  const room = activeRoom();
  if (!room && preparingLesson) return lessonEditor(id, capture);
  if (runtime) return runtime.setActiveClassActivity(id, capture, options);
  if (room?.role === 'teacher') pendingActivity = { id, capture, options };
}

/** A page left open during an update can ask for a file the new version no longer has. Say so; never leave the page empty. */
export function needsRefresh(place: Element | null, text: string) {
  const message = el('p', '', text);
  message.setAttribute('role', 'alert');
  const notice = el('section', 'class-held');
  notice.append(message, button('Refresh', () => location.reload(), true));
  place?.replaceChildren(notice);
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
  void import('./room-runtime.ts').then(mod => {
    runtime = mod;
    mod.runActiveRoom(room, mount, notesArt);
    if (pendingLiveAction) {
      mod.registerActiveLiveAction(pendingLiveAction);
      pendingLiveAction = undefined;
    }
    if (pendingActivity) {
      const { id, capture, options } = pendingActivity;
      pendingActivity = undefined;
      mod.setActiveClassActivity(id, capture, options);
    }
  }, error => {
    console.error(error);
    needsRefresh(document.querySelector('#app, main'), 'This page didn’t open. Refresh to try again. Your place in class is saved.');
  });
}
