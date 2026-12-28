import { prepareOffline } from './offline.ts';
let prepared = false;
/** Cache the launcher and tUno aliases without taking over sibling app caches. */
export function prepareSuiteOffline(container?: HTMLElement) {
  if (prepared || ['/tone/', '/tempo/'].includes(location.pathname)) return;
  prepared = true;
  const status = document.createElement('p');
  if (container) {
    status.id = 'offline-status';
    container.append(status);
    prepareOffline(status, { id: 'suite', name: 'Practice Tools' }, { worker: '/suite-sw.js', scope: '/' }, true);
    return;
  }
  // Passive suite registration on sibling apps yields until initial load settles so it never competes with FCP/TBT.
  const start = () => prepareOffline(status, { id: 'suite', name: 'Practice Tools' }, { worker: '/suite-sw.js', scope: '/' }, false);
  const schedule = () => {
    if ('requestIdleCallback' in window) window.requestIdleCallback(start, { timeout: 1000 });
    else setTimeout(start, 300);
  };
  if (document.readyState === 'complete') schedule();
  else window.addEventListener('load', schedule, { once: true });
}
