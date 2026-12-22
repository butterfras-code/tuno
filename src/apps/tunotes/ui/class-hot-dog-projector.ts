import { portrait } from '../../../official/shared/ui/buddies.ts';
import squirrel from '../../../official/assets/character/squirrel-badge.svg';
import { buddies } from '../../../shared/theme/buddy.ts';
import { clubs, clockText } from '../../../shared/classroom/teams.ts';
import { relayClick } from '../../../shared/classroom/relay-click.ts';
import type { activeRoom, RelayView } from '../../../shared/classroom/connection.ts';
import { el } from '../../../shared/ui/components.ts';
export type Room = NonNullable<ReturnType<typeof activeRoom>>;
export function badge(i: number) {
  const badge = el('img', 'ts-badge');
  badge.alt = '';
  badge.src = i === 5 ? squirrel : portrait(buddies[i]!, true);
  return badge;
}
export function beatBar() {
  const bar = el('div', 'ts-beats');
  bar.ariaLabel = 'Four beats';
  for (let n = 1; n <= 4; n++) bar.append(el('b', '', String(n)));
  return bar;
}
export function syncPulse(
  room: Room,
  bar: HTMLElement,
  time: HTMLElement,
  update: (r: RelayView, now: number) => void,
) {
  const refresh = () => {
    const state = room.state,
      r = state?.classMode?.relay;
    if (!r || !state) return;
    const live = room.connected && !state.classMode?.paused && !document.hidden;
    const now = state.now + (live ? performance.now() - room.receivedAtMonotonic : 0);
    const beat =
      live && r.phase === 'playing' && r.opens ? Math.floor(((now - r.opens) * r.bpm) / 60000) : -1;
    Array.from(bar.children).forEach((b, i) => b.classList.toggle('hit', i === beat));
    const value = !room.connected
      ? 'Reconnecting…'
      : state.classMode?.paused
        ? 'Paused'
        : r.phase === 'ready'
          ? 'Team Survival'
          : r.phase === 'over'
            ? 'Final'
            : clockText(r.stop - now);
    if (time.textContent !== value) time.textContent = value;
    update(r, now);
  };
  const off = room.subscribe(refresh);
  const timer = setInterval(refresh, 40);
  document.addEventListener('visibilitychange', refresh);
  return () => {
    clearInterval(timer);
    off();
    document.removeEventListener('visibilitychange', refresh);
  };
}
export function result(r: RelayView) {
  if (!r.leaders.length) return 'Round complete';
  if (r.leaders.length > 3) return 'Shared victory · ' + r.leaders.length + ' teams';
  return (r.leaders.length > 1 ? 'Shared win · ' : 'Winner · ') + r.leaders.map((i) => clubs[i]).join(' + ');
}
export function classHotDogProjector(home: HTMLElement, room: Room) {
  const wall = el('section', 'ts-wall'),
    clock = el('div', 'ts-dial'),
    time = el('strong'),
    bar = beatBar(),
    tempo = el('b'),
    title = el('span'),
    lead = el('div', 'ts-lead'),
    audio = relayClick(room);
  clock.append(title, time, bar, tempo);
  wall.append(clock, lead, audio.control);
  title.setAttribute('role', 'status');
  home.replaceChildren(wall);
  let previous: RelayView | undefined;
  const stop = syncPulse(room, bar, time, (r) => {
    if (r === previous) return;
    previous = r;
    const over = r.phase === 'over',
      ready = r.phase === 'ready';
    title.textContent = ready ? 'Get ready' : over ? 'Round complete' : 'Team Survival';
    tempo.textContent = r.bpm + ' BPM' + (r.bpm < 180 ? '  ·  +5 / lap' : '');
    lead.textContent = ready
      ? 'Teams form when the teacher starts'
      : over
        ? result(r) + ' · ' + r.reason
        : (r.leaders.length === 1 ? clubs[r.leaders[0]!] + ' leads' : 'Tied for first') +
          ' · Fewest missing, then points';
    const count = r.sides.length;
    wall.dataset.count = String(count);
    for (const [i, t] of r.sides.entries()) {
      let tile = wall.querySelector<HTMLElement>('.ts-team[data-team="' + i + '"]');
      if (!tile) {
        tile = el('article', 'ts-team');
        tile.dataset.team = String(i);
        const half = Math.ceil(count / 2);
        tile.style.gridColumn = i < half ? '1' : '3';
        tile.style.gridRow = String((i % half) + 1);
        tile.append(
          badge(i),
          el('strong', '', clubs[i]),
          el('b'),
          el('span'),
          el('small'),
          el('div', 'ts-pips'),
        );
        wall.append(tile);
      }
      tile.classList.toggle('leader', r.leaders.includes(i));
      tile.classList.toggle('gone', !t.alive);
      tile.children[2]!.textContent = t.eligible + '/' + t.size + ' in';
      tile.children[3]!.textContent = over || !t.alive ? '' : (t.active ?? 'Still in');
      tile.children[4]!.textContent = (t.next ? 'Next · ' + t.next + ' · ' : '') + t.points + ' pts';
      tile.children[5]!.replaceChildren(
        ...Array.from({ length: t.size }, (_, j) => el('i', j < t.eligible ? 'filled' : '')),
      );
    }
  });
  return () => {
    stop();
    audio.dispose();
  };
}
