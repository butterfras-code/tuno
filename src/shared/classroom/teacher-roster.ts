import { button, el } from '../ui/components.ts';
import { confirmClassAction } from './dialog.ts';
import { activeRoom, type View } from './connection.ts';

type Seat = NonNullable<View['roster']>[number];
export function addSeatRemoval(row: HTMLElement, seat: Seat) {
  if (!seat.id) return; // Older Workers do not provide a removal handle.
  const remove = button('Remove', async () => {
    const room = activeRoom();
    if (room?.role !== 'teacher' || !room.state) return;
    const round = room.state.round;
    if (await confirmClassAction('Remove ' + seat.name + '?',
      'This clears their spot and current response. They can join again with the room code.', 'Remove')) {
      room.send('removeStudent', { id: seat.id, round });
    }
  });
  remove.setAttribute('aria-label', 'Remove ' + seat.name);
  remove.classList.add('teacher-remove');
  row.append(remove);
}

const patience = 5000;
let round = '', noticed = new Map<string, number>(), later: ReturnType<typeof setTimeout> | undefined;
const updates = (seat: Seat) => seat.connected !== false && !seat.submitted && (!!seat.held || seat.readiness === 'cannot-open');
/** Why this seat is not playing yet, when the reason is its page. A page normally updates itself in a moment. */
export function updatingStatus(seat: Seat, state: View) {
  if (seat.submitted || seat.connected === false) return;
  if (seat.readiness === 'cannot-open') return 'Couldn’t open it';
  if (!seat.held) return;
  return state.round === round && Date.now() - (noticed.get(seat.name) ?? Date.now()) >= patience ? 'Needs a refresh' : 'Updating page';
}
/** One line for the teacher about pages that are not ready. Call it before updatingStatus. It asks for one more update when the wording is due to change. */
export function updatingNote(state: View, refresh: () => void) {
  if (state.round !== round) { round = state.round; noticed = new Map(); }
  const seats = (state.roster ?? []).filter(seat => updates(seat));
  for (const seat of seats) if (!noticed.has(seat.name)) noticed.set(seat.name, Date.now());
  clearTimeout(later);
  if (!seats.length || state.classMode?.held) return '';
  const slow = seats.filter(seat => updatingStatus(seat, state) !== 'Updating page').length;
  if (slow < seats.length) later = setTimeout(refresh, patience + 50);
  const people = (count: number) => count === 1 ? '1 student' : count + ' students';
  const relay = state.classMode?.relay;
  return (slow ? people(slow) + (slow === 1 ? ' needs' : ' need') + ' to refresh the page. ' : people(seats.length) + (seats.length === 1 ? ' is' : ' are') + ' updating. ') +
    (relay?.phase === 'ready' ? 'If you start now, they join the next relay.' : relay?.phase === 'playing' ? 'Teammates take their turns.' : 'Everyone else can play.');
}

export function responseStatus(seat: Seat, state: View): 'updating' | 'correct' | 'review' | 'working' | 'offline' | 'received' | 'getting-ready' | 'ready' {
  if (seat.connected === false) return 'offline';
  if (!seat.submitted && (seat.held || seat.readiness === 'cannot-open')) return 'updating';
  if (!seat.submitted) return seat.readiness === 'loading' || seat.readiness === 'choosing-range' ? 'getting-ready' : seat.readiness === 'ready' ? 'ready' : 'working';
  if (state.classMode?.mode === 'rhythm-craft') return typeof seat.response === 'object' && 'solved' in seat.response && seat.response.solved ? 'correct' : 'review';
  if (state.classMode?.mode === 'challenge') return 'received';
  const answer = state.classMode?.prompt?.answer;
  return (answer ? seat.response === answer : seat.correct) ? 'correct' : 'review';
}
export function teacherRosterFilters(changed: () => void) {
  const node = el('div', 'teacher-roster-filters');
  node.setAttribute('aria-label', 'Filter student responses');
  let selected = 'all';
  let current: View;
  const controls = new Map<string, HTMLButtonElement>();
  for (const [key, label] of [['all', 'All'], ['review', 'Needs review'], ['getting-ready', 'Getting ready'], ['updating', 'Updating'], ['ready', 'Ready'], ['working', 'Working'], ['offline', 'Offline'], ['correct', 'Correct'], ['received', 'Received']]) {
    const control = button(label!, () => { selected = key!; update(current); changed(); });
    controls.set(key!, control); node.append(control);
  }
  function update(state: View) {
    current = state;
    const seats = state.roster ?? [];
    const statuses = seats.map(seat => responseStatus(seat, state));
    if (selected !== 'all' && !statuses.includes(selected as ReturnType<typeof responseStatus>)) selected = 'all';
    for (const [key, control] of controls) {
      const total = key === 'all' ? seats.length : statuses.filter(status => status === key).length;
      const label = {all:'All',correct:'Correct',review:'Needs review',received:'Received',working:'Working',offline:'Offline','getting-ready':'Getting ready',updating:'Updating',ready:'Ready'}[key];
      control.textContent = label + ' · ' + total;
      const irrelevant = key === 'received' ? state.classMode?.mode !== 'challenge' : ['correct','review'].includes(key) && state.classMode?.mode === 'challenge';
      control.hidden = irrelevant || key !== 'all' && total === 0;
      control.setAttribute('aria-pressed', String(selected === key));
    }
  }
  return { node, update, matches: (seat: Seat) => selected === 'all' || responseStatus(seat, current) === selected };
}
