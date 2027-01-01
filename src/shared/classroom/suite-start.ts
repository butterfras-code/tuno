import { activeRoom } from './connection.ts';
import { activateClassRuntime, classEndedToast, endedNoticeKey, needsRefresh } from './suite.ts';

const params = new URLSearchParams(location.search);

export function startWithClass(mount: () => void | Promise<unknown>, notesArt?: () => HTMLImageElement) {
  const room = activeRoom();
  if (!room) {
    if (params.has('class-demo')) document.documentElement.dataset.classDemo = 'true';
    let endedNotice: string | null = null;
    try {
      endedNotice = sessionStorage.getItem(endedNoticeKey);
      if (endedNotice) sessionStorage.removeItem(endedNoticeKey);
    } catch { /* Solo activities also work without session storage. */ }
    if (endedNotice) classEndedToast(endedNotice);
    void mount();
    return;
  }
  void import('./room-runtime.ts').then(mod => {
    activateClassRuntime(mod, room, mount, notesArt);
  }, error => {
    console.error(error);
    needsRefresh(document.querySelector('#app, main'), 'This page didn’t open. Refresh to try again. Your place in class is saved.');
  });
}
