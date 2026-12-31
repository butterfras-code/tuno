import { names } from '../brand/names.ts';
import { createAreaNavigation } from './area-navigation.ts';
import { button, el } from './components.ts';
import { onUnmount } from './unmount.ts';
import { displayLink } from './display-link.ts';
import { backLink } from './go-back.ts';
import { tutorialReturn } from '../../watch/library.ts';
import './shell.css';

function link(label: string, href: string) {
  const node = el('a', 'shell-link', label);
  node.href = href;
  return node;
}

// One set of destinations. Changing layouts must neither remount the activity nor lose keyboard focus.
function shortcuts(bar: HTMLElement, left: HTMLElement, title: HTMLElement, teacher: boolean) {
  const nav = createAreaNavigation();
  if (teacher) nav.classList.add('teacher-area-navigation');
  const menu = button('');
  menu.classList.add('shell-menu');
  menu.title = 'Switch activity';
  const label = el('span');
  menu.append(label);
  const syncTitle = () => { label.textContent = title.querySelector('h1')?.textContent || title.textContent || 'Activities'; };
  syncTitle();
  const changes = teacher ? new MutationObserver(syncTitle) : undefined;
  changes?.observe(title, { childList: true });
  menu.popoverTargetElement = nav;
  left.append(menu);
  bar.append(nav);
  const compact = matchMedia('(max-width: 1099px)');
  const board = location.pathname === '/board/';
  const layout = () => {
    const focused = nav.contains(document.activeElement);
    const narrow = compact.matches || (board && bar.isConnected && bar.clientWidth < 1034);
    const restore = !narrow && document.activeElement === menu;
    menu.hidden = !narrow;
    if (narrow) {
      nav.popover = 'auto';
      if (focused) menu.focus();
    } else {
      if (nav.matches(':popover-open')) nav.hidePopover();
      nav.removeAttribute('popover');
      if (restore) nav.querySelector('a')?.focus();
    }
  };
  layout();
  const size = board ? new ResizeObserver(layout) : undefined;
  size?.observe(bar);
  compact.addEventListener('change', layout);
  onUnmount(bar, () => {
    size?.disconnect();
    changes?.disconnect();
    compact.removeEventListener('change', layout);
  });
}

export function shellBar(title: string | HTMLElement, actions: HTMLElement, role: 'solo' | 'teacher' | 'student' = 'solo') {
  const bar = el('div', 'shell-bar');
  bar.dataset.role = role;
  bar.setAttribute('role', 'group');
  bar.ariaLabel = 'Activity navigation';
  const game = new URLSearchParams(location.search).has('game');
  const resource = location.pathname.startsWith('/resources/') && location.pathname !== '/resources/';
  const landing = location.pathname === '/' && role === 'solo';
  const left = el('div', 'shell-location');
  bar.append(left);
  if (role !== 'student' && !landing) {
    const home = link(names.tuno, '/');
    home.classList.add('shell-home');
    home.ariaLabel = names.tuno + ' home';
    left.append(home);
    // A tutorial opened this app, so Back is the tutorial. The library itself has its own way back, and a frame in Watch has none.
    const tutorial = self === parent && location.pathname !== '/learn/' ? tutorialReturn(document.referrer, location.origin) : undefined;
    if (tutorial || game || resource) {
      const back = backLink(link('', tutorial ?? (game ? '/arcade/' : '/resources/')));
      back.classList.add('shell-back');
      back.ariaLabel = back.title = 'Back to ' + (tutorial ? names.tutorials : game ? names.arcade : 'Teacher Resources');
      left.append(back);
    }
  }
  if (!landing) {
    const identity = typeof title === 'string' ? el('strong', 'shell-title', title) : title;
    left.append(identity);
    if (role !== 'student') {
      if (!game && role === 'solo') identity.classList.add('shell-repeated');
      shortcuts(bar, left, identity, role === 'teacher');
    }
  }
  const right = el('div', 'shell-right');
  actions.classList.add('shell-actions');
  right.append(actions);
  bar.append(right);
  bar.addEventListener('keydown', event => event.stopPropagation());
  return bar;
}

/** A teacher's share link is collected into Room when the async activity mounts. */
export function addActivityShare(header: HTMLElement, share: HTMLElement) {
  const right = header.querySelector('.shell-right');
  if (right) right.prepend(share);
  else if (share.querySelector('.teacher-share')) header.append(share);
}

export function classMenu(entry: HTMLElement) {
  const menu = button('Class');
  menu.classList.add('shell-class');
  const choices = el('div', 'shell-choices');
  choices.append(...entry.querySelectorAll(':scope > button'));
  entry.prepend(menu, choices);
  menu.popoverTargetElement = choices;
  if (/^\/(class|join)\/?$/.test(location.pathname)) {
    menu.hidden = true;
    return entry;
  }
  choices.append(displayLink('shell-area'));
  const direct = matchMedia('(min-width: 700px)');
  const layout = () => {
    menu.hidden = location.pathname === '/' && direct.matches;
    if (menu.hidden) choices.removeAttribute('popover');
    else choices.popover = 'auto';
  };
  layout();
  if (location.pathname === '/') {
    direct.addEventListener('change', layout);
    onUnmount(entry, () => direct.removeEventListener('change', layout));
  }
  return entry;
}
