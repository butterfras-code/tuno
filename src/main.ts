import { preparingLesson } from './shared/classroom/lesson-editor.ts';
import { activeRoom } from './shared/classroom/connection.ts';
import { setClassActivity } from './shared/classroom/suite.ts';
import { startWithClass } from './shared/classroom/suite-start.ts';
import './styles.css';
import { createPracticeStore } from './practice/state.ts';
import { mountApp } from './ui/app.ts';
import { keepPreferences } from './practice/preferences.ts';

import { connectToolRoutes } from './shared/ui/tuno-routes.ts';

import { readActivityLink, receivedUrl } from './shared/sharing/activity-link.ts';
import { sharedActivityNotice } from './shared/sharing/share-control.ts';
import { applyTools, captureTools, toolAdapter } from './practice/sharing.ts';
import { lessonHost } from './shared/lesson.ts';

async function start() {
const link = await readActivityLink(location.href, toolAdapter);
const root = document.querySelector<HTMLElement>('#app')!;
if (link.kind === 'error') { root.append(sharedActivityNotice(link,toolAdapter)); return; }
const store = createPracticeStore();
const room = activeRoom();
const assigned = room && room.role !== 'teacher' ? room.state?.classMode?.tools : undefined;
try { keepPreferences(store, window.localStorage, link.kind !== 'loaded' && !assigned); } catch { /* Some browsers block local storage. */ }
if (link.kind === 'loaded') applyTools(store,link.value);
if (assigned) applyTools(store,assigned);
connectToolRoutes(store);
if (room?.role === 'teacher' || preparingLesson) {
  let focus: string | undefined;
  store.subscribe(state => {
    if (focus === state.focus) return;
    focus = state.focus;
    setClassActivity(state.focus,()=>captureTools(store));
  });
}
mountApp(root, store);
const lesson = lessonHost();
if (lesson) lesson.setup = () => receivedUrl(location.href, toolAdapter, captureTools(store));
if (link.kind === 'loaded') root.querySelector('main')!.prepend(sharedActivityNotice(link,toolAdapter));
}
startWithClass(start);
