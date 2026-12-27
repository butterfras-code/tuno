import { portrait } from '../official/shared/ui/buddies.ts';
import { community, companionNames } from '../shared/brand/names.ts';
import { buddies, subscribeBuddy, type Buddy } from '../shared/theme/buddy.ts';
import { subscribeTheme } from '../shared/theme/state.ts';
import { button, el } from '../shared/ui/components.ts';
import type { View } from './ui.ts';

type Choice = Buddy | 'off';
const label = (id: Choice) => (id === 'off' ? 'None' : companionNames[id]);
/** The buddies this edition can draw. */
export const friends: readonly Buddy[] = community ? ['Uno'] : buddies;

/** A face in the widget's controls that opens a row of buddies inside the widget. `none` also offers no buddy at all. */
export function faces(view: View, what: string, get: () => Choice, set: (id: Choice) => void, none = false) {
  const open = button('');
  open.className = 'symbol choose-buddy';
  const row = el('div', 'faces');
  row.role = 'group';
  row.ariaLabel = 'Buddy for the ' + what;
  const choices: Choice[] = none ? [...friends, 'off'] : [...friends];
  // An edition with one buddy has nothing to pick.
  open.hidden = choices.length < 2;
  row.style.setProperty('--choices', String(choices.length));
  row.classList.toggle('many', choices.length > 5);
  function picture(id: Choice) {
    if (id === 'off') return el('span', 'nobody', '–');
    const img = el('img');
    img.src = portrait(id, true);
    img.alt = '';
    img.draggable = false;
    return img;
  }
  function show(on: boolean) {
    row.hidden = !on;
    open.ariaExpanded = String(on);
  }
  const picks = choices.map((id) => {
    const pick = button('', () => {
      set(id);
      paint();
      show(false);
      open.focus({ preventScroll: true });
    });
    pick.className = 'pick';
    pick.dataset.id = id;
    pick.ariaLabel = label(id);
    return pick;
  });
  row.append(...picks);
  function paint() {
    const id = get();
    open.replaceChildren(picture(id));
    open.dataset.id = id;
    open.ariaLabel = 'Buddy for the ' + what + ': ' + label(id);
    choices.forEach((choice, i) => {
      picks[i]!.replaceChildren(picture(choice), el('span', '', label(choice)));
      picks[i]!.ariaPressed = String(choice === id);
    });
  }
  open.onclick = () => {
    show(!!row.hidden);
    if (!row.hidden) row.querySelector<HTMLElement>('[aria-pressed=true]')?.focus({ preventScroll: true });
  };
  row.onkeydown = open.onkeydown = (e) => {
    if (e.key !== 'Escape' || row.hidden) return;
    // This Escape closes the row, not an enlarged widget.
    e.stopPropagation();
    show(false);
    open.focus({ preventScroll: true });
  };
  const outside = (e: Event) => {
    const target = e.target as Node;
    if (!row.hidden && !row.contains(target) && !open.contains(target)) show(false);
  };
  document.addEventListener('pointerdown', outside, true);
  document.addEventListener('focusin', outside);
  const stopBuddy = subscribeBuddy(paint),
    stopTheme = subscribeTheme(() => paint());
  view.dispose(() => {
    document.removeEventListener('pointerdown', outside, true);
    document.removeEventListener('focusin', outside);
    stopBuddy();
    stopTheme();
  });
  show(false);
  paint();
  view.controls.append(open);
  view.controls.parentElement!.after(row);
  return open;
}
