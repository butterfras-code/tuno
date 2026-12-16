import { names as brandNames } from '../../../shared/brand/names.ts';
import type { activeRoom, RelayView } from '../../../shared/classroom/connection.ts';
import { relayClick } from '../../../shared/classroom/relay-click.ts';
import { el } from '../../../shared/ui/components.ts';
import { createArcadeArtwork } from '../../../shared/ui/arcade-artwork.ts';
import { renderStaff } from './staff.ts';
import './class-hot-dog-projector.css';

/** Passive presentation adapter for the universal classroom projector session. */
export function classHotDogProjector(home: HTMLElement, room: NonNullable<ReturnType<typeof activeRoom>>) {
  const round = room.state!.round;
  const node = el('section', 'relay-scoreboard');
  node.setAttribute('aria-label', `${brandNames.relay} Relay scoreboard`);
  const header = el('header', 'relay-board-heading');
  const title = el('h1', '', `${brandNames.relay} Relay`), phase = el('strong', 'relay-board-phase');
  header.append(createArcadeArtwork('hot-dog'), title, phase);
  const player = el('h2', 'relay-board-player');
  const cue = el('strong', 'relay-board-cue');
  const meter = el('div', 'relay-board-meter');
  meter.setAttribute('role', 'progressbar'); meter.setAttribute('aria-label', 'Turn time remaining');
  meter.setAttribute('aria-valuemin', '0'); meter.setAttribute('aria-valuemax', '4');
  const bar = el('div'); meter.append(bar);
  const staff = el('div', 'relay-board-staff');
  const waiting = el('div', 'relay-board-waiting');
  const podium = el('ol', 'relay-board-podium'); podium.setAttribute('aria-label', 'Final podium');
  const stage = el('div', 'relay-board-stage'); stage.append(staff, waiting, podium);
  const upcoming = el('ol', 'relay-board-next'); upcoming.setAttribute('aria-label', 'Upcoming players');
  const tempo = el('strong'), progression = el('span'), competitors = el('strong'), doghouse = el('span');
  const stats = el('div', 'relay-board-stats'); stats.append(tempo, progression, competitors, doghouse);
  const notice = el('p', 'relay-board-announcement'); notice.setAttribute('role', 'status');
  const sound = relayClick(room);
  const footer = el('footer', 'relay-board-footer'); footer.append(notice, sound.control);
  node.append(header, player, cue, meter, stage, upcoming, stats, footer);
  // Keep the suite-owned controls and listeners, but let the scoreboard
  // lay them out alongside its sound control and notation.
  const toggle = document.querySelector<HTMLButtonElement>('.projector-toggle');
  const join = document.querySelector<HTMLElement>('.projector-join');
  if (toggle) footer.append(toggle);
  home.replaceChildren(node);
  if (join) home.append(join);
  let previous: RelayView | undefined, drawn = '', timeline = -1, opening = 0;
  let animation = 0, announcementTimer: number | undefined, disposed = false, lastCount = '';
  const live = () => room.connected && !room.state?.classMode?.paused && !document.hidden;
  function announce(text: string) {
    clearTimeout(announcementTimer);
    notice.textContent = text;
    node.classList.remove('relay-board-celebrate');
    void node.offsetWidth;
    node.classList.add('relay-board-celebrate');
    announcementTimer = window.setTimeout(() => { notice.textContent = ''; node.classList.remove('relay-board-celebrate'); }, 3500);
  }
  function tick() {
    animation = 0;
    const r = room.state?.classMode?.relay;
    if (disposed || !r || room.state?.round !== round) return;
    const elapsed = performance.now() - opening;
    const duration = 60000 / r.bpm;
    const running = live() && r.phase === 'playing' && !!r.opens;
    const left = running ? Math.max(0, Math.min(4, 4 - Math.floor(elapsed / duration))) : 4;
    const label = !room.connected ? 'Reconnecting' : room.state?.classMode?.paused ? 'Eyes up' :
      r.phase === 'ready' ? 'Waiting for the class' : r.phase === 'over' ? 'Podium' :
      !running || elapsed < 0 ? 'Get ready' : left > 0 ? String(left) : 'Handoff';
    if (label !== lastCount) {
      lastCount = label; cue.textContent = label;
      meter.setAttribute('aria-valuenow', String(left));
      meter.setAttribute('aria-valuetext', `${left} beats remaining`);
    }
    bar.style.transform = `scaleX(${running ? Math.max(0, Math.min(1, 1 - elapsed / (4 * duration))) : 1})`;
    meter.hidden = !['cue', 'playing'].includes(r.phase);
    // Clear the visual at the deadline, during disconnect and when pausing. Only
    // authoritative state can install the next prompt; the display never cues it.
    staff.hidden = !live() || !r.note || !['cue', 'playing'].includes(r.phase) || running && elapsed >= 4 * duration;
    if (running && elapsed < 4 * duration) animation = requestAnimationFrame(tick);
  }
  function update() {
    cancelAnimationFrame(animation); animation = 0;
    const s = room.state, r = s?.classMode?.relay;
    if (!s || !r || s.round !== round) return;
    node.dataset.phase = r.phase;
    node.dataset.championship = String(r.championship && r.phase !== 'ready');
    if (r.phase === 'playing' && r.opens && timeline !== r.turn) {
      timeline = r.turn;
      opening = room.receivedAtMonotonic + r.opens - s.now;
    }
    phase.textContent = r.phase === 'ready' ? 'Class relay' : r.phase === 'over' ? 'Final results' :
      r.championship ? `Championship · Round ${r.cycle}` : `Round ${r.cycle}`;
    player.textContent = r.phase === 'ready' ? `${r.ready.length} ready to play` : r.phase === 'over' ?
      r.remaining[0] ? `${r.remaining[0]} wins!` : 'Round finished' : `${r.active ?? 'Next player'} has ${brandNames.character}`;
    player.title = player.textContent;
    const key = `${r.turn}/${r.phase === 'over' || r.phase === 'ready' ? r.phase : 'prompt'}`;
    if (key !== drawn) {
      drawn = key; staff.replaceChildren();
      if (r.note && ['cue', 'playing'].includes(r.phase)) {
        const n = r.note;
        staff.append(renderStaff(n.pitch, n.clef, n.key, n.keyless, n.signature));
        staff.dataset.turn = String(r.turn);
      } else delete staff.dataset.turn;
    }
    waiting.hidden = r.phase !== 'ready';
    if (!waiting.hidden) {
      waiting.replaceChildren(createArcadeArtwork('hot-dog'), el('p', '', `Four beats. One note. Keep ${brandNames.character} moving!`));
      const names = el('p', 'relay-board-ready-names', r.ready.slice(0, 9).join(' · ') + (r.ready.length > 9 ? ` · +${r.ready.length - 9} more` : ''));
      waiting.append(names);
    }
    podium.hidden = r.phase !== 'over';
    if (!podium.hidden) {
      const placed: (string | undefined)[] = r.remaining.length ? r.placements : [undefined, ...r.placements];
      podium.replaceChildren(...[0, 1, 2].map(i => {
        const item = el('li'); item.dataset.place = String(i + 1);
        item.append(el('strong', '', ['1st', '2nd', '3rd'][i]), el('span', '', placed[i] ?? '—'));
        return item;
      }));
    }
    upcoming.hidden = !['cue', 'playing'].includes(r.phase);
    upcoming.replaceChildren(...(r.upcoming ?? [r.next].filter((name): name is string => !!name)).map((name, i) => {
      const item = el('li'); item.append(el('span', '', i === 0 ? 'Up next' : `Then ${i + 1}`), el('strong', '', name));
      item.title = name; return item;
    }));
    tempo.textContent = r.phase === 'ready' ? 'Ready, class?' : `${r.bpm} BPM`;
    progression.textContent = r.phase === 'ready' || r.phase === 'over' ? '' : r.tempoIn == null ? 'Tempo holds' :
      `Faster in ${r.tempoIn} ${r.tempoIn === 1 ? 'round' : 'rounds'}`;
    competitors.textContent = r.phase === 'over' ? `${r.ready.length} players` : `${r.phase === 'ready' ? r.ready.length : r.remaining.length} competing`;
    doghouse.hidden = !r.doghouse || r.phase === 'ready';
    doghouse.textContent = `Doghouse ${r.doghouseCount ?? 0} · Reentry ${r.championship || r.phase === 'over' ? 'closed' : 'open'}`;
    if (previous && previous.phase !== 'ready' && r.phase !== 'ready') {
      const returned = r.remaining.filter(name => !previous!.remaining.includes(name));
      if (r.phase === 'over' && previous.phase !== 'over') announce('Pawsome playing, everyone!');
      else if (r.championship && !previous.championship) announce('Final three! Championship time!');
      else if (returned.length) announce(`Back in the relay: ${returned.slice(0, 2).join(' · ') + (returned.length > 2 ? ` +${returned.length - 2} classmates` : '')}${r.bpm > previous.bpm ? ` · ${r.bpm} BPM` : ''}`);
      else if (r.bpm > previous.bpm) announce(`Tempo up! ${r.bpm} BPM`);
    }
    previous = r;
    tick();
  }
  const off = room.subscribe(update);
  document.addEventListener('visibilitychange', update);
  update();
  return () => {
    if (join?.parentElement === home) document.body.append(join);
    if (toggle?.parentElement === footer) document.body.append(toggle);
    disposed = true; off(); sound.dispose(); cancelAnimationFrame(animation); clearTimeout(announcementTimer);
    document.removeEventListener('visibilitychange', update);
  };
}
