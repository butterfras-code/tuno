import { animatedUno } from '../../official/shared/ui/expectant-uno.ts';
import type { Buddy } from '../theme/buddy.ts';
import { el } from './components.ts';
/** A longer performance that takes the place of the usual treat catch. It respects reduced motion itself. */
export type Act = {
  node: HTMLElement;
  duration: number;
  /** Milliseconds to hold back the message, confetti and sound, for a performance with an ending to wait for. */
  reveal?: number;
  /** The message is part of the performance: it is far larger, and has a place of its own beside or above it. */
  loud?: boolean;
  start: () => void;
  dispose: () => void;
};

function treatCatch(id: Buddy): Act {
  const hero = animatedUno('celebration-', false, id);
  let grin = 0;
  return {
    node: hero.node,
    duration: 3600,
    start() {
      hero.pose('rest', true);
      hero.pose('catch');
      grin = window.setTimeout(() => hero.pose('happy'), 1650);
    },
    dispose() {
      clearTimeout(grin);
      hero.dispose();
    },
  };
}

// The caller supplies its own accessible dismiss control and optional sound.
export function showCelebration(
  id: Buddy,
  message: string,
  dismiss: HTMLButtonElement,
  sound?: () => void,
  options: { secondary?: string; duration?: number; manual?: boolean; complete?: () => void; act?: Act } = {},
) {
  if (document.querySelector('.celebration')) return;
  const act = options.act ?? treatCatch(id);
  const stage = el('dialog', 'celebration' + (options.act ? ' super' : '')),
    title = el('h2', '', message);
  stage.ariaLabel = title.textContent;
  const duration = options.duration ?? act.duration;
  stage.append(title, act.node);
  if (options.secondary) stage.append(el('p', 'celebration-message', options.secondary));
  if (options.manual !== false) stage.append(dismiss);
  else stage.oncancel = (e) => e.preventDefault();
  for (let i = 0; i < 30; i++) {
    const fleck = el('i', '', i % 4 ? '' : '♪');
    fleck.ariaHidden = 'true';
    fleck.style.left = ((i * 37) % 100) + '%';
    fleck.style.top = ((i * 57) % 100) + '%';
    fleck.style.setProperty('--tilt', ((i * 47) % 100) - 50 + 'deg');
    fleck.style.animationDelay = (i % 7) * 0.06 + 's';
    stage.append(fleck);
  }
  // The message keeps its place while it waits, so nothing moves when it arrives.
  if (act.reveal) stage.classList.add('waiting');
  if (act.loud) stage.classList.add('loud');
  document.body.append(stage);
  stage.showModal();
  if (options.manual !== false) stage.onclick = () => stage.close();
  act.start();
  const cheer = () => {
    stage.classList.remove('waiting');
    sound?.();
  };
  let reveal = 0;
  if (act.reveal) reveal = window.setTimeout(cheer, act.reveal);
  else cheer();
  const exit = setTimeout(() => stage.classList.add('leaving'), Math.max(0, duration - 300));
  const end = setTimeout(() => stage.close(), duration);
  stage.onclose = () => {
    clearTimeout(reveal);
    clearTimeout(exit);
    clearTimeout(end);
    act.dispose();
    stage.remove();
    options.complete?.();
  };
  return () => stage.close();
}
