import { button, el } from '../../../shared/ui/components.ts';

/** Keep the current run until the player chooses an exit destination. */
export function endRun(setup: () => void, hold: () => void, resume: () => void) {
  const dialog = el('dialog', 'arcade-dialog');
  dialog.setAttribute('aria-label', 'End this run?');
  let destination: (() => void) | undefined;
  const keep = button('Keep playing', () => dialog.close(), true);
  const end = button('End run', () => {
    const leave = destination;
    destination = undefined;
    dialog.close();
    leave?.();
  });
  const actions = el('div', 'control-row');
  actions.append(keep, end);
  dialog.append(el('h2', '', 'End this run?'), el('p', '', 'You won’t be able to resume this run.'), actions);
  function ask(leave: () => void) {
    if (dialog.open) return;
    destination = leave;
    dialog.showModal();
    keep.focus();
    hold();
  }
  dialog.addEventListener('close', () => {
    if (!dialog.open && destination) { destination = undefined; resume(); }
  });
  return {
    dialog, button: button('End run', () => ask(setup)), ask,
    dismiss() { destination = undefined; if (dialog.open) dialog.close(); },
  };
}
