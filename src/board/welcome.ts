import type { Board } from './model.ts';

export function welcome(hint: HTMLElement, board: Board, starter: HTMLButtonElement, opener: HTMLButtonElement) {
  const dismissed = new Set<string>();
  let current: string;
  function open(id = current) {
    current = id;
    if (board.items.length || Object.keys(board.spots ?? {}).length) dismissed.add(id);
    hint.hidden = dismissed.has(id);
    hint.inert = hint.hidden;
  }
  function dismiss() {
    if (hint.inert) return;
    dismissed.add(current);
    hint.inert = true;
  }
  // Give the dialog a visible focus destination when it closes.
  starter.addEventListener('click', () => opener.focus({ preventScroll: true }), true);
  starter.addEventListener('click', dismiss);
  // Let the starter finish its native click, including Space on keyup.
  function press(e: Event) {
    if (!starter.contains(e.target as Node)) dismiss();
  }
  document.addEventListener('pointerdown', press, true);
  document.addEventListener('click', press, true);
  document.addEventListener('keydown', e => {
    if (!(e.target instanceof HTMLElement)) return;
    if ((e.key === 'Enter' || e.key === ' ') && e.target.closest('button, a, input, select')) press(e);
    if (e.key.startsWith('Arrow') && e.target.closest('.visitor')) press(e);
  }, true);

  // A resting visitor leaves the invitation clear. It never obstructs a drop.
  function restingSpace() {
    if (hint.inert || board.items.length) return [];
    const w = hint.offsetWidth, h = hint.offsetHeight;
    return [{ x: hint.offsetLeft - w / 2, y: hint.offsetTop - h / 2, w, h }];
  }
  return { open, restingSpace };
}
