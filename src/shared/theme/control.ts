import { button, el } from '../ui/components.ts';
import { onUnmount } from '../ui/unmount.ts';
import { THEMES, getThemeDefinition } from './registry.ts';
import { initTheme, getTheme, followsDevice, setTheme, subscribeTheme } from './state.ts';

export function createThemeControl(): HTMLButtonElement {
  initTheme();
  const dialog = el('dialog', 'appearance-picker');
  dialog.setAttribute('aria-label', 'Appearance');
  const control = button('Appearance', () => {
    document.body.append(dialog);
    dialog.showModal();
    dialog.querySelector<HTMLButtonElement>('[aria-pressed=true]')?.focus();
  });
  control.classList.add('theme-toggle');
  control.setAttribute('aria-haspopup', 'dialog');
  const close = button('×', () => dialog.close());
  close.setAttribute('aria-label','Close appearance');
  const header = el('div');
  header.append(el('h2','','Appearance'), close);
  dialog.append(header);
  const options = THEMES.map(theme => {
    const item = button(theme.label, () => { setTheme(theme.id); dialog.close(); });
    item.dataset.choice = theme.id;
    dialog.append(item);
    return item;
  });
  const automatic = el('input');
  automatic.type = 'checkbox';
  automatic.addEventListener('change', () => setTheme(automatic.checked ? null : getTheme()));
  const label = el('label');
  label.append(automatic, 'Use seasonal and device defaults');
  dialog.append(label, el('p','','Christmas Blanket from Dec 1–25. Otherwise, match this device’s light or dark setting.'));
  const sync = () => {
    const theme = getTheme();
    control.setAttribute('aria-label', 'Appearance, ' + getThemeDefinition(theme).label);
    automatic.checked = followsDevice();
    options.forEach(item => item.setAttribute('aria-pressed', String(item.dataset.choice === theme)));
  };
  dialog.addEventListener('close', () => dialog.remove());
  sync();
  const unsubscribe = subscribeTheme(sync);
  onUnmount(control, () => { unsubscribe(); dialog.remove(); });
  return control;
}
