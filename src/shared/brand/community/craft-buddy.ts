import type { Buddy } from '../../theme/buddy.ts';
import type { CraftPathId } from '../../../apps/rhythm-craft/crafting.ts';

export type BuddyMood = 'idle' | 'focused' | 'anticipate' | 'encourage' | 'happy' | 'excited' | 'celebrate';

/** Neutral geometric builder emblem for the community edition. */
export function renderConstructionBuddy(
  _buddy: Buddy,
  _pathId: CraftPathId,
  _theme: string,
  mood: BuddyMood = 'idle',
  _previous?: Element | null,
): HTMLElement {
  const wrap = document.createElement('div');
  wrap.className = 'rc-buddy-stage';
  wrap.dataset.mood = mood;
  wrap.dataset.family = 'community';
  wrap.setAttribute('aria-hidden', 'true');
  wrap.innerHTML = `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 96 96" class="rc-buddy-svg">
    <rect x="14" y="42" width="68" height="40" rx="12" fill="var(--color-teal)" opacity=".18"/>
    <path d="M22 50 C22 24 74 24 74 50 Z" fill="#f6ae1c" stroke="var(--color-ink)" stroke-width="3.5" stroke-linejoin="round"/>
    <path d="M14 52 Q48 38 82 52 L79 60 Q48 48 17 60 Z" fill="#ffdb5e" stroke="var(--color-ink)" stroke-width="3.5" stroke-linejoin="round"/>
    <circle cx="38" cy="68" r="4" fill="var(--color-ink)"/>
    <circle cx="58" cy="68" r="4" fill="var(--color-ink)"/>
    <path d="M40 76 Q48 82 56 76" fill="none" stroke="var(--color-ink)" stroke-width="3" stroke-linecap="round"/>
  </svg>`;
  return wrap;
}
