import { classActivities, type ClassActivity } from './activities.ts';
import { classNotes, notesAdapter, type NotesActivity } from '../../apps/tunotes/sharing.ts';
import { arcadeAdapters } from '../../apps/tunotes/arcade-sharing.ts';
import { yardAdapter } from '../../apps/tunotes/yard-sharing.ts';
import { toolAdapter } from '../sharing/tools.ts';
import { rhythmAdapter } from '../../apps/rhythm-walk/sharing.ts';
import { rhythmCraftAdapter } from '../../apps/rhythm-craft/sharing.ts';
import { activityUrl, requireSendable, type ActivityAdapter } from '../sharing/activity-link.ts';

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
export function validateProjectorDemo(activity: unknown, settings: unknown) {
  if (typeof activity !== 'string' || !Object.hasOwn(classActivities, activity)) throw new Error('Unknown demo activity.');
  const id = activity as ClassActivity;
  let value = adapterFor(id).validate(settings);
  requireSendable(value);
  if (classActivities[id].kind === 'notes') value = classNotes(value as NotesActivity);
  if (classActivities[id].kind === 'notes' && (value as {mode: string}).mode !== id ||
      classActivities[id].kind === 'tools' && (value as {focus: string}).focus !== id) throw new Error('Demo settings do not match the activity.');
  return { activity: id, settings: value };
}
export async function projectorDemoUrl(demo: ProjectorDemo) {
  const url = new URL(await activityUrl(location.href, adapterFor(demo.activity), demo.settings));
  url.searchParams.set('class-demo', '1');
  return url.href;
}
