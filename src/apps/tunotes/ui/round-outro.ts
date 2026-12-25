import { noteFrequency, writtenToConcert } from '../../../music/pitch.ts';
import { createReferenceTone } from '../../../shared/audio/tone.ts';
import { mixedOutput } from '../../../shared/audio/mix.ts';
import { subscribeTheme } from '../../../shared/theme/state.ts';
import { el } from '../../../shared/ui/components.ts';
import { onUnmount } from '../../../shared/ui/unmount.ts';
import { chromatic, pitchLabel, type SpelledPitch } from '../domain/notation.ts';
import type { InputMode } from '../domain/input.ts';
import { describeRound, inOrder, type FinishedRound, type NextRound, type RoundContext } from '../engine/next-round.ts';
import type { Observation } from '../engine/practice.ts';
import { aboutNote, nextCheer, nextSentence, plain, RoundTally, slippedLine, type Words } from '../engine/round-outro.ts';
import { outroScore } from './outro-score.ts';
import { control } from './preset-picker.ts';
import { tugScene } from './tug-scene.ts';
import './chromatic-tug.css';
import './round-outro.css';

type Spot = '' | 'top' | 'low' | 'both';
type Point = { x: number; y: number };

function say(node: HTMLElement, words: Words) {
  node.replaceChildren(...words.map(word => typeof word === 'string' ? word : el('b', word.about ? `is-${word.about}` : '', word.b)));
}

/** The Practice result screen that matches Chromatic Tug: one sentence, one staff and one rope. */
export function roundOutro(actions: { practice: (next: NextRound) => void; done: () => void; change: () => void }) {
  const dialog = el('dialog', 'chromatic-tug tug-outro');
  const reduced = matchMedia('(prefers-reduced-motion: reduce)');
  let round: FinishedRound | undefined, pool: SpelledPitch[] = [], practiced = new Set<string>();
  let tally: RoundTally | undefined;
  let on: Spot = '', top = 0, low = 0, waiting = false;

  const praise = el('strong'); praise.id = 'outro-praise';
  const details = el('div', 'outro-details'); details.id = 'outro-details';
  const more = control('Round details', () => toggleDetails(!!details.hidden));
  more.setAttribute('aria-controls', details.id);
  function toggleDetails(open: boolean) { details.hidden = !open; more.setAttribute('aria-expanded', String(open)); }
  const header = el('div', 'tug-top'); header.append(praise, more);
  const sentence = el('h2', 'outro-said'); sentence.tabIndex = -1;
  const told = el('p', 'outro-told'); told.id = 'outro-told';
  sentence.setAttribute('aria-describedby', `${told.id} outro-mic`);
  dialog.setAttribute('aria-labelledby', praise.id);

  let audio: AudioContext | undefined, voice: ReturnType<typeof createReferenceTone> | undefined;
  function sound(pitch: SpelledPitch) {
    try {
      audio ??= new AudioContext();
      void audio.resume();
      const now = audio.currentTime;
      if (voice) { voice.gain.gain.cancelScheduledValues(now); voice.gain.gain.setTargetAtTime(0, now, .01); voice.oscillator.stop(now + .06); }
      const tone = createReferenceTone(audio, noteFrequency(writtenToConcert(chromatic(pitch), round!.transpose)), 'sweet', mixedOutput(audio));
      voice = tone;
      tone.gain.gain.setValueAtTime(0, now);
      tone.gain.gain.linearRampToValueAtTime(.2, now + .015);
      tone.gain.gain.setValueAtTime(.2, now + .5);
      tone.gain.gain.linearRampToValueAtTime(0, now + .8);
      tone.oscillator.onended = () => { tone.oscillator.disconnect(); tone.gain.disconnect(); if (voice === tone) voice = undefined; };
      tone.oscillator.stop(now + .82);
    } catch { /* The words still explain the note. */ }
  }
  const score = outroScore(pitch => {
    if (!round) return;
    const label = pitchLabel(pitch);
    score.select(label);
    say(told, practiced.has(label) ? aboutNote(pitch, round.tally) : [{ b: label }, ' is new.']);
    sound(pitch);
  });
  const paper = el('div', 'tug-paper'); paper.append(score.node, told);

  const next = el('p', 'outro-next'), coach = el('p', 'outro-coach'), micNote = el('p', 'outro-mic');
  micNote.id = 'outro-mic';
  // The visible sentence follows the rope. This one speaks only when a choice is made.
  const spoken = el('p', 'outro-spoken'); spoken.setAttribute('role', 'status');

  const scene = tugScene(() => {}), { yard, handle } = scene;
  const buddy = yard.querySelector<HTMLElement>('.tug-buddy')!;
  buddy.tabIndex = -1; buddy.setAttribute('aria-hidden', 'true');
  const bond = el('div', 'outro-bond');
  function target(side: 'top' | 'low', swapLabel: string) {
    const node = el('div', `outro-goal is-${side}`), main = el('button', 'outro-goal-main'), name = el('strong'), detail = el('small');
    main.type = 'button'; main.append(name, ' ', detail);
    main.onclick = () => choose(toggled(side), side);
    const swap = el('span', 'outro-goal-swap'), offers = el('select');
    swap.innerHTML = '<svg viewBox="0 0 20 20" aria-hidden="true"><path d="M5 8l5 5 5-5" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round"/></svg>';
    offers.setAttribute('aria-label', swapLabel);
    offers.onchange = () => {
      if (side === 'top') top = offers.selectedIndex; else low = offers.selectedIndex;
      choose(on === 'both' || on && on !== side ? 'both' : side, side);
    };
    swap.append(offers); node.append(main, swap);
    let filled: readonly { label: string }[] | undefined;
    return { node, update(list: readonly { label: string; detail: string }[], index: number, chosen: boolean) {
      node.hidden = !list.length;
      if (!list.length) return;
      if (filled !== list) { filled = list; offers.replaceChildren(...list.map(item => new Option(item.label))); }
      name.textContent = list[index]!.label; detail.textContent = list[index]!.detail;
      offers.selectedIndex = index; swap.hidden = list.length < 2;
      node.classList.toggle('is-on', chosen); main.setAttribute('aria-pressed', String(chosen));
    } };
  }
  const upper = target('top', 'Change which notes'), lower = target('low', 'Change how to answer');
  yard.append(bond, upper.node, lower.node);

  const suits = (t: number, l: number): boolean => { const notes = round?.notes[t]; return !!notes && !!round!.ways[l]?.suits(notes.preset); };
  const canJoin = () => !!round && round.notes.some((_, t) => round!.ways.some((_, l) => suits(t, l)));
  /** Makes both offers playable together. `keep` is the side the student just chose. */
  function join(keep: 'top' | 'low' = 'top'): boolean {
    if (suits(top, low)) return true;
    const ways = round!.ways.findIndex((_, l) => suits(top, l)), notes = round!.notes.findIndex((_, t) => suits(t, low));
    if (keep === 'top' && ways >= 0) low = ways;
    else if (notes >= 0) top = notes;
    else if (ways >= 0) low = ways;
    else return false;
    return true;
  }
  const toggled = (side: 'top' | 'low'): Spot => on === 'both' ? (side === 'top' ? 'low' : 'top') : !on ? side : on === side ? '' : 'both';
  const picked = (spot: Spot): NextRound => ({ ...(spot === 'top' || spot === 'both' ? { notes: round!.notes[top] } : {}), ...(spot === 'low' || spot === 'both' ? { way: round!.ways[low] } : {}) });

  function choose(spot: Spot, keep: 'top' | 'low' = 'top') {
    if (!round || waiting) return;
    if (spot === 'top' && !round.notes.length || spot === 'low' && !round.ways.length) return;
    if (spot === 'both' && !join(keep)) spot = keep;
    const before = on;
    on = spot;
    show(spot);
    if (spot === 'both' && before !== 'both') burst();
    const words = nextSentence(picked(spot), round.preset.pool.length, round.way);
    spoken.textContent = `${plain(words)} ${coach.textContent}`;
  }
  /** Draws a choice, or the one under a moving rope. */
  function show(spot: Spot, dragging = false) {
    if (!round) return;
    const pick = picked(spot);
    say(next, nextSentence(pick, round.preset.pool.length, round.way));
    coach.textContent = nextCheer(pick, round);
    upper.update(round.notes, top, !!pick.notes); lower.update(round.ways, low, !!pick.way);
    yard.classList.toggle('is-alone', !round.notes.length || !round.ways.length);
    yard.classList.toggle('is-both', spot === 'both'); yard.classList.toggle('is-pulling', dragging);
    const wider = pick.notes && pick.notes.preset.pool.length > pool.length;
    const shown = wider ? inOrder(pick.notes!.preset.pool) : pool;
    const hidden = score.update({ pool: shown, practiced, next: new Set((pick.notes?.preset.pool ?? pool).map(pitchLabel)), preset: wider ? pick.notes!.preset : round.preset, tally: round.tally, signature: round.signature });
    if (told.dataset.hidden !== String(hidden)) { told.dataset.hidden = String(hidden); if (!dialog.querySelector('.is-told')) say(told, slippedLine(pool, round.tally, hidden)); }
    paint(spot, dragging);
  }
  function spot(where: Spot): Point {
    if (where === 'both') { const a = spot('top'), b = spot('low'); return { x: a.x, y: (a.y + b.y) / 2 }; }
    const goal = where === 'top' ? upper.node : where === 'low' ? lower.node : undefined;
    if (goal && !goal.hidden) return { x: goal.offsetLeft - (yard.clientWidth < 600 ? 4 : 8), y: goal.offsetTop + goal.offsetHeight / 2 };
    return { x: yard.clientWidth * (yard.clientWidth < 600 ? .41 : .47), y: yard.clientHeight * .62 };
  }
  function paint(where: Spot = on, dragging = !!drag) {
    if (!round || !dialog.open) { scene.stop(); return; }
    const pick = picked(where), count = pick.notes?.preset.pool.length ?? round.preset.pool.length;
    const both = !upper.node.hidden && !lower.node.hidden && canJoin();
    bond.hidden = !both;
    if (both) { const a = spot('top'), b = spot('low'); bond.style.cssText = `left:${a.x}px;top:${a.y}px;height:${b.y - a.y}px`; }
    const held = [pick.notes?.label, pick.way?.label].filter(Boolean).join(' and ') || 'the same again';
    const keys = [!!round.notes.length && 'up arrow for notes', !!round.ways.length && 'down arrow for a new way to answer', both && 'right arrow for both', !!(round.notes.length || round.ways.length) && 'left arrow to let go'].filter(Boolean).join(', ');
    scene.update({ '': 5, top: 10, low: 14, both: 18 }[where], 65, dragging, false, 22, { point: spot(where),
      text: where === 'both' ? '★' : where === 'low' ? '✓' : String(count),
      label: `Rope: ${held}.${keys ? ` ${keys[0]!.toUpperCase()}${keys.slice(1)}.` : ''}` });
  }
  function burst() {
    if (reduced.matches) return;
    const { x, y } = spot('both'), cloud = el('div', 'outro-burst');
    cloud.setAttribute('aria-hidden', 'true'); cloud.style.left = x + 'px'; cloud.style.top = y + 'px';
    for (let i = 0; i < 16; i++) {
      const spark = el('i', i % 4 ? '' : 'is-note', i % 4 ? '' : '♪');
      spark.style.setProperty('--turn', i * 22.5 + 'deg'); spark.style.setProperty('--reach', 58 + i * 37 % 46 + 'px');
      cloud.append(spark);
    }
    yard.append(cloud); setTimeout(() => cloud.remove(), 1300);
  }

  let drag: { id: number; x: number; y: number; from: Point; spot: Spot; before: Spot } | undefined;
  handle.onpointerdown = event => {
    if (!event.isPrimary || event.button !== 0 || waiting) return;
    handle.setPointerCapture(event.pointerId);
    drag = { id: event.pointerId, x: event.clientX, y: event.clientY, from: scene.position(), spot: on, before: on };
    yard.classList.add('is-pulling');
    paint(on, true);
  };
  handle.onpointermove = event => {
    if (!drag || drag.id !== event.pointerId || !round) return;
    const hand = { x: drag.from.x + event.clientX - drag.x, y: drag.from.y + event.clientY - drag.y };
    const goals = ([['top', upper], ['low', lower]] as const).filter(([, goal]) => !goal.node.hidden).map(([side]) => side);
    const edge = Math.min(...goals.map(side => spot(side).x)) - (yard.clientWidth < 600 ? 34 : 62);
    let to: Spot = '';
    if (goals.length && hand.x >= edge) {
      const gap = goals.length === 2 ? spot('low').y - spot('top').y : 0;
      // A rope on its way to one target crosses the gap. Only one pulled right up to it catches both.
      if (gap && canJoin() && Math.abs(hand.y - spot('both').y) < gap * .24) to = drag.spot === 'both' || hand.x >= spot('both').x - 14 ? 'both' : '';
      else to = goals.reduce((a, b) => Math.abs(spot(b).y - hand.y) < Math.abs(spot(a).y - hand.y) ? b : a);
    }
    if (to !== drag.spot) {
      const caught = to === 'both';
      if (caught) join();
      drag.spot = to;
      show(to, true);
      if (caught) burst();
    }
    // The rope snaps onto a target and otherwise follows the hand.
    scene.pull(to ? spot(to) : hand);
  };
  const release = (event: PointerEvent) => {
    if (!drag || drag.id !== event.pointerId) return;
    const { spot: to, before } = drag;
    drag = undefined;
    const keep = event.type === 'pointerup' ? to : before;
    // Letting go on the target that the rope already caught must not cheer twice.
    if (keep === before && keep === to) { show(keep); return; }
    on = keep === 'both' ? 'both' : on;
    choose(keep);
  };
  handle.onpointerup = handle.onpointercancel = handle.onlostpointercapture = release;
  handle.onkeydown = event => {
    const to = ({ ArrowUp: 'top', ArrowDown: 'low', ArrowRight: 'both', ArrowLeft: '' } as Record<string, Spot | undefined>)[event.key];
    if (to === undefined || !round) return;
    event.preventDefault();
    if (drag) return;
    const only = round.notes.length ? 'top' : 'low';
    const spot = to === 'both' && !(round.notes.length && round.ways.length) ? only : to;
    if (spot !== on) choose(spot);
  };

  const start = control('Practice →', () => {
    if (!round || waiting) return;
    actions.practice(picked(on));
  });
  start.classList.add('control--primary');
  const leave = (then: () => void) => () => { close(); then(); };
  const bar = el('div', 'tug-actions');
  bar.append(control('Done', leave(actions.done)), control('Change notes', leave(actions.change)), start);
  dialog.append(header, details, sentence, paper, next, coach, micNote, spoken, yard, bar);

  dialog.addEventListener('cancel', event => {
    event.preventDefault();
    if (!details.hidden) { toggleDetails(false); more.focus(); return; }
    leave(actions.done)();
  });
  dialog.addEventListener('pointerdown', event => {
    if (!details.hidden && !details.contains(event.target as Node) && !more.contains(event.target as Node)) toggleDetails(false);
  });
  const observer = new ResizeObserver(() => { if (dialog.open) show(drag?.spot ?? on, !!drag); });
  let unsubscribe = () => {};
  function close() {
    if (drag && handle.hasPointerCapture(drag.id)) handle.releasePointerCapture(drag.id);
    drag = undefined; round = undefined; waiting = false;
    scene.stop(); observer.disconnect(); unsubscribe(); unsubscribe = () => {};
    void audio?.close(); audio = voice = undefined;
    if (dialog.open) dialog.close();
  }
  onUnmount(dialog, close);
  return {
    node: dialog, close,
    get open() { return dialog.open; },
    /** False for a round that began before this screen was ready. */
    get ready() { return !!tally; },
    begin() { tally = new RoundTally(); },
    record(observation: Observation, mode: InputMode) { tally?.record(observation, mode); },
    show(context: RoundContext) {
      const finished = describeRound(context, tally!);
      close();
      round = finished; on = ''; top = low = 0;
      pool = inOrder(finished.preset.pool); practiced = new Set(pool.map(pitchLabel));
      praise.textContent = finished.praise; say(sentence, finished.sentence);
      more.hidden = !finished.details.length; toggleDetails(false);
      const facts = el('dl');
      for (const [term, value] of finished.details) facts.append(el('dt', '', term), el('dd', '', value));
      details.replaceChildren(facts);
      score.clear(); say(told, slippedLine(pool, finished.tally)); delete told.dataset.hidden;
      micNote.textContent = finished.micNote ?? ''; micNote.hidden = !finished.micNote;
      spoken.textContent = ''; dialog.dataset.round = finished.kind; start.removeAttribute('aria-disabled');
      dialog.showModal(); dialog.scrollTop = 0;
      show('');
      sentence.focus({ preventScroll: true });
      observer.observe(score.node); observer.observe(yard);
      unsubscribe = subscribeTheme(() => { if (dialog.open) paint(); });
    },
    /** While the browser asks for the microphone. */
    wait(message: string) {
      waiting = true; coach.textContent = message; spoken.textContent = message;
      start.setAttribute('aria-disabled', 'true');
    },
  };
}
