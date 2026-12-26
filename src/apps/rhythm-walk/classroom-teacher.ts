import { names as brandNames } from '../../shared/brand/names.ts';
import { addSeatRemoval, teacherRosterFilters, responseStatus } from '../../shared/classroom/teacher-roster.ts';
import { button, el, row } from '../../shared/ui/components.ts';
import { endRoomButton } from '../../shared/classroom/dialog.ts';
import { participating } from '../../shared/classroom/connection.ts';
import type { View } from './classroom.ts';

function disclosure(label: string, content: HTMLElement) {
  const details = el('details', 'teacher-menu');
  const summary = el('summary', 'control', label);
  details.append(summary, content);
  details.onkeydown = (event) => {
    if (event.key === 'Escape' && details.open) {
      details.open = false;
      summary.focus();
    }
  };
  return { details, summary };
}

export function teacherScreen(
  code: string,
  join: string,
  displayUrl: string,
  clock: HTMLElement,
  actions: {
    send: (command: string, extra?: object) => void;
    configure: () => void;
    next: () => void;
    generate: () => void;
    /** Names the rhythms that the next round will use. */
    level: () => string;
  },
) {
  const header = el('header', 'teacher-header'),
    tools = el('div', 'teacher-header-tools');
  const display = el('a', 'control projector-link', 'Open projector');
  display.href = displayUrl;
  display.target = '_blank';
  display.rel = 'noopener';
  const link = el('a', '', join);
  link.href = join;
  const copyStatus = el('span');
  copyStatus.setAttribute('role', 'status');
  const copy = button('Copy join link', async () => {
    try {
      await navigator.clipboard.writeText(join);
      copyStatus.textContent = 'Copied.';
    } catch {
      copyStatus.textContent = 'Select the join link above to copy it.';
    }
  });
  const end = endRoomButton(() => actions.send('end'));
  const joinInfo = el('div', 'teacher-menu-body');
  joinInfo.append(el('strong', '', 'Join link'), link, row(copy, copyStatus), end);
  const room = disclosure('Room ' + code, joinInfo);
  tools.append(room.details, display);
  header.append(el('h1', '', brandNames.rhythm), tools);

  const controls = el('div', 'teacher-controls');
  const roster = el('div', 'teacher-roster');
  roster.id = 'class-roster';
  roster.hidden = false;
  const progress = button('', () => {
    roster.hidden = !roster.hidden;
    filters.node.hidden = roster.hidden;
    progress.setAttribute('aria-expanded', String(!roster.hidden));
  });
  progress.classList.add('teacher-disclosure');
  progress.setAttribute('aria-controls', roster.id);
  progress.setAttribute('aria-expanded', 'true');
  const random = button('Pick random', () => actions.send('random'));
  const choices = el('div', 'teacher-menu-body');
  const timer = disclosure('Timer', choices);
  timer.summary.append(' · ', clock);
  const durations = new Map<number, HTMLButtonElement>();
  for (const [seconds, label] of [
    [0, 'Off'],
    [30, '30 sec'],
    [60, '1 min'],
    [120, '2 min'],
  ] as const) {
    const option = button(label, () => {
      actions.send('setTimer', { seconds });
      timer.details.open = false;
      timer.summary.focus();
    });
    durations.set(seconds, option);
    choices.append(option);
  }
  const extend = button('+30 sec', () => actions.send('time', { seconds: 30 }));
  const waiting = el('strong', 'teacher-waiting', 'Waiting for students');
  const primary = button(
    '',
    () => {
      if (current.open) actions.send('close');
      else actions.next();
    },
    true,
  );
  primary.classList.add('round-action');
  const consequence = el('small');
  consequence.id = 'round-action-detail';
  primary.setAttribute('aria-describedby', consequence.id);
  const prepare = button('Change settings', actions.configure);
  const generate = button('Generate preview', actions.generate);
  const toolbar = el('div', 'teacher-toolbar');
  toolbar.append(row(progress, random), row(timer.details, extend, waiting, primary));
  const privateLabel = el('strong'),
    share = button('Show on projector', () => actions.send('show', { preview: current.preview?.id }));
  const preview = row(privateLabel, el('span', '', 'Select the student again to see their latest answer.'), share);
  const projected = el('span'),
    rhythm = button('Return to rhythm', () => actions.send('rhythm'));
  const expected = button('Reveal expected counts', () => actions.send('expected'));
  const discussion = row(projected, rhythm, expected);
  const filters = teacherRosterFilters(() => update(current));
  preview.classList.add('teacher-projector-preview');
  discussion.classList.add('teacher-projector-status');
  const group = (label: string, className: string, ...children: HTMLElement[]) => {
    const section = el('section', 'teacher-control-group ' + className);
    section.setAttribute('aria-label', label);
    section.append(el('h2', '', label), ...children);
    return section;
  };
  const responses = group('Responses', 'teacher-responses', toolbar, filters.node, roster);
  const projector = group('Projector', 'teacher-projection', discussion, preview);
  const next = group('Next exercise', 'teacher-next-exercise', row(prepare, generate));
  next.append(el('p', 'teacher-next-hint', 'Generate a private preview without changing student screens.'));
  const level = el('p', 'teacher-next-hint');
  next.append(level);
  controls.append(responses, projector, next);
  const seats = new Map<string, HTMLButtonElement>();
  let current: View;

  function update(state: View) {
    const members = state.roster!,
      count = members.filter((m) => m.submitted).length;
    // Join information is available on demand; it never covers the teaching controls.
    current = state;
    level.textContent = `Next round: ${actions.level()}.`;
    filters.update(state);
    filters.node.hidden = roster.hidden;
    const total = members.filter(participating).length;
    progress.textContent = count + ' of ' + total + ' submitted';
    progress.hidden = !members.length;
    random.hidden = !count;
    waiting.hidden = !!members.length;
    primary.hidden = !members.length && state.open;
    const label = state.open ? 'Close submissions' : 'Start next round';
    primary.setAttribute('aria-label', label);
    consequence.textContent = state.open ? `${count}/${total} in · Locks answers` : `Clears ${count} response${count === 1 ? '' : 's'}`;
    if (primary.firstChild?.textContent !== label) primary.replaceChildren(label, consequence);
    primary.disabled = !!state.classMode?.paused;
    const timed = !!state.deadline || state.classMode?.remainingMs != null;
    timer.details.hidden = !state.open || !members.length;
    for (const [seconds, option] of durations) {
      option.disabled = !!state.classMode?.paused;
      option.setAttribute('aria-pressed', String(seconds === (state.timerSeconds ?? 0)));
    }
    extend.hidden = timer.details.hidden || !timed || !!state.classMode?.paused;

    privateLabel.textContent = state.preview ? 'Private preview · ' + state.preview.name : '';
    share.title = 'Show this response anonymously. Other student screens do not change.';
    preview.hidden = !state.preview;
    projected.textContent =
      'Showing · ' +
      (state.displaying === 'answer'
        ? (state.projectedName ?? 'Anonymous response')
        : state.displaying === 'expected'
          ? 'Expected counts'
          : 'Rhythm');
    rhythm.hidden = state.displaying === 'rhythm';
    expected.hidden = state.open || state.displaying === 'expected';
    const present = new Set(members.map(member => member.id ?? member.name));
    for (const [key, item] of seats) {
      if (present.has(key)) continue;
      item.parentElement!.remove();
      seats.delete(key);
    }
    for (const member of members) {
      const key = member.id ?? member.name;
      let item = seats.get(key);
      if (!item) {
        item = button('', () => actions.send('preview', { name: member.name }));
        const row = el('div', 'teacher-response-row');
        row.append(item);
        addSeatRemoval(row, member);
        roster.append(row);
        seats.set(key, item);
      }
      const status = member.submitted ? (member.correct ? '✓ Correct' : '× Incorrect')
        : member.readiness === 'loading' ? 'Loading activity'
        : member.readiness === 'choosing-range' ? 'Choosing range'
        : member.readiness === 'ready' ? 'Ready' : 'Working';
      item.textContent = member.name + ' · ' + (member.connected === false ?
        (member.submitted ? status + ' · ' : '') + 'Disconnected' : status);
      item.disabled = !member.submitted;
      item.parentElement!.hidden = !filters.matches(member);
      item.className = 'control teacher-seat teacher-seat--' + responseStatus(member, state);
    }
  }
  return { header, controls, primary, update };
}
