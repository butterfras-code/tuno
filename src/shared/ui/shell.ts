import { names } from '../brand/names.ts';
import { createAreaNavigation } from './area-navigation.ts';
import { button, el } from './components.ts';
import { onUnmount } from './unmount.ts';
import './shell.css';

function link(label: string, href: string) {
  const node = el('a', 'shell-link', label);
  node.href = href;
  return node;
}

// A single set of links keeps focus order and the current route consistent across rotations.
function shortcuts(bar: HTMLElement, teacher: boolean) {
  const nav = createAreaNavigation();
  if (teacher) nav.classList.add('teacher-area-navigation');
  const arcade = link(names.arcade, '/arcade/');
  arcade.classList.add('area-link');
  if (location.pathname === arcade.pathname) arcade.ariaCurrent = 'page';
  if (new URLSearchParams(location.search).has('game')) nav.querySelector('[aria-current]')?.removeAttribute('aria-current');
  nav.append(arcade);
  const menu = button('Menu');
  menu.classList.add('shell-menu');
  menu.popoverTargetElement = nav;
  bar.append(menu, nav);
  const observer = new ResizeObserver(([entry]) => {
    const compact = entry!.contentRect.width < 890;
    if (compact === !!nav.popover) return;
    const focused = nav.contains(document.activeElement);
    if (compact) nav.popover = 'auto';
    else {
      nav.hidePopover();
      nav.removeAttribute('popover');
    }
    const restore = !compact && document.activeElement === menu;
    menu.hidden = !compact;
    if (compact && focused) menu.focus();
    if (restore) nav.querySelector('a')?.focus();
  });
  menu.hidden = true;
  observer.observe(bar);
  onUnmount(bar, () => observer.disconnect());
}

export function shellBar(title: string | HTMLElement, actions: HTMLElement, role: 'solo' | 'teacher' | 'student' = 'solo') {
  const bar = el('div', 'shell-bar');
  bar.setAttribute('role', 'group');
  bar.ariaLabel = 'Activity navigation';
  const game = new URLSearchParams(location.search).has('game');
  const resource = location.pathname.startsWith('/resources/') && location.pathname !== '/resources/';
  if (role !== 'student') {
    const home = link('Home', '/');
    home.classList.add('shell-home');
    home.ariaLabel = 'Home';
    bar.append(home);
    if (game || resource) {
      const back = link('← ' + (game ? names.arcade : 'Teacher Resources'), game ? '/arcade/' : '/resources/');
      back.classList.add('shell-back');
      back.ariaLabel = back.textContent;
      bar.append(back);
    }
  }
  bar.append(typeof title === 'string' ? el('strong', 'shell-title', title) : title);
  if (role !== 'student') shortcuts(bar, role === 'teacher');
  actions.classList.add('shell-actions');
  bar.append(actions);
  bar.addEventListener('keydown', event => event.stopPropagation());
  return bar;
}

export function shortenEntry(entry: HTMLElement) {
  const buttons = entry.querySelectorAll<HTMLButtonElement>(':scope > button');
  buttons.forEach((control, index) => {
    control.ariaLabel = control.textContent;
    control.replaceChildren(index ? 'Join' : 'Start', el('span', 'shell-long', ' class'));
  });
  return entry;
}
