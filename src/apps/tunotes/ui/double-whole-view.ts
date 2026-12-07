import { button, el } from '../../../shared/ui/components.ts';
import { restTray } from './double-whole-rests.ts';
import { deployRest, restRanks, type RestRank, boardStatus, directions, fixedRest, move, noteNames, openingBoard, type BoardLayout, type Direction } from '../engine/double-whole.ts';
import { doubleWholeSymbol } from './double-whole-symbol.ts';
import { endRun } from './end-run.ts';
import './double-whole.css';

const arrows = { left: '←', up: '↑', down: '↓', right: '→' } as const;

export function doubleWholeView() {
  const layouts = [
    { value: 'deployable-rests', name: '3×3 Rest Rescue' },
    { value: 'corner-rests', name: '4×4 Corner Rests' },
    { value: 4, name: '4×4 Classic' },
    { value: 3, name: '3×3 Challenge' },
  ] as const;
  let layout: BoardLayout = 'deployable-rests';
  let available: readonly RestRank[] = restRanks;
  let selected: RestRank | undefined;
  let cells = openingBoard(Math.random, layout);
  let moves = 0;
  let swipe: { id: number; x: number; y: number } | undefined;
  const node = el('section', 'double-whole');
  const intro = el('div', 'dw-intro');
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
  const tray = restTray(board, rank => {
    selected = rank;
    render();
  }, clearNote);
  intro.append(feedback, el('p', 'dw-goal', 'Swipe matching notes together to make a double whole.'));
  const tools = el('div', 'dw-tools');
  tools.append(tray.node, pad);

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
  const options = gameDialog('Game options');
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
  function chooseGame(start: () => void) {
    options.dialog.close();
    beforeLeave(start);
  }
  const restart = button('New game', () => chooseGame(reset));
  const actions = el('div', 'control-row');
  const layoutButtons = layouts.map(({ value, name }) => button('Play ' + name, () => chooseGame(() => {
    layout = value;
    reset();
  })));
  const rules = el('p');
  actions.append(restart, ...layoutButtons);
  help.body.append(el('p', '', 'Swipe the board, press an arrow key, or tap an arrow. Two matching notes merge into the next longer note.'), ladder, rules);
  options.body.append(actions);
  const menu = el('div', 'dw-menu');
  menu.append(help.trigger, options.trigger);
  tools.append(menu);
  node.append(intro, board, tools, help.dialog, options.dialog, exit.dialog);

  function render() {
    const size = Math.sqrt(cells.length);
    if (cells.length !== slots.length) {
      slots = cells.map(() => el('div', 'dw-cell'));
      board.replaceChildren(...slots);
      board.style.setProperty('--board-size', String(size));
    }
    layoutButtons.forEach((control, i) => { control.hidden = layouts[i]!.value === layout; });
    rules.hidden = layout === 3 || layout === 4;
    rules.textContent = layout === 'corner-rests' ? 'The two corner rests stay in place and block notes.' :
      'Drag a rest onto a matching note, or select the rest and then the note. Each rest clears one square once per game. You can still use it when the board jams.';
    tray.node.hidden = layout !== 'deployable-rests';
    const status = boardStatus(cells, available);
    if (!tray.node.hidden) {
      tray.update(cells, available, selected);
      tray.hint.hidden = available.length === 0 || status === 'won' || status === 'lost';
    }
    const highest = Math.max(...cells);
    heading.textContent = status === 'won' ? 'You made a double whole!' :
      status === 'lost' ? 'No moves left' : status === 'needs-rest' ? 'Use a rest to continue' : layouts.find(item => item.value === layout)!.name;
    counter.textContent = moves + (moves === 1 ? ' move' : ' moves');
    controls.forEach(control => { control.disabled = status !== 'playing'; });
    controls.forEach(control => { control.hidden = status !== 'playing'; });
    replay.hidden = status !== 'lost' && status !== 'won';
    restart.hidden = !replay.hidden;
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
      if (rank === selected) {
        const target = button('', () => clearNote(index));
        target.classList.add('dw-target');
        target.setAttribute('aria-label', 'Clear ' + slot.getAttribute('aria-label'));
        slot.setAttribute('role', 'group');
        slot.append(target);
      }
    });
    steps.forEach((step, i) => { step.toggleAttribute('data-reached', i + 1 <= highest); });
  }

  function clearNote(index: number) {
    if (selected === undefined || exit.dialog.open) return;
    const result = deployRest(cells, available, selected, index);
    if (!result) return;
    cells = result.cells;
    available = result.remaining;
    selected = undefined;
    render();
    board.focus({ preventScroll: true });
  }

  function play(direction: Direction) {
    if (exit.dialog.open) return;
    const next = move(cells, direction);
    if (!next) return;
    selected = undefined;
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
    available = layout === 'deployable-rests' ? restRanks : [];
    selected = undefined;
    render();
    board.focus();
  }

  function beforeLeave(leave: () => void) {
    const status = boardStatus(cells, available);
    if (moves && (status === 'playing' || status === 'needs-rest')) exit.ask(leave);
    else leave();
  }

  function keydown(event: KeyboardEvent) {
    if (event.defaultPrevented || event.altKey || event.ctrlKey || event.metaKey || event.shiftKey ||
        document.querySelector('dialog[open]') || (document.activeElement !== document.body && !node.contains(document.activeElement))) return;
    if (selected !== undefined && event.key === 'Escape') {
      selected = undefined;
      render();
      board.focus();
      return;
    }
    const direction = directions.find(value => 'arrow' + value === event.key.toLowerCase());
    if (!direction) return;
    event.preventDefault();
    if (selected !== undefined) {
      const targets = Array.from(board.querySelectorAll<HTMLButtonElement>('.dw-target'));
      if (targets.length) {
        const current = targets.findIndex(target => target === document.activeElement);
        const step = direction === 'left' || direction === 'up' ? -1 : 1;
        targets[current < 0 ? 0 : (current + step + targets.length) % targets.length]!.focus();
      }
    } else play(direction);
  }
  document.addEventListener('keydown', keydown);
  board.addEventListener('pointerdown', event => {
    if (selected !== undefined || !event.isPrimary || event.button !== 0) return;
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
