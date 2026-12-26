import type { Snapshot } from './store.ts';

const seenKey = 'tunotes:fingering-warm-up';
let seen = false;

/** Once per browser. Skipping counts, so it is marked as it opens. */
export function markWarmUpSeen() {
  seen = true;
  try { localStorage.setItem(seenKey, 'seen'); } catch { /* Remember for this visit. */ }
}
/**
 * Someone who dismissed the earlier tip, fitted or flipped the pads, or has a saved fingering answer already
 * knows fingerings. A saved input choice alone does not count: it may never have been played. Neither do the
 * default layout values, which the panel writes by itself.
 */
export function warmUpUnneeded(data: Pick<Snapshot, 'profiles'>) {
  if (seen) return true;
  try {
    if (localStorage.getItem(seenKey) || localStorage.getItem('tunotes:fingering-tip-dismissed') === 'true') return true;
    for (let i = 0; i < localStorage.length; i++) {
      const key = localStorage.key(i)!;
      if (key.startsWith('tunotes:hand-fit:') || key.startsWith('tunotes:arrangement-v2:') && localStorage.getItem(key) === 'true') return true;
    }
  } catch { /* Storage blocked. Judge by this visit. */ }
  return data.profiles.some(profile => profile.contexts.some(context => Object.values(context.notes)
    .some(answers => answers.some(({ answer }) => 'kind' in answer && answer.kind === 'fingering'))));
}
