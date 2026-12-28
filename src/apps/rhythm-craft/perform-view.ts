/** The Perform screen: the workshop puts its tools away, and there is music to look at and one big pad to play.
 * Uno234 owns the take (count-in, input, timing, assessment). perform.ts owns what it means here. This only shows it. */
import { button, el } from '../../shared/ui/components.ts';
import type { ToneSound } from '../../music/tone-sounds.ts';
import type { BuddyMood } from '../../official/apps/rhythm-craft/construction-buddy.ts';
import { createTimingPanel } from '../rhythm-walk/calibration.ts';
import { Capture } from '../rhythm-walk/capture.ts';
import type { AttemptRecord } from '../rhythm-walk/capture.ts';
import { createPadTake } from '../rhythm-walk/pad-take.ts';
import type { PlayStyle } from '../rhythm-walk/play-policy.ts';
import type { Plan } from '../rhythm-walk/timing.ts';
import type { Disclosure } from './listen.ts';
import { totalRemainingPieces, type CraftPuzzle, type MaterialCounts, type WorkspaceState } from './model.ts';
import {
  THREE, describeFacts, displayChoices, holdsToCheck, inTime, nextTry, performExercise, performTiming, readTake, fairAssessment, skillRows, takeHeadline,
  type NextAction, type PerformDisplay, type PerformFact, type PerformProgress, type PerformScope, type SkillRow, type TakeReading,
} from './perform.ts';
import { createPerformScore } from './perform-score.ts';
import { loadPerformSettings, savePerformSettings } from './perform-settings.ts';
import { craftPlaybackPlan, createCraftPlayer, measurePlan, scheduleCraftPlayback, scheduleTakePlayback, soundPadPress, type Scheduled } from './playback.ts';
import { materialCatalog, renderMaterialIcon } from './rewards.ts';
import { totalMaterialCount } from './sharing.ts';
import { svgEl } from './staff.ts';

export interface PerformPuzzle {
  readonly puzzle: CraftPuzzle;
  readonly workspace: WorkspaceState;
  readonly disclosure: Disclosure;
  readonly opened: Disclosure;
  readonly showStart: boolean;
  readonly labels: boolean;
}
export interface PerformOutcome {
  readonly fresh: readonly PerformFact[];
  readonly earned: MaterialCounts;
  /** A whole take came before this one. */
  readonly played: boolean;
}
export interface PerformViewOptions {
  readonly now: () => PerformPuzzle;
  readonly progress: () => PerformProgress;
  readonly tempo: () => number;
  readonly setTempo: (bpm: number) => void;
  readonly sound: () => ToneSound;
  readonly foreman: (mood: BuddyMood, present: Element | null) => Element;
  /** Keep what a finished take proved. */
  readonly finished: (reading: TakeReading) => PerformOutcome;
  readonly back: () => void;
  readonly next: () => void;
}

const slowest = 40, fastest = 200, tempoStep = 5;
const displayNames: Record<PerformDisplay, string> = { memory: 'Memory', mine: 'My notes', rhythm: 'Rhythm', blueprint: 'Blueprint', notation: 'Notation' };

/** A finger on a pad, in the blueprint's pixels. */
const tapping = ['....kk....', '...kwwk...', '...kwwk...', '...kwwkk..', '.kkkwwwwk.', 'kwwkwwwwwk', '.kwwwwwwwk', '..kwwwwwk.', 'gggkkkkggg', 'gggggggggg'];
export function performIcon(): SVGSVGElement {
  const svg = svgEl('svg', { viewBox: '0 0 10 10', 'shape-rendering': 'crispEdges', 'aria-hidden': 'true', class: 'rc-perform-icon' });
  tapping.forEach((row, y) => [...row].forEach((pixel, x) => {
    if (pixel !== '.') svg.append(svgEl('rect', { x, y, width: 1.02, height: 1.02, 'data-tone': pixel }));
  }));
  return svg;
}

export function createPerformView(options: PerformViewOptions) {
  let state: 'ready' | 'playing' | 'results' = 'ready';
  let { style, metronome } = loadPerformSettings();
  let scope: PerformScope = 'all';
  let display: PerformDisplay = 'memory';
  /** The last complete take, kept only in memory and only for this puzzle. */
  let last: { readonly reading: TakeReading; readonly bpm: number } | null = null;
  let message = '';
  let restarting = false;
  let audio: AudioContext | undefined;

  const node = el('section', 'card rc-perform ui-controls');
  node.setAttribute('aria-label', 'Perform');
  const quiet = (label: string, onClick: () => void, name = '') => { const control = button(label, onClick); control.classList.replace('control', 'ui-control'); if (name) control.classList.add(name); return control; };

  /** One choice out of a few, as buttons side by side. */
  function choices<T extends string | number>(label: string, name: string, choose: (value: T) => void) {
    const group = el('div', `rc-choices ${name}`);
    group.setAttribute('role', 'group'); group.setAttribute('aria-label', label);
    let shown = '';
    const buttons = new Map<T, HTMLButtonElement>();
    return {
      group,
      update(items: readonly (readonly [T, string])[], chosen: T) {
        const wanted = JSON.stringify(items);
        if (wanted !== shown) {
          shown = wanted; buttons.clear();
          group.replaceChildren(...items.map(([value, text]) => {
            const control = quiet(text, () => choose(value), 'rc-choice');
            control.dataset.value = String(value);
            buttons.set(value, control);
            return control;
          }));
        }
        for (const [value, control] of buttons) control.setAttribute('aria-pressed', String(value === chosen));
      },
    };
  }

  // --- Top: the way back, what to look at, how much to play ---
  const backBtn = quiet('', () => leave(options.back), 'rc-perform-back');
  backBtn.append(el('span', '', '←'), el('span', 'rc-perform-back-text', ' Back to building'));
  backBtn.setAttribute('aria-label', 'Back to building');
  const views = choices<PerformDisplay>('Look at', 'rc-perform-views', value => { display = value; render(); });
  const scopes = choices<PerformScope>('How much to play', 'rc-perform-scope', value => setScope(value));
  const meta = el('span', 'rc-perform-meter');
  const head = el('div', 'rc-perform-head'), way = el('div', 'rc-perform-way');
  way.append(backBtn, meta);
  head.append(way, views.group, scopes.group);

  const score = createPerformScore();

  // --- The pad ---
  const pad = el('button', 'rc-pad');
  pad.type = 'button'; pad.setAttribute('aria-pressed', 'false');
  const padAction = el('span', 'rc-pad-action'), padHint = el('span', 'rc-pad-hint'), count = el('span', 'rc-count');
  const status = el('span', 'sr-only'); status.setAttribute('role', 'status');
  count.setAttribute('aria-hidden', 'true');
  pad.append(padAction, padHint, count);
  const instructions = el('p', 'sr-only'); instructions.id = 'rc-perform-instructions';
  pad.setAttribute('aria-describedby', instructions.id);
  const art = el('div', 'rc-perform-art'), speech = el('p', 'rc-perform-speech');
  speech.setAttribute('role', 'status');
  const guide = el('div', 'rc-perform-guide');
  guide.append(art, speech);
  const results = el('div', 'rc-results');
  const floor = el('div', 'rc-perform-floor');
  floor.append(guide, pad, results, instructions, status);

  // --- Bottom: how to play, how fast, and what to hear ---
  const styles = choices<PlayStyle>('How to play', 'rc-perform-style', value => { style = value; save(); toReady(); });
  const slower = quiet('−', () => setTempo(options.tempo() - tempoStep), 'rc-tempo-step'), faster = quiet('+', () => setTempo(options.tempo() + tempoStep), 'rc-tempo-step');
  slower.setAttribute('aria-label', 'Slower'); faster.setAttribute('aria-label', 'Faster');
  const speed = el('output', 'rc-tempo-now');
  const tempo = el('div', 'rc-tempo');
  tempo.setAttribute('role', 'group'); tempo.setAttribute('aria-label', 'Tempo');
  tempo.append(slower, speed, faster);
  const clicks = quiet('Metronome', () => { metronome = !metronome; save(); render(); }, 'rc-metronome');
  clicks.title = 'Keep clicking after the count-in';
  const timingBtn = quiet('Check timing', () => timingDialog.showModal(), 'rc-check-timing');
  timingBtn.title = 'Measure a late speaker or headset';
  const settings = el('div', 'rc-perform-settings');
  settings.append(styles.group, tempo, clicks, timingBtn);
  const hearTarget = quiet('Target', () => hear('target'), 'rc-hear'), hearTake = quiet('You', () => hear('take'), 'rc-hear'), hearBoth = quiet('Both', () => hear('both'), 'rc-hear');
  const hearing = el('div', 'rc-perform-hear');
  hearing.setAttribute('role', 'group'); hearing.setAttribute('aria-label', 'Listen');
  hearing.append(el('span', 'rc-hear-label', 'Hear'), hearTarget, hearTake, hearBoth);
  const restart = quiet('Restart', () => { restarting = true; take.cancel('Restarted'); restarting = false; void take.start(); }, 'rc-restart');
  const stop = quiet('Stop', () => take.cancel('Stopped'), 'rc-stop');
  const during = el('div', 'rc-perform-during');
  during.append(restart, stop);
  const tools = el('div', 'rc-perform-tools');
  tools.append(settings, hearing, during);

  // --- Uno234's own timing check, in a window ---
  const timing = createTimingPanel({ audio: startAudio, busy: () => {} });
  const timingDialog = el('dialog', 'timing-dialog');
  timingDialog.setAttribute('aria-label', 'Timing setup');
  const closeTiming = button('Close timing setup', () => timingDialog.close());
  timingDialog.append(timing.panel, closeTiming);
  timingDialog.addEventListener('cancel', () => timing.cancel());
  timingDialog.addEventListener('close', () => { timing.cancel(); pad.focus({ preventScroll: true }); });

  node.append(head, score.node, floor, tools, timingDialog);

  async function startAudio() { audio ??= new AudioContext(); await audio.resume(); return audio; }

  // --- A take ---
  const take = createPadTake({
    pad, during: [restart, stop],
    get ownSpace() { return [...node.querySelectorAll('button')].filter(control => control !== pad); },
    audio: startAudio,
    prepare() {
      player.stop();
      const capture = new Capture(performExercise(options.now().puzzle, scope), options.tempo(), metronome, performTiming, timing.current(), style);
      timing.allowLateSound(capture);
      return capture;
    },
    starting(capture) {
      message = '';
      state = 'playing';
      layCount(capture.plan);
      render();
      padAction.textContent = 'Get ready';
      status.textContent = 'Count-in';
    },
    opening: () => {},
    started: () => {},
    strike: () => { if (audio) soundPadPress(audio, options.sound()); },
    tick: (transport, time) => follow(transport.capture.plan, time),
    finish,
  });

  let dots: HTMLElement[] = [];
  /** The count-in as numbers, with a word on the last two. */
  function layCount(plan: Plan) {
    const beats = plan.pulses.filter(pulse => pulse.countIn);
    dots = beats.map((beat, i) => {
      const dot = el('span', 'rc-count-beat');
      dot.append(el('b', '', String(beat.beat)), el('i', '', i === beats.length - 2 ? 'Ready' : i === beats.length - 1 ? 'Go' : ''));
      return dot;
    });
    count.replaceChildren(...dots);
  }
  function follow(plan: Plan, time: number) {
    const counting = plan.pulses.filter(pulse => pulse.countIn), now = plan.pulses.filter(pulse => pulse.time <= time).length - 1;
    const before = time < 0;
    node.dataset.phase = before ? 'count-in' : 'music';
    dots.forEach((dot, i) => dot.classList.toggle('is-lit', before && i === now));
    padAction.textContent = before ? 'Count-in' : style === 'hold' ? 'Hold each note' : 'Tap each note';
    if (!before && status.textContent !== 'Play') status.textContent = 'Play';
    // With the metronome off the student keeps the beat, so the screen does not keep it for them either.
    const beat = now - counting.length;
    score.beat(before ? now < 0 ? null : plan.pulses[now]!.beat - 1 : metronome && time < plan.duration ? beat : null);
  }
  function finish(record: AttemptRecord) {
    score.beat(null);
    delete node.dataset.phase;
    if (record.status === 'interrupted') {
      state = 'ready';
      if (restarting) return;
      message = record.reason === 'Stopped' ? 'Stopped. Start again whenever you like.'
        : /Audio/.test(record.reason ?? '') ? 'The sound could not start. Try once more.' : 'That take was interrupted. Start again whenever you like.';
      render();
      if (!node.closest('[hidden]')) pad.focus({ preventScroll: true });
      return;
    }
    const judged = timing.judge(record), reading = readTake(scope, judged.record, fairAssessment(judged.record, judged.assessment));
    last = { reading, bpm: record.bpm };
    const outcome = options.finished(reading);
    state = 'results';
    showResults(reading, outcome);
    render();
    // The heading, not a button: a last press or its release must not start anything.
    if (node.closest('[hidden]')) return;
    results.querySelector<HTMLElement>('h2')!.focus({ preventScroll: true });
    // On a small screen the next step comes into view, and the take above it stays as much as it can.
    results.querySelector('.rc-results-next')!.scrollIntoView({ block: 'nearest', behavior: 'auto' });
  }

  // --- After a take ---
  function meter(row: SkillRow): HTMLElement {
    const item = el('li', 'rc-skill');
    item.dataset.skill = row.id;
    const line = el('span', 'rc-skill-line');
    const value = el('strong', 'rc-skill-count', row.total === 0 ? '–' : row.total === null ? String(row.right) : `${row.right} of ${row.total}`);
    line.append(el('span', 'rc-skill-name', row.label), value);
    item.append(line);
    if (row.total) {
      const pips = el('span', 'rc-pips');
      pips.setAttribute('aria-hidden', 'true');
      for (let i = 0; i < row.total; i++) pips.append(el('i', i < row.right ? 'is-on' : ''));
      item.append(pips);
    }
    if (row.note) item.append(el('span', 'rc-skill-note', row.note));
    return item;
  }
  function materials(counts: MaterialCounts): HTMLElement {
    const list = el('span', 'rc-earned-materials');
    for (const { id, label } of materialCatalog) if (counts[id]) {
      const item = el('span', 'rc-earned-material');
      item.append(renderMaterialIcon(id), el('strong', '', `+${counts[id]}`), el('span', '', label));
      list.append(item);
    }
    return list;
  }
  function earnings(reading: TakeReading, { fresh, earned }: PerformOutcome): HTMLElement | null {
    if (!reading.judged) return null;
    const box = el('div', 'rc-earned'), { built, pending, facts } = options.progress(), waiting = totalMaterialCount(pending);
    if (reading.scope !== 'all') { box.append(el('p', '', 'Practice as often as you like. Whole takes earn materials.')); return box; }
    const gained = totalMaterialCount(earned);
    box.classList.toggle('is-new', gained > 0);
    if (gained) box.append(materials(earned));
    if (fresh.length) box.append(el('p', '', `New: ${describeFacts(fresh)}.`));
    const notes = [...facts].filter(fact => fact.startsWith('time:')).length, now = reading.notes.filter(inTime).length;
    if (notes > now) box.append(el('p', '', `Kept from all your takes: ${notes} of ${reading.notes.length} notes in time.`));
    else if (!fresh.length) box.append(el('p', '', facts.size ? 'You already earned these. They stay yours.' : 'Every note in time counts, in any take.'));
    if (built && gained) box.append(el('p', 'rc-earned-where', 'Added to your materials.'));
    else if (!built && waiting) box.append(el('p', 'rc-earned-where', `${waiting === 1 ? '1 material is' : `${waiting} materials are`} saved for you. Finish building to collect ${waiting === 1 ? 'it' : 'them'}.`));
    return box;
  }
  function more(reading: TakeReading): HTMLElement {
    const box = el('details', 'rc-take-more');
    box.append(el('summary', '', 'More about this take'));
    const lines: string[] = [];
    if (reading.bpm) lines.push(`Your speed: ${Math.round(reading.bpm)}. The clicks: ${reading.targetBpm}.`);
    lines.push(reading.style === 'tap' ? 'Tap checks when each note starts. Tap + Hold also checks how long it lasts.'
      : 'Tap + Hold checks when each note starts and when you let go. Very short notes are only checked for their start.');
    if (reading.scope === 'all') lines.push(`Every ${THREE} skills earn 1 Structure: a note in time, a long note held, or a note you know by ear. Quiet rests, dotted or tied holds and whole takes earn the rest.`);
    box.append(...lines.map(line => el('p', '', line)));
    return box;
  }
  const actionNames: Record<NextAction, string> = {
    timing: 'Check timing', 'measure-1': 'Practice measure 1', 'measure-2': 'Practice measure 2', all: 'Whole piece', hold: 'Use Tap + Hold',
    build: 'Write it', memory: 'Play from memory', faster: 'Go faster',
  };
  function act(action: NextAction) {
    if (action === 'timing') { timingDialog.showModal(); return; }
    if (action === 'build') { leave(options.back); return; }
    if (action === 'all') setScope('all');
    else if (action === 'measure-1' || action === 'measure-2') setScope(action === 'measure-1' ? 0 : 1);
    else {
      if (action === 'hold') { style = 'hold'; save(); }
      if (action === 'memory') display = 'memory';
      if (action === 'faster') options.setTempo(Math.min(fastest, options.tempo() + 2 * tempoStep));
      toReady();
    }
    pad.focus({ preventScroll: true });
  }
  function showResults(reading: TakeReading, outcome: PerformOutcome) {
    const { puzzle } = options.now(), { built } = options.progress(), bpm = options.tempo();
    const heading = el('h2', '', takeHeadline(reading, { built, played: outcome.played }));
    heading.tabIndex = -1;
    const skills = el('ul', 'rc-skills');
    skills.append(...skillRows(reading, hidden()).map(meter));
    const next = nextTry(reading, { built, played: outcome.played, hidden: hidden(), display, longNotes: holdsToCheck(puzzle, scope, bpm), bpm });
    const invite = el('p', 'rc-try-next', next.text);
    const actions = el('div', 'rc-result-actions');
    const again = quiet('Try again', () => { void take.start(); }, 'control--cta');
    actions.append(again);
    // One suggestion, at the student's elbow. Trying again stays the plain, big choice until the piece is played.
    if (next.action) {
      const go = quiet(actionNames[next.action], () => act(next.action!), 'control--cta');
      const lead = reading.whole ? again : go;
      lead.classList.add('control--alternative');
      if (reading.whole) actions.prepend(go); else actions.append(go);
    }
    if (built && reading.scope === 'all') actions.append(quiet('Next puzzle', () => leave(options.next)));
    const earned = earnings(reading, outcome), body = el('div', 'rc-results-body');
    body.append(skills, ...(earned ? [earned] : []));
    const onward = el('div', 'rc-results-next');
    onward.append(invite, actions);
    results.replaceChildren(heading, body, onward, more(reading));
    results.classList.toggle('is-whole', reading.whole);
  }

  // --- Listening back ---
  let heard: 'target' | 'take' | 'both' | null = null, frame = 0;
  const player = createCraftPlayer(() => { heard = null; cancelAnimationFrame(frame); score.playhead(null); syncHearing(); });
  function hear(what: 'target' | 'take' | 'both') {
    if (heard === what) { player.stop(); return; }
    const { puzzle } = options.now(), reading = what === 'target' ? null : last?.reading ?? null;
    if (what !== 'target' && !reading) return;
    const bpm = reading ? last!.bpm : options.tempo(), sound = options.sound();
    const whole = craftPlaybackPlan(puzzle), plan = scope === 'all' ? whole : measurePlan(whole, puzzle, scope);
    /** What sounds, when its first beat falls, and how long its music is. */
    const parts: { start: number; length: number }[] = [];
    const pending = player.run((context, start): Scheduled => {
      const running: Scheduled[] = [];
      let at = start;
      if (what !== 'take') {
        const target = scheduleCraftPlayback(context, plan, puzzle.meter, bpm, sound, at);
        running.push(target); parts.push({ start: at - start, length: target.duration });
        at += target.duration + 0.8;
      }
      if (reading) {
        const mine = scheduleTakePlayback(context, reading.heard, puzzle.meter, bpm, sound, at);
        const lead = Math.max(0, ...reading.heard.presses.map(press => -press.down));
        running.push(mine); parts.push({ start: at - start + lead, length: reading.heard.duration });
        at += mine.duration;
      }
      const began = performance.now() + 40;
      if (!matchMedia('(prefers-reduced-motion: reduce)').matches) {
        const step = () => {
          const time = (performance.now() - began) / 1000, part = parts.filter(item => time >= item.start).at(-1);
          score.playhead(part && time < part.start + part.length ? (time - part.start) / part.length : null);
          frame = requestAnimationFrame(step);
        };
        cancelAnimationFrame(frame); frame = requestAnimationFrame(step);
      }
      return { duration: at - start, stop: () => running.forEach(item => item.stop()) };
    });
    heard = what; syncHearing();
    pending.catch(error => { message = error instanceof Error ? error.message : 'Unable to play audio.'; render(); });
  }
  function syncHearing() {
    for (const [what, control, name] of [['target', hearTarget, 'Target'], ['take', hearTake, 'You'], ['both', hearBoth, 'Both']] as const) {
      control.textContent = `${heard === what ? '■' : '▶'} ${name}`;
      const spoken = { target: 'target', take: 'you, your last take', both: 'both, the target and then you' }[what];
      control.setAttribute('aria-label', heard === what ? `Stop ${name}` : `Hear ${spoken}`);
      control.classList.toggle('is-playing', heard === what);
    }
    hearTake.hidden = hearBoth.hidden = !last?.reading.heard.presses.length;
  }

  // --- Everything on screen follows from the state ---
  /** The rhythm is rolled up and the student has not asked to look. */
  const hidden = () => options.now().disclosure === 'sound' && !options.progress().built && (display === 'memory' || display === 'mine');
  function save() { savePerformSettings({ style, metronome }); }
  function toReady() { state = 'ready'; message = ''; render(); }
  function setScope(value: PerformScope) {
    if (scope === value && state !== 'results') return;
    if (scope !== value) { player.stop(); last = null; }
    scope = value; toReady();
  }
  function setTempo(bpm: number) { player.stop(); options.setTempo(Math.min(fastest, Math.max(slowest, bpm))); toReady(); }

  function advice(): string {
    if (message) return message;
    const { puzzle } = options.now();
    if (style === 'hold' && !holdsToCheck(puzzle, scope, options.tempo())) {
      let bpm = options.tempo();
      while (bpm > slowest && !holdsToCheck(puzzle, scope, bpm)) bpm -= tempoStep;
      return bpm >= slowest && holdsToCheck(puzzle, scope, bpm) ? `Every note is too short to check holds at this speed. Try ${bpm}, or use Tap.` : 'These notes are too short to check holds. Tap works well here.';
    }
    if (scope !== 'all') return `Just measure ${scope + 1}. Repeat it as often as you like.`;
    if (options.progress().built) return 'You built it. Now play it!';
    return hidden() ? 'Listen, then play what you hear.' : 'Play what you see. The clicks start you off.';
  }
  const wide = matchMedia('(min-width: 680px)');
  function render() {
    const now = options.now(), { puzzle, workspace, opened } = now, progress = options.progress();
    node.dataset.state = state;
    const offered = displayChoices({ opened, melodic: Boolean(puzzle.melody), written: workspace.events.length > 0, built: progress.built });
    if (!offered.includes(display)) display = 'memory';
    views.update(offered.map(value => [value, displayNames[value]] as const), display);
    views.group.hidden = offered.length < 2;
    meta.textContent = puzzle.meter;
    const roomy = wide.matches;
    scopes.update([['all', roomy ? 'Whole piece' : 'Whole'], [0, roomy ? 'Measure 1' : 'M1'], [1, roomy ? 'Measure 2' : 'M2']], scope);
    styles.update([['tap', 'Tap'], ['hold', 'Tap + Hold']], style);
    const bpm = options.tempo(), unit = puzzle.meter === '6/8' ? '♩.' : '♩';
    speed.textContent = `${unit} = ${bpm}`;
    speed.setAttribute('aria-label', `${bpm} beats per minute`);
    slower.disabled = bpm <= slowest; faster.disabled = bpm >= fastest;
    clicks.setAttribute('aria-pressed', String(metronome));

    const playing = state === 'playing', reading = state === 'results' ? last!.reading : null;
    // Nothing to fiddle with while the music goes by.
    head.inert = playing;
    settings.hidden = hearing.hidden = playing; during.hidden = !playing;
    pad.hidden = state === 'results'; results.hidden = state !== 'results';
    count.hidden = !playing;
    node.dataset.scope = String(scope);
    score.draw({ puzzle, scope, display, workspace, showStart: now.showStart, labels: now.labels, hidden: hidden(), reading }, !wide.matches);
    if (!playing) {
      padAction.textContent = 'Tap to start';
      padHint.textContent = style === 'hold' ? 'Press when a note starts. Let go when it ends.' : 'Tap once when each note starts.';
      status.textContent = '';
    } else padHint.textContent = '';
    pad.setAttribute('aria-label', playing ? 'Performance pad' : 'Start the count-in');
    instructions.textContent = `Press Space or tap the pad to start. After the count-in, ${style === 'hold' ? 'press when a note starts and let go when it ends.' : 'press once when each note starts.'} Tied notes are one sound.`;
    speech.textContent = playing || reading ? '' : advice();
    speech.hidden = !speech.textContent;
    const mood: BuddyMood = playing ? 'focused' : !reading ? 'idle' : reading.whole ? 'celebrate' : reading.notes.some(inTime) ? 'happy' : 'encourage';
    const present = art.firstElementChild, drawn = options.foreman(mood, present);
    if (drawn !== present) art.replaceChildren(drawn);
    syncHearing();
  }
  // Choosing something with a mouse leaves Space for playing. From the keyboard, a focused button keeps its own Space.
  for (const area of [head, tools]) area.addEventListener('click', event => {
    if (event.detail > 0 && state === 'ready' && !node.closest('[hidden]') && !timingDialog.open) pad.focus({ preventScroll: true });
  });
  const redraw = () => { if (state !== 'playing' && !node.closest('[hidden]')) render(); };
  wide.addEventListener('change', redraw);
  const stopWhenHidden = () => { if (document.hidden) player.stop(); };
  document.addEventListener('visibilitychange', stopWhenHidden);
  const onEscape = (event: KeyboardEvent) => {
    if (event.key !== 'Escape' || node.closest('[hidden]') || timingDialog.open) return;
    if (take.active()) take.cancel('Stopped'); else player.stop();
  };
  window.addEventListener('keydown', onEscape);

  function leave(then: () => void) { take.cancel('Stopped'); player.stop(); then(); }
  return {
    node,
    /** Show the screen for the puzzle on the bench, starting from what the student was just looking at. */
    open() {
      const { puzzle, workspace, disclosure } = options.now();
      state = 'ready'; message = '';
      display = options.progress().built ? 'notation' : disclosure === 'full' ? 'blueprint' : disclosure === 'rhythm' ? 'rhythm'
        : workspace.events.length && !totalRemainingPieces(puzzle, workspace) ? 'mine' : 'memory';
      render();
      pad.focus({ preventScroll: true });
    },
    /** A new puzzle: nothing about the last one's takes still applies. */
    forget() { take.cancel('Stopped'); player.stop(); last = null; scope = 'all'; state = 'ready'; message = ''; },
    dispose() {
      take.dispose(); player.stop(); timing.cancel();
      wide.removeEventListener('change', redraw);
      document.removeEventListener('visibilitychange', stopWhenHidden);
      window.removeEventListener('keydown', onEscape);
      if (timingDialog.open) timingDialog.close();
      void audio?.close().catch(() => {});
    },
  };
}
export type PerformView = ReturnType<typeof createPerformView>;
