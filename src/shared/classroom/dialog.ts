import { button, el, row } from '../ui/components.ts';

export function leaveClassButton(send: () => boolean) {
  const leave = button('Leave Class', async () => {
    if (await confirmClassAction('Leave class?', 'This removes your spot and your current response from class. You can rejoin with the room code.', 'Leave Class')) {
      if (!send()) leave.textContent = 'Offline · Retry Leave Class';
    }
  });
  leave.classList.add('class-leave');
  return leave;
}

export function joinActions(form: HTMLFormElement, dialog: HTMLDialogElement, label: string, join: (projector: boolean) => void) {
  const student = button(label, undefined, true);
  const projector = button('Join as projector');
  student.type = projector.type = 'submit';
  const actions = el('div', 'class-join-actions');
  actions.append(row(button('Cancel', () => dialog.close()), student), projector);
  form.onsubmit = event => {
    event.preventDefault();
    join(event.submitter === projector);
  };
  return actions;
}

export function confirmClassAction(title: string, detail: string, action: string) {
  return new Promise<boolean>(resolve => {
    const dialog = el('dialog', 'suite-join class-confirm');
    dialog.setAttribute('aria-label', title);
    const cancel = button('Cancel', () => dialog.close());
    dialog.append(el('h2', '', title), el('p', '', detail),
      row(cancel, button(action, () => dialog.close('accept'), true)));
    dialog.addEventListener('close', () => {
      dialog.remove();
      resolve(dialog.returnValue === 'accept');
    }, { once: true });
    document.body.append(dialog);
    dialog.showModal();
    cancel.focus();
  });
}
