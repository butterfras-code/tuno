import { el } from '../../shared/ui/components.ts';
import { buildCountingPlan } from '../../music/counting/plan.ts';
import { initializeAnswer } from '../../music/counting/answer.ts';
import type { CountingAnswer } from '../../music/counting/answer.ts';
import { initialCountPosition, createPlanEditor } from '../count-writing/plan-editor.ts';
import { createWritingWorkspace } from './writing-workspace.ts';
import { renderPassageTies } from './shared/notation.ts';
import type { RhythmActivity } from './sharing.ts';

export function classroomScore(
  exercise: RhythmActivity,
  initial: CountingAnswer | 'expected' | null,
  editable: boolean,
  rhythmOnly: boolean,
  change: (value: CountingAnswer) => void,
  submit?: HTMLButtonElement,
) {
  const plan = buildCountingPlan(exercise.score, exercise.preferences.counting);
  let answer =
    initial === 'expected'
      ? {
          counts: Object.fromEntries(plan.counts.map((c) => [c.id, c.expectedToken])),
          units: Object.fromEntries(
            plan.units.map((u) => [
              u.id,
              { restMarked: u.restApplicable && u.expectedRest, durationIndicated: u.durationApplicable },
            ]),
          ),
        }
      : (initial ?? initializeAnswer(plan));
  const passage = el('section', 'passage writing-workspace');
  const scroll = el('div', 'passage-scroll'),
    strip = el('div', 'passage-strip');
  const palette = el('div', 'count-palette', editable ? 'Select a count to begin.' : '');
  scroll.append(strip);
  passage.append(scroll, palette);
  const workspace = createWritingWorkspace(passage, scroll, strip, () => exercise.score.measures);
  workspace.setEnabled(true);
  let active = -1;
  const editors: ReturnType<typeof createPlanEditor>[] = [];
  for (const [index, measure] of exercise.score.measures.entries()) {
    const editor = createPlanEditor(measure, index, {
      plan,
      classroom: true,
      answer: () => answer,
      result: () => null,
      hidden: () => !editable,
      palette,
      activated: () => {
        active = index;
        editors.forEach((e, i) => {
          if (i !== index) e.suspend();
        });
      },
      reveal: workspace.reveal,
      check: () => {},
      change: (value) => {
        answer = value;
        change(value);
        editors.forEach((e) => e.refresh());
      },
      navigate: (id, delta) => {
        const next = plan.counts[plan.counts.findIndex((c) => c.id === id) + delta];
        if (next) editors[next.measure]?.focusPosition(next.id);
        else if (delta > 0 && submit && !submit.disabled && plan.counts.every(c => answer.counts[c.id])) {
          editors[index]?.suspend();
          palette.onkeydown = null;
          palette.replaceChildren(el('p', 'setting-hint', 'Ready to submit. Select a count to edit it.'));
          submit.focus();
        }
      },
    });
    editors.push(editor);
    strip.append(editor.card);
    if (!editable) {
      editor.card.setAttribute('aria-label', 'Measure ' + (index + 1));
      editor.card.querySelectorAll('button').forEach((b) => {
        b.disabled = true;
      });
      editor.card.querySelectorAll('[role=button]').forEach((g) => {
        g.removeAttribute('tabindex');
        g.removeAttribute('role');
        g.removeAttribute('aria-label');
      });
    }
    if (rhythmOnly) editor.card.querySelector<HTMLElement>('.answer-area')!.hidden = true;
  }
  palette.hidden = !editable;
  strip.style.setProperty('--measure-count', String(editors.length));
  strip.style.setProperty(
    '--passage-measure-width',
    Math.max(280, ...editors.map((e) => parseInt(e.card.style.getPropertyValue('--count-measure-width')))) + 'px',
  );
  const ties = renderPassageTies(exercise.score.measures, strip);
  return {
    passage,
    focusInitial: (restoredId?: string) => {
      const target = plan.counts.find(count => count.id === restoredId) ?? initialCountPosition(plan, answer);
      if (editable && target) editors[target.measure]?.focusPosition(target.id);
    },
    focusLast: () => {
      const last = plan.counts.at(-1);
      if (last) editors[last.measure]?.focusPosition(last.id);
    },
    answer: () => answer,
    setAnswer: (value: CountingAnswer) => { answer = value; editors.forEach(editor => editor.refresh()); },
    erase: () => editors[active]?.erase(),
    destroy: () => {
      workspace.destroy();
      ties.destroy();
      editors.forEach((e) => e.destroy());
    },
  };
}
