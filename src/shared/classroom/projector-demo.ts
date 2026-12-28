import { classActivities, type ClassActivity } from './activities.ts';
import { notesAdapter } from '../../apps/tunotes/sharing.ts';
import { arcadeAdapters } from '../../apps/tunotes/arcade-sharing.ts';
import { yardAdapter } from '../../apps/tunotes/yard-sharing.ts';
import { toolAdapter } from '../sharing/tools.ts';
import { rhythmAdapter } from '../../apps/rhythm-walk/sharing.ts';
import { rhythmCraftAdapter } from '../../apps/rhythm-craft/sharing.ts';
import { receivedUrl, type ActivityAdapter } from '../sharing/activity-link.ts';
import { requireClassSendable } from './class-sending.ts';

export interface ProjectorDemo { id: string; activity: ClassActivity; settings: unknown }
export function adapterFor(activity: ClassActivity): ActivityAdapter<unknown> {
  const kind = classActivities[activity].kind;
  if (activity === 'rhythm-craft') return rhythmCraftAdapter as ActivityAdapter<unknown>;
  if (kind === 'notes') return notesAdapter as ActivityAdapter<unknown>;
  if (kind === 'tools') return toolAdapter as ActivityAdapter<unknown>;
  if (kind === 'yard') return yardAdapter as ActivityAdapter<unknown>;
  if (kind === 'live' || kind === 'independentRhythm') return rhythmAdapter as ActivityAdapter<unknown>;
  return arcadeAdapters[activity as keyof typeof arcadeAdapters] as ActivityAdapter<unknown>;
}
/** Settings of a class activity, checked for reading. A saved lesson stays valid while sending is turned off. */
export function validateDemo(activity: unknown, settings: unknown) {
  if (typeof activity !== 'string' || !Object.hasOwn(classActivities, activity)) throw new Error('Unknown demo activity.');
  const id = activity as ClassActivity;
  const value = adapterFor(id).validate(settings);
  if (classActivities[id].kind === 'notes' && (value as {mode: string}).mode !== id ||
      classActivities[id].kind === 'tools' && (value as {focus: string}).focus !== id) throw new Error('Demo settings do not match the activity.');
  return { activity: id, settings: value };
}
/** The same for something about to go to a class. */
export function validateProjectorDemo(activity: unknown, settings: unknown) {
  const demo = validateDemo(activity, settings);
  requireClassSendable(demo.activity, demo.settings);
  return demo;
}
export async function projectorDemoUrl(demo: ProjectorDemo) {
  const url = new URL(await receivedUrl(location.href, adapterFor(demo.activity), demo.settings));
  url.searchParams.set('class-demo', '1');
  return url.href;
}
