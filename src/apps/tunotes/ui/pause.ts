import { actionButton, el } from '../../../shared/ui/components.ts';

/** The session owns the clock and input lock. This replaces only the hidden task. */
export function pauseSurface(onResume: () => void) {
  const node = el('div','notes-pause ui-controls');
  const heading = el('span','pause-label','Paused');
  heading.setAttribute('role','status');
  const resume = actionButton('primary','Resume',onResume);
  node.append(heading,resume);
  node.hidden = true;
  return { node, resume };
}
