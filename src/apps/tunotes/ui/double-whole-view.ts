import { button, el } from '../../../shared/ui/components.ts';
import { boardStatus, directions, fixedRest, move, noteNames, openingBoard, type BoardLayout, type Direction } from '../engine/double-whole.ts';
import { doubleWholeSymbol } from './double-whole-symbol.ts';
import { endRun } from './end-run.ts';
import './double-whole.css';

const arrows = { left: '←', up: '↑', down: '↓', right: '→' } as const;

export function doubleWholeView() {
  const layouts = [
    { value: 'corner-rests', name: '4×4 Corner Rests' },
    { value: 4, name: '4×4 Classic' },
    { value: 3, name: '3×3 Challenge' },
  ] as const;
  let layout: BoardLayout = 'corner-rests';
  let cells = openingBoard(Math.random, layout);
  let moves = 0;
  let swipe: { id: number; x: number; y: number } | undefined;
  const node = el('section', 'double-whole');
  const stage = el('div', 'dw-stage');
  const board = el('div', 'dw-board');
  board.tabIndex = 0;
  board.setAttribute('role', 'group');
  board.setAttribute('aria-label', 'Note board. Use the arrow keys to slide.');
  let slots: HTMLDivElement[] = [];
  const counter = el('strong', 'dw-counter');
  const heading = el('h2');
  const feedback = el('div', 'dw-feedback');
  feedback.setAttribute('role', 'status');
  feedback.append(heading, counter);
  const pad = el('div', 'dw-pad');
  const controls = directions.map(direction => {
    const control = button(arrows[direction], () => play(direction));
    control.setAttribute('aria-label', 'Slide ' + direction);
    return control;
  });
  const replay = button('Play again', reset, true);
  pad.append(...controls, replay);
  stage.append(feedback, board, pad);

  const guide = el('aside', 'dw-guide');
  const ladder = el('ol', 'dw-ladder');
  const steps = noteNames.slice(1).map((name, i) => {
    const item = el('li');
    const icon = el('span', 'dw-example');
    icon.dataset.rank = String(i + 1);
    icon.append(doubleWholeSymbol(i + 1));
    item.append(icon, el('span', '', name));
    return item;
  });
  ladder.append(...steps);
  const exit = endRun(reset, () => { swipe = undefined; }, () => {});
  const restart = button('New game', () => beforeLeave(reset));
  const actions = el('div', 'control-row');
  const layoutButtons = layouts.map(({ value, name }) => button('Play ' + name, () => beforeLeave(() => {
    layout = value;
    reset();
  })));
  const rules = el('p');
  actions.append(restart, ...layoutButtons);
  guide.append(el('h2', '', 'Make a double whole'), rules, ladder, actions);
  node.append(stage, guide, exit.dialog);

  function render() {
    const size = Math.sqrt(cells.length);
    if (cells.length !== slots.length) {
      slots = cells.map(() => el('div', 'dw-cell'));
      board.replaceChildren(...slots);
      board.style.setProperty('--board-size', String(size));
    }
    layoutButtons.forEach((control, i) => { control.hidden = layouts[i]!.value === layout; });
    rules.textContent = 'Swipe the board or use the arrows. Two matching notes become one twice as long.' +
      (layout === 'corner-rests' ? ' The two corner rests stay in place and block notes.' : '');
    const status = boardStatus(cells);
    const highest = Math.max(...cells);
    heading.textContent = status === 'won' ? 'You made a double whole!' :
      status === 'lost' ? 'No moves left' : layouts.find(item => item.value === layout)!.name;
    counter.textContent = moves + (moves === 1 ? ' move' : ' moves');
    controls.forEach(control => { control.disabled = status !== 'playing'; });
    controls.forEach(control => { control.hidden = status !== 'playing'; });
    replay.hidden = status === 'playing';
    restart.hidden = status !== 'playing';
    slots.forEach((slot, index) => {
      const rank = cells[index]!;
      slot.replaceChildren();
      slot.setAttribute('role', 'img');
      slot.setAttribute('aria-label', 'Row ' + (1 + Math.floor(index / size)) + ', column ' + (1 + index % size) + ', ' + (rank === fixedRest ? 'fixed corner rest' : noteNames[rank] || 'empty'));
      if (!rank) return;
      const tile = el('span', 'dw-tile');
      tile.dataset.rank = String(rank);
      tile.append(doubleWholeSymbol(rank));
      slot.append(tile);
    });
    steps.forEach((step, i) => { step.toggleAttribute('data-reached', i + 1 <= highest); });
  }

  function play(direction: Direction) {
    if (exit.dialog.open) return;
    const next = move(cells, direction);
    if (!next) return;
    const old = slots.map(slot => slot.firstElementChild);
    cells = next.cells;
    moves++;
    render();
    if (!matchMedia('(prefers-reduced-motion: reduce)').matches) {
      for (const slot of slots) {
        if (slot.firstElementChild?.getAttribute('data-rank') === String(fixedRest)) continue;
        slot.firstElementChild?.animate([{ opacity: 0 }, { opacity: 1 }], { delay: 110, duration: 65, fill: 'backwards' });
      }
      for (const { from, to } of next.travel) {
        const tile = old[from];
        if (!tile) continue;
        const origin = slots[from]!;
        const target = slots[to]!;
        tile.getAnimations().forEach(animation => animation.cancel());
        tile.classList.add('dw-travel');
        tile.setAttribute('aria-hidden', 'true');
        target.append(tile);
        const offset = 'translate(' + (origin.offsetLeft - target.offsetLeft) + 'px,' + (origin.offsetTop - target.offsetTop) + 'px)';
        const animation = tile.animate([{ transform: offset }, { transform: 'none' }], { duration: 115, easing: 'ease-out' });
        animation.onfinish = () => tile.remove();
      }
    }
  }

  function reset() {
    cells = openingBoard(Math.random, layout);
    moves = 0;
    render();
    board.focus();
  }

  function beforeLeave(leave: () => void) {
    if (moves && boardStatus(cells) === 'playing') exit.ask(leave);
    else leave();
  }

  function keydown(event: KeyboardEvent) {
    if (event.defaultPrevented || event.altKey || event.ctrlKey || event.metaKey || event.shiftKey ||
        document.querySelector('dialog[open]') || (document.activeElement !== document.body && !node.contains(document.activeElement))) return;
    const direction = directions.find(value => 'arrow' + value === event.key.toLowerCase());
    if (!direction) return;
    event.preventDefault();
    play(direction);
  }
  document.addEventListener('keydown', keydown);
  board.addEventListener('pointerdown', event => {
    if (!event.isPrimary || event.button !== 0) return;
    board.setPointerCapture(event.pointerId);
    swipe = { id: event.pointerId, x: event.clientX, y: event.clientY };
  });
  board.addEventListener('lostpointercapture', event => {
    if (swipe?.id === event.pointerId) swipe = undefined;
  });
  board.addEventListener('pointerup', event => {
    if (swipe?.id !== event.pointerId) return;
    const dx = event.clientX - swipe.x;
    const dy = event.clientY - swipe.y;
    swipe = undefined;
    if (Math.max(Math.abs(dx), Math.abs(dy)) < 22) return;
    play(Math.abs(dx) >= Math.abs(dy) ? (dx > 0 ? 'right' : 'left') : (dy > 0 ? 'down' : 'up'));
  });
  render();
  return { node, beforeLeave, dispose() { document.removeEventListener('keydown', keydown); exit.dismiss(); } };
}
