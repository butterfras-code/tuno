import { bindCountingAction } from '../count-writing/plan-editor.ts';
import { names as brandNames } from '../../shared/brand/names.ts';
import { confirmClassAction, leaveClassButton } from '../../shared/classroom/dialog.ts';
import { classEntry, registerLiveAction, setClassActivity } from '../../shared/classroom/suite.ts';
import { button, el, row } from '../../shared/ui/components.ts';
import type { CountingAnswer } from '../../music/counting/answer.ts';
import { canonical } from '../../shared/sharing/activity-link.ts';
import { generateExercise } from './shared/generation.ts';
import { shortLevelLabel } from './shared/teaching-presets.ts';
import type { RhythmActivity } from './sharing.ts';
import { classroomScore } from './classroom-score.ts';

import { teacherScreen } from './classroom-teacher.ts';

import { activeRoom, createRoom, namespace, isRhythmRound, reportStudentStatus, type RoundView } from '../../shared/classroom/connection.ts';
export type { View } from '../../shared/classroom/connection.ts';
const params = new URLSearchParams(location.search);
export const preparing = params.get('prepare');
export const pendingKey = (code: string) => namespace(code) + 'settings';
const roomUrl = (code: string, suffix = '') => '/rhythm/?room=' + encodeURIComponent(code) + suffix;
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
            const exercise = capture();
            sessionStorage.setItem(pendingKey(preparing), JSON.stringify(exercise.preferences));
            const round = activeRoom()?.state?.round;
            sessionStorage.setItem(namespace(preparing) + 'preview', JSON.stringify({round, exercise: {
              score: generateExercise(exercise.preferences.generation), preferences: exercise.preferences
            }}));
            location.assign(roomUrl(preparing, params.has('embedded') ? '&host&embedded' : '&host'));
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
  return classEntry(async () => {
    const code = await createRoom(capture());
    location.assign(roomUrl(code, '&host'));
  });
}
export function openClassroom(target = document.querySelector<HTMLElement>('#app')!, code = params.get('room'), embedded = false) {
  if (code === null) return false;
  const main = el('main', 'rhythm-app class-room'),
    panel = el('section', 'card activity-surface');
  const title = el('h1', '', brandNames.rhythm),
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
  target.replaceChildren(main);
  if (embedded || params.has('embedded')) main.classList.add('class-room-embedded');
  if (!/^[A-Z2-9]{6}$/.test(code)) {
    notice.textContent = 'Invalid room code.';
    return true;
  }
  const connection = activeRoom()!;
  const role = connection.role, key=namespace(code);
  main.dataset.role = role;
  const studentActions = el('div', 'class-student-actions');
  if (role === 'student') {
    notice.setAttribute('aria-atomic', 'true');
    studentActions.append(controls, notice);
    panel.append(studentActions);
    identity.classList.add('class-student-identity');
    identity.title = 'Tell your teacher this class name if you need help.';
  }
  if (role !== 'student') panel.insertBefore(notice, scoreArea);
  let state: RoundView | undefined, connected = false;
  let score: ReturnType<typeof classroomScore> | undefined,
    signature = '';
  let pending: string | undefined;
  let timeout: number | undefined;
  let unconfirmed = false;
  let previousDraft = false;
  const fingerprint = (answer?: CountingAnswer | null) => JSON.stringify(canonical(answer ?? null));
  function settle(failed = false) {
    clearTimeout(timeout);
    pending = undefined;
    unconfirmed = failed;
  }
  const draftKey = key + 'draft';
  const cursorKey = key + 'cursor';
  if (role === 'student') scoreArea.addEventListener('focusin', (event) => {
    const id = event.target instanceof HTMLElement && event.target.dataset.countId;
    if (id && state?.open) sessionStorage.setItem(cursorKey, JSON.stringify({round:state.round, id}));
  });
  const draft = () =>
    JSON.parse(sessionStorage.getItem(draftKey) ?? 'null') as { round: string; answer: CountingAnswer } | null;
  function send(action: string, extra = {}) {
    if (!connection.send(action, extra)) notice.textContent = 'Disconnected. Request was not sent.';
  }
  let serverOffset = 0;
  function tick() {
    const frozen = state?.classMode?.remainingMs;
    if ((!state?.deadline && frozen == null) || !state?.open) {
      clock.textContent = role === 'teacher' ? 'Off' : '';
      return;
    }
    const seconds = Math.max(0, Math.ceil((frozen ?? (state.deadline! - Date.now() - serverOffset)) / 1000));
    clock.textContent = seconds
      ? Math.floor(seconds / 60) + ':' + String(seconds % 60).padStart(2, '0')
      : 'Time’s up';
  }
  const timer = setInterval(tick, 250);
  function receipt() {
    if (!state || !score) return;
    const current = fingerprint(score.answer());
    const received = current === fingerprint(state.accepted);
    let tone = 'ready', label = 'Submit', message = 'Ready to submit';
    if (!connected) {
      tone = 'retry';
      message = 'Offline · Draft kept here. Reconnecting to check receipt…';
    } else if (!state.open) {
      tone = 'closed';
      message = received ? 'Submissions closed · Teacher received this answer'
        : state.accepted ? 'Submissions closed · Teacher received an earlier answer only'
        : 'Submissions closed · No answer received';
    } else if (pending) {
      tone = 'sending';
      label = 'Sending…';
      message = current === pending ? 'Waiting for confirmation' : 'Sending earlier answer · New edits not sent';
    } else if (unconfirmed) {
      tone = 'retry';
      label = 'Retry';
      message = 'Receipt unconfirmed · Your work is here';
    } else if (received) {
      tone = 'received';
      label = 'Sent';
      message = 'Received by teacher';
    } else if (state.accepted) {
      tone = 'edited';
      label = 'Send changes';
      message = 'Changes not sent';
    } else if (previousDraft) {
      message = 'New round · Previous draft no longer available';
    }
    // Keep keyboard focus and Left Arrow available while suppressing repeat sends.
    controls.hidden = !state.open;
    submit.setAttribute('aria-disabled', String(!connected || !state.open || !!pending || tone === 'received'));
    submit.classList.toggle('control--primary', tone !== 'received' && !pending);
    if (submit.textContent !== label) submit.textContent = label;
    studentActions.dataset.receipt = tone;
    if (notice.textContent !== message) notice.textContent = message;
  }
  const submit = button('Submit', () => {
    if (!state?.open || !score || !connected || submit.getAttribute('aria-disabled') === 'true') return;
    const answer = score.answer();
    sessionStorage.setItem(draftKey, JSON.stringify({ round: state.round, answer }));
    previousDraft = false;
    pending = fingerprint(answer);
    if (!connection.send('submit', { answer, revision: state.revision })) settle(true);
    else timeout = window.setTimeout(() => { settle(true); receipt(); }, 10000);
    receipt();
  });
  bindCountingAction(submit, () => score?.refocus());
  const prepared = el('section', 'class-prepared');
  const preparedScore = el('div');
  const previewKey = key + 'preview';
  let staged: RhythmActivity | undefined;
  let stagedScore: ReturnType<typeof classroomScore> | undefined;
  function previewNext(exercise: RhythmActivity) {
    staged = exercise;
    stagedScore?.destroy();
    stagedScore = classroomScore(exercise, null, false, true, () => {});
    preparedScore.replaceChildren(stagedScore.passage);
    prepared.hidden = false;
    sessionStorage.setItem(previewKey, JSON.stringify({round: state!.round, exercise}));
  }
  const nextPreferences = () => JSON.parse(sessionStorage.getItem(pendingKey(code!)) ?? 'null') ?? state!.exercise.preferences;
  function generateNext() {
    const preferences = nextPreferences();
    return { score: generateExercise(preferences.generation), preferences };
  }
  async function launchNext() {
    const round = state!.round;
    if ((state!.open || state!.roster?.some(seat => seat.submitted)) &&
      !await confirmClassAction('Start next round?',
        'Everyone gets the new rhythm. This clears all responses and previews from this round. Unsent edits cannot be submitted later.',
        'Start next round', 'transition')) return;
    send('next', { round, exercise: staged ?? generateNext(), closeCurrent: true });
  }
  prepared.hidden = true;
  prepared.append(el('h2', '', 'Next rhythm · Private preview'), preparedScore, row(button('Start with class', launchNext, true), el('span', 'class-action-note', 'Starts a new round and clears current responses.')));
  let teacher: ReturnType<typeof teacherScreen> | undefined;
  function render(s: RoundView) {
    const previous = state;
    serverOffset = s.now - Date.now();
    state = s;
    if (!previous && role === 'teacher' && !embedded && !s.classMode) setClassActivity('rhythm', () => state!.exercise);
    tick();
    phase.textContent = s.open ? 'Round open' : 'Round closed';
    if (role !== 'student') identity.textContent = 'Room ' + code;
    else if (s.classMode) identity.hidden = true;
    else if (!previous) identity.replaceChildren(s.name!, leaveClassButton(() => connection.send('leaveClass')));
    const revisionChanged = previous && s.round === previous.round && s.revision !== previous.revision;
    if (role === 'student') {
      // Timer and pause broadcasts carry the old revision while a send is outstanding.
      if (previous?.round !== s.round || !s.open || revisionChanged) settle();
      const local = draft();
      // A draft matching the *previous* answer may be a new edit made during the send.
      if (previous?.round !== s.round) previousDraft = !!local && local.round !== s.round;
      if (local && (local.round !== s.round ||
        ((!previous || revisionChanged) && fingerprint(local.answer) === fingerprint(s.accepted)))) {
        sessionStorage.removeItem(draftKey);
      }
    }
    const view = role === 'teacher' ? s.preview : s.projected;
    const nextSignature = role === 'teacher' ? s.round : JSON.stringify([s.round, s.open, view]);
    if (nextSignature !== signature) {
      signature = nextSignature;
      score?.destroy();
      const answer =
        role === 'student'
          ? (draft()?.answer ?? s.accepted)
          : role === 'projector' && s.projected?.kind === 'expected'
            ? 'expected'
            : view?.answer;
      score = classroomScore(
        s.exercise,
        answer ?? null,
        role === 'student' && s.open,
        role === 'projector' && !answer,
        (value) => {
          previousDraft = false;
          reportStudentStatus('working', s.round);
          sessionStorage.setItem(draftKey, JSON.stringify({ round: s.round, answer: value }));
          receipt();
        },
        submit,
      );
      scoreArea.replaceChildren(score.passage);
      if (role === 'student' && s.open && !s.classMode?.paused) {
        const cursor = JSON.parse(sessionStorage.getItem(cursorKey) ?? 'null');
        score.focusInitial(cursor?.round === s.round ? cursor.id : undefined);
      }
    } else if (role === 'student' && revisionChanged && !draft() && s.accepted) {
      score!.setAnswer(s.accepted);
    }
    if (role === 'teacher') {
      if (!teacher) {
        teacher = teacherScreen(code!, new URL(roomUrl(code!),location.href).href, roomUrl(code!,'&display')+'#'+s.projector,clock,{
          send,
          configure: () => {
            if (!sessionStorage.getItem(pendingKey(code!))) sessionStorage.setItem(pendingKey(code!),JSON.stringify(state!.exercise.preferences));
            const target = new URL('/rhythm/', location.href);
            target.searchParams.set('prepare', code!);
            if (params.has('embedded')) target.searchParams.set('embedded', '');
            target.hash = 'settings';
            location.assign(target.href);
          },
          next: launchNext,
          generate: () => previewNext(generateNext()),
          level: () => shortLevelLabel(nextPreferences().generation),
        });
        if (s.classMode) {
          registerLiveAction(teacher.primary);
          teacher.header.querySelector('.teacher-header-tools')?.remove();
          teacher.header.classList.add('teacher-suite-heading');
        }
        title.replaceWith(teacher.header);
        panel.replaceChildren(scoreArea,controls,notice);
        controls.append(teacher.controls, prepared);
      }
      if (previous?.round !== s.round) {
        staged = undefined;
        stagedScore?.destroy();
        prepared.hidden = true;
        const saved = JSON.parse(sessionStorage.getItem(previewKey) ?? 'null');
        if (saved?.round === s.round) previewNext(saved.exercise);
        else sessionStorage.removeItem(previewKey);
      }
      if (s.preview && s.preview.id !== previous?.preview?.id) score!.setAnswer(s.preview.answer);
      scoreArea.style.setProperty('--teacher-score-width',s.exercise.score.measures.length * 30 + 'rem');
      scoreArea.classList.toggle('without-preview',!s.preview);
      teacher.update(s);
      notice.textContent = '';
      return;
    }
    if (s.classMode && role === 'student') home.hidden = true;
    if (role === 'student') {
      if (!controls.contains(submit)) controls.replaceChildren(submit);
      if (previous?.open !== s.open) {
        submit.nextElementSibling?.remove();
        if (s.open) controls.append(button('Erase', () => score?.erase()));
      }
      receipt();
      // A paused round can already have a score behind the Eyes up dialog.
      if (s.open && !s.classMode?.paused && !s.accepted &&
          (previous?.round !== s.round || previous.classMode?.paused)) {
        reportStudentStatus(draft() ? 'working' : 'ready', s.round);
      }
      return;
    }
    const joinLink = el('a','',location.host + (s.classMode ? '/join' : location.pathname));
    joinLink.href = s.classMode ? '/join/?room='+code : roomUrl(code!);
    if (!s.classMode) instructions.replaceChildren('Enter the room code at ',joinLink);
    else identity.hidden = true;
    notice.textContent = s.projected?.kind === 'expected' ? 'Expected counts' : '';
  }
  function finish() {
    settle();
    teacher?.primary.remove();
    teacher?.header.replaceWith(title);
    clearInterval(timer);
    home.hidden = false;
    stagedScore?.destroy();
    score?.destroy();
    scoreArea.replaceChildren();
    controls.replaceChildren();
    roster.replaceChildren();
    instructions.replaceChildren();
    phase.replaceChildren();
    clock.replaceChildren();
    identity.textContent = 'Room ' + code;
    notice.textContent = 'Room ended or expired.';
  }
  const unsubscribe = connection.subscribe((event) => {
    if (event.kind === 'ended') { finish(); return; }

    if (event.kind === 'state') {
      if (!isRhythmRound(event.state)) return;
      if (!connected && event.state.accepted && fingerprint(score?.answer()) === fingerprint(event.state.accepted)) settle();
      connected = true;
      controls.inert = false;
      render(event.state);
    } else {
      connected = connection.connected;
      controls.inert = !connected;
      if (role === 'student' && state) {
        if (pending) settle(true);
        receipt();
      } else notice.textContent = event.message;
    }
  });
  return () => { settle(); unsubscribe(); teacher?.primary.remove(); clearInterval(timer); stagedScore?.destroy(); score?.destroy(); main.remove(); };
}
