import { names as brandNames } from '../../../shared/brand/names.ts';
import { activeRoom, reportStudentStatus } from '../../../shared/classroom/connection.ts';
import { createArcadeArtwork } from '../../../shared/ui/arcade-artwork.ts';
import { button, el, field, select } from '../../../shared/ui/components.ts';
import { YardSweeper, yards, type Difficulty, type Size } from '../engine/yard-sweeper.ts';
import { endRun, type GameAction } from './end-run.ts';
import { clueNames, clueSymbol } from './yard-sweeper-notes.ts';
import './yard-sweeper.css';

const settingsKey = 'tunotes:yard-sweeper-settings';
function preferences() {
  const defaults = { size: 'Small' as Size, difficulty: 'Easy' as Difficulty, key: false };
  try {
    const saved = JSON.parse(localStorage.getItem(settingsKey) ?? '{}');
    if (Object.hasOwn(yards, saved.size)) defaults.size = saved.size;
    if (['Easy', 'Normal', 'Hard'].includes(saved.difficulty)) defaults.difficulty = saved.difficulty;
    defaults.key = saved.key === true;
  } catch { /* Defaults also work with storage disabled. */ }
  return defaults;
}

export function yardSweeperView(assigned?: ReturnType<typeof preferences>) {
  const classRound = activeRoom()?.state?.round;
  const prefs = assigned ? {...assigned} : preferences();
  function save() {
    if (assigned) return;
    try { localStorage.setItem(settingsKey, JSON.stringify(prefs)); } catch { /* Memory-only session. */ }
  }
  let game = new YardSweeper(prefs.size, prefs.difficulty);
  let markMode = false, focus = 0;
  let started: number | undefined, timer: number | undefined;
  const cells: HTMLButtonElement[] = [];
  const node = el('section', 'sweeper');
  const tools = el('aside', 'sweeper-tools');
  const controls = el('div', 'sweeper-settings');
  const art = createArcadeArtwork('yard-sweeper');
  const status = el('h2');
  status.setAttribute('role', 'status');
  const heading = el('div', 'sweeper-heading');
  heading.append(art, status);
  const exit = endRun(() => reset(), () => {}, () => {});
  function beforeLeave(leave: () => void, action?: GameAction) {
    if (!game.finished && (game.board || game.marks.size)) exit.ask(leave, action);
    else leave();
  }
  const size = select(Object.entries(yards).map(([value, config]) => ({ value, label: value + ' · ' + config.width + ' × ' + config.width })));
  const difficulty = select(['Easy', 'Normal', 'Hard'].map(value => ({ value, label: value })));
  size.value = prefs.size;
  difficulty.value = prefs.difficulty;
  function change() {
    const nextSize = size.value as Size, nextDifficulty = difficulty.value as Difficulty;
    size.value = prefs.size;
    difficulty.value = prefs.difficulty;
    beforeLeave(() => {
      size.value = prefs.size = nextSize;
      difficulty.value = prefs.difficulty = nextDifficulty;
      save();
      reset();
    }, nextSize !== prefs.size ? 'size' : 'difficulty');
  }
  size.onchange = difficulty.onchange = change;
  const restart = button('New game', () => beforeLeave(reset, 'restart'));
  controls.append(field('Board size', size), field('Difficulty', difficulty), restart);
  const helpDialog = el('dialog', 'arcade-dialog sweeper-help-dialog');
  helpDialog.setAttribute('aria-label', 'How to play');
  const helpHeader = el('div', 'sweeper-dialog-header');
  helpHeader.append(el('h2', '', 'How to play'), button('Close', () => helpDialog.close()));
  const helpBody = el('div', 'sweeper-dialog-body');
  helpBody.append(
    el('p', '', `${brandNames.character} had lots of treats and had to use the yard… as dogs do! Luckily, he left musical hints so you can watch your step. Count the beats of each note to know how many “Puppy Piles” touch that square (even diagonally). Can you count the notes and clear the yard?`),
    el('p', '', `Right-click, press and hold, or switch to Mark to place ${brandNames.character} over a Puppy Pile. Tap or click a note again once all its nearby piles are marked to clear the rest of its neighbors. Open the Rhythm Key anytime to check a note’s beats.`),
    el('p', '', 'Keyboard: use arrow keys to move, Space or Enter to reveal, and F to mark.'),
  );
  helpDialog.append(helpHeader, helpBody);
  const helpButton = button('How to play', () => helpDialog.showModal());
  helpButton.classList.add('sweeper-help-trigger');
  helpDialog.addEventListener('click', event => { if (event.target === helpDialog) helpDialog.close(); });
  helpDialog.addEventListener('close', () => { if (node.isConnected) helpButton.focus(); });
  tools.append(heading, controls, helpButton);

  const play = el('div', 'sweeper-play');
  const stats = el('div', 'sweeper-stats');
  const remaining = el('span'), elapsed = el('span');
  elapsed.setAttribute('role', 'timer');
  stats.append(remaining, elapsed);
  const modes = el('div', 'sweeper-modes');
  modes.setAttribute('role', 'group');
  modes.setAttribute('aria-label', 'Tap action');
  function setMode(mark: boolean) {
    markMode = mark;
    revealMode.setAttribute('aria-pressed', String(!mark));
    markerMode.setAttribute('aria-pressed', String(mark));
  }
  const revealMode = button('Reveal', () => setMode(false));
  const markerMode = button('Mark', () => setMode(true));
  modes.append(revealMode, markerMode);

  const key = el('section', 'sweeper-key');
  key.id = 'sweeper-key';
  function showKey(open: boolean) {
    key.hidden = !open;
    keyButton.setAttribute('aria-expanded', String(open));
    prefs.key = open;
    save();
  }
  const keyButton = button('Rhythm Key', () => showKey(!prefs.key));
  keyButton.setAttribute('aria-controls', key.id);
  const legend = el('ul');
  for (const [beats, name] of clueNames) {
    const item = el('li');
    item.append(clueSymbol(beats), el('span', '', name), el('b', '', String(beats)));
    legend.append(item);
  }
  key.append(el('h2', '', 'Rhythm Key'), el('p', '', 'Beats = nearby Puppy Piles'), legend,
    button('Close key', () => { showKey(false); keyButton.focus(); }));
  showKey(prefs.key);
  const toolbar = el('div', 'sweeper-toolbar');
  toolbar.append(modes, keyButton, key);
  const scroll = el('div', 'sweeper-scroll');
  const grid = el('div', 'sweeper-grid');
  grid.setAttribute('role', 'grid');
  grid.setAttribute('aria-label', 'Yard');
  scroll.append(grid);
  play.append(stats, toolbar, scroll);
  node.append(tools, play, helpDialog, exit.dialog);
  node.addEventListener('keydown', e => {
    if (e.key === 'Escape' && prefs.key && !exit.dialog.open && !helpDialog.open) { showKey(false); keyButton.focus(); }
  });

  function tick() {
    const seconds = started === undefined ? 0 : Math.floor((performance.now() - started) / 1000);
    elapsed.textContent = 'Time ' + Math.floor(seconds / 60) + ':' + String(seconds % 60).padStart(2, '0');
  }
  function render() {
    const messages = { ready: `Help ${brandNames.character} clear the yard!`, playing: 'Clearing the yard', won: 'All clear! The yard is safe.', lost: 'Uh-oh. Watch your step!' };
    if (status.textContent !== messages[game.phase]) status.textContent = messages[game.phase];
    restart.textContent = game.finished ? 'Try another yard' : 'New game';
    remaining.textContent = 'Puppy Piles left ' + (game.count - game.marks.size);
    for (const [i, cell] of cells.entries()) {
      const value = game.board?.[i] ?? 0;
      const state = game.phase === 'lost' && value === -1 ? 'hazard' :
        game.marks.has(i) ? 'marked' : game.revealed.has(i) ? 'cleared' : 'covered';
      if (cell.dataset.state === state) continue;
      cell.dataset.state = state;
      cell.replaceChildren();
      let label: string = state;
      if (state === 'hazard') {
        cell.textContent = '💩';
        label = game.revealed.has(i) ? 'Stepped on a Puppy Pile' : 'Puppy Pile';
      } else if (state === 'marked') {
        cell.append(el('span', 'sweeper-marker'));
      } else if (state === 'cleared' && value) {
        cell.append(clueSymbol(value));
        label = clueNames.get(value) + ', ' + value + ' nearby ' + (value === 1 ? 'Puppy Pile' : 'Puppy Piles');
      }
      cell.setAttribute('aria-label', 'Row ' + (1 + Math.floor(i / game.width)) + ', column ' + (1 + i % game.width) + ', ' + label);
    }
  }
  function activate(i: number, mark: boolean) {
    if (game.finished) return;
    if (mark) game.mark(i);
    else {
      if (started === undefined && !game.marks.has(i)) {
        started = performance.now();
        if (assigned) reportStudentStatus('working', classRound);
        timer = window.setInterval(tick, 250);
      }
      game.reveal(i);
      if (game.finished) { clearInterval(timer); tick(); }
    }
    render();
  }
  function move(next: number) {
    cells[focus]!.tabIndex = -1;
    focus = next;
    cells[focus]!.tabIndex = 0;
  }
  function indexOf(target: EventTarget | null) {
    return target instanceof Element ? target.closest<HTMLButtonElement>('[data-index]') : null;
  }
  grid.addEventListener('focusin', event => {
    const cell = indexOf(event.target);
    if (cell) move(Number(cell.dataset.index));
  });
  grid.onkeydown = event => {
    const i = focus, w = game.width;
    const steps: Record<string, number> = {
      ArrowLeft: i % w ? i - 1 : i, ArrowRight: i % w < w - 1 ? i + 1 : i,
      ArrowUp: Math.max(i % w, i - w), ArrowDown: Math.min(w * (w - 1) + i % w, i + w),
    };
    if (Object.hasOwn(steps, event.key)) {
      event.preventDefault();
      cells[steps[event.key]!]!.focus();
    } else if ([' ', 'enter', 'f'].includes(event.key.toLowerCase()) && !event.ctrlKey && !event.metaKey && !event.altKey) {
      event.preventDefault();
      if (!event.repeat) activate(i, event.key.toLowerCase() === 'f');
    }
  };
  let hold: number | undefined, held = false, originX = 0, originY = 0;
  function cancelHold() { clearTimeout(hold); hold = undefined; }
  grid.onpointerdown = event => {
    cancelHold();
    held = false;
    const cell = indexOf(event.target);
    if (!cell || event.pointerType === 'mouse' || !event.isPrimary) return;
    originX = event.clientX;
    originY = event.clientY;
    hold = window.setTimeout(() => { held = true; activate(Number(cell.dataset.index), true); }, 450);
  };
  grid.onpointermove = event => {
    if (hold !== undefined && Math.hypot(event.clientX - originX, event.clientY - originY) > 8) {
      held = true;
      cancelHold();
    }
  };
  grid.onpointerup = grid.onpointercancel = grid.onpointerleave = cancelHold;
  grid.oncontextmenu = event => {
    const cell = indexOf(event.target);
    if (!cell) return;
    event.preventDefault();
    if (event.button === 2 && !(event instanceof PointerEvent && event.pointerType === 'touch') && hold === undefined && !held) activate(Number(cell.dataset.index), true);
  };
  grid.onclick = event => {
    const cell = indexOf(event.target);
    if (cell && !held) {
      const i = Number(cell.dataset.index);
      activate(i, markMode && !game.revealed.has(i));
    }
    held = false;
  };
  function reset() {
    cancelHold();
    clearInterval(timer);
    started = undefined;
    tick();
    game = new YardSweeper(prefs.size, prefs.difficulty);
    node.dataset.size = game.size;
    setMode(false);
    focus = 0;
    cells.length = 0;
    grid.replaceChildren();
    grid.style.setProperty('--columns', String(game.width));
    for (let y = 0; y < game.width; y++) {
      const row = el('div', 'sweeper-row');
      row.setAttribute('role', 'row');
      for (let x = 0; x < game.width; x++) {
        const cell = el('button', 'sweeper-cell');
        cell.type = 'button';
        cell.setAttribute('role', 'gridcell');
        cell.tabIndex = cells.length === 0 ? 0 : -1;
        cell.dataset.index = String(cells.length);
        cells.push(cell);
        row.append(cell);
      }
      grid.append(row);
    }
    scroll.scrollTo(0, 0);
    render();
  }
  const events = new AbortController();
  let pausedAt: number | undefined;
  window.addEventListener('class-pause', () => {
    cancelHold();
    if (started !== undefined && !game.finished) {
      clearInterval(timer);
      pausedAt = performance.now();
    }
  }, {signal:events.signal});
  window.addEventListener('class-resume', () => {
    if (started !== undefined && pausedAt !== undefined) {
      started += performance.now() - pausedAt;
      timer = window.setInterval(tick,250);
    }
    pausedAt = undefined;
  }, {signal:events.signal});
  reset();
  return { node, capture: () => ({...prefs}), beforeLeave, dispose() { events.abort(); clearInterval(timer); cancelHold(); if (helpDialog.open) helpDialog.close(); exit.dismiss(); } };
}
