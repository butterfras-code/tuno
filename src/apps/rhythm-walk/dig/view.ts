import { companionNames, names } from '../../../shared/brand/names.ts';
import { actionButton, button, el, select } from '../../../shared/ui/components.ts';
import { defaultCountingPreferences } from '../../../music/counting/preferences.ts';
import type { RhythmScore } from '../../../music/score.ts';
import { generateExercise } from '../shared/generation.ts';
import type { GenerationSettings } from '../shared/generation.ts';
import { unoPresets } from '../shared/teaching-presets.ts';
import { choiceFrom, customChanged, depthOf, isMixed, isOut, levelName, problemWith, sameChoice, settingsOf, toggle, turnTo, undone } from './choice.ts';
import type { Choice } from './choice.ts';
import { countingTuner } from './counting-view.ts';
import { featuredExample, helpfulAddition } from './example.ts';
import { createStrip } from './strip.ts';
import { drawFind } from './finds.ts';
import { keyOf, layerOf, layersOf, uilLayerOf, uilLayers } from './layers.ts';
import type { Find, FindKey, Way } from './layers.ts';
import { scatter } from './ground.ts';
import { createScene, phone } from './scene.ts';
import './dig.css';

const levelsOf = (track: Way) => track === 'custom' ? 1 : track === 'uil' ? uilLayers.length : unoPresets.length;
export interface DigResult { choice: Choice; settings: GenerationSettings }

/** The way into the music. One draft holds every choice until Start. */
export function createDig(options: {
  /** Offer to answer by clapping. */
  clap: boolean;
  /** Start with these choices. Always a new rhythm. */
  start: (result: DigResult) => void;
  /** Back to the exercise that is already open. */
  resume: () => void;
  changed: () => void;
}) {
  const who = names.character;
  let choice!: Choice, opened!: Choice, saved: GenerationSettings | undefined, resumable = false;
  let settings!: GenerationSettings, problem = '';
  let sample: { key: string; score: RhythmScore } | undefined;

  const node = el('section', 'dig ui-controls'); node.id = 'rhythm-dig'; node.setAttribute('aria-label', 'Choose rhythms'); node.tabIndex = -1;
  const back = button('', options.resume); back.className = 'dig-back'; back.setAttribute('aria-label', 'Back to your rhythm'); back.title = 'Back to your rhythm';
  back.innerHTML = '<svg viewBox="0 0 24 24" width="24" height="24" aria-hidden="true"><path d="M14 5l-7 7 7 7" fill="none" stroke="currentColor" stroke-width="3" stroke-linecap="round" stroke-linejoin="round"/></svg>';
  const tracks = el('div', 'dig-pill'); tracks.setAttribute('role', 'group'); tracks.setAttribute('aria-label', 'Ways to choose');
  const trackButtons = ([['uno', `${who}’s Choice`], ['uil', 'UIL'], ['custom', 'Custom']] as const).map(([track, label]) => {
    const tab = button(label, () => { if (choice.track !== track) { say(''); turn(track); } });
    tab.dataset.track = track; tracks.append(tab); return tab;
  });

  const answer = select([{ value: 'write', label: 'count' }, { value: 'tap', label: 'tap' }, ...options.clap ? [{ value: 'clap', label: 'clap' }] : []], value => update({ ...choice, mode: value as Choice['mode'] }));
  answer.setAttribute('aria-label', 'How to answer');
  const preset = el('strong');
  const scope = select([{ value: 'general', label: 'general' }, { value: 'percussion', label: 'percussion' }], value => { choice = { ...choice, scope: value as Choice['scope'] }; reopen(); });
  scope.setAttribute('aria-label', 'UIL instruments');
  const length = select([1, 2, 3, 4].map(value => ({ value, label: value === 1 ? '1 measure' : `${value} measures` })), value => update({ ...choice, measures: Number(value) }));
  length.setAttribute('aria-label', 'Length');
  const sentence = el('p', 'dig-sentence');
  sentence.append('I’ll ', answer, ' ', preset, ' for ', length);
  const header = el('div', 'dig-top'); header.append(back, sentence);

  const paper = el('div', 'dig-paper');
  const strip = createStrip({ example: paper, back() {
    scrollTo({ top: scrollY + paper.getBoundingClientRect().top - 12, behavior: matchMedia('(prefers-reduced-motion: reduce)').matches ? 'instant' : 'smooth' });
    counting.example.focus({ preventScroll: true });
  } });
  const counting = countingTuner(value => update({ ...choice, counting: value }, false), drawn => strip.draw(drawn));
  paper.append(counting.example, counting.panel);
  /** What was dug out last. The example includes it, and lights it once. */
  let fresh: readonly FindKey[] = [];
  const hint = el('p', 'dig-hint');
  const status = el('p', 'dig-said'); status.setAttribute('role', 'status');
  const trouble = el('p', 'dig-problem'); trouble.setAttribute('role', 'status');
  const undo = button('Undo my changes', () => { scene.finishRun(); choice = undone(choice); fresh = []; say(choice.track === 'custom' ? 'Your changes are undone.' : 'Tunnels filled in.'); update(choice);
    (choice.track === 'custom' ? trackButtons[2]! : scene.hole).focus({ preventScroll: true }); });
  undo.className = 'dig-undo'; undo.setAttribute('aria-label', 'Undo my changes'); undo.title = 'Undo my changes'; undo.replaceChildren(el('span', '', '↶'), el('span', 'dig-undo-word', 'Undo'));
  // One place in the sky for what to do, what just happened and what is in the way.
  const notes = el('div', 'dig-notes'); notes.append(hint, status, trouble);

  const start = actionButton('cta', 'Start Practice', () => {
    if (resumable && sameChoice(choice, opened)) options.resume(); else options.start({ choice, settings });
  });
  start.classList.add('dig-start');
  let returning: number | undefined;
  function stepAside(on: boolean) {
    clearTimeout(returning);
    if (on) start.classList.add('is-aside'); else returning = window.setTimeout(() => start.classList.remove('is-aside'), 700);
  }

  const rows = el('div', 'dig-rows');
  let held = false, perLine = 6, passing: number | undefined;
  /** How many finds fit on a line, beside the layer's name on wide screens. */
  const fitting = (track: Way, room: number, small: boolean) => Math.max(3, Math.floor((room - (small ? 0 : track === 'custom' ? 124 : 80) + 3) / 47));
  const scene = createScene({
    rows,
    arrange(room, small) {
      const lines = (track: Way, scope: Choice['scope']) => layersOf(track, scope).map(layer => layer.lines.reduce((sum, line) => sum + Math.ceil(line.length / fitting(track, room, small)), 0));
      const count = fitting(choice.track, room, small); if (count !== perLine) { perLine = count; drawRows(); }
      return { lines: lines(choice.track, choice.scope), others: [lines('uno', 'general'), lines('uil', 'general'), lines('uil', 'percussion'), lines('custom', 'general')] };
    },
    override(key) {
      if (choice.track === 'custom') return isOut(choice, key);
      if (choice.track === 'uno') return choice.mix[key];
      const out = isOut(choice, key); return out === uilLayerOf(key, choice.scope) <= depthOf(choice) ? undefined : out;
    },
    layer: key => choice.track === 'uil' ? uilLayerOf(key, choice.scope) : layerOf(key),
    reached(depth) {
      const deeper = depth > depthOf(choice);
      const { label, lines } = layersOf(choice.track, choice.scope)[depth - 1]!;
      say(deeper ? `${who} dug down to ${label}.` : `${scene.helpers().map(name => companionNames[name]).join(' and ')} helped ${who} up to ${label}.`);
      fresh = deeper ? lines.flat().map(keyOf) : [];
      update({ ...choice, depth: { ...choice.depth, [choice.track]: depth } }, true, deeper);
      if (!held) follow();
    },
    moved({ kind, left, next }) {
      const labels = layersOf(choice.track, choice.scope).map(layer => layer.label), at = depthOf(choice);
      if (kind === 'scoop') { say(`${left} more ${left === 1 ? 'scoop' : 'scoops'} to ${labels[next! - 1]}.`); return; }
      if (kind === 'bottom') { say(choice.track === 'uil' ? `${who} hit bottom. Tap a note below ${labels[at - 1]} to add it.` : `${who} hit bottom. ${labels.at(-1)} is the deepest layer.`); return; }
    },
    touched(on) { stepAside(on); held = on; if (!on) follow(); },
  });

  function drawRows() {
    const layers = layersOf(choice.track, choice.scope), flat = choice.track === 'custom';
    rows.replaceChildren(...layers.map((layer, i) => {
      const row = el('div', 'dig-row');
      // Extras are no level of their own. Each one is dug out by itself.
      const go = !flat && i < levelsOf(choice.track) ? button(layer.label, () => { say(''); scene.goTo(i + 1); }) : el('span', '', layer.label);
      go.className = 'dig-layer'; if (go.tagName === 'BUTTON') go.setAttribute('aria-label', `Dig to ${layer.label}`);
      const lines = el('div', 'dig-lines');
      for (const line of layer.lines) for (let from = 0; from < line.length; from += perLine) {
        const group = el('span', 'dig-finds');
        group.append(...line.slice(from, from + perLine).map((find, j) => drawButton(find, i, from + j)));
        lines.append(group);
      }
      if (flat) { row.setAttribute('role', 'group'); row.setAttribute('aria-label', layer.label); }
      // The bare dirt around the cards belongs to the level too.
      if (go.tagName === 'BUTTON') row.addEventListener('click', event => { if (event.target === row) go.click(); });
      row.append(go, lines); return row;
    }));
    press();
  }
  function drawButton(find: Find, layer: number, index: number) {
    // A phone's rows are close together, so its buried cards lie flatter and leave the names free.
    const item = button('', () => pick(item, find)); item.className = 'dig-find'; item.title = find.name; item.setAttribute('aria-label', find.name);
    item.dataset.key = keyOf(find);
    item.style.setProperty('--tilt', `${(scatter(layer * 9 + index + 2) - .5) * (phone.matches ? 6 : 15)}deg`); item.style.setProperty('--sink', `${(scatter(layer * 5 + index) - .7) * (phone.matches ? 2 : 5)}px`);
    item.append(drawFind(find)); return item;
  }
  function pick(item: HTMLElement, find: Find) {
    const key = keyOf(find), result = toggle(choice, key), name = find.kind === 'meter' ? find.id : find.name.toLowerCase();
    if (result.refused) {
      say(result.refused === 'figure' ? `This UIL level keeps its official figures. Take notes out in ${who}’s Choice.` : 'Keep at least one time signature.');
      return;
    }
    const out = !isOut(choice, key);
    say(out ? `${who} dug out ${name}${result.also ? ' and the eighth notes it needs' : ''}.` : `${who} buried ${name}.`);
    if (choice.track === 'uil' && !isMixed(choice) && isMixed(result.choice)) say(`${phone.matches ? '' : `${status.textContent} `}${levelName(result.choice)} goes beyond the official figures.`);
    choice = result.choice; scene.fetch(item, out);
    fresh = out ? [key, ...result.also ? [result.also] : []] : fresh.filter(other => other !== key);
    const { fits } = update(choice, true, out);
    if (!out || problem || fits === true) return;
    const help = !fits && helpfulAddition(choice, key);
    const why = fits ? `needs at least ${fits.measures} measures.` : 'can’t fit with these notes yet.';
    const message = help ? `That can’t fit yet. Add ${help} to use it.` : `That ${why}`;
    say(message); strip.tell(`${who} dug out ${name}. ${message}`);
  }
  function press() {
    for (const item of rows.querySelectorAll<HTMLElement>('[data-key]')) {
      const key = item.dataset.key as FindKey;
      item.setAttribute('aria-pressed', String(isOut(choice, key)));
    }
  }
  /** A message lies over the question on a phone and over the yard elsewhere, so it makes way again. */
  function say(text: string) {
    clearTimeout(passing); status.textContent = text;
    if (text) passing = window.setTimeout(() => say(''), 6000);
  }

  function update(next: Choice, redrawExample = true, light = false): { fits: ReturnType<typeof featuredExample>['fits'] } {
    choice = next;
    // Unchanged choices keep the exact settings they came from.
    const unchanged = saved && sameChoice({ ...choice, mode: opened.mode, counting: opened.counting }, opened);
    settings = unchanged ? structuredClone(saved!) : settingsOf(choice);
    problem = problemWith(choice, settings);
    const name = levelName(choice), uil = choice.track === 'uil';
    preset.textContent = name; scene.hole.setAttribute('aria-valuetext', name);
    for (const tab of trackButtons) tab.setAttribute('aria-pressed', String(tab.dataset.track === choice.track));
    answer.value = choice.mode; length.value = String(choice.measures); scope.value = choice.scope; scope.hidden = !uil;
    instruct();
    trouble.textContent = problem; start.disabled = Boolean(problem);
    nameStart();
    undo.hidden = !(choice.track === 'custom' ? customChanged(choice) : uil ? isMixed(choice) || depthOf(choice) > 1 && choice.closed.length : Object.keys(choice.mix).length);
    press(); scene.repaint();
    strip.explain(problem);
    const example = !problem && redrawExample ? featuredExample(settings, fresh) : undefined;
    if (example) counting.show(example.source, light ? example.marks : [], [strip.music]);
    options.changed();
    return { fits: example?.fits ?? true };
  }
  function instruct() {
    const tap = choice.track === 'uil' ? phone.matches ? 'Tap notes to add.' : 'Tap any buried note to add it.' : 'Tap any note to add or bury it.';
    hint.textContent = choice.track === 'custom' ? `Tap what you want to include.${phone.matches ? '\n' : ' '}Tap it again to bury it.` : `${phone.matches ? 'Dig to change levels.\n' : 'Drag or tap to change levels. '}${tap}`;
  }
  function nameStart() {
    start.textContent = resumable && sameChoice(choice, opened) ? 'Keep Practicing' : phone.matches ? `Start ${levelName(choice)}` : 'Start Practice';
  }
  function turn(track: Way) {
    const { top } = scene.node.getBoundingClientRect();
    choice = turnTo(choice, track); reopen();
    // A longer sentence above must not move the yard under the finger.
    scrollBy({ top: scene.node.getBoundingClientRect().top - top, behavior: 'instant' });
  }
  function reopen() {
    fresh = [];
    drawRows(); scene.open(choice.track, depthOf(choice), layersOf(choice.track, choice.scope).length, levelsOf(choice.track)); update(choice); follow('instant');
  }
  const ground = el('div', 'dig-scroll'); ground.append(scene.node);
  const yard = el('div', 'dig-window'); yard.append(ground, scene.roofing);
  ground.addEventListener('scroll', () => yard.classList.toggle('is-deep', ground.scrollTop > 24), { passive: true });
  /** Leave the ground still while Uno and both grips are in the window. Once they are not, bring Uno to the middle. */
  function follow(behavior: ScrollBehavior = matchMedia('(prefers-reduced-motion: reduce)').matches ? 'instant' : 'smooth') {
    if (phone.matches || ground.scrollHeight <= ground.clientHeight) return;
    if (choice.track === 'custom') { ground.scrollTo({ top: 0, behavior }); return; }
    const uno = scene.around(depthOf(choice)), { scrollTop, clientHeight } = ground;
    if (uno.top >= scrollTop + uno.roof && uno.bottom <= scrollTop + clientHeight) return;
    const top = (uno.top + uno.bottom - uno.roof - clientHeight) / 2;
    ground.scrollTo({ top: top < 40 ? 0 : top, behavior });
  }
  // The window reaches to the bottom of the screen from wherever the music above it ends.
  const fit = () => { if (yard.offsetWidth) yard.style.setProperty('--dig-above', `${Math.round(yard.getBoundingClientRect().top + scrollY)}px`); };
  const above = new ResizeObserver(fit); for (const part of [header, paper]) above.observe(part);
  /** A phone's sentence has one line. The level is on Start, the UIL instruments join the pill that brings them, what to
   * do hangs in the sky beside the friend, and a message takes the question's line. Wider screens put the question on the paper and the messages over the yard. */
  function seat() {
    if (phone.matches) { scene.node.prepend(tracks, scope, hint); paper.after(counting.ask, notes); notes.append(undo); return; }
    preset.after(' ', scope); paper.append(counting.ask); notes.prepend(hint); yard.append(tracks, undo, notes);
  }
  // The window can change size before the dig has ever opened, when there is no level to name.
  phone.addEventListener('change', () => { seat(); if (choice) { nameStart(); instruct(); } });
  node.append(header, paper, yard, start, strip.node);
  seat();

  return {
    node,
    /** Show the hole at these choices. `from` keeps saved settings exact until something changes. */
    open(at: Choice, from?: GenerationSettings, canResume = false) {
      choice = opened = at; saved = from; resumable = canResume; back.hidden = !canResume; say('');
      stepAside(false); start.classList.remove('is-aside');
      counting.set(at.counting); reopen();
    },
    /** What a link or a class would get now: a rhythm made from the current choices. */
    draft(): DigResult & { score: RhythmScore } {
      if (problem) throw new Error(problem);
      const key = JSON.stringify(settings);
      if (sample?.key !== key) sample = { key, score: generateExercise(settings) };
      return { choice, settings, score: sample.score };
    },
    focus() { node.focus({ preventScroll: true }); },
    /** The dig is on the page, or put away. */
    shown(on: boolean) { strip.show(on); },
  };
}
/** The name on the way back to the hole. */
export const digName = (settings: GenerationSettings): string => levelName(choiceFrom(settings, defaultCountingPreferences, 'write'));
