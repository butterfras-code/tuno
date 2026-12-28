import { community, companionNames } from '../brand/names.ts';
import { buddies, chooseBuddy, getBuddy, subscribeBuddy } from './buddy.ts';
import { button, el } from '../ui/components.ts';
import { onUnmount } from '../ui/unmount.ts';
import { THEMES, getThemeDefinition } from './registry.ts';
import { initTheme, getTheme, followsDevice, setTheme, subscribeTheme } from './state.ts';

export function createThemeControl(shortcut = false): HTMLButtonElement {
  initTheme();
  const dialog = el('dialog', 'appearance-picker');
  // Practice keyboard shortcuts must not consume keys inside the modal.
  dialog.addEventListener('keydown',event=>event.stopPropagation());
  dialog.setAttribute('aria-label', 'Appearance');
  const control = button('Appearance', () => {
    document.body.append(dialog);
    dialog.showModal();
    sync();
    dialog.querySelector<HTMLButtonElement>(shortcut?'[data-buddy][aria-pressed=true]':'[data-choice][aria-pressed=true]')?.focus();
  });
  if(shortcut){
    control.className='change-buddy';
    control.textContent='⇄';
  }else control.classList.add('theme-toggle');
  control.setAttribute('aria-haspopup', 'dialog');
  const close = button('×', () => dialog.close());
  close.setAttribute('aria-label','Close appearance');
  const header = el('div');
  header.append(el('h2','','Appearance'), close);
  dialog.append(header);
  const group = el('fieldset','buddy-picker');
  group.append(el('legend','','Choose your practice buddy'));
  const choices = community ? [] : buddies.map(id => {
    const item = button(companionNames[id], () => { chooseBuddy(id); dialog.close(); });
    item.dataset.buddy = id;
    const image = el('img');
    image.alt = '';
    item.prepend(image);
    group.append(item);
    return {id,item,image};
  });
  if (!community) dialog.append(group);
  group.addEventListener('keydown', event => {
    const delta = { ArrowLeft:-1, ArrowRight:1 }[event.key];
    if (!delta) return;
    event.preventDefault();
    const i = choices.findIndex(({item}) => item === document.activeElement);
    choices[(i+delta+choices.length)%choices.length]?.item.focus();
  });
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
  let buddiesModule: Promise<typeof import('../../official/shared/ui/buddies.ts')> | undefined;
  const sync = () => {
    const theme = getTheme();
    const label = shortcut ? 'Change practice buddy, ' + companionNames[getBuddy()] : 'Appearance, ' + getThemeDefinition(theme).label;
    control.setAttribute('aria-label',label);
    if (shortcut) control.title = label;
    for (const {id,item} of choices) item.setAttribute('aria-pressed',String(id===getBuddy()));
    if (dialog.open && choices.length) {
      buddiesModule ??= import('../../official/shared/ui/buddies.ts');
      void buddiesModule.then(({ portrait }) => {
        if (!dialog.open) return;
        for (const {id,image} of choices) image.src = portrait(id,true);
      }).catch(() => { for (const {image} of choices) image.hidden = true; }); // An old page can lose its pictures to an update until it reloads. The names still work.
    }
    automatic.checked = followsDevice();
    options.forEach(item => item.setAttribute('aria-pressed', String(item.dataset.choice === theme)));
  };
  dialog.addEventListener('close', () => dialog.remove());
  sync();
  const unsubscribe = subscribeTheme(sync);
  const stopBuddy = subscribeBuddy(sync);
  onUnmount(control, () => { stopBuddy(); unsubscribe(); dialog.remove(); });
  return control;
}
