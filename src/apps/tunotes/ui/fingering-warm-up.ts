import { FingeringWarmUp, type WarmUpLesson } from '../engine/fingering-warm-up.ts';
import { fingeringInput } from '../../../shared/input/fingering-input.ts';
import { readFit } from '../../../shared/input/hand-geometry.ts';
import { device } from '../../../shared/input/hand-dock.ts';
import { arrangementDirection } from '../../../shared/input/valve-arrangement.ts';
import { actionButton, button, el } from '../../../shared/ui/components.ts';
import type { inputInstruments } from '../domain/input.ts';
import { animatedUno } from './notes-uno.ts';
import { instrumentIcon } from './catalog-icons.ts';
import { instrumentIcons } from './range-picker.ts';
import { handFirstWarmUp, restsHand } from './hand-first-warm-up.ts';
import { warmUpHand } from './warm-up-hand.ts';
import { warmUpStaff } from './warm-up-staff.ts';
import './fingering-warm-up.css';

/** The student may have flipped the pads for the bottom of this screen. The warm-up keeps their order. */
function flipped({ chart, value }: WarmUpLesson) {
  const screen = device(), fit = readFit(chart, screen);
  if (fit) return fit.flip;
  try { return localStorage.getItem(`tunotes:arrangement-v2:${value}:bottom:${screen.width > screen.height ? 'landscape' : 'portrait'}`) === 'true'; } catch { return false; }
}

export interface WarmUpOptions {
  skip: () => void;
  next: { label: string; go: () => void };
  /** Shown at the end when the student's own notes do not fit these fingerings. */
  other?: { message: string; label: string; go: () => void };
}
/** The whole-screen first try. It owns no round: nothing here is scored, saved or timed. */
export function fingeringWarmUp(lesson: WarmUpLesson, options: WarmUpOptions) {
  return restsHand(lesson.chart) ? handFirstWarmUp(lesson, options) : padWarmUp(lesson, options);
}
/** Four valves and strings: fixed pads over a drawn hand. */
function padWarmUp(lesson: WarmUpLesson, options: WarmUpOptions) {
  const { chart, notes, starter } = lesson;
  const keyboard = matchMedia('(hover: hover) and (pointer: fine)').matches;
  const node = el('section', 'warm-up ui-controls'); node.setAttribute('aria-label', `${lesson.label} fingering warm-up`);
  const heading = el('h2', '', 'Four notes to try'); heading.tabIndex = -1;
  const about = el('p', 'muted', `${lesson.label} · No score. No clock.`);
  const skip = button('Skip', options.skip);
  const showMe = button('Show me', () => warmUp.showMe());
  const titles = el('div'); titles.append(heading, about);
  const head = el('header', 'warm-up-head'); head.append(titles, showMe, skip);

  const prompt = el('p', 'warm-up-prompt'); prompt.setAttribute('role', 'status');
  const paper = el('div', 'warm-up-paper');
  const dog = animatedUno();
  const scene = el('div', 'warm-up-scene'); scene.append(paper, dog.node);

  const other = el('p', 'warm-up-other', options.other?.message);
  const alone = actionButton('cta', 'Try it without the lights', () => start(false));
  const next = actionButton('cta', options.next.label, options.next.go);
  const keep = button(options.other?.label ?? '', options.other?.go);
  const again = button('Again', () => start(true));
  const actions = el('div', 'warm-up-actions'); actions.append(other, alone, next, keep, again);

  const warmUp = new FingeringWarmUp(lesson, event => {
    if (event === 'finished') finish(); else if (event) dog.nod();
    render();
  });
  const fingers = fingeringInput(chart.fingers, (code, intentional) => warmUp.change(code, intentional), chart.thumb);
  const direction = arrangementDirection(chart.control === 'finger' ? 'strings' : chart.instrument === 'horn-f' ? 'horn' : 'brass', 'bottom');
  const flip = flipped(lesson);
  Object.assign(fingers.node.dataset, { instrument: chart.instrument, hand: chart.hand ?? 'right', control: chart.control ?? 'valve', flipped: String(flip) });
  fingers.node.style.setProperty('--direction', String(direction));
  const pads = new Map(chart.fingers.map((finger, i) => {
    const pad = fingers.node.children[i] as HTMLElement, cue = el('span', 'warm-up-cue');
    cue.setAttribute('aria-hidden', 'true'); pad.append(cue);
    return [finger.label, { pad, cue }];
  }));
  const hand = flip ? undefined : warmUpHand(chart, direction);
  const surface = el('div', 'warm-up-surface'); surface.toggleAttribute('data-thumb', !!chart.thumb);
  const which = el('p', 'warm-up-which');
  which.append(el('strong', '', chart.hand === 'left' ? 'Left hand' : 'Right hand'), el('span', '', '1 is your index finger'));
  if (chart.thumb) which.append(el('span', '', 'T is your thumb'));
  if (hand) surface.append(hand.node);
  surface.append(fingers.node, which);
  node.append(head, prompt, scene, actions, surface);

  let resting: ReturnType<typeof setTimeout> | undefined, spoken = '', drawn = '';
  function render() {
    const { cues, finished, showing } = warmUp, { text, tone, pads: help } = warmUp.prompt;
    const identity = [text, tone, ...help].join('|');
    // A repeat would be read aloud again.
    if (identity !== spoken) {
      spoken = identity; prompt.dataset.tone = tone; prompt.replaceChildren(el('span', '', text));
      if (keyboard && help.length) {
        const keys = el('span', 'warm-up-keys');
        for (const label of help) keys.append(el('kbd', '', chart.fingers.find(finger => finger.label === label)!.key.toUpperCase()));
        prompt.append(keys);
      }
    }
    const staff = [warmUp.index, warmUp.missed].join();
    if (staff !== drawn) { drawn = staff; paper.replaceChildren(warmUpStaff(notes.map(note => note.pitch), starter.clef, warmUp.index, warmUp.missed)); }
    for (const [label, { pad, cue }] of pads) {
      const state = cues.get(label) ?? '';
      pad.dataset.cue = state; cue.textContent = { hold: '↓ Hold', keep: 'Keep', lift: '↑ Lift', '': '' }[state];
    }
    hand?.light(label => ['hold', 'keep'].includes(cues.get(label) ?? ''));
    showMe.hidden = finished || showing;
    alone.hidden = !finished || !warmUp.lights;
    for (const action of [next, again]) action.hidden = !finished;
    keep.hidden = other.hidden = !finished || !options.other;
    next.classList.toggle('control--alternative', !alone.hidden);
    node.dataset.phase = finished ? 'done' : warmUp.lights ? 'lights' : 'alone';
  }
  function finish() {
    // Fingers may still be down. Give them time to lift before focus moves.
    fingers.enable(false); dog.pose('catch');
    resting = setTimeout(() => { dog.pose('happy'); (alone.hidden ? next : alone).focus({ preventScroll: true }); }, 500);
  }
  function start(lights: boolean) {
    clearTimeout(resting); drawn = '';
    fingers.enable(true); fingers.reset(); dog.pose('beg');
    warmUp.start(lights);
    heading.focus({ preventScroll: true });
  }
  const keydown = (event: KeyboardEvent) => {
    if (event.altKey || event.ctrlKey || event.metaKey || document.querySelector('dialog[open], :popover-open')) return;
    if (event.target instanceof HTMLElement && event.target.closest('input, select, textarea, [contenteditable="true"]')) return;
    fingers.keydown(event);
  };
  const keyup = (event: KeyboardEvent) => fingers.keyup(event);
  const blur = () => fingers.reset();
  const visibility = () => { if (document.hidden) fingers.reset(); warmUp.setVisible(!document.hidden); };
  document.addEventListener('keydown', keydown); document.addEventListener('keyup', keyup);
  document.addEventListener('visibilitychange', visibility); window.addEventListener('blur', blur);
  return {
    node, start: () => start(true),
    dispose() {
      clearTimeout(resting); warmUp.dispose(); dog.dispose(); node.remove();
      document.removeEventListener('keydown', keydown); document.removeEventListener('keyup', keyup);
      document.removeEventListener('visibilitychange', visibility); window.removeEventListener('blur', blur);
    },
  };
}

/** Asked only when the notes do not already say which instrument the student plays. */
export function askInstrument(items: readonly (typeof inputInstruments[number])[], current: string | undefined, choose: (value: string) => void) {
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
