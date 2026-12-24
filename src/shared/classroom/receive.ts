import { relayAdapter } from '../../apps/tunotes/arcade-sharing.ts';
import { classActivities } from './activities.ts';
import type { View } from './connection.ts';
import { adapterFor } from './projector-demo.ts';

export const runsTeamSurvival = (view: View | undefined) => !!view?.classMode?.supportsRelay && !!view.classMode.reads?.includes('team-survival-1');

/** Reads the activity's data with the same validators as the class server. Declared formats are a promise. This is the
 * check. A page that refuses the data treats the activity as held, so nothing half-read reaches a student. */
export function receiveActivity(view: View): View {
  const mode = view.classMode;
  // The relay of an older class server has another shape. That server does not name this format.
  const olderRelay = !!mode?.relay && !runsTeamSurvival(view);
  if (view.role === 'teacher' && !olderRelay || !mode || mode.held || mode.mode === 'lobby') return view;
  const activity = mode.mode, kind = classActivities[activity].kind;
  // A shared projector question comes without the settings, on purpose.
  const settings = kind === 'live' ? view.exercise : mode[kind];
  try {
    if (olderRelay) throw new Error('Older relay.');
    if (settings) adapterFor(activity).validate(settings);
    else if (view.role === 'student') throw new Error('No activity data.');
    if (mode.relay?.range) {
      const { source, notes, input } = mode.relay.range;
      relayAdapter.validate({ players: 2, speed: 'Classic', showKeySignature: false, seats: [{ source, notes, input, instrument: '' }] });
    }
    return view;
  } catch {
    const { supportsRelay, supportsStudentStatus, reads, paused, showJoin } = mode;
    return { ...view, exercise: null, classMode: { supportsRelay, supportsStudentStatus, reads, paused, showJoin, collective: false, remainingMs: null,
      mode: view.role === 'teacher' ? activity : 'lobby', warmup: view.role === 'teacher' ? mode.warmup : true, activeMs: 0, held: { mode: activity, refused: true } } };
  }
}
