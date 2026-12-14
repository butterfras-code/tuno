import { el } from './components.ts';
import { createInformationControls } from './information.ts';
import { tuno, type AppIdentity } from '../../distribution/identity.ts';
import { createThemeControl } from '../theme/control.ts';
import { onUnmount } from './unmount.ts';
import './app-footer.css';

/** One suite footer; callers retain ownership of offline status and live errors. */
export function createAppFooter(options: { app?: AppIdentity; status?: HTMLElement; message?: HTMLElement } = {}) {
  const { footerNavigation, dialogs, panel } = createInformationControls(options.app ?? tuno);
  footerNavigation.prepend(createThemeControl());
  const node = el('footer', 'suite-footer');
  const reassurance = el('div', 'suite-footer-status');
  reassurance.append(el('p', '', 'Free and ad-free. Solo practice stays on this device.'));

  panel.append(reassurance);
  node.append(footerNavigation);
  const status = options.status;
  if (status) {
    // Routine cache progress belongs in More. Connectivity guidance and failures stay in view.
    const placeStatus = () => {
      const quiet = /^(Offline ready|Updating offline copy|Preparing offline use)/.test(status.textContent ?? '');
      const host = quiet ? reassurance : node;
      if (status.parentElement !== host) host.append(status);
    };
    placeStatus();
    const observer = new MutationObserver(placeStatus);
    observer.observe(status, { childList: true, subtree: true, characterData: true });
    onUnmount(node, () => observer.disconnect());
  }
  if (options.message) node.append(options.message);
  node.append(...dialogs);
  return node;
}
