import { button, el, select } from '../ui/components.ts';
import { classActivities, type ClassActivity } from './activities.ts';
import { requireClassSendable } from './class-sending.ts';
import { canCollect, checked, favorites, lessonFor, saveFavorites } from './lessons.ts';

const params = new URLSearchParams(location.search);
export const preparingLesson = params.has('lesson');
export function lessonEditor(id: ClassActivity | null, capture?: (collective?: boolean) => unknown) {
  document.querySelector('.lesson-editor')?.remove();
  if (!id || !capture) return;
  const prior = favorites().find((item) => item.id === params.get('lesson'));
  const bar = el('section', 'lesson-editor');
  const status = el('span');
  status.role = 'status';
  const delivery = select([{ value: 'independent', label: 'Independent practice' }], sync);
  delivery.ariaLabel = 'Class delivery';
  if (canCollect(id)) {
    delivery.add(new Option('Live together', 'live'));
    if (prior?.lesson.collective ?? true) delivery.value = 'live';
  }
  const range = select([
    { value: 'personal', label: 'Keep student ranges' },
    { value: 'assigned', label: 'Assign selected range' },
  ]);
  range.ariaLabel = 'Class range';
  range.value = prior?.lesson.policy ?? 'personal';
  const survival = el('span', '', 'Team Survival · Choose Doghouse returns in Teacher controls before starting.');
  function sync() {
    const liveRelay = id === 'hot-dog' && delivery.value === 'live';
    bar.toggleAttribute('data-survival', liveRelay);
    survival.hidden = !liveRelay;
    range.hidden = !classActivities[id!].personalRanges || (id === 'practice' && delivery.value === 'live');
  }
  sync();
  const name = el('input', 'control');
  name.ariaLabel = 'Favorite name';
  name.placeholder = classActivities[id].name;
  name.maxLength = 80;
  name.value = prior?.name ?? '';
  const key = prior?.id ?? crypto.randomUUID();
  const save = button(prior ? 'Update favorite' : 'Save favorite', () => {
    try {
      const live = delivery.value === 'live';
      const target = id === 'rhythm' && !live ? 'rhythm-practice' : id;
      const lesson = checked(
        lessonFor(
          target,
          capture(live),
          live,
          (id === 'practice' && live) || range.value === 'assigned' ? 'assigned' : 'personal',
        ),
      );
      requireClassSendable(target, lesson.settings);
      const list = favorites();
      const index = list.findIndex((f) => f.id === key);
      list.splice(index < 0 ? list.length : index, index < 0 ? 0 : 1, {
        id: key,
        name: name.value.trim(),
        lesson,
      });
      saveFavorites(list);
      save.textContent = 'Update favorite';
      status.textContent = 'Saved. Return to your board tab.';
    } catch (error) {
      status.textContent = (error as Error).message;
    }
  });
  bar.append(el('strong', '', 'Prepare · ' + classActivities[id].name), delivery, range, name, save, survival, status);
  document.body.prepend(bar);
}
