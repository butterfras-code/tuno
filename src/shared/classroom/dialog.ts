import { button, el, row, select } from '../ui/components.ts';

export function joinRoleSelect() {
  return select([{value: 'student', label: 'Student'}, {value: 'projector', label: 'Projector'}]);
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
