import { button, el } from '../../../shared/ui/components.ts';

const dismissalKey = 'tunotes:fingering-tip-dismissed';
let dismissed = false;

/** Keep the real panel in its layout while the owning activity holds its clock. */
export function fingeringStartTip(workspace: HTMLElement, panel: HTMLElement, edit: (active: boolean) => void) {
  const heading = 'Make it feel like your instrument';
  const cover = el('div','fingering-start-tip');
  cover.setAttribute('role','dialog');
  cover.setAttribute('aria-modal','true');
  cover.setAttribute('aria-label',heading);
  const copy = el('div','fingering-tip-copy');
  copy.append(
    el('h2','',heading),
    el('p','','Fit the pads to your hand, or play with the keys shown.'),
    el('p','','Hold the answer and release to enter Open.'),
  );
  const actions = el('div','fingering-tip-actions');
  const play = button('Play',finish,true);
  actions.append(play, button('Adjust input',adjust), button('Don’t show again',() => {
    dismissed = true;
    try { localStorage.setItem(dismissalKey,'true'); } catch { /* Remember for this visit. */ }
    finish();
  }));
  cover.append(copy,actions);

  let resume: (() => void) | undefined;
  let scope: HTMLElement | undefined;
  const suspended: HTMLElement[] = [];
  function releaseScope() {
    for (const sibling of suspended) sibling.inert = false;
    suspended.length = 0;
    scope?.removeEventListener('keydown',key);
    scope?.removeEventListener('keyup',key);
    scope = undefined;
  }
  function isolate(active: HTMLElement) {
    releaseScope();
    scope = active;
    for (let child = active; child.parentElement && child !== document.body; child = child.parentElement) {
      for (const sibling of child.parentElement.children) {
        if (sibling === child || !(sibling instanceof HTMLElement) || sibling.inert) continue;
        sibling.inert = true;
        suspended.push(sibling);
      }
    }
    active.addEventListener('keydown',key);
    active.addEventListener('keyup',key);
  }
  function key(event: KeyboardEvent) {
    event.stopPropagation();
    if (event.type === 'keydown' && event.key === 'Escape') {
      event.preventDefault();
      finish();
    }
  }
  function adjust() {
    cover.remove();
    panel.setAttribute('role','dialog');
    panel.setAttribute('aria-modal','true');
    panel.setAttribute('aria-label','Adjust input');
    isolate(panel);
    edit(true);
  }
  function close() {
    resume = undefined;
    releaseScope();
    cover.remove();
    if (panel.hasAttribute('aria-modal')) {
      panel.removeAttribute('role');
      panel.removeAttribute('aria-label');
      panel.removeAttribute('aria-modal');
      edit(false);
    }
  }
  function finish() {
    const begin = resume;
    close();
    begin?.();
  }
  return {
    show(begin: () => void) {
      if (!dismissed) try { dismissed = localStorage.getItem(dismissalKey) === 'true'; } catch { /* Session only. */ }
      if (dismissed) return false;
      if (resume) return true;
      resume = begin;
      workspace.append(cover);
      isolate(cover);
      play.focus();
      return true;
    },
    get adjusting() { return scope === panel; },
    finish, close,
  };
}
