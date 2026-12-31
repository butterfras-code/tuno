import { Activity, defaultPreferences } from '../apps/rhythm-walk/activity.ts';
import { parts } from '../apps/rhythm-walk/dig/counting-parts.ts';
import { generateExercise } from '../apps/rhythm-walk/shared/generation.ts';
import { applyTeachingPreset, generationLevels } from '../apps/rhythm-walk/shared/teaching-presets.ts';
import { captureRhythm, rhythmAdapter } from '../apps/rhythm-walk/sharing.ts';
import { presets, type Preset } from '../apps/tunotes/domain/presets.ts';
import { defaultTarget, defaultTimed } from '../apps/tunotes/engine/challenge.ts';
import { warmUpLesson } from '../apps/tunotes/engine/fingering-warm-up.ts';
import { captureRange, notesAdapter, withInstrument, type NotesActivity } from '../apps/tunotes/sharing.ts';
import { activityUrl } from '../shared/sharing/activity-link.ts';

/** Where “Your turn” goes for each journey. The build runs this once and puts the finished links in the player, so that
 * Watch does not carry the apps' own rules. These are ordinary activity links: they open for this visit only and leave a
 * visitor's saved setup alone. They hold a configuration, never an answer, a score or anything from the demonstration. */
export async function turns(): Promise<Record<string, string>> {
  const base = 'https://tuno.cc/';
  const local = (href: string) => { const url = new URL(href); return url.pathname + url.search; };
  const range = (id: string) => presets.find(item => item.id === id)!;
  const notes = (preset: Preset, more: Partial<NotesActivity> = {}) => activityUrl(base, notesAdapter, {
    mode: 'practice', ranges: [captureRange(preset, false, false)], pace: 'instant', intro: false, rules: defaultTimed, format: 'turns', ...more,
  });

  const level = applyTeachingPreset(defaultPreferences().generation, generationLevels.find(item => item.id === 'uno-1')!);
  if (!level.supported) throw Error('The first level is missing');
  // A new rhythm from the demonstrated level, because the demonstrated one has just been counted out loud.
  let state = 77;
  const chance = () => (state = Math.imul(state, 1664525) + 1013904223 >>> 0) / 2 ** 32;
  const starts = parts.style.options.find(option => option.name === 'Only where notes start');
  if (!starts) throw Error('The Starts counting style is missing');
  const counting = { ...defaultPreferences().counting, ...starts.set };
  const rhythm = new Activity({ ...defaultPreferences(), counting, generation: level.settings }, generateExercise(level.settings, chance));

  return {
    // A link holds a finished range and opens without the rope, so this opens the rope with the visitor's own notes.
    'chromatic-tug': '/notes/',
    'note-names': local(await notes(range('treble-lines-and-spaces'))),
    'trumpet-warm-up': local(withInstrument(await notes(warmUpLesson('trumpet-bb')!.starter), 'trumpet-bb')),
    'bass-fixed-do': local(await notes(range('bass-lines'), { solfege: 'fixed' })),
    'piano-challenge': local(withInstrument(await notes(range('treble-spaces'), { mode: 'challenge', rules: defaultTarget }), 'piano')),
    // Games and tools open where everyone starts them. A board belongs to its teacher, so that opens plainly too.
    'yard-guard': '/notes/?game=yard-guard',
    'mutt-merge': '/notes/?game=mutt-merge',
    'bugle-call': '/notes/?game=fingering-explorer',
    'tuner-trail': '/tune/',
    'rehearsal-board': '/board/',
    'big-dream': '/board/',
    'rhythm-craft': '/rhythm/?game=rhythm-craft',
    'count-then-play': local(await activityUrl(base, rhythmAdapter, captureRhythm(rhythm))),
  };
}
