import { activeRoom, reportStudentStatus } from '../../../shared/classroom/connection.ts';
import { button, el } from '../../../shared/ui/components.ts';
import { restBed } from './double-whole-bed.ts';
import { moveLedger, valueChip } from './double-whole-ledger.ts';
import { compare } from '../../../music/fraction.ts';
import { beatsLabel, beatsText, boardBeats, boardStatus, buryNotes, directions, longestRank, move, noteNames, openingBoard, restRanks, valueText, type BoardLayout, type Direction, type Goal, type RestRank } from '../engine/double-whole.ts';
import { treatStash } from './double-whole-stash.ts';
import { oldNoteToast } from './double-whole-toast.ts';
import { boardTie, doubleWholeSymbol } from './double-whole-symbol.ts';
import { endRun, type GameAction } from './end-run.ts';

/**
 * Students mash keys and buttons. Moves are at least `gap` ms apart, and one early press waits its turn, so quick play
 * loses nothing and mashing cannot pile up. A held key repeats at `repeatGap`. Presses closer than `quick` skip the pause
 * that shows the tie, and Play again ignores taps meant for the arrows it replaces.
 */
const pace = { gap: 70, repeatGap: 140, quick: 350, replay: 700 } as const;
const arrows = { left: '←', up: '↑', down: '↓', right: '→' } as const;

export function doubleWholeView(assigned?: {layout: BoardLayout; goal?: 'beats'}) {
  const classRound = activeRoom()?.state?.round;
  const layouts = [
    { value: 4, name: '4×4' },
    { value: 3, name: '3×3' },
  ] as const;
  let layout: BoardLayout = assigned?.layout ?? 3;
  let goal: Goal = assigned?.goal ?? 'double-whole';
  let available: readonly RestRank[] = restRanks;
  /** The rest being filled, and the squares whose notes are in its hole. */
  let opened: RestRank | undefined;
  let picked: readonly number[] = [];
  let cells = openingBoard(Math.random, layout);
  let moves = 0;
  let best = boardBeats(cells);
  let movedAt = -Infinity;
  let pressedAt = -Infinity;
  let endedAt = -Infinity;
  /** The one press that came too soon after a move. */
  let early: number | undefined;
  /** One finger or mouse on the board. It is a swipe until it carries a note. */
  let press: { id: number; x: number; y: number; at: number; index: number; ghost?: HTMLElement } | undefined;
  const node = el('section', 'double-whole');
  const intro = el('div', 'dw-intro');
  const board = el('div', 'dw-board');
  board.tabIndex = 0;
  board.setAttribute('role', 'group');
  board.setAttribute('aria-label', 'Note board. Use the arrow keys to slide.');
  let slots: HTMLDivElement[] = [];
  /** Ties over the pairs that are merging right now. */
  let ties: SVGSVGElement | undefined;
  const counter = el('strong', 'dw-counter');
  const heading = el('h2');
  const feedback = el('div', 'dw-feedback');
  feedback.setAttribute('role', 'status');
  feedback.append(heading, counter);
  intro.append(feedback);
  const pad = el('div', 'dw-pad');
  const controls = directions.map(direction => {
    const control = button(arrows[direction]);
    // Moving on the press, not the release, keeps two quick thumbs in step.
    let pressed = false;
    control.addEventListener('pointerdown', event => { if (!event.button) { pressed = true; steer(direction); } });
    control.addEventListener('click', event => {
      if (!event.detail || !pressed) steer(direction);
      pressed = false;
    });
    control.setAttribute('aria-label', 'Slide ' + direction);
    return control;
  });
  const replay = button('Play again', () => { if (performance.now() - endedAt > pace.replay) reset(); }, true);
  replay.classList.add('dw-replay');
  const bed = restBed(openRest);
  const ledger = moveLedger();
  const stash = treatStash();
  const toast = oldNoteToast();
  bed.node.prepend(stash.node);
  bed.node.append(stash.music);

  function gameDialog(title: string) {
    const dialog = el('dialog', 'arcade-dialog dw-dialog');
    dialog.setAttribute('aria-label', title);
    const header = el('div', 'dw-dialog-header');
    header.append(el('h2', '', title), button('Close', () => dialog.close()));
    const body = el('div', 'dw-dialog-body');
    dialog.append(header, body);
    return { dialog, body, trigger: button(title, () => dialog.showModal()) };
  }
  const help = gameDialog('How to play');
  help.trigger.classList.add('dw-help');
  pad.append(...controls, replay, help.trigger);
  const ladder = el('ol', 'dw-ladder');
  const steps = noteNames.slice(1).map((name, i) => {
    const item = el('li');
    const icon = el('span', 'dw-example');
    icon.dataset.rank = String(i + 1);
    icon.append(doubleWholeSymbol(i + 1), el('span', 'dw-value', valueText(i + 1)));
    item.append(icon, el('span', '', name), el('span', 'dw-ladder-beats', beatsLabel(boardBeats([i + 1]))));
    return item;
  });
  ladder.append(...steps);
  const exit = endRun(reset, () => { letGo(); }, () => {});
  const options = el('div', 'dw-options');
  const modes = el('div', 'dw-modes');
  modes.setAttribute('role', 'group');
  modes.setAttribute('aria-label', 'Board size');
  const layoutButtons = layouts.map(({ value, name }) => button(name, () => {
    if (value === layout) return;
    beforeLeave(() => {
      layout = value;
      reset();
    }, 'size');
  }));
  modes.append(...layoutButtons);
  const restart = button('New Game', () => beforeLeave(reset, 'restart'), true);
  restart.classList.add('dw-new-game');
  // The note to reach, or as many beats as fit. The ledger's opening line says the rest.
  const goalPill = el('div', 'dw-modes dw-goals');
  goalPill.setAttribute('role', 'group');
  goalPill.setAttribute('aria-label', 'Goal');
  const goalChoices = (['double-whole', 'beats'] as const).map(value => {
    const choice = button(value === 'beats' ? 'Beats' : '', () => {
      if (value !== goal) beforeLeave(() => { goal = value; reset(); }, 'goal');
    });
    if (value !== 'beats') {
      choice.append(doubleWholeSymbol(7));
      choice.setAttribute('aria-label', 'Double whole');
      choice.title = 'Double whole';
    }
    goalPill.append(choice);
    return { value, choice };
  });
  options.append(modes, goalPill, restart, toast.node);
  // It must not hide a button someone has reached by keyboard.
  options.addEventListener('focusin', toast.hide);
  const rules = el('p', '', 'Need room? Drag two or more notes from anywhere on the board into a hole until they add up to that rest. The notes are buried and their squares are free. Each rest works once per game. You can still use one when the board jams.');
  const beatRules = el('p', '', 'The number on a tile is its length compared with a whole note. The beats are counted in 4/4, so a quarter note, 1/4, is 1 beat and a whole note is 4. Each beat on the board is one treat. New notes add beats. Merging keeps the beats the same. Burying notes loses them. Notes can grow past the double whole into the longa and the maxima, two very old notes. Maximas do not merge. The game ends when the board is stuck and no rest can help.');
  const lengthRules = el('p', '', 'The number on a tile is its length compared with a whole note. Each merge doubles it, and the color gets deeper.');
  help.body.append(el('p', '', 'Swipe the board, press an arrow key, or tap an arrow. Two matching notes tie together and become the next longer note.'), ladder,
    lengthRules, beatRules, rules);
  const side = el('div', 'dw-side');
  side.append(bed.node, ledger.node);
  node.append(options, intro, board, pad, side, help.dialog, exit.dialog);

  function noteFace(rank: number, tag: 'span' | 'button' = 'span') {
    const tile = tag === 'button' ? button('') : el('span');
    tile.className = 'dw-tile';
    tile.dataset.rank = String(rank);
    const value = el('span', 'dw-value', valueText(rank));
    value.setAttribute('aria-hidden', 'true');
    tile.append(doubleWholeSymbol(rank), value);
    return tile;
  }

  function render() {
    const size = Math.sqrt(cells.length);
    ties?.remove();
    // The notes may have moved under a finger that has not picked one up yet.
    if (press && !press.ghost) press.index = -1;
    if (cells.length !== slots.length) {
      slots = cells.map(() => el('div', 'dw-cell'));
      board.replaceChildren(...slots);
      board.style.setProperty('--board-size', String(size));
    }
    layoutButtons.forEach((control, i) => {
      control.setAttribute('aria-pressed', String(layouts[i]!.value === layout));
    });
    const status = boardStatus(cells, available, goal);
    const beats = goal === 'beats', total = boardBeats(cells);
    if (compare(total, best) > 0) best = total;
    const over = status === 'won' || status === 'lost';
    node.classList.toggle('dw-filling', opened !== undefined);
    node.classList.toggle('dw-beats', beats);
    if (over && replay.hidden) endedAt = performance.now();
    node.classList.toggle('dw-over', over);
    stash.node.hidden = stash.music.hidden = !beats;
    if (beats) stash.show(total, layout, best, over);
    beatRules.hidden = !beats;
    steps.forEach((step, i) => { step.hidden = i + 1 > longestRank(goal); });
    lengthRules.hidden = beats;
    goalChoices.forEach(({ value, choice }) => { choice.setAttribute('aria-pressed', String(value === goal)); });
    bed.update({ available, opened, notes: picked.map(index => cells[index]!), stuck: status === 'needs-rest', over, beats });
    const highest = Math.max(...cells);
    heading.textContent = status === 'won' ? 'You made a double whole!' :
      status === 'lost' ? (beats ? 'No room left' : 'No moves left') : status === 'needs-rest' ? 'Stuck? Fill a rest' :
      layouts.find(item => item.value === layout)!.name + ' board';
    heading.removeAttribute('aria-label');
    if (beats && status === 'playing') {
      // The tiles show fractions of a whole note, so say what a beat is here.
      heading.replaceChildren(valueChip(4), ' = 1 beat');
      heading.setAttribute('aria-label', 'A quarter note, 1/4, is 1 beat in 4/4');
    }
    counter.textContent = beats ? 'Best: ' + beatsText(best) : moves + (moves === 1 ? ' move' : ' moves');
    if (beats && over) ledger.result(best, total);
    controls.forEach(control => { control.disabled = status !== 'playing' || opened !== undefined; });
    controls.forEach(control => { control.hidden = over; });
    replay.hidden = !over;
    slots.forEach((slot, index) => {
      const rank = cells[index]!;
      slot.replaceChildren();
      const name = 'Row ' + (1 + Math.floor(index / size)) + ', column ' + (1 + index % size) + ', ' + (noteNames[rank] || 'empty');
      const choosing = opened !== undefined && rank > 0;
      slot.setAttribute('role', choosing ? 'group' : 'img');
      slot.setAttribute('aria-label', name);
      if (!rank) return;
      const tile = noteFace(rank, choosing ? 'button' : 'span');
      if (choosing) {
        tile.setAttribute('aria-label', name);
        tile.setAttribute('aria-pressed', String(picked.includes(index)));
      }
      slot.append(tile);
    });
    steps.forEach((step, i) => { step.toggleAttribute('data-reached', i + 1 <= highest); });
  }

  const noteButton = (index: number) => slots[index]?.querySelector<HTMLButtonElement>('button.dw-tile');

  function openRest(rest: RestRank | undefined) {
    if (exit.dialog.open) return;
    const before = opened;
    dropEarly();
    opened = rest;
    picked = [];
    render();
    if (rest !== undefined) noteButton(cells.findIndex(Boolean))?.focus({ preventScroll: true });
    else if (before !== undefined) bed.focus(before);
  }

  /** Put a note in the open hole or take it back. The rest fills itself when two or more notes add up. */
  function toggleNote(index: number) {
    if (opened === undefined || !cells[index] || exit.dialog.open) return;
    picked = picked.includes(index) ? picked.filter(value => value !== index) : [...picked, index];
    const result = buryNotes(cells, available, opened, picked, Math.random, goal);
    if (!result) {
      render();
      noteButton(index)?.focus({ preventScroll: true });
      return;
    }
    ledger.buried(result.notes, opened, result.sentence);
    letGo();
    cells = result.cells;
    available = result.remaining;
    opened = undefined;
    picked = [];
    if (assigned) reportStudentStatus('working', classRound);
    render();
    bed.dig();
    board.focus({ preventScroll: true });
  }

  function dropEarly() {
    clearTimeout(early);
    early = undefined;
  }

  /** Every way to move comes through here, so no amount of mashing gets ahead of the board. */
  function steer(direction: Direction, held = false) {
    const now = performance.now(), since = now - movedAt;
    if (held && since < pace.repeatGap) return;
    // Presses that move nothing still count as quick play.
    const quick = now - pressedAt < pace.quick;
    pressedAt = now;
    dropEarly();
    if (since >= pace.gap) play(direction, quick);
    else early = window.setTimeout(() => { early = undefined; play(direction, quick); }, pace.gap - since);
  }

  function play(direction: Direction, quick: boolean) {
    // A note in the hand belongs to the board as it is now.
    if (node.querySelector('dialog[open]') || opened !== undefined || press?.ghost) return;
    const next = move(cells, direction, Math.random, goal);
    if (!next) return;
    movedAt = performance.now();
    const old = slots.map(slot => slot.firstElementChild);
    const before = cells;
    cells = next.cells;
    moves++;
    ledger.merged(next.merged);
    toast.merged(next.merged);
    if (assigned) reportStudentStatus('working', classRound);
    render();
    animate(old, before, next.travel, quick);
  }

  /**
   * A tie pops up across each pair about to merge, then the blocks slide together and become the longer note.
   * In quick play there is no pause. The tie rides along with the sliding blocks.
   * All of it is drawn over a move that is already finished, so the next move never waits. It clears this one.
   */
  function animate(old: readonly (Element | null)[], before: readonly number[], travel: readonly { from: number; to: number }[], quick: boolean) {
    const still = matchMedia('(prefers-reduced-motion: reduce)').matches;
    const pairs = travel.flatMap((step, i) => travel[i + 1]?.to === step.to ? [{ from: step.from, other: travel[i + 1]!.from, to: step.to }] : []);
    if (still && (quick || !pairs.length)) return;
    const hold = !pairs.length || quick ? 0 : still ? 160 : 110;
    const slideTime = still ? 0 : quick ? 70 : 85;
    slots.forEach((slot, index) => {
      const merged = pairs.some(pair => pair.to === index);
      slot.firstElementChild?.animate(still ? [{ opacity: 0 }, { opacity: 0 }] : merged
        ? [{ opacity: 0, scale: .92 }, { opacity: 1, scale: 1.12, offset: .4 }, { opacity: 1, scale: 1 }]
        : [{ opacity: 0 }, { opacity: 1 }],
      still ? { duration: hold } : { delay: hold + slideTime - 10, duration: merged ? 140 : 50, fill: 'backwards' });
    });
    for (const { from, to } of travel) {
      const tile = old[from];
      if (!tile) continue;
      const origin = slots[from]!, target = slots[to]!;
      tile.getAnimations().forEach(animation => animation.cancel());
      tile.classList.add('dw-travel');
      tile.setAttribute('aria-hidden', 'true');
      target.append(tile);
      const offset = 'translate(' + (origin.offsetLeft - target.offsetLeft) + 'px,' + (origin.offsetTop - target.offsetTop) + 'px)';
      const animation = tile.animate([{ transform: offset }, { transform: still ? offset : 'none' }],
        still ? { duration: hold } : { delay: hold, duration: slideTime, easing: 'ease-in', fill: 'backwards' });
      animation.onfinish = () => tile.remove();
    }
    if (!pairs.length) return;
    ties = document.createElementNS('http://www.w3.org/2000/svg', 'svg');
    ties.setAttribute('class', 'dw-ties');
    ties.setAttribute('aria-hidden', 'true');
    board.append(ties);
    const layer = ties;
    for (const { from, other, to } of pairs) {
      const corner = (index: number) => ({ x: slots[index]!.offsetLeft, y: slots[index]!.offsetTop });
      const [a, b, end] = [corner(from), corner(other), corner(to)];
      const tie = boardTie(before[from]!, a, b, slots[to]!.offsetWidth);
      layer.append(tie);
      const home = 'translate(' + (end.x - (a.x + b.x) / 2) + 'px,' + (end.y - (a.y + b.y) / 2) + 'px)';
      const total = hold + slideTime;
      const animation = tie.animate(still ? [{ opacity: 1 }, { opacity: 1 }] : quick ? [{ opacity: 1, transform: 'none' }, { opacity: 1, transform: home + ' scale(.5)' }] : [
        { opacity: .4, transform: 'scale(.6)' }, { opacity: 1, transform: 'scale(1.1)', offset: 45 / total },
        { opacity: 1, transform: 'none', offset: hold / total }, { opacity: 1, transform: home + ' scale(.5)' },
      ], { duration: total });
      animation.onfinish = () => { tie.remove(); if (!layer.childElementCount) layer.remove(); };
    }
  }

  function reset() {
    dropEarly();
    letGo();
    movedAt = pressedAt = -Infinity;
    cells = openingBoard(Math.random, layout);
    best = boardBeats(cells);
    moves = 0;
    available = restRanks;
    opened = undefined;
    picked = [];
    toast.reset();
    ledger.goal(goal);
    render();
    board.focus();
  }

  function beforeLeave(leave: () => void, action?: GameAction) {
    const status = boardStatus(cells, available, goal);
    if (moves && (status === 'playing' || status === 'needs-rest')) exit.ask(leave, action);
    else leave();
  }

  // Holding Enter on a hole or note would press it many times a second.
  node.addEventListener('keydown', event => { if (event.repeat && event.key === 'Enter') event.preventDefault(); });

  function keydown(event: KeyboardEvent) {
    if (event.defaultPrevented || event.altKey || event.ctrlKey || event.metaKey || event.shiftKey ||
        document.querySelector('dialog[open]') || (document.activeElement !== document.body && !node.contains(document.activeElement))) return;
    if (opened !== undefined && event.key === 'Escape') {
      openRest(undefined);
      return;
    }
    const direction = directions.find(value => 'arrow' + value === event.key.toLowerCase());
    if (!direction) return;
    event.preventDefault();
    if (opened !== undefined) {
      const notes = Array.from(board.querySelectorAll<HTMLButtonElement>('button.dw-tile'));
      const current = notes.findIndex(note => note === document.activeElement);
      const step = direction === 'left' || direction === 'up' ? -1 : 1;
      notes[current < 0 ? 0 : (current + step + notes.length) % notes.length]?.focus();
    } else steer(direction, event.repeat);
  }
  document.addEventListener('keydown', keydown);

  function letGo() {
    press?.ghost?.remove();
    press = undefined;
    bed.aim(undefined);
  }
  board.addEventListener('pointerdown', event => {
    if (press || !event.isPrimary || event.button !== 0) return;
    const slot = (event.target as Element).closest<HTMLDivElement>('.dw-cell');
    const index = slot ? slots.indexOf(slot) : -1;
    board.setPointerCapture(event.pointerId);
    press = { id: event.pointerId, x: event.clientX, y: event.clientY, at: event.timeStamp, index: cells[index] ? index : -1 };
  });
  board.addEventListener('pointermove', event => {
    if (press?.id !== event.pointerId) return;
    const { clientX: x, clientY: y } = event;
    if (!press.ghost) {
      if (press.index < 0 || picked.includes(press.index)) return;
      if (opened !== undefined) {
        if (Math.hypot(x - press.x, y - press.y) < 7) return;
      } else {
        // A quick flick past the edge is still a swipe. Carrying a note out of the board picks it up.
        const edge = board.getBoundingClientRect();
        const outside = x < edge.left || x > edge.right || y < edge.top || y > edge.bottom;
        if (!outside || !available.length || event.timeStamp - press.at < 180) return;
      }
      press.ghost = noteFace(cells[press.index]!);
      press.ghost.classList.add('dw-ghost');
      node.append(press.ghost);
    }
    press.ghost.style.left = x + 'px';
    press.ghost.style.top = y + 'px';
    bed.aim(opened !== undefined && bed.contains(x, y) ? opened : bed.holeAt(x, y));
  });
  board.addEventListener('lostpointercapture', event => {
    if (press?.id === event.pointerId) letGo();
  });
  board.addEventListener('pointerup', event => {
    if (press?.id !== event.pointerId) return;
    const { x, y, index, ghost } = press;
    letGo();
    const dx = event.clientX - x;
    const dy = event.clientY - y;
    if (ghost && bed.contains(event.clientX, event.clientY)) {
      const rest = opened ?? bed.holeAt(event.clientX, event.clientY);
      if (rest === undefined) return;
      if (opened === undefined) openRest(rest);
      toggleNote(index);
      return;
    }
    // Dropped on the treats, which take no notes. It was not a swipe either.
    if (ghost && bed.node.contains(document.elementFromPoint(event.clientX, event.clientY))) return;
    if (opened !== undefined) {
      if (!ghost && index >= 0 && Math.hypot(dx, dy) < 12) toggleNote(index);
      return;
    }
    if (Math.max(Math.abs(dx), Math.abs(dy)) < 22) return;
    steer(Math.abs(dx) >= Math.abs(dy) ? (dx > 0 ? 'right' : 'left') : (dy > 0 ? 'down' : 'up'));
  });
  // Pointer taps are handled on release. Keyboard and assistive activation use click.
  board.addEventListener('click', event => {
    const slot = (event.target as Element).closest<HTMLDivElement>('.dw-cell');
    if (event.detail === 0 && slot) toggleNote(slots.indexOf(slot));
  });
  ledger.goal(goal);
  render();
  return { node, capture: () => goal === 'beats' ? {layout, goal} : {layout}, beforeLeave, dispose() { document.removeEventListener('keydown', keydown); dropEarly(); toast.hide(); exit.dismiss(); } };
}
