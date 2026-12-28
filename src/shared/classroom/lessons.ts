import { names } from '../brand/names.ts';
import type { NotesActivity } from '../../apps/tunotes/sharing.ts';
import { classActivities, type ClassActivity } from './activities.ts';
import { adapterFor, validateProjectorDemo } from './projector-demo.ts';
import type { View } from './connection.ts';
import { canonical, record } from '../sharing/activity-link.ts';
import { generateExercise } from '../../apps/rhythm-walk/shared/generation.ts';
import type { RhythmActivity } from '../../apps/rhythm-walk/sharing.ts';
import { generateCraftPuzzle } from '../../apps/rhythm-craft/generator.ts';
import { captureCraftPuzzle, type RhythmCraftActivity } from '../../apps/rhythm-craft/sharing.ts';

export interface Lesson {
  version: 1;
  adapter: number;
  activity: ClassActivity;
  settings: unknown;
  collective: boolean;
  policy?: 'personal' | 'assigned';
}
export interface Favorite {
  id: string;
  name: string;
  lesson: Lesson;
}
export const canCollect = (id: ClassActivity) =>
  ['practice', 'challenge', 'rhythm', 'hot-dog', 'rhythm-craft'].includes(id);
export function lessonFor(
  activity: ClassActivity,
  settings: unknown,
  collective: boolean,
  policy?: Lesson['policy'],
): Lesson {
  const validated = validateProjectorDemo(activity, settings);
  if (
    typeof collective !== 'boolean' ||
    (collective && !canCollect(activity)) ||
    (activity === 'rhythm' && !collective)
  )
    throw Error('Unsupported delivery.');
  const lesson: Lesson = { version: 1, adapter: adapterFor(activity).version, ...validated, collective };
  if (classActivities[activity].personalRanges) {
    if (
      (policy !== 'personal' && policy !== 'assigned') ||
      (collective && activity === 'practice' && policy !== 'assigned')
    )
      throw Error('Choose a range policy.');
    lesson.policy = policy;
  }
  return lesson;
}
const stable = (value: unknown) => JSON.stringify(canonical(value));
/** A built-in range may have a new name since the lesson was saved. The validated copy has it. */
const unnamed = (value: unknown) => JSON.stringify(canonical(value), (key, part) => (key === 'source' && part ? { ...part, name: undefined } : part));
export function checked(input: Lesson) {
  record(input, ['version', 'adapter', 'activity', 'settings', 'collective', 'policy']);
  const value = lessonFor(input.activity, input.settings, input.collective, input.policy);
  if (unnamed(value) !== unnamed(input) || stable(value).length > 65536)
    throw Error('Review this activity in setup and save it again.');
  return value;
}
export function validFavorite(f: Favorite) {
  try {
    record(f, ['id', 'name', 'lesson']);
    return (
      typeof f.id === 'string' &&
      /^[a-f0-9-]{36}$/.test(f.id) &&
      typeof f.name === 'string' &&
      f.name.length <= 80 &&
      !!checked(f.lesson)
    );
  } catch {
    return false;
  }
}
export function summary(l: Lesson) {
  const { activity, settings, collective, policy } = checked(l);
  let description = adapterFor(activity).describe(settings);
  if (activity === 'hot-dog' && collective) description = names.relay + ' · Team Survival';
  if (classActivities[activity].kind === 'notes') {
    const range = (settings as NotesActivity).ranges[0]!;
    description =
      names.tunotes +
      ' ' +
      description.replace(
        range.source.name,
        policy === 'personal'
          ? 'Each student’s notes'
          : range.source.name + ' · ' + range.pool.length + ' notes',
      );
  }
  return [
    description,
    collective ? 'Live' : 'Independent',
    policy === 'personal' ? 'Student ranges' : policy ? 'Assigned range' : '',
  ]
    .filter(Boolean)
    .join(' · ');
}
// Keep a validated snapshot for opening in the existing editor. Generated
// material does not define equality and is replaced for a normal launch.
function identity(l: Lesson) {
  const settings = { ...(l.settings as Record<string, unknown>) };
  if (l.activity === 'rhythm' || l.activity === 'rhythm-practice') delete settings.score;
  if (l.activity === 'rhythm-craft') delete settings.puzzle;
  return stable({ ...l, settings });
}
export function command(input: Lesson, exact = false) {
  const { activity, collective, policy, settings } = checked(input);
  if (!exact && (activity === 'rhythm' || activity === 'rhythm-practice')) {
    const rhythm = settings as RhythmActivity;
    rhythm.score = generateExercise(rhythm.preferences.generation);
  }
  let value = settings;
  if (!exact && activity === 'rhythm-craft' && collective) {
    const craft = settings as RhythmCraftActivity;
    value = { ...craft, puzzle: captureCraftPuzzle(generateCraftPuzzle(craft.config)) };
  }
  return {
    activity,
    collective,
    rangePolicy: policy,
    ...(activity === 'rhythm' ? { exercise: value } : { settings: value }),
  };
}
const prefix = 'tuno.lessons.v1.';
function read<T>(key: string): T[] {
  try {
    const data = JSON.parse(localStorage.getItem(prefix + key) ?? '[]');
    if (Array.isArray(data)) return data;
  } catch {
    /* Storage may be disabled. */
  }
  return [];
}
export const favorites = () =>
  read<Favorite>('favorites').filter((f) => f && typeof f.id === 'string' && typeof f.name === 'string');
export const recent = () => read<Lesson>('recent');
export function saveFavorites(list: Favorite[]) {
  localStorage.setItem(prefix + 'favorites', JSON.stringify(list));
}
export function fromTeacher(state: View) {
  if (state.role !== 'teacher') return;
  const mode = state.classMode;
  const id = mode?.mode ?? 'rhythm';
  if (id === 'lobby') return;
  try {
    const settings = id === 'rhythm' ? state.exercise : mode?.[classActivities[id].kind as keyof typeof mode];
    return checked(lessonFor(id, settings, id === 'rhythm' || !!mode?.collective, mode?.rangePolicy));
  } catch {
    return;
  }
}
export function nextRecent(lesson: Lesson, list: Lesson[]) {
  const key = identity(lesson);
  const rest = list.filter((item) => {
    try {
      return identity(item) !== key;
    } catch {
      return false;
    }
  });
  return [lesson, ...rest.slice(0, 11)];
}
export function recordLesson(state: View) {
  const lesson = fromTeacher(state);
  if (!lesson) return;
  try {
    localStorage.setItem(prefix + 'recent', JSON.stringify(nextRecent(lesson, recent())));
  } catch {
    /* A storage or version failure must never interrupt the live socket. */
  }
}
