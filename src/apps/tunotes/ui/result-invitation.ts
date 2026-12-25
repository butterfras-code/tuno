import { buddyName } from '../../../shared/theme/buddy.ts';
import { button, el } from '../../../shared/ui/components.ts';
import type { Invitation } from '../engine/invitation.ts';

/** The results message and, after a strong round, equal choices for what to try next. */
export function resultInvitation(message: HTMLElement, choose: (kind: Invitation['kind']) => void, decline: () => void) {
  const node = el('div', 'result-invitation');
  const choices = el('div', 'result-invitation-choices');
  choices.setAttribute('role', 'group'); choices.setAttribute('aria-label', 'Something new to try');
  const notNow = button('Not now', decline);
  node.append(message, choices);
  function show(offered: readonly Invitation[]) {
    choices.hidden = !offered.length;
    choices.dataset.count = String(offered.length);
    node.classList.toggle('is-offered', offered.length > 0);
    choices.replaceChildren(...offered.map(({ kind, label, detail }) => {
      const choice = button('', () => choose(kind));
      choice.dataset.invitation = kind;
      choice.append(el('strong', '', label), ' ', el('small', '', detail));
      return choice;
    }), notNow);
    if (offered.length) message.textContent = `Great round! Want to try something new with ${buddyName()}?`;
  }
  show([]);
  return { node, show };
}
