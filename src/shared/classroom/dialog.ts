import { activeRoom, participating, type View } from './connection.ts';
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

function responseSummary(state: View) {
  const seats = state.roster?.filter(participating) ?? [];
  if (!seats.length || state.classMode?.relay || !(state.exercise || state.classMode?.collective)) return '';
  const count = seats.filter(seat => seat.submitted).length;
  return `${count} of ${seats.length} received · ${seats.length - count} missing`;
}

export function endRoomButton(end: () => void, restoreFocus?: () => void) {
  const control = button('End class', async () => {
    const accepted = await confirmClassAction('End this class?',
      'Everyone disconnects and all responses are deleted. Independent practice can continue on each device.',
      'End class', 'transition');
    restoreFocus?.();
    if (accepted) end();
  });
  control.classList.add('class-destructive');
  return control;
}

export function confirmClassAction(title: string, detail: string, action: string,
  kind: 'remove' | 'launch' | 'transition' = 'remove') {
  return new Promise<boolean>(resolve => {
    const room = activeRoom();
    const round = room?.state?.round;
    const origin = document.activeElement;
    const dialog = el('dialog', 'suite-join class-confirm');
    dialog.setAttribute('aria-label', title);
    const cancel = button('Cancel', () => dialog.close());
    const accept = button(action, () => dialog.close('accept'), kind === 'launch');
    accept.dataset.confirm = '';
    if (kind !== 'launch') accept.classList.add('class-destructive');
    const summary = el('strong');
    if (room?.state && kind === 'transition') summary.textContent = responseSummary(room.state);
    const description = el('p', '', detail);
    description.id = 'class-consequence';
    summary.id = 'class-response-summary';
    dialog.setAttribute('aria-describedby', summary.id + ' ' + description.id);
    const body = el('div', 'class-confirm-body');
    body.append(el('h2', '', title), summary, description);
    dialog.append(body, row(cancel, accept));
    cancel.autofocus = true;
    document.body.append(dialog);
    // The click that opened the dialog has finished. A second press may land
    // right on Accept. Exclude it from hit testing until a fresh pointer-down
    // is safe, leaving keyboard and assistive activation available throughout.
    accept.style.pointerEvents = 'none';
    dialog.showModal();
    window.setTimeout(() => accept.style.removeProperty('pointer-events'), 500);
    // While the teacher considers the action, more seats can submit or disconnect.
    const unsubscribe = room?.subscribe(event => {
      if (event.kind === 'notice' && room.connected) return;
      if (event.kind !== 'state' || event.state.round !== round) {
        dialog.close();
        return;
      }
      if (kind === 'transition') summary.textContent = responseSummary(event.state);
    });
    dialog.addEventListener('close', () => {
      unsubscribe?.();
      dialog.remove();
      if (origin instanceof HTMLElement && origin.isConnected) origin.focus({preventScroll:true});
      resolve(dialog.returnValue === 'accept' && room?.state?.round === round);
    }, { once: true });
  });
}
