import { button, el, field, row } from '../../shared/ui/components.ts';
import type { CountingAnswer } from '../../music/counting/answer.ts';
import { canonical } from '../../shared/sharing/activity-link.ts';
import { generateExercise } from './shared/generation.ts';
import type { RhythmActivity } from './sharing.ts';
import { classroomScore } from './classroom-score.ts';

import { teacherScreen } from './classroom-teacher.ts';

export interface View {
  projectedName?: string;
  now: number;
  revision?: number;
  displaying?: string;
  round: string;
  exercise: RhythmActivity;
  open: boolean;
  deadline: number | null;
  role: 'teacher' | 'student' | 'projector';
  name?: string;
  accepted?: CountingAnswer;
  projector?: string;
  preview?: { id: string; name: string; answer: CountingAnswer };
  projected?: { kind: 'rhythm' | 'expected' | 'answer'; answer?: CountingAnswer };
  roster?: { name: string; submitted: number }[];
}
const params = new URLSearchParams(location.search);
const namespace = (code: string) => 'uno234.room.' + code + '.';
export const preparing = params.get('prepare');
export const pendingKey = (code: string) => namespace(code) + 'settings';
const roomUrl = (code: string, suffix = '') => location.pathname + '?room=' + encodeURIComponent(code) + suffix;
function credential(key: string) {
  let value = sessionStorage.getItem(key);
  if (!value) {
    value = crypto.randomUUID();
    sessionStorage.setItem(key, value);
  }
  return value;
}
// Reopening a join link in another tab of the same browser restores its seat.
async function studentCredential(key: string) {
  return navigator.locks.request(key, () => {
    const prefix = 'uno234.seat.';
    for (const k of Object.keys(localStorage).filter((k) => k.startsWith(prefix))) {
      if (Number(localStorage.getItem(k)?.split('/')[0]) <= Date.now()) localStorage.removeItem(k);
    }
    const seatKey = prefix + key,
      saved = localStorage.getItem(seatKey);
    if (saved) return saved.split('/')[1]!;
    const token = crypto.randomUUID();
    localStorage.setItem(seatKey, Date.now() + 8 * 3600_000 + '/' + token);
    return token;
  });
}
class RoomError extends Error {
  status: number;
  constructor(status: number, message: string) {
    super(message);
    this.status = status;
  }
}
async function request(code: string, action: string, token: string, body?: unknown) {
  const response = await fetch('/class-api/' + code + '/' + action, {
    method: 'POST',
    headers: { Authorization: 'Bearer ' + token, 'Content-Type': 'application/json' },
    body: JSON.stringify(body ?? {}),
  });
  if (!response.ok)
    throw new RoomError(
      response.status,
      response.status === 410
        ? 'Room ended or expired.'
        : response.status === 409
          ? 'Room or code unavailable.'
          : response.status === 403
            ? 'This browser does not have access to this view.'
            : 'Classroom service unavailable. Check your connection.',
    );
}
export function classroomEntry(capture: () => RhythmActivity) {
  const box = el('section', 'class-entry'),
    status = el('span');
  status.setAttribute('role', 'status');
  if (preparing) {
    box.append(
      button(
        'Use settings for next round',
        () => {
          try {
            sessionStorage.setItem(pendingKey(preparing), JSON.stringify(capture().preferences));
            location.assign(roomUrl(preparing, '&host'));
          } catch (error) {
            status.textContent = (error as Error).message;
          }
        },
        true,
      ),
      status,
    );
    return box;
  }
  const start = button('Start a class room', async () => {
    start.disabled = true;
    try {
      const alphabet = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789';
      const code =
        sessionStorage.getItem('uno234.creating') ??
        Array.from(crypto.getRandomValues(new Uint8Array(6)), (n) => alphabet[n % 32]).join('');
      sessionStorage.setItem('uno234.creating', code);
      await request(code, 'create', credential(namespace(code) + 'teacher'), capture());
      sessionStorage.removeItem('uno234.creating');
      location.assign(roomUrl(code, '&host'));
    } catch (error) {
      if (error instanceof RoomError && [409, 410].includes(error.status))
        sessionStorage.removeItem('uno234.creating');
      status.textContent = (error as Error).message;
      start.disabled = false;
    }
  });
  const dialog = el('dialog', 'class-join-dialog');
  const heading = el('h2', '', 'Join a class room');
  heading.id = 'class-join-heading';
  dialog.setAttribute('aria-labelledby', heading.id);
  const form = el('form');
  const input = el('input', 'control');
  input.maxLength = 6;
  input.required = true;
  input.pattern = '[A-Za-z2-9]{6}';
  input.title = 'Enter the six-character room code.';
  input.autocapitalize = 'characters';
  input.autocomplete = 'off';
  input.spellcheck = false;
  input.autofocus = true;
  const submit = button('Join', undefined, true);
  submit.type = 'submit';
  form.append(heading, field('Room code (6 characters)', input), row(button('Cancel', () => dialog.close()), submit));
  form.onsubmit = (event) => {
    event.preventDefault();
    location.assign(roomUrl(input.value.toUpperCase()));
  };
  const open = button('Join room', () => {
    form.reset();
    dialog.showModal();
    input.focus();
  });
  open.setAttribute('aria-haspopup', 'dialog');
  dialog.append(form);
  box.append(row(start, open), status, dialog);
  return box;
}
export function openClassroom() {
  const code = params.get('room');
  if (code === null) return false;
  const main = el('main', 'rhythm-app class-room'),
    panel = el('section', 'card activity-surface');
  const title = el('h1', '', 'Uno234'),
    identity = el('h2'),
    clock = el('strong'),
    phase = el('span');
  const notice = el('p', '', 'Connecting…');
  notice.setAttribute('role', 'status');
  const scoreArea = el('div'),
    controls = el('div', 'class-controls'),
    roster = el('div'),
    instructions = el('p');
  const home = el('a', '', 'Solo practice');
  home.href = location.pathname;
  panel.append(identity, row(phase, clock), instructions, scoreArea, controls, roster, notice);
  main.append(title, panel, home);
  document.querySelector('#app')!.replaceChildren(main);
  if (!/^[A-Z2-9]{6}$/.test(code)) {
    notice.textContent = 'Invalid room code.';
    return true;
  }
  const role = params.has('display') ? 'projector' : params.has('host') ? 'teacher' : 'student';
  const key = namespace(code),
    authKey = key + role;
  if (role === 'projector' && location.hash) {
    sessionStorage.setItem(authKey, location.hash.slice(1));
    history.replaceState(null, '', location.pathname + location.search);
  }
  main.dataset.role = role;
  if (role !== 'student') panel.insertBefore(notice, scoreArea);
  let token = sessionStorage.getItem(authKey);
  if (role !== 'student' && !token) {
    notice.textContent = 'Open the room on the browser that started it.';
    return true;
  }
  let socket: WebSocket | undefined,
    state: View | undefined,
    connected = false,
    ended = false,
    retry = 500;
  let score: ReturnType<typeof classroomScore> | undefined,
    signature = '',
    sending = false;
  const draftKey = key + 'draft';
  const draft = () =>
    JSON.parse(sessionStorage.getItem(draftKey) ?? 'null') as { round: string; answer: CountingAnswer } | null;
  function send(action: string, extra = {}) {
    if (connected && socket?.readyState === WebSocket.OPEN)
      socket.send(JSON.stringify({ action, round: state!.round, ...extra }));
    else notice.textContent = 'Disconnected. Request was not sent.';
  }
  let serverOffset = 0;
  function tick() {
    if (!state?.deadline || !state.open) {
      clock.textContent = role === 'teacher' ? 'Off' : '';
      return;
    }
    const seconds = Math.max(0, Math.ceil((state.deadline - Date.now() - serverOffset) / 1000));
    clock.textContent = seconds
      ? Math.floor(seconds / 60) + ':' + String(seconds % 60).padStart(2, '0')
      : 'Time’s up';
  }
  const timer = setInterval(tick, 250);
  function receipt() {
    if (!connected) return;
    const changed =
      draft() && JSON.stringify(canonical(score?.answer())) !== JSON.stringify(canonical(state?.accepted ?? null));
    notice.textContent = sending
      ? 'Submitting…'
      : changed
        ? 'Unsent edits. These changes have not been accepted.'
        : state?.accepted
          ? 'Submission received.'
          : 'No submission received yet.';
  }
  const submit = button(
    'Submit',
    () => {
      if (!connected) {
        receipt();
        return;
      }
      sessionStorage.setItem(draftKey, JSON.stringify({ round: state!.round, answer: score!.answer() }));
      sending = true;
      submit.disabled = true;
      receipt();
      send('submit', { answer: score!.answer(), revision: state!.revision });
    },
    true,
  );
  let teacher: ReturnType<typeof teacherScreen> | undefined;
  function render(s: View) {
    const previous = state;
    serverOffset = s.now - Date.now();
    state = s;
    tick();
    phase.textContent = s.open ? 'Round open' : 'Round closed';
    identity.textContent = role === 'student' ? s.name! : 'Room ' + code;
    let lost = false;
    if (role === 'student' && draft() && draft()!.round !== s.round) {
      lost =
        !previous ||
        JSON.stringify(canonical(previous.accepted ?? null)) !== JSON.stringify(canonical(draft()!.answer));
      sessionStorage.removeItem(draftKey);
    }
    const currentDraft = role === 'student' ? draft() : null;
    const revisionChanged = previous && s.round === previous.round && s.revision !== previous.revision;
    if (
      revisionChanged &&
      currentDraft &&
      JSON.stringify(canonical(currentDraft.answer)) === JSON.stringify(canonical(previous.accepted))
    ) {
      sessionStorage.removeItem(draftKey);
    }
    const view = role === 'teacher' ? s.preview : s.projected;
    const nextSignature = role === 'teacher' ? s.round : JSON.stringify([s.round, s.open, view]);
    if (nextSignature !== signature || (role === 'student' && revisionChanged && !draft())) {
      signature = nextSignature;
      score?.destroy();
      const answer =
        role === 'student'
          ? (draft()?.answer ?? s.accepted)
          : s.projected?.kind === 'expected'
            ? 'expected'
            : view?.answer;
      score = classroomScore(
        s.exercise,
        answer ?? null,
        role === 'student' && s.open,
        role === 'projector' && !answer,
        (value) => {
          sessionStorage.setItem(draftKey, JSON.stringify({ round: s.round, answer: value }));
          receipt();
        },
      );
      scoreArea.replaceChildren(score.passage);
    }
    if (role === 'teacher') {
      if (!teacher) {
        teacher = teacherScreen(code!, new URL(roomUrl(code!),location.href).href, roomUrl(code!,'&display')+'#'+s.projector,clock,{
          send,
          configure: () => {
            if (!sessionStorage.getItem(pendingKey(code!))) sessionStorage.setItem(pendingKey(code!),JSON.stringify(state!.exercise.preferences));
            location.assign(location.pathname+'?prepare='+code+'#settings');
          },
          next: () => {
            const preferences: RhythmActivity['preferences'] = JSON.parse(sessionStorage.getItem(pendingKey(code!)) ?? 'null') ?? state!.exercise.preferences;
            send('next',{exercise:{score:generateExercise(preferences.generation),preferences}});
          }
        });
        title.replaceWith(teacher.header);
        panel.replaceChildren(scoreArea,controls,notice);
        controls.append(teacher.controls);
      }
      if (s.preview && s.preview.id !== previous?.preview?.id) score!.setAnswer(s.preview.answer);
      scoreArea.style.setProperty('--teacher-score-width',s.exercise.score.measures.length * 30 + 'rem');
      scoreArea.classList.toggle('without-preview',!s.preview);
      teacher.update(s);
      notice.textContent = '';
      return;
    }
    if (role === 'student') {
      controls.replaceChildren();
      submit.disabled = !s.open || sending;
      controls.append(submit);
      if (s.open) controls.append(button('Erase', () => score?.erase()));
      receipt();
      if (lost) notice.textContent = 'New round. Receipt of the previous draft could not be confirmed.';
      return;
    }
    const joinLink = el('a','',location.host + location.pathname);
    joinLink.href = roomUrl(code!);
    instructions.replaceChildren('Enter the room code at ',joinLink);
    notice.textContent = s.projected?.kind === 'expected' ? 'Expected counts' : s.projected?.kind === 'answer' ? 'Anonymous response' : '';
  }
  function finish() {
    ended = true;
    teacher?.header.replaceWith(title);
    clearInterval(timer);
    score?.destroy();
    scoreArea.replaceChildren();
    controls.replaceChildren();
    roster.replaceChildren();
    instructions.replaceChildren();
    phase.replaceChildren();
    clock.replaceChildren();
    identity.textContent = 'Room ' + code;
    if (role === 'student') localStorage.removeItem('uno234.seat.' + authKey);
    for (const k of [authKey, draftKey, pendingKey(code!)]) sessionStorage.removeItem(k);
    notice.textContent = 'Room ended or expired.';
  }
  async function connect() {
    try {
      if (role === 'student' && !token) token = await studentCredential(authKey);
      await request(code!, role === 'student' ? 'join' : 'resume', token!);
      const url = new URL('/class-api/' + code + '/live', location.href);
      url.protocol = location.protocol === 'https:' ? 'wss:' : 'ws:';
      socket = new WebSocket(url, ['room', token!]);
      socket.onmessage = (e) => {
        const data = JSON.parse(e.data);
        if (data.role && data.role !== role) {
          ended = true;
          socket?.close();
          notice.textContent = 'Open the link for your room role.';
          return;
        }
        if (data.error) {
          sending = false;
          submit.disabled = !state?.open;
          notice.textContent = data.error;
          return;
        }
        connected = true;
        sending = false;
        retry = 500;
        controls.inert = false;
        render(data);
      };
      socket.onclose = (e) => {
        if (e.code === 4001) finish();
        else reconnect();
      };
    } catch (error) {
      if (error instanceof RoomError && error.status === 410) finish();
      else if (error instanceof RoomError && [403, 409].includes(error.status))
        notice.textContent = error.status === 409 ? 'Room is full.' : error.message;
      else reconnect();
    }
  }
  function reconnect() {
    if (ended) return;
    connected = false;
    sending = false;
    controls.inert = true;
    notice.textContent = 'Disconnected. Draft kept on this device. Reconnecting to verify receipt…';
    setTimeout(connect, retry);
    retry = Math.min(15000, retry * 2);
  }
  void connect();
  return true;
}
