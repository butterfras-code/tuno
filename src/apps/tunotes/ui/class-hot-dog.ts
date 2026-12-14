import { names as brandNames } from '../../../shared/brand/names.ts';
import { activeRoom } from '../../../shared/classroom/connection.ts';
import { button, el } from '../../../shared/ui/components.ts';
import { createArcadeArtwork } from '../../../shared/ui/arcade-artwork.ts';
import { relayClick } from '../../../shared/classroom/relay-click.ts';
import { spelling, type Letter } from '../domain/notation.ts';
import { resolveSharedPreset } from '../sharing.ts';
import { selectedPitches } from '../domain/presets.ts';
import type { GameNotes } from '../arcade-sharing.ts';
import { answerControls } from './answers.ts';
import { doghousePractice, relayPractice, personalPracticeInput } from './doghouse.ts';
import { activityFrame, visibleInViewport } from '../../../shared/ui/activity-frame.ts';
import { classHotDogProjector } from './class-hot-dog-projector.ts';
import { renderStaff } from './staff.ts';

export function classHotDog(home: HTMLElement, room: NonNullable<ReturnType<typeof activeRoom>>, selection?: GameNotes) {
  const round = room.state!.round;
  const display = room.role === 'projector';
  if (display) return classHotDogProjector(home, room);
  const panel = el('section', 'card class-note-round class-relay');
  const title = el('h1', '', `Class ${brandNames.relay}`), status = el('h2'), detail = el('p');
  const beat = el('strong', 'class-relay-beats'), staff = el('div', 'class-staff');
  panel.dataset.role = room.role;
  const heading = el('header', 'class-relay-heading');
  heading.append(createArcadeArtwork('hot-dog'), title);
  status.setAttribute('role', 'status');
  const pulses = el('div', 'class-relay-pulses');
  pulses.setAttribute('aria-hidden', 'true');
  const dots = Array.from({length: 4}, () => el('span'));
  pulses.append(...dots);
  const roster = el('ul', 'class-relay-roster');
  const ready = button('I’m ready', () => room.send('relayReady', {round, range: selection}), true);
  const sound = display ? relayClick(room) : undefined;
  let practice: ReturnType<typeof relayPractice> | undefined, practiceKey = '', requested = false;
  const practiceHost = el('div');
  let sent = -1, acknowledged = '', drawn = -1, anchor = performance.now();
  let displayNow = 0, unlocked = false;
  let timedTurn = -1, cueSentAt = 0, paintFrame = 0;
  const now = () => displayNow + performance.now() - anchor;
  const controls = answerControls((answer, token) => {
    const r = room.state?.classMode?.relay;
    if (!r?.opens || !unlocked || sent === r.turn || token.prompt !== r.turn) return;
    const elapsed = now() - r.opens;
    if (elapsed >= 0 && elapsed < 240000 / r.bpm && room.send('relayAnswer', {round, turn: r.turn, elapsed, answer: spelling(answer)})) {
      sent = r.turn;
      controls.hint('Answer sent. Wait for your next turn.');
      tick();
    }
  }, {submitOnPress: true});
  home.replaceChildren(panel);
  const frame = activityFrame(panel, {contextRail: !display});
  status.tabIndex = -1;
  const cue = el('div', 'class-relay-cue'); cue.append(beat, pulses);
  const action = el('div', 'class-relay-action'); action.append(ready);
  frame.context.append(heading, status, detail, action);
  const placeholder = el('p', 'class-relay-placeholder', 'Your note appears here on your turn.');
  frame.prompt.append(cue, staff, placeholder);
  frame.response.append(controls.node);
  const fitWarning = frame.notice;
  frame.feedback.append(roster, practiceHost);
  frame.secondary.append(el('p', '', 'Name the note within four beats. Tap an answer or use A–G; hold ↑ for sharp or ↓ for flat. Room information is in the class menu above.'));
  const rangeDetail = el('p'); frame.secondary.append(rangeDetail);
  if (sound) panel.append(sound.control);
  const held = new Set<string>();
  let controlsTurn = -1;
  let preset: ReturnType<typeof resolveSharedPreset> | undefined;
  let rangeKey = '';
  let timer: number | undefined;
  function promptVisible() {
    const glyph = staff.querySelector<SVGElement>('.notehead');
    const answers = controls.buttons.filter(b => !b.disabled);
    // Narrow keyboards omit duplicate spellings; every available answer still
    // needs at least one visible target, including when a whole row is hidden.
    const visible = new Set(answers.filter(visibleInViewport).map(b => b.getAttribute('aria-label')));
    return !staff.hidden && !!glyph && visibleInViewport(glyph) && answers.length > 0 &&
      answers.every(b => visible.has(b.getAttribute('aria-label')));
  }
  function tick() {
    clearTimeout(timer);
    const s = room.state!, mode = s.classMode, r = mode?.relay;
    if (!r || s.round !== round) return;
    const own = !!s.name && r.active === s.name;
    const onDeck = !!s.name && s.name === r.next;
    const live = !mode!.paused && room.connected && !document.hidden;
    const eliminated = s.name && r.doghouse && r.practicing?.[s.name] !== undefined && !r.remaining.includes(s.name);
    const waiting = !!(s.name && r.active && !own && !onDeck && !r.championship &&
      r.remaining.includes(s.name) && (r.phase === 'cue' || r.phase === 'playing'));
    const range = r.range ?? selection;
    if ((waiting || eliminated) && preset && range && s.name) {
      const elimination = r.practicing[s.name];
      const key = waiting ? 'waiting' : round + '/' + s.name + '/' + elimination;
      if (practiceKey !== key) {
        practice?.dispose();
        practiceKey = key;
        requested = false;
        const signature = !!(mode?.arcade as {showKeySignature?: boolean})?.showKeySignature;
        practice = waiting
          ? relayPractice(preset, mode?.rangePolicy === 'personal' ? personalPracticeInput(preset) : range.input, signature)
          : doghousePractice(preset, range.input, signature, 'tuno:doghouse:' + key, () => {
              if (!requested && room.connected && !room.state?.classMode?.paused)
                requested = room.send('relayReenter', {round, elimination});
            });
        practiceHost.replaceChildren(practice.node);
      }
      practice?.update(r, s.name, live);
    } else if (practice) {
      // Drop practice listeners and pending input before competitive controls unlock.
      practice.dispose();
      practice = undefined;
      practiceHost.replaceChildren();
      practiceKey = '';
    }
    practiceHost.hidden = !practice;
    frame.secondary.hidden = waiting;
    frame.context.hidden = !!practice;
    frame.task.hidden = !!practice || display;
    const ack = r.turn + '/' + r.phase;
    const elapsed = now() - (r.opens ?? Infinity);
    const left = Math.max(0, 4 - Math.floor(elapsed * r.bpm / 60000));
    const playing = live && r.phase === 'playing' && elapsed >= 0 && left > 0;
    // Wake only when the visible count changes. Room events handle early handoffs.
    if (live && r.phase === 'playing' && r.opens && (own || onDeck || display) && left > 0) {
      const nextBeat = elapsed < 0 ? r.opens : r.opens + (5 - left) * 60000 / r.bpm;
      timer = window.setTimeout(tick, Math.max(1, Math.ceil(nextBeat - now())));
    }
    const enabled = own && playing && drawn === r.turn && r.confirmed && sent !== r.turn;
    if (!enabled) held.clear();
    if (!enabled && controls.node.contains(document.activeElement)) status.focus({preventScroll: true});
    if (enabled !== unlocked || controlsTurn !== r.turn) {
      if (controlsTurn !== r.turn) controls.hint();
      controlsTurn = r.turn;
      unlocked = enabled;
      if (preset) controls.update(preset, {session: 1, prompt: r.turn}, !enabled);
    }
    beat.hidden = !(display || own || onDeck) || !['cue','playing'].includes(r.phase);
    const label = beat.hidden ? '' : playing ? String(left) : elapsed < 0 ? 'Get ready' : onDeck ? 'Handoff' : 'Time';
    if (beat.textContent !== label) beat.textContent = label;
    pulses.hidden = beat.hidden;
    dots.forEach((dot, i) => dot.classList.toggle('lit', i < left));
    fitWarning.textContent = r.confirmed && r.phase === 'playing'
      ? 'Small view: scroll to reach the note and answers. The turn clock keeps running.'
      : 'Small view: scroll for all content. Your turn waits until the note and answers are visible together; zoom out or use a larger window to play.';
    fitWarning.hidden = display || !!practice;
    const showTask = own && !!r.note && ['cue','playing'].includes(r.phase) && !mode!.paused;
    staff.hidden = !showTask;
    controls.node.style.visibility = showTask ? '' : 'hidden';
    controls.node.inert = !showTask;
    placeholder.hidden = showTask;
    const hint = r.phase === 'over' ? 'Relay finished' :
      onDeck ? 'Wait for your note, then answer in four beats.' :
      s.name && r.phase !== 'ready' && !r.remaining.includes(s.name) ? 'Watch the relay on the projector.' :
      'Your note appears here on your turn.';
    if (placeholder.textContent !== hint) placeholder.textContent = hint;
    cue.style.visibility = beat.hidden ? 'hidden' : '';
    frame.refresh();
    if (!staff.hidden && r.note && drawn !== r.turn) {
      const n = r.note;
      staff.replaceChildren(renderStaff(n.pitch, n.clef, n.key, n.keyless, n.signature));
      drawn = r.turn;
    }
    // Acknowledge only after the mounted prompt has had a paint opportunity.
    // The server owns opens/deadline and re-cues late or missing acknowledgements.
    if (!paintFrame && live && own && drawn === r.turn && acknowledged !== ack &&
      (r.phase === 'cue' || r.phase === 'playing' && !r.confirmed)) {
      paintFrame = requestAnimationFrame(() => {
        paintFrame = requestAnimationFrame(() => {
          paintFrame = 0;
          const latest = room.state?.classMode?.relay;
          if (latest?.turn !== r.turn || latest.phase !== r.phase || document.hidden || !room.connected) return;
          if (!promptVisible() || room.state?.classMode?.paused) return;
          if (room.send(r.phase === 'cue' ? 'relayCue' : 'relaySeen', {round, turn: r.turn})) {
            acknowledged = ack;
            if (r.phase === 'cue') cueSentAt = performance.now();
          }
        });
      });
    }
  }
  const off = room.subscribe(e => {
    if (e.kind !== 'state') {
      if (!room.connected) { acknowledged = ''; requested = false; }
      tick();
      return;
    }
    clearTimeout(timer);
    const s = e.state, r = s.classMode?.relay;
    if (!r || s.round !== round) return;
    // Keep one monotonic timeline per turn, including across later room broadcasts.
    if (r.phase === 'playing' && timedTurn !== r.turn) {
      timedTurn = r.turn;
      anchor = room.receivedAtMonotonic;
      const transit = cueSentAt && s.name === r.active ? Math.max(0, (anchor - cueSentAt) / 2) : 0;
      displayNow = s.now + Math.min(350, transit);
      cueSentAt = 0;
    }
    const mine = r.range ?? selection;
    if (mine && rangeKey !== JSON.stringify(mine)) {
      rangeKey = JSON.stringify(mine);
      const source = resolveSharedPreset(mine.source, true);
      preset = {...source, pool: selectedPitches(source, mine.notes)};
      controls.update(preset, {session: 1, prompt: r.turn}, true);
      rangeDetail.textContent = mine.source.name;
    }
    panel.dataset.phase = r.phase;
    ready.hidden = display || r.phase !== 'ready' || !!r.range;
    status.textContent = r.phase === 'ready' ? r.range ? 'You’re ready' : 'Getting ready' :
      r.phase === 'over' ? (r.remaining.length ? r.remaining[0] + ' wins!' : 'Round finished') : s.name === r.active ? `You have ${brandNames.character}!` : s.name === r.next ? 'You’re next' : r.active + ` has ${brandNames.character}`;
    detail.textContent = r.phase === 'ready' ? display ? r.ready.length + ' ready' :
      (mine?.source.name ?? '') + ' · Four beats to name the note' :
      [r.feedback ?? (s.name && !r.remaining.includes(s.name) ? 'Watching this round' : ''), r.phase !== 'over' && (s.name === r.next ? r.active + ` has ${brandNames.character}` : 'On deck · ' + r.next),
        r.championship ? 'Final three' : r.remaining.length + ' still in'].filter(Boolean).join(' · ');
    roster.hidden = !display;
    if (display) roster.replaceChildren(...(r.phase === 'ready' ? r.ready : r.remaining).map(name => el('li', '', name)));
    tick();
  });
  const events = new AbortController(), options = {signal: events.signal};
  window.addEventListener('keydown', e => {
    if (e.target instanceof Element && e.target.closest('summary, details, input, select, textarea')) return;
    if (!unlocked || e.repeat || e.metaKey || e.altKey || e.ctrlKey) return;
    if (e.key.startsWith('Arrow')) { e.preventDefault(); held.add(e.key); }
    if (/^[a-g]$/i.test(e.key)) { e.preventDefault(); controls.letter(e.key.toUpperCase() as Letter, held.has('ArrowUp') ? 1 : held.has('ArrowDown') ? -1 : 0); }
  }, options);
  document.addEventListener('visibilitychange', () => {
    const s = room.state, r = s?.classMode?.relay;
    if (document.hidden && r?.phase === 'playing' && s && s.name === r.active && !s.classMode?.paused)
      room.send('relayAway', {round, turn: r.turn});
    tick();
  }, options);
  window.addEventListener('resize', () => { held.clear(); tick(); }, options);
  window.addEventListener('scroll', tick, {...options, passive: true});
  window.addEventListener('keyup', e => held.delete(e.key), options);
  window.addEventListener('blur', () => held.clear(), options);
  return () => { frame.dispose(); clearTimeout(timer); cancelAnimationFrame(paintFrame); off(); practice?.dispose(); events.abort(); sound?.dispose(); };
}
