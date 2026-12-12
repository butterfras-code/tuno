import { names as brandNames } from '../../shared/brand/names.ts';
import { confirmClassAction, joinActions, leaveClassButton } from '../../shared/classroom/dialog.ts';
import { setClassActivity } from '../../shared/classroom/suite.ts';
import { button, el, field, row } from '../../shared/ui/components.ts';
import type { CountingAnswer } from '../../music/counting/answer.ts';
import { canonical } from '../../shared/sharing/activity-link.ts';
import { generateExercise } from './shared/generation.ts';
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
  const start = button('Start a class room', async () => {
    start.disabled = true;
    try {
      const code = await createRoom(capture());
      location.assign(roomUrl(code, '&host'));
    } catch (error) {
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
  form.append(
    heading,
    field('Room code (6 characters)', input),
    joinActions(form, dialog, 'Join', projector =>
      location.assign(roomUrl(input.value.toUpperCase(), projector ? '&display' : ''))),
  );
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
    studentActions.append(controls, notice);
    panel.append(studentActions);
    identity.classList.add('class-student-identity');
    identity.title = 'Tell your teacher this class name if you need help.';
  }
  if (role !== 'student') panel.insertBefore(notice, scoreArea);
  let state: RoundView | undefined, connected = false;
  let score: ReturnType<typeof classroomScore> | undefined,
    signature = '',
    sending = false;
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
  submit.addEventListener('keydown', event => {
    if (event.key === 'ArrowLeft') {
      event.preventDefault();
      score?.focusLast();
    }
  });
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
  function generateNext() {
    const preferences = JSON.parse(sessionStorage.getItem(pendingKey(code!)) ?? 'null') ?? state!.exercise.preferences;
    return { score: generateExercise(preferences.generation), preferences };
  }
  async function launchNext() {
    const round = state!.round;
    if (state!.open && !await confirmClassAction('Start next round?', 'Current submissions will close. Everyone receives the new rhythm.', 'Start next round')) return;
    send('next', { round, exercise: staged ?? generateNext(), closeCurrent: true });
  }
  prepared.hidden = true;
  prepared.append(el('h2', '', 'Next rhythm · Private preview'), preparedScore, button('Start with class', launchNext, true));
  let teacher: ReturnType<typeof teacherScreen> | undefined;
  function render(s: RoundView) {
    const previous = state;
    serverOffset = s.now - Date.now();
    state = s;
    if (!previous && role === 'teacher' && !embedded && !s.classMode) setClassActivity('rhythm', () => state!.exercise);
    tick();
    phase.textContent = s.open ? 'Round open' : 'Round closed';
    if (role !== 'student') identity.textContent = 'Room ' + code;
    else if (!previous) identity.replaceChildren(s.name!, leaveClassButton(() => connection.send('leaveClass')));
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
        });
        if (s.classMode) {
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
      submit.disabled = !s.open || sending;
      if (previous?.open !== s.open) {
        submit.nextElementSibling?.remove();
        if (s.open) controls.append(button('Erase', () => score?.erase()));
      }
      receipt();
      if (lost) notice.textContent = 'New round. Receipt of the previous draft could not be confirmed.';
      return;
    }
    const joinLink = el('a','',location.host + (s.classMode ? '/join' : location.pathname));
    joinLink.href = s.classMode ? '/join/?room='+code : roomUrl(code!);
    if (!s.classMode) instructions.replaceChildren('Enter the room code at ',joinLink);
    else identity.hidden = true;
    notice.textContent = s.projected?.kind === 'expected' ? 'Expected counts' : '';
  }
  function finish() {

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
    sending = false;
    if (event.kind === 'state') {
      if (!isRhythmRound(event.state)) return;
      connected = true;
      controls.inert = false;
      render(event.state);
    } else {
      connected = connection.connected;
      controls.inert = !connected;
      submit.disabled = !state?.open;
      notice.textContent = event.message;
    }
  });
  return () => { unsubscribe(); clearInterval(timer); stagedScore?.destroy(); score?.destroy(); main.remove(); };
}
