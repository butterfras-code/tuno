import { stringWarmUp } from './string-warm-up.ts';
import { FingeringWarmUp, type WarmUpLesson } from '../engine/fingering-warm-up.ts';
import { device, handStage } from '../../../shared/input/hand-stage.ts';
import { markHandStep, rememberHand } from '../../../shared/input/hand-geometry.ts';
import { settleHand } from '../../../shared/input/hand-space.ts';
import { actionButton, button, el } from '../../../shared/ui/components.ts';
import type { practiceInstruments } from '../domain/input.ts';
import { animatedUno } from './notes-uno.ts';
import { instrumentIcon } from './catalog-icons.ts';
import { instrumentIcons } from './range-picker.ts';
import { warmUpStaff } from './warm-up-staff.ts';

/**
 * The first try, starting from the student's own hand. It owns no round: nothing here is scored or timed, and nothing
 * is ever pressed for Open. Lifting is the answer (B03).
 */
export function fingeringWarmUp(lesson: WarmUpLesson, options: {
  skip: () => void;
  next: { label: string; go: () => void };
  /** Shown at the end when the student's own notes do not fit these fingerings. */
  other?: { message: string; label: string; go: () => void };
}) {
  if (lesson.chart.placements) return stringWarmUp(lesson, options);
  const { chart } = lesson, dog = animatedUno(), paper = el('div', 'warm-up-paper'), actions = el('div');
  const other = el('p', 'warm-up-other', options.other?.message), keep = button(options.other?.label ?? '', () => leave(() => options.other?.go()));
  other.hidden = keep.hidden = !options.other;
  // One main way on. Everything else is quieter and comes after it.
  const next = actionButton('cta', options.next.label, () => leave(options.next.go));
  next.classList.add('warm-up-next');
  actions.append(other, next, keep, button('Play again', begin));
  let wrongEnd = false, choices = false, drawn = '', landing: ReturnType<typeof setTimeout> | undefined;
  const later = (act: () => void, ms: number) => { clearTimeout(landing); landing = setTimeout(act, ms); };
  const warm = new FingeringWarmUp(lesson, event => {
    if (event === 'landed') {
      dog.nod(); wrongEnd = false;
      // Latched pads rise by themselves when the next note does not need them.
      const index = warm.index, down = stage.latched;
      later(() => { if (warm.index === index) stage.unlatch(warm.note?.hold, down); }, 450);
    }
    if (event === 'missed' && warm.index === 0 && warm.held.join() === chart.fingers.filter((_, i) => i !== chart.thumb?.index).at(-1)!.label) wrongEnd = true;
    if (event === 'finished') { dog.pose('catch'); later(() => { dog.pose('happy'); finish(); }, 500); }
    stage.draw();
  });
  const stage = handStage(chart, {
    label: `${lesson.label} fingering warm-up`, heading: `${lesson.label}. Four notes to try. No score. No clock.`,
    leave: { label: 'Skip', go: () => leave(options.skip) }, companion: dog, actions,
    paper: { node: paper, aspect: () => { const [, , width, height] = paper.firstElementChild!.getAttribute('viewBox')!.split(' ').map(Number); return width! / height!; } },
    visible: on => warm.setVisible(on), change: (code, intentional) => warm.change(code, intentional),
    placed(first) { wrongEnd = false; if (first) begin(); },
    view() {
      const first = warm.index === 0;
      const id = [warm.index, warm.missed].join();
      if (id !== drawn) { drawn = id; paper.replaceChildren(warmUpStaff(lesson.notes.map(item => item.pitch), lesson.starter.clef, warm.index, warm.missed)); }
      const byKeys = stage.placed?.how === 'auto' && !device().touch;
      return {
        text: warm.prompt.text, tone: warm.prompt.tone, keys: warm.prompt.pads, cues: warm.cues, held: warm.held, finished: warm.finished, choices, swap: first, ask: wrongEnd, oneFinger: !first,
        hint: warm.finished ? 'No score. No clock.' : !first ? '' : byKeys ? `1 is your index finger. Use ${chart.fingers.map(finger => finger.key.toUpperCase()).join(', ')} or click.` : '1 is your index finger.',
      };
    },
  });
  stage.node.classList.add('warm-up');
  function begin() {
    wrongEnd = choices = false; dog.pose('beg'); warm.start(); stage.again(); stage.draw();
  }
  function finish() {
    if (!warm.finished) return;
    // Fingers may still be down. Choices wait until they lift.
    if (stage.busy) return later(finish, 150);
    stage.release(); choices = true; stage.draw(); next.focus({ preventScroll: true });
  }
  function leave(go: () => void) {
    // The hand a student placed is the one they play with from now on. This was their hand step, even if they skipped it.
    markHandStep(chart, stage.hands.length ? stage.hands.map(({ width, height }) => width > height ? 'landscape' : 'portrait') : undefined);
    for (const { points, hand, width, height } of stage.hands)
      rememberHand(chart, { width, height, touch: device().touch }, { edge: hand.edge, points: settleHand(points, hand.f, { left: 0, top: 0, right: width, bottom: height }).points.map(({ x, y }) => [x, y]) });
    go();
  }
  return {
    node: stage.node, start: stage.start,
    dispose() { clearTimeout(landing); stage.dispose(); warm.dispose(); dog.dispose(); },
  };
}

/** Asked only when the notes do not already say which instrument the student plays. */
export function askInstrument(items: readonly (typeof practiceInstruments[number])[], current: string | undefined, choose: (value: string) => void) {
  const dialog = el('dialog', 'warm-up-ask'); dialog.setAttribute('aria-labelledby', 'warm-up-ask-title');
  const title = el('h3', '', 'What do you play?'); title.id = 'warm-up-ask-title';
  const close = button('✕', () => dialog.close()); close.setAttribute('aria-label', 'Close');
  const head = el('div', 'warm-up-ask-head'); head.append(title, close);
  const choices = el('div', 'warm-up-ask-choices');
  for (const item of items) {
    const choice = button('', () => { dialog.close(); choose(item.value); });
    choice.dataset.instrument = item.value;
    if (item.value === current) choice.setAttribute('autofocus', '');
    choice.append(instrumentIcon(instrumentIcons[item.instrument!]!), el('span', '', item.label)); choices.append(choice);
  }
  dialog.append(head, choices);
  dialog.addEventListener('close', () => dialog.remove());
  return dialog;
}
