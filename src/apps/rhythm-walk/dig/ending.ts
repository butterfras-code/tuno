import './ending.css';
import { actionButton, el } from '../../../shared/ui/components.ts';
import { names } from '../../../shared/brand/names.ts';
import type { CountId, CountingPlan } from '../../../music/counting/plan.ts';
import type { CountingAnswer, CountingEvaluation } from '../../../music/counting/answer.ts';
import type { CountingPreferences } from '../../../music/counting/preferences.ts';
import { countingScore } from '../counting-feedback.ts';
import type { CountingDimension } from '../counting-feedback.ts';
import { assessmentLines, boneIcon, lateSound, musicalFeedback, rewardLabels, successfulTake, unalignedTake } from '../results.ts';
import type { TreatBagState } from '../rewards.ts';
import { clueFor, spotsLeft } from '../clues.ts';
import type { Spot } from '../clues.ts';
import type { GenerationSettings } from '../shared/generation.ts';
import { cast } from './cast.ts';
import { choiceFrom, levelName, sameChoice, settingsOf } from './choice.ts';
import type { Choice } from './choice.ts';
import { createDeeper } from './deeper.ts';
import type { Spot as Help, Way } from './deeper.ts';
import { createKnocks } from './knocks.ts';
import { createUnearth, soil } from './unearth.ts';

type Taken = NonNullable<TreatBagState['completed']>;

/** The result of every exercise. Check digs up the rhythm: right parts come up, wrong parts stay buried, and a whole
 * rhythm opens the way down. A take shows its timing under the same music, with the same ways on when it went well. */
export function createEnding(options: {
  /** Ways to play this rhythm next, and whether deeper levels can be chosen. Class Mode chooses for the student. */
  ways: readonly Way[];
  deeper: boolean;
  /** Offer Tap + Hold after a good Tap. */
  hold: boolean;
  /** Offer to play the rhythm after a try that needs work. In a class the teacher decides what is played. */
  hear: boolean;
  /** Takes keep missing the sound, so it may be late on this device. */
  late: () => boolean;
  current: () => { generation: GenerationSettings; counting: CountingPreferences; generated: boolean };
  /** Go back to the counts, at this one. */
  edit: (id: CountId) => void;
  next: () => void;
  start: (settings: GenerationSettings) => void;
  perform: (way: Way) => void;
  /** Play the same rhythm again, or test the delay of the sound. */
  retry: () => void;
  timing: () => void;
  issue: () => string | null;
}) {
  const dialog = el('dialog', 'dig-ending ui-controls'); dialog.setAttribute('aria-labelledby', 'dig-ending-title');
  const said = el('h2', 'ending-said'); said.id = 'dig-ending-title'; said.tabIndex = -1;
  const go = actionButton('cta', '', () => act()); go.classList.add('ending-go');
  const spoken = el('p', 'sr-only'); spoken.setAttribute('role', 'status');
  // The scores stand on the grass under the music. The last strip of dirt holds the details.
  const band = el('div', 'ending-band'), scores = el('ul', 'ending-scores'); scores.setAttribute('aria-label', 'Treats earned by skill');
  const details = el('details', 'ending-details'), totals = el('div', 'ending-totals'); details.append(el('summary', '', 'Details'), totals); band.append(details);
  const dogs = cast(), stage = el('div', 'ending-stage');
  const knocks = createKnocks();
  // The chosen lump already shows its question, so pressing it again goes to that count.
  const unearth = createUnearth(dogs, { knocks, choose: id => { if (unearth.chosen() === id) act(); else point(id); } });
  /** Taps can run on past the last note, so a popup that follows a take ignores them at first. */
  const afterTake = 900; let guard = 350, fresh = 0;
  let choice: Choice, home: Choice;
  const below = createDeeper(dogs, { scores, way: way => { if (way === 'hear') void hear(); else { close(); if (way === 'timing') options.timing(); else options.perform(way); } }, changed: next => { choice = next; label(); } });
  stage.append(unearth.map, unearth.scroll, below.node, band); dialog.append(said, go, spoken);

  /** The ways this rhythm was played well since its last Check. */
  const played = new Set<Way>();
  let taken: Taken | null = null, listening = false;
  let state: 'run' | 'result' | 'done' | 'retry' = 'run', spots: readonly Spot[] = [], plan: CountingPlan, answer: CountingAnswer, checks = 0, opened = 0;
  const misses = new Map<CountId, number>();
  /** Every count of the same note was right at the last Check. Only then may a question say so. */
  const countsRight = ({ count }: Spot) => !spots.some(s => s.count.unitId === count.unitId && s.problems.includes('tokens'));
  const clue = (spot: Spot) => clueFor(plan, answer, spot, (misses.get(spot.count.id) ?? 0) > 1, countsRight(spot));
  function point(id: CountId, smooth = true) { const spot = spots.find(s => s.count.id === id)!; unearth.say(id, clue(spot), smooth); spoken.textContent = clue(spot); }
  function label() { go.textContent = sameChoice(choice, home) ? home.track === 'custom' || !options.current().generated ? 'Next Exercise' : `Another ${levelName(home)}` : `Start ${levelName(choice)}`; }
  function act() {
    if (performance.now() - opened < guard) return;
    if (state === 'result') { const id = unearth.chosen() ?? spots[0]!.count.id; close(); options.edit(id); }
    else if (state === 'retry') { close(); options.retry(); }
    else if (state === 'done') { const moved = !sameChoice(choice, home), settings = settingsOf(choice); close(); if (moved) options.start(settings); else options.next(); }
  }
  function close() { if (dialog.open) dialog.close(); }
  /** Only after a try, so the student reads the rhythm before hearing it. */
  async function hear() {
    if (listening) { quiet(); return; }
    knocks.wake(); listening = true; below.hearing(true);
    if (await unearth.hear(taken!.record.bpm)) quiet();
  }
  function quiet() { if (!listening) return; listening = false; below.hearing(false); unearth.hushed(); }
  /** Skip the run, or go back to the counts. */
  function leave() {
    if (state === 'run') unearth.skip(); else if (state === 'result') act(); else { close(); if (!taken) options.edit(plan.counts[0]!.id); }
  }
  dialog.addEventListener('cancel', event => { event.preventDefault(); leave(); });
  // Some browsers close a dialog on a second Escape without asking, so the key is handled here.
  dialog.addEventListener('keydown', event => { if (event.key === 'Escape') { event.preventDefault(); if (!event.repeat) leave(); } });
  stage.addEventListener('pointerdown', () => { if (state === 'run') unearth.skip(); });
  dialog.addEventListener('keydown', event => { if (state === 'run' && (event.key === ' ' || event.key === 'Enter') && !event.repeat && performance.now() - opened > 350) { event.preventDefault(); unearth.skip(); } });
  function score(result: CountingEvaluation) {
    const { correct, total } = countingScore(result, plan), rests = new Set<string>(plan.units.filter(u => u.expectedRest).map(u => u.id));
    const tally = (name: string, items: readonly { verdict: string }[]) => items.length ? [`${name} ${items.filter(i => i.verdict === 'correct').length} of ${items.length}`] : [];
    totals.replaceChildren(el('p', '', [...tally('Counts', result.tokens.items), ...tally('Rests', result.rests.items.filter(i => i.verdict !== 'not-applicable' && (rests.has(i.id) || i.verdict === 'incorrect'))),
      ...tally('Connected', result.duration.items.filter(i => i.verdict !== 'not-applicable'))].join(' · ') + ` · ${correct} of ${total} in all`));
  }
  async function open(next: { plan: CountingPlan; answer: CountingAnswer; result: CountingEvaluation }) {
    plan = next.plan; answer = next.answer; spots = spotsLeft(plan, next.result); checks++; opened = performance.now(); guard = 350; taken = null; played.clear();
    for (const { count } of spots) misses.set(count.id, (misses.get(count.id) ?? 0) + 1);
    state = 'run'; dialog.dataset.state = state; go.hidden = true; band.hidden = true; details.open = false; scores.replaceChildren(); stage.style.setProperty('--dirt', soil[0]); below.node.hidden = true; unearth.scroll.hidden = false; unearth.bury(); spoken.textContent = '';
    said.innerHTML = `${names.character} is digging… <small>Tap to skip</small>`;
    show();
    if (!await unearth.build({ plan, answer, spots })) return;
    const still = matchMedia('(prefers-reduced-motion: reduce)').matches;
    if (still) unearth.settle(); else if (!await unearth.run(checks === 1)) return;
    if (!dialog.open) return;
    score(next.result); band.hidden = go.hidden = false;
    if (spots.length) {
      state = 'result'; const n = spots.length;
      said.innerHTML = `${n === 1 ? 'Almost!' : n * 2 > plan.counts.length ? 'Keep digging!' : 'Nice digging!'} <b>${n} ${n === 1 ? 'spot' : 'spots'}</b> left to dig up.`;
      go.textContent = 'Edit Counts'; point(spots[0]!.count.id, !still);
    } else finish('You dug up <b>the whole rhythm</b>!', 5);
    dialog.dataset.state = state; go.focus({ preventScroll: true });
  }
  /** After a good Tap the next step is to hold the notes. A link offers only what its teacher chose. */
  const waysOn = (): readonly Way[] => options.hold && played.has('tap') ? options.ways.map(way => way === 'tap' ? 'hold' : way) : options.ways;
  function finish(words: string, earned: number) {
    state = 'done'; dialog.dataset.state = state;
    const { generation, counting, generated } = options.current(); home = choice = choiceFrom(generation, counting, 'write');
    said.innerHTML = words; unearth.surface(); below.node.hidden = false;
    below.show(home, waysOn(), options.deeper && generated, taken ? 0 : earned, played); label();
    go.toggleAttribute('disabled', Boolean(options.issue())); if (earned) spoken.textContent = `${said.textContent} ${earned} ${earned === 1 ? 'treat' : 'treats'} earned.`;
  }
  /** What the take needs, with the rhythm to hear and another try. */
  function again({ record, assessment }: Taken) {
    state = 'retry'; dialog.dataset.state = state;
    const { summary, suggestion } = musicalFeedback(record, assessment), late = unalignedTake(record, assessment);
    const step = late && options.late() ? lateSound('Check Timing') : suggestion;
    said.replaceChildren(el('b', '', summary), ...step ? [` ${step}`] : []);
    const { generation, counting } = options.current(), help: Help[] = [...options.hear && assessment.expectedAttacks ? ['hear' as const] : [], ...late ? ['timing' as const] : []];
    unearth.surface(); below.node.hidden = false; below.show(choiceFrom(generation, counting, 'write'), help, false, 0, new Set(), true);
    go.textContent = 'Try Again'; go.removeAttribute('disabled');
  }
  function rate({ record, assessment, rewards }: Taken) {
    let i = 0;
    scores.replaceChildren(...rewards.categories.flatMap(({ metric, bones }) => {
      if (bones === null) return [];
      const name = metric === 'rhythm' ? 'Rhythm' : rewardLabels[metric], item = el('li'), row = el('span', 'score-bones'); item.dataset.metric = metric;
      for (let n = 0; n < 5; n++) { const bone = boneIcon(n < bones); bone.style.setProperty('--i', String(i++)); row.append(bone); }
      const label = el('span', 'score-name', name), count = el('span', 'score-count', String(bones));
      for (const part of [label, row, count]) part.setAttribute('aria-hidden', 'true');
      item.append(el('span', 'sr-only', `${name}: ${bones} out of 5 treats`), label, row, count); return [item];
    }));
    totals.replaceChildren(assessmentLines(record, assessment, rewards));
  }
  /** Every finished take ends here. The counts show only when all of them were checked and right. */
  async function returned(take: Taken, next: { plan: CountingPlan; answer: CountingAnswer }, counted: boolean) {
    if (dialog.open) return;
    const { record, assessment, rewards } = take, advice = musicalFeedback(record, assessment),
      // Silence is the whole rhythm when every note is a rest.
      silent = !assessment.expectedAttacks && !advice.suggestion, good = silent || successfulTake(record, assessment), way: Way = record.microphone ? 'clap' : (record.playStyle ?? 'hold') === 'hold' ? 'hold' : 'tap';
    plan = next.plan; answer = next.answer; spots = []; taken = take; if (good) { played.add(way); if (way === 'hold') played.add('tap'); }
    opened = performance.now(); guard = afterTake;
    stage.inert = true; clearTimeout(fresh); fresh = window.setTimeout(() => { stage.inert = false; }, afterTake);
    below.node.hidden = true; unearth.scroll.hidden = go.hidden = band.hidden = false; details.open = false; unearth.bury();
    state = good ? 'done' : 'retry'; dialog.dataset.state = state; rate(take); said.textContent = spoken.textContent = '';
    show();
    if (!await unearth.build({ plan, answer, spots, counted, take: record })) return;
    unearth.settle();
    if (good) finish(silent ? advice.summary : `You ${way === 'clap' ? 'clapped' : way === 'hold' ? 'tapped and held' : 'tapped'} <b>the whole rhythm</b>!`, rewards.categories.find(category => category.metric === 'rhythm')?.bones ?? 0);
    else { again(take); spoken.textContent = said.textContent; }
  }
  let wait = 0;
  addEventListener('resize', () => { if (!dialog.open || state === 'run') return; clearTimeout(wait); wait = window.setTimeout(async () => {
    if (state === 'done' || state === 'retry') { below.resize(); return; }
    const id = unearth.chosen() ?? spots[0]!.count.id; if (await unearth.build({ plan, answer, spots })) { unearth.settle(); point(id, false); }
  }, 120); });
  dialog.addEventListener('close', () => { listening = false; unearth.cancel(); });
  // The copy of the music and the dogs leave the page with the popup, so the page holds only one of each.
  dialog.addEventListener('close', () => stage.remove());
  const show = () => { go.after(stage); dialog.showModal(); said.focus({ preventScroll: true }); };
  return {
    dialog, open,
    /** The student just played this rhythm. */
    played: returned,
    /** What to ask beside a count while the student edits. */
    clue(id: CountId, left: readonly CountingDimension[]): string | null { const spot = spots.find(s => s.count.id === id || s.count.unitId === plan.counts.find(c => c.id === id)?.unitId && !s.problems.includes('tokens'));
      const problems = spot?.problems.filter(p => left.includes(p)); if (!spot || !problems?.length) return null;
      return clueFor(plan, answer, { count: spot.count, problems }, (misses.get(spot.count.id) ?? 0) > 1, countsRight(spot));
    },
    forget() { checks = 0; taken = null; played.clear(); misses.clear(); spots = []; unearth.forget(); close(); },
  };
}
