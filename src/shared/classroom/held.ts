import { names as brandNames } from '../brand/names.ts';
import { button, el } from '../ui/components.ts';
import { classActivities, type ClassActivity } from './activities.ts';
import { namespace, type View } from './connection.ts';

// A held page is in the class, but it is too old to show the activity. docs/architecture/class-formats.md
// Every launch opens the activity's address, which loads the newest page from the site. A held page does that too,
// once per round. The address itself says that it was done, so a page can never reload in a loop.

const params = new URLSearchParams(location.search);
const retryKey = (code: string) => namespace(code) + 'retry';

export function launchUrl(mode: ClassActivity, round: string, liveUrl: string) {
  if (mode === 'rhythm') return new URL(liveUrl, location.origin);
  const target = new URL(classActivities[mode].path, location.origin);
  target.searchParams.set('launch', round);
  return target;
}
export const isHere = (target: URL) => location.pathname === target.pathname && location.search === target.search;

/** Whether this address was opened after the activity's own address could not help in this round. */
export const waitsFor = (round: string) => params.get('held') === round;
export const reloaded = () => (performance.getEntriesByType('navigation')[0] as PerformanceNavigationTiming | undefined)?.type === 'reload';

/** An installed copy answers when the network is slow. Bring that copy to the newest release while nobody plays. */
export function updateInstalledCopy(target: URL) {
  if (!HOSTED_OFFLINE_ENABLED || !('serviceWorker' in navigator)) return;
  const activate = (worker?: ServiceWorker | null) => { if (worker?.state === 'installed') worker.postMessage({ type: 'SKIP_WAITING' }); };
  void navigator.serviceWorker.getRegistration(target.href).then(async registration => {
    await registration?.update();
    activate(registration?.waiting);
    registration?.installing?.addEventListener('statechange', event => activate(event.target as ServiceWorker));
  }).catch(() => { /* The page works without it. */ });
}

/** The invitation to try again. It says what happened and never that the student did something wrong. */
export function heldInvitation(code: string, state: View, target: URL) {
  const activity = classActivities[state.classMode!.held!.mode].name;
  let again = false;
  try { again = sessionStorage.getItem(retryKey(code)) === state.round; } catch { /* Only the wording changes. */ }
  const projector = state.role === 'projector';
  const text = projector
    ? again ? `The newest ${brandNames.tuno} isn’t here yet. Try again in a minute.` : `This display needs a refresh to show ${activity}.`
    : again ? `The newest ${brandNames.tuno} isn’t here yet. Practice for a minute, then try again.`
      : `Your class started ${activity}. Get the newest ${brandNames.tuno} to join in. Your place is saved.`;
  const join = button(again ? 'Try again' : projector ? 'Refresh' : 'Join my class', () => {
    try { sessionStorage.setItem(retryKey(code), state.round); } catch { /* Only the wording changes. */ }
    location.replace(target.href);
  }, true);
  const message = el('p', '', text);
  message.setAttribute('role', 'status');
  return { message, join };
}
