import { button, el } from '../../../shared/ui/components.ts';
import type { NotesStore } from '../persistence/store.ts';
import { personalRange, personalRangePicker } from './class-range.ts';
import { practiceView } from './practice-view.ts';

export function mountClassWarmup(home: HTMLElement, store: NotesStore, classPaused: () => boolean) {
  let selected = personalRange(store, true);
  const practice = practiceView(store, true, true);
  const picker = personalRangePicker(
    store,
    () => selected,
    (range) => {
      selected = range;
      void startPractice();
    },
    true,
  );
  const change = button('Change instrument or range', () => {
    practice.pauseClass();
    picker.open();
  });

  async function startPractice() {
    if (!selected) return;
    practice.loadActivity({
      ...practice.captureActivity(),
      ranges: [selected],
      mode: 'practice',
      pace: 'instant',
      intro: false,
    });
    practice.node.hidden = false;
    change.hidden = false;
    await practice.startWarmup();
    if (classPaused()) practice.pauseClass();
  }

  function resume() {
    if (!home.isConnected || classPaused() || picker.dialog.open) return;
    if (!selected) picker.open();
    else if (practice.node.hidden) void startPractice();
    else practice.resumeClass();
  }
  const pause = () => {
    if (!picker.dialog.open) practice.pauseClass();
  };
  picker.dialog.addEventListener('close', () => {
    if (!home.isConnected) return;
    if (!selected) location.replace('/class/');
    else resume();
  });
  practice.node.hidden = true;
  change.hidden = true;
  practice.activityControls.prepend(change);
  const panel = el('section');
  panel.id = 'notes-practice';
  panel.append(practice.node);
  home.classList.add('class-warmup');
  home.append(panel, picker.trigger, picker.dialog);
  window.addEventListener('class-pause', pause);
  window.addEventListener('class-resume', resume);
  if (new URLSearchParams(location.search).has('choose')) picker.open();
  else resume();
  return () => {
    window.removeEventListener('class-pause', pause);
    window.removeEventListener('class-resume', resume);
    practice.dispose();
  };
}
