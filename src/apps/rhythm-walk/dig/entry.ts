import type { CountingPreferences } from '../../../music/counting/preferences.ts';
import { el } from '../../../shared/ui/components.ts';
import { Activity } from '../activity.ts';
import type { GenerationSettings } from '../shared/generation.ts';
import { captureRhythm } from '../sharing.ts';
import type { RhythmActivity } from '../sharing.ts';
import { choiceFrom, newcomer } from './choice.ts';
import type { Choice } from './choice.ts';
import { createDig, digName } from './view.ts';
import type { DigResult } from './view.ts';

const hash = '#dig';
const holeIcon = '<svg viewBox="0 0 34 28" width="34" height="28" aria-hidden="true"><path d="M0 9h34v19H0z" fill="#7c5338"/><path d="M0 9q17-5 34 0v3H0z" fill="#6d9a4c"/><path d="M9 9h16l-2 12q-6 5-12 0z" fill="#2a1a15"/></svg>';

/** Puts the dig in front of the music, and the way back to it beside the music. The browser's Back button leaves the
 * hole without changing the exercise. */
export function openTheDig(options: {
  activity: Activity;
  surface: HTMLElement;
  practice: HTMLElement;
  trigger: HTMLButtonElement;
  current: () => { generation: GenerationSettings; counting: CountingPreferences; mode: Choice['mode'] };
  /** Whether this visit begins at the hole. */
  land: boolean;
  /** Whether the student ever chose the saved rhythms. A newcomer starts at the second layer. */
  chosen: boolean;
  /** Whether the microphone can listen here. */
  clap: boolean;
  leaving: () => void;
  shown: (open: boolean) => void;
  start: (result: DigResult) => void;
}) {
  const { trigger, practice } = options;
  let open = false, played = !options.land;
  const dig = createDig({
    clap: options.clap,
    start(result) {
      played = true; show(false); options.start(result); forget();
    },
    resume() { leave(); },
    changed: () => options.surface.dispatchEvent(new Event('change', { bubbles: true })),
  });
  dig.node.hidden = true; practice.before(dig.node);
  const name = el('span', 'dig-chip-name');
  trigger.replaceChildren(); trigger.insertAdjacentHTML('beforeend', holeIcon); trigger.append(name);
  trigger.classList.add('dig-chip'); trigger.classList.remove('rhythm-preset-trigger'); trigger.removeAttribute('aria-haspopup');
  trigger.addEventListener('click', () => { history.pushState({ rhythmDig: true }, '', hash); enter(); });

  function show(on: boolean) {
    open = on; dig.node.hidden = !on; practice.hidden = on; options.shown(on);
    if (on) scrollTo({ top: 0, behavior: 'instant' });
    dig.shown(on);
  }
  function enter() {
    if (open) return;
    const { generation, counting, mode } = options.current();
    options.leaving(); show(true);
    if (played || options.chosen) dig.open(choiceFrom(generation, counting, mode), generation, played); else dig.open(newcomer(counting, mode));
    if (played) dig.focus();
  }
  /** Close the hole and keep the music as it was. */
  function leave() { show(false); trigger.focus({ preventScroll: true }); forget(); }
  /** Take the hole back out of the browser's history. */
  function forget() {
    if (location.hash !== hash) return;
    if (history.state?.rhythmDig) history.back(); else history.replaceState(null, '', location.pathname + location.search);
  }
  window.addEventListener('popstate', () => {
    if (location.hash === hash) enter();
    else if (open && played && location.hash !== '#help') { show(false); trigger.focus({ preventScroll: true }); }
  });

  return {
    isOpen: () => open,
    land() { if ((options.land && location.hash !== '#settings') || location.hash === hash) enter(); },
    rename(generation: GenerationSettings) {
      name.textContent = digName(generation); trigger.setAttribute('aria-label', `Change rhythms: ${name.textContent}`);
    },
    capture(): RhythmActivity {
      const { settings: generation, choice, score } = dig.draft();
      return captureRhythm(new Activity({ ...options.activity.preferences, generation, counting: choice.counting, mode: choice.mode === 'clap' ? 'tap' : choice.mode }, score));
    },
  };
}
