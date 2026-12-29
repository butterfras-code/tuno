import { stringRegion } from './string-region.ts';
import { createFingeringPanel } from '../../../shared/input/fingering-panel.ts';
import { device } from '../../../shared/input/hand-stage.ts';
import { stringStop } from '../../../shared/input/fingering-code.ts';
import { positionName } from '../domain/string-practice.ts';
import { placementKey, stringKeys } from '../../../shared/input/string-input.ts';
import { actionButton, button, el } from '../../../shared/ui/components.ts';
import { acceptsFingering } from '../domain/fingering.ts';
import { lessonAttack, type WarmUpLesson } from '../engine/fingering-warm-up.ts';
import type { fingeringWarmUp } from './fingering-warm-up.ts';
import { warmUpStaff } from './warm-up-staff.ts';

/** Like the slide lesson, use the scored surface and its calibration, without a clock or records. */
export function stringWarmUp(lesson: WarmUpLesson, options: Parameters<typeof fingeringWarmUp>[1]) {
  const { chart, notes } = lesson;
  const node = el('dialog', 'warm-up string-lesson ui-controls');
  node.setAttribute('aria-label', lesson.label + ' fingering warm-up');
  const area = el('div', 'string-lesson-area'), paper = el('div', 'warm-up-paper');
  const prompt = el('strong', 'hand-prompt'), message = el('span');
  prompt.setAttribute('role', 'status'); prompt.append(message);
  const leave = button('Skip', options.skip);
  const actions = el('div', 'hand-actions');
  const next = actionButton('cta', options.next.label, options.next.go);
  next.classList.add('warm-up-next');
  actions.append(next);
  if (options.other) actions.append(el('p', 'warm-up-other', options.other.message), button(options.other.label, options.other.go));
  actions.append(button('Play again', () => { index = 0; draw(); hand.focus(); }));
  let index = 0;
  const hand = createFingeringPanel(node, {
    enabled: true, active: () => !!notes[index], paused: () => false, locked: () => !notes[index],
    instrument: () => chart.instrument,
    submit(code, token) {
      const note = notes[index];
      if (!note || token.prompt !== index) return;
      const ok = acceptsFingering(chart, note.pitch, code);
      if (ok) index++;
      draw(!ok);
    },
  });
  hand.configure(chart);
  hand.stringExercise([]);
  hand.observeStrings(instruct);
  area.append(el('b', '', lesson.label + ' · Four notes, no score'), paper, prompt, leave, actions);
  node.append(area, hand.node);
  function layout() {
    const g = hand.dock({ ...device(), top: 0, safe: { bottom: 0, left: 0, right: 0 }, reading: { width: 196, height: 128 } }, layout);
    area.style.inset = '0';
    stringRegion(node,g && 'reading' in g ? g.reading : undefined);
    if (g && 'rightInset' in g) area.style.right = g.rightInset+'px';
    if (g) area.style.setProperty(g.edge, g.depth + 'px');
  }
  function draw(missed = false) {
    const note = notes[index];
    actions.hidden = !!note; leave.hidden = !note;
    hand.update({ session: 0, prompt: index }, !note); hand.sync(); layout();
    paper.replaceChildren(warmUpStaff(notes.map(n => n.pitch), lesson.starter.clef, index, missed));
    if (!note) {
      hand.reset(); message.textContent = 'You played all four.'; next.focus(); return;
    }
    instruct(missed);
  }
  /** The next small action follows the shared stop preview. Only a pluck advances the lesson. */
  function instruct(missed = false) {
    const note = notes[index];
    if (!note) return;
    const stop = stringStop(lessonAttack(chart, note))!;
    const prepared = hand.stringPreview(stop.string);
    const ready = prepared && acceptsFingering(chart, note.pitch, prepared);
    const keys = matchMedia('(pointer: fine)').matches;
    const shortcut = (key: string) => keys ? ' (' + key.toUpperCase() + ')' : '';
    const sticky = hand.stringActions?.querySelector('.string-sticky[aria-pressed=true]');
    let instruction: string;
    if (ready) {
      const key = stringKeys[chart.strings!.indexOf(stop.string)]!;
      instruction = 'Pluck ' + (stop.finger ? '' : 'open ') + stop.string + shortcut(key) + '.';
    } else if (!stop.finger) {
      instruction = sticky ? 'Clear your finger for open ' + stop.string + '.' : 'Lift your fingers for open ' + stop.string + '.';
    } else {
      const verb = sticky ? 'Select' : index === 1 ? 'Change to' : 'Hold';
      instruction = positionName(stop) + verb + ' finger ' + stop.finger + shortcut(placementKey(stop.placement)) + '.';
    }
    const text = (missed ? 'Try again. ' : '') + instruction;
    if (message.textContent !== text) message.textContent = text;
  }
  node.onkeydown = e => { if (!e.ctrlKey && !e.altKey && !e.metaKey && notes[index]) hand.keydown(e); };
  node.onkeyup = hand.keyup;
  node.oncancel = e => { e.preventDefault(); options.skip(); };
  return {
    node,
    start() {
      node.showModal(); draw();
      if (!hand.placeFirst(hand.focus)) hand.focus();
      window.addEventListener('resize', layout); window.addEventListener('blur', hand.reset);
    },
    dispose() {
      window.removeEventListener('resize', layout); window.removeEventListener('blur', hand.reset);
      hand.dispose(); node.close(); node.remove();
    },
  };
}
