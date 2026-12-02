import { button, el } from '../../../shared/ui/components.ts';

const dismissalKey = 'tunotes:fingering-tip-dismissed';
let dismissed = false;

/** The owning activity holds its clock until the player acknowledges the tip. */
export function fingeringStartTip(panel: HTMLElement) {
  const dialog = el('dialog','fingering-start-tip');
  const heading = 'Make it feel like your instrument';
  dialog.setAttribute('aria-label',heading);
  const remember = el('input');
  remember.type = 'checkbox';
  const preference = el('label','fingering-tip-preference');
  preference.append(remember,document.createTextNode('Don’t show again on this device'));
  let resume: (() => void) | undefined;
  let frame = 0;
  function position() {
    const rect = panel.getBoundingClientRect();
    const place = (center: number, size: number, limit: number) =>
      Math.max(8, Math.min(center - size / 2, limit - size - 8)) + 'px';
    dialog.style.left = place(rect.left + rect.width / 2, dialog.offsetWidth, innerWidth);
    dialog.style.top = place(rect.top + rect.height / 2, dialog.offsetHeight, innerHeight);
  }
  function close() {
    resume = undefined;
    cancelAnimationFrame(frame);
    window.removeEventListener('resize',position);
    if (dialog.open) dialog.close();
    dialog.remove();
  }
  function acknowledge() {
    const begin = resume;
    close();
    if (remember.checked) {
      dismissed = true;
      try { localStorage.setItem(dismissalKey,'true'); } catch { /* Remember for this visit. */ }
    }
    begin?.();
  }
  dialog.append(el('h2','',heading),el('p','','Use Adjust Input to move or resize the pads to fit your hand. Hold the pads or the keys shown.'),
    preference,button('Got it',acknowledge,true));
  dialog.addEventListener('cancel',event => { event.preventDefault(); acknowledge(); });
  for (const type of ['keydown','keyup']) dialog.addEventListener(type,event => event.stopPropagation());
  return {
    show(begin: () => void) {
      if (!dismissed) try { dismissed = localStorage.getItem(dismissalKey) === 'true'; } catch { /* Session only. */ }
      if (dismissed) return false;
      if (dialog.open) return true;
      resume = begin;
      panel.append(dialog);
      dialog.showModal();
      dialog.querySelector('button')!.focus({preventScroll:true});
      position();
      frame = requestAnimationFrame(position);
      window.addEventListener('resize',position);
      return true;
    },
    close,
  };
}
