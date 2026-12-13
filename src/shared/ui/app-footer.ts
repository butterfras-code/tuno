import { el } from './components.ts';
import { createInformationControls } from './information.ts';
import { tuno, type AppIdentity } from '../../distribution/identity.ts';
import { createThemeControl } from '../theme/control.ts';
import './app-footer.css';

/** One suite footer; callers retain ownership of offline status and live errors. */
export function createAppFooter(options: { app?: AppIdentity; coloringPages?: HTMLElement[]; status?: HTMLElement; message?: HTMLElement } = {}) {
  const { footerNavigation, dialogs, createDialog } = createInformationControls(options.app ?? tuno);
  footerNavigation.prepend(createThemeControl());
  if (options.coloringPages) {
    const coloring = createDialog('coloring-pages', 'Coloring pages', options.coloringPages);
    footerNavigation.append(coloring('Coloring pages'));
  }
  const node = el('footer', 'suite-footer');
  const reassurance = el('div', 'suite-footer-status');
  reassurance.append(el('p', '', 'Free and ad-free. Solo practice stays on this device.'));
  if (options.status) reassurance.append(options.status);
  node.append(reassurance, footerNavigation);
  if (options.message) node.append(options.message);
  node.append(...dialogs);
  return node;
}
