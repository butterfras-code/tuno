import { button, el } from '../ui/components.ts';
import type { View } from './connection.ts';

type Seat = NonNullable<View['roster']>[number];
export function responseStatus(seat: Seat, state: View): 'correct' | 'review' | 'working' | 'offline' | 'received' {
  if (seat.connected === false) return 'offline';
  if (!seat.submitted) return 'working';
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
  for (const [key, label] of [['all', 'All'], ['correct', 'Correct'], ['review', 'Needs review'], ['received', 'Received'], ['working', 'Working'], ['offline', 'Offline']]) {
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
      const label = {all:'All',correct:'Correct',review:'Needs review',received:'Received',working:'Working',offline:'Offline'}[key];
      control.textContent = label + ' · ' + total;
      control.hidden = key === 'received' ? state.classMode?.mode !== 'challenge' : ['correct','review'].includes(key) && state.classMode?.mode === 'challenge';
      control.setAttribute('aria-pressed', String(selected === key));
    }
  }
  return { node, update, matches: (seat: Seat) => selected === 'all' || responseStatus(seat, current) === selected };
}
