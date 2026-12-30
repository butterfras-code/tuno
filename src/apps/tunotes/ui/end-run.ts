import { button, el } from '../../../shared/ui/components.ts';

const prompts = {
  restart: { title: 'Start a new game?', confirm: 'Start new game' },
  size: { title: 'Change board size?', confirm: 'Change size' },
  goal: { title: 'Change goal?', confirm: 'Change goal' },
  difficulty: { title: 'Change difficulty?', confirm: 'Change difficulty' },
  setup: { title: 'Return to setup?', confirm: 'Return to setup' },
  leave: { title: 'Leave this game?', confirm: 'Leave game' },
};
export type GameAction = keyof typeof prompts;

/** Keep the current game until the player confirms the requested action. */
export function endRun(setup: () => void, hold: () => void, resume: () => void) {
  const dialog = el('dialog', 'arcade-dialog');
  const heading = el('h2');
  const warning = el('p', '', 'Your current game will be lost.');
  warning.id = 'game-progress-warning';
  dialog.setAttribute('aria-describedby', warning.id);
  let destination: (() => void) | undefined;
  const cancel = button('Cancel', () => dialog.close());
  cancel.autofocus = true;
  const confirm = button('', () => {
    const leave = destination;
    destination = undefined;
    dialog.close();
    leave?.();
  });
  confirm.classList.add('control--destructive');
  const actions = el('div', 'control-row game-confirm-actions');
  actions.append(cancel, confirm);
  dialog.append(heading, warning, actions);
  function ask(leave: () => void, action: GameAction = 'leave') {
    if (dialog.open) return;
    const prompt = prompts[action];
    heading.textContent = prompt.title;
    dialog.setAttribute('aria-label', prompt.title);
    confirm.textContent = prompt.confirm;
    destination = leave;
    dialog.showModal();
    hold();
  }
  dialog.addEventListener('close', () => {
    if (!dialog.open && destination) { destination = undefined; resume(); }
  });
  return {
    dialog, button: button(prompts.setup.confirm, () => ask(setup, 'setup')), ask,
    dismiss() { destination = undefined; if (dialog.open) dialog.close(); },
  };
}
