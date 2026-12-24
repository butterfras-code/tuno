import { button, el, field } from '../ui/components.ts';
import type { activeRoom, View } from './connection.ts';
import { relayClick } from './relay-click.ts';
import { clubs, clockText } from './teams.ts';
import { teamCount, type Player } from './survival.ts';
import { addSeatRemoval, updatingStatus } from './teacher-roster.ts';

const labels = {
  playing: 'Playing',
  waiting: 'In rotation',
  recovering: 'Doghouse',
  earned: 'Earned return',
  returning: 'Back in line',
  out: 'Sidelines',
};

// Preserve focus and open select menus across individual answer acknowledgments.
// The teacher sees a summary at each handoff and private progress in between.
export function survivalDesk(
  room: NonNullable<ReturnType<typeof activeRoom>>,
  notation: HTMLElement,
  answered: HTMLElement,
  list: HTMLUListElement,
) {
  const audio = relayClick(room);
  const returns = el('select');
  for (const n of [0, 1, 2, 3]) returns.add(new Option(String(n), String(n)));
  let readyRound: string | undefined;
  returns.ariaLabel = 'Doghouse returns';
  const allowance = field('Doghouse returns', returns);
  const rules = el(
    'p',
    '',
    'One point per correct answer. A miss takes you out. With returns on, five correct notes bring you back. Last team standing wins. After five minutes, fewest missing wins, then points.',
  );
  const start = button(
    'Start relay',
    () => room.send('relayStart', { round: room.state!.round, cap: Number(returns.value) }),
    true,
  );
  const again = button(
    'Rematch',
    () => {
      const s = room.state!,
        mode = s.classMode!;
      room.send('launch', {
        activity: 'hot-dog',
        collective: true,
        round: s.round,
        settings: mode.arcade,
        rangePolicy: mode.rangePolicy,
      });
    },
    true,
  );
  const board = el('div', 'survival-summary'),
    message = el('span');
  const heading = el('h2', '', 'Team Survival');
  notation.replaceChildren(heading, rules, allowance, start, board, audio.control, again, message);
  const items = new Map<string, HTMLLIElement>();
  list.replaceChildren();
  function update(s: View) {
    const mode = s.classMode!,
      relay = mode.relay!,
      roster = s.roster!;
    const ready = relay.phase === 'ready',
      over = relay.phase === 'over';
    // A version-one lesson can disable the Doghouse. Never overwrite a
    // teacher's selection when more students arrive or become ready.
    if (ready && readyRound !== s.round) {
      readyRound = s.round;
      const settings = mode.arcade as import('../../apps/tunotes/arcade-sharing.ts').RelaySettings;
      returns.value = settings.doghouse === false ? '0' : '3';
    }
    const connected = roster.filter((seat) => seat.connected);
    const n = connected.filter((seat) => relay.ready.includes(seat.name)).length;
    heading.textContent = ready && n > 1 ? 'Team Survival · ' + teamCount(n) + ' teams' : 'Team Survival';
    start.disabled = mode.paused || n < 2;
    start.hidden = rules.hidden = allowance.hidden = !ready;
    audio.control.hidden = over;
    board.hidden = ready;
    again.hidden = message.hidden = !over;
    message.textContent = over ? ' Ready again to reshuffle teams.' : '';
    const players = Object.values(relay.roster ?? {});
    const count = (status: Player['status']) => players.filter((p) => p.status === status).length;
    if (ready) answered.textContent = n + ' ready · ' + connected.length + ' joined';
    else if (over)
      answered.textContent = [relay.leaders.map((i) => clubs[i]).join(' + '), relay.reason]
        .filter(Boolean)
        .join(' · ');
    else
      answered.textContent = [
        clockText(relay.stop - s.now),
        relay.bpm + ' BPM',
        count('playing') + ' playing',
        count('recovering') + ' recovering',
        count('earned') + count('returning') + ' earned',
        count('out') + ' sidelines',
        roster.length - connected.length + ' offline',
      ].join(' · ');
    board.replaceChildren(
      ...relay.sides.map((t) =>
        el(
          'strong',
          '',
          (relay.leaders.includes(t.id) ? '★ ' : '') +
            clubs[t.id] +
            ' · ' +
            t.eligible +
            '/' +
            t.size +
            ' in · ' +
            t.points +
            ' pts',
        ),
      ),
    );
    const remaining = new Set<string>();
    for (const seat of roster) {
      const key = seat.id ?? seat.name;
      remaining.add(key);
      let row = items.get(key);
      if (!row) {
        row = el('li');
        row.append(el('span'));
        addSeatRemoval(row, seat);
        items.set(key, row);
        list.append(row);
      }
      const p = relay.roster?.[seat.name];
      const check = !over && p?.status === 'recovering' && (p.errors >= 3 || s.now - p.last >= 45000);
      let status = 'Watching';
      if (ready) status = relay.ready.includes(seat.name) ? 'Ready' : 'Getting ready';
      if (p)
        status =
          clubs[p.team]!.split(' ').at(-1) +
          ' · ' +
          (over
            ? p.points + ' pts'
            : labels[p.status] + (p.status === 'recovering' ? ' ' + p.progress + '/5' : ''));
      if (!over) status = updatingStatus(seat, s) ?? status;
      if (!seat.connected) status = 'Disconnected';
      const label = seat.name + ' · ' + (check ? 'Check · ' : '') + status;
      if (row.firstElementChild!.textContent !== label) row.firstElementChild!.textContent = label;
      row.classList.toggle('survival-check', check);
    }
    for (const [key, row] of items)
      if (!remaining.has(key)) {
        row.remove();
        items.delete(key);
      }
  }
  return { update, dispose: audio.dispose };
}
