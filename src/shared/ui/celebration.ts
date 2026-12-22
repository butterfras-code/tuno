import { animatedUno } from '../../official/shared/ui/expectant-uno.ts';
import type { Buddy } from '../theme/buddy.ts';
import { el } from './components.ts';
// The caller supplies its own accessible dismiss control and optional sound.
export function showCelebration(
  id: Buddy,
  message: string,
  dismiss: HTMLButtonElement,
  sound?: () => void,
  options: { secondary?: string; duration?: number; manual?: boolean; complete?: () => void } = {},
) {
  if (document.querySelector('.celebration')) return;
  const hero = animatedUno('celebration-', false, id);
  const stage = el('dialog', 'celebration'),
    title = el('h2', '', message);
  stage.ariaLabel = title.textContent;
  const duration = options.duration ?? 3600;
  stage.append(title, hero.node);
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
  document.body.append(stage);
  stage.showModal();
  if (options.manual !== false) stage.onclick = () => stage.close();
  hero.pose('rest', true);
  hero.pose('catch');
  sound?.();
  const grin = setTimeout(() => hero.pose('happy'), 1650);
  const exit = setTimeout(() => stage.classList.add('leaving'), Math.max(0, duration - 300));
  const end = setTimeout(() => stage.close(), duration);
  stage.onclose = () => {
    clearTimeout(grin);
    clearTimeout(exit);
    clearTimeout(end);
    hero.dispose();
    stage.remove();
    options.complete?.();
  };
  return () => stage.close();
}
