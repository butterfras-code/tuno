import { names } from '../../shared/brand/names.ts';
import { button, el } from '../../shared/ui/components.ts';

/** Keep the legacy fragments shareable without unmounting the student's score. */
export function practiceDialogs(settings: HTMLElement, help: HTMLElement, share: HTMLElement, interrupt: () => void, prepareStyle: () => void, discardStyle: () => void) {
  function panel(hash: string, name: string, content: HTMLElement, utility?: HTMLElement) {
    const trigger = button(name, () => {
      history.pushState({ practiceDialog: hash }, '', hash);
      sync();
    });
    const dialog = el('dialog', 'custom-exercise-dialog practice-dialog');
    dialog.id = content.id + '-dialog';
    trigger.setAttribute('aria-haspopup', 'dialog');
    trigger.setAttribute('aria-controls', dialog.id);
    trigger.setAttribute('aria-label', name);
    const heading = el('h2', '', name);
    heading.id = content.id + '-heading';
    dialog.setAttribute('aria-labelledby', heading.id);
    const top = el('div', 'custom-exercise-header');
    const close = button('×', dismiss);
    close.autofocus = true;
    close.setAttribute('aria-label', 'Close ' + name);
    top.append(heading);
    if (utility) top.append(utility);
    top.append(close);
    dialog.append(top, content);
    dialog.addEventListener('cancel', event => {
      event.preventDefault();
      dismiss();
    });
    function closePanel() {
      dialog.querySelector<HTMLDialogElement>('dialog[open]')?.close();
      dialog.close();
      if (content === settings) discardStyle();
      trigger.focus({ preventScroll: true });
    }
    function dismiss() {
      if (!dialog.open) return;
      closePanel();
      if (history.state?.practiceDialog === hash) history.back();
      else {
        // Direct bookmarks have no in-app entry to return to.
        history.replaceState(null, '', '#practice');
        sync();
      }
    }
    return { hash, name, dialog, trigger, dismiss, closePanel };
  }

  const style = panel('#settings', 'Counting style', settings, share);
  const guide = panel('#help', 'Help', help);
  const panels = [style, guide];
  function sync() {
    const current = panels.find(p => p.hash === location.hash);
    for (const p of panels) if (p.dialog.open && current !== p) p.closePanel();
    document.title = `${current?.name ?? 'Practice'} — ${names.rhythm}`;
    if (current && !current.dialog.open) {
      interrupt();
      if (current === style) prepareStyle();
      current.dialog.showModal();
      current.dialog.scrollTop = 0;
    }
  }
  window.addEventListener('hashchange', sync);
  return { style, guide, sync };
}
