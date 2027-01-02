import { countingProblems } from '../rhythm-walk/counting-feedback.ts';
import type { CountingDimension } from '../rhythm-walk/counting-feedback.ts';
import { button, el } from '../../shared/ui/components.ts';
import type { RhythmMeasure } from '../../music/measure.ts';
import { compare, divide, subtract } from '../../music/fraction.ts';
import type { Fraction } from '../../music/fraction.ts';
import type { CountingPlan, CountId, CountPosition } from '../../music/counting/plan.ts';
import { enterToken, toggleUnit } from '../../music/counting/answer.ts';
import type { CountingAnswer, CountingEvaluation, UnitAnswer } from '../../music/counting/answer.ts';
import type { CountToken } from '../../music/counting/vocabulary.ts';
import { renderMeasure, responsiveNotation } from '../rhythm-walk/shared/notation.ts';
import { countGrid, slotX } from './grid.ts';
import { measurePalette } from './palette.ts';
import { markPicture } from './mark-picture.ts';
import { countKey, displayCount, syllableBuffer } from './input.ts';

/** Project full inferred extents into bars. Pieces contain no student state. */
export function unitPieces(plan: CountingPlan, measure: number) {
  const symbols = plan.symbols.filter(s => s.measure === measure);
  const start = symbols[0]!.start, end = symbols.at(-1)!.end;
  return plan.units.filter(u => compare(u.start, end) < 0 && compare(u.end, start) > 0).map(unit => ({
    unit, start: subtract(compare(unit.start, start) < 0 ? start : unit.start, start),
    end: subtract(compare(unit.end, end) > 0 ? end : unit.end, start),
    continuesBefore: compare(unit.start, start) < 0, continuesAfter: compare(unit.end, end) > 0,
  }));
}

export function initialCountPosition(plan: CountingPlan, answer: CountingAnswer) {
  return plan.counts.find(count => !answer.counts[count.id]) ?? plan.counts[0];
}

/** A held Enter on a palette button can keep repeating after focus moves. */
export function bindCountingAction(action: HTMLButtonElement, back: () => void) {
  action.addEventListener('keydown', event => {
    if (event.repeat && (event.key === 'Enter' || event.key === ' ')) event.preventDefault();
    if (event.key === 'ArrowLeft' && !event.altKey && !event.metaKey && !event.ctrlKey && !event.shiftKey) {
      event.preventDefault();
      back();
    }
  });
}

/** Each bar is a view of the same passage plan/answer. No measure-local answers. */
export function createPlanEditor(source: RhythmMeasure, measureIndex: number, options: {
  plan: CountingPlan; answer: () => CountingAnswer; result: () => CountingEvaluation | null; checked?: () => CountingAnswer | null;
  change: (answer: CountingAnswer) => void; palette: HTMLElement; activated: () => void;
  hidden: () => boolean; check: () => void; navigate: (id: CountId, delta: number) => void;
  classroom?: boolean; action?: HTMLButtonElement;
  /** A question about what is still wrong at a count. It replaces messages that name the problem. */
  clue?: (id: CountId, left: readonly CountingDimension[]) => string | null;
  /** While correcting: where to go after a change here. 'stay' keeps this count, 'check' means nothing is left. */
  correct?: (id: CountId) => CountId | 'stay' | 'check' | null;
  /** What to do first, beside this count, after Check with nothing written. */
  invite?: (id: CountId) => string | null;
  reveal: (target: HTMLElement) => void;
}) {
  const plan = options.plan, prefs = plan.preferences;
  function positionLabel(count: CountPosition) {
    if (!options.classroom) return count.label.split(', offset')[0];
    const positions = plan.counts.filter(c => c.measure === count.measure);
    return `Measure ${count.measure + 1}, position ${positions.indexOf(count) + 1}`;
  }
  const counts = plan.counts.filter(c => c.measure === measureIndex);
  // Temporary engraving geometry only. Never use the lattice for answers or rule interpretation.
  const grid = countGrid(source);
  const x = (position: Fraction) => { const slot = divide(position, grid.step); return slotX(slot[0] / slot[1], grid.slots.length, grid.fine); };
  const card = el('section', 'passage-measure plan-measure'); card.dataset.measure = String(measureIndex + 1);
  card.classList.toggle('fine-grid', grid.fine); card.setAttribute('aria-label', `Editable measure ${measureIndex + 1}`);
  const heading = el('h2', 'measure-heading', String(measureIndex + 1)); heading.setAttribute('aria-label', `Measure ${measureIndex + 1}`);
  const measure = el('div', 'measure'); const score = el('div', 'measure-editor');
  const parentheses = prefs.includeRests && prefs.restAppearance === 'parentheses';
  // Parentheses enclose the token inside its 44px target. Reserve a 4px
  // gutter between targets instead of empty space for external brackets.
  const restExtent = 22;
  const spacing = counts.slice(1).map((c, i) => {
    const previous = counts[i]!;
    return Math.ceil(100 * 48 / (x(c.localPosition) - x(previous.localPosition)));
  });
  const edgeWidths = parentheses && counts.length
    ? [100 * restExtent / x(counts[0]!.localPosition), 100 * restExtent / (100 - x(counts.at(-1)!.localPosition))]
    : [];
  // Size the entire measure so the passage owns scrolling, not individual bars.
  const minimumWidth = Math.ceil(Math.max(280, ...spacing, ...edgeWidths));
  card.style.setProperty('--count-measure-width', `${minimumWidth}px`);
  const notation = renderMeasure(source, `Measure ${measureIndex + 1}`, { first: measureIndex === 0, last: measureIndex === plan.source.measures.length - 1 });
  const area = el('div', 'answer-area plan-answer'); area.dataset.placement = prefs.linePlacement; area.dataset.appearance = prefs.internalAppearance;
  const positions = el('div', 'counts'); positions.setAttribute('role', 'group'); positions.setAttribute('aria-label', 'Count positions');
  const marks = el('div', 'unit-marks'); marks.setAttribute('aria-hidden', 'true');
  const ask = el('p', 'count-clue'); ask.setAttribute('aria-hidden', 'true');
  const buffer = syllableBuffer(); let selected: CountId | null = null; let active = false;
  const buttons = new Map<CountId, HTMLButtonElement>();
  const tokens = measurePalette(source, plan);
  function commit(token: CountToken) {
    if (!selected || options.hidden() || (options.classroom && !tokens.includes(token))) return;
    active = true; options.activated();
    const fillingBlank = !options.answer().counts[selected];
    buffer.clear(); options.change(enterToken(plan, options.answer(), selected, token));
    const go = options.correct?.(selected);
    if (go === 'stay') return;
    if (go === 'check') return finished();
    if (go) return options.navigate(go, 0);
    advance(selected, fillingBlank);
  }
  function advance(id: CountId, fillingBlank = false) {
    const atEnd = id === plan.counts.at(-1)?.id;
    // Keep ordinary corrections sequential. Filling the last blank can happen
    // anywhere, and doesn't imply that tokens or unit markings are correct.
    if (atEnd || fillingBlank) {
      const answer = options.answer();
      const blank = plan.counts.find(count => !answer.counts[count.id]);
      if (atEnd && blank) return options.navigate(blank.id, 0);
      if (!blank && options.action && !options.action.disabled) return finished();
    }
    options.navigate(id, 1);
  }
  function finished() {
    const action = options.action!;
    suspend();
    options.palette.onkeydown = null;
    const prompt = el('p', 'palette-context count-ready', options.classroom ? 'Select a count or press Left Arrow to edit.' : `Choose ${action.textContent} or select a count to edit.`);
    prompt.setAttribute('role', 'status');
    options.palette.querySelector('.palette-context')?.replaceWith(prompt);
    action.focus();
  }
  const leftAt = (problems: ReturnType<typeof countingProblems>, id: CountId) => problems.filter(p => p.state !== 'edited' && p.item.countIds.includes(id)).map(p => p.dimension);
  function toggle(control: keyof UnitAnswer) {
    buffer.clear();
    if (!selected || options.hidden()) return;
    active = true; options.activated();
    if (selected) options.change(toggleUnit(plan, options.answer(), selected, control));
  }
  function key(event: KeyboardEvent) {
    if (options.hidden() || event.ctrlKey || event.altKey || event.metaKey) return;
    if (event.key.toLowerCase() === 'r' || event.key.toLowerCase() === 'c') { event.preventDefault(); buffer.clear(); if (!event.repeat) toggle(event.key.toLowerCase() === 'r' ? 'restMarked' : 'durationIndicated'); return; }
    if (event.key === 'ArrowLeft' || event.key === 'ArrowRight') {
      event.preventDefault(); buffer.clear();
      if (!selected) return;
      if (event.key === 'ArrowRight') advance(selected);
      else options.navigate(selected, -1);
      return;
    }
    if (event.key === 'Home' || event.key === 'End') { event.preventDefault(); buffer.clear(); const c = event.key === 'Home' ? counts[0] : counts.at(-1); if (c) focusPosition(c.id); return; }
    if (event.key === 'Enter') { event.preventDefault(); if (!event.repeat && !options.classroom) options.check(); return; }
    if (event.key === 'Escape') { event.preventDefault(); buffer.clear(); suspend(); return; }
    if (event.key === 'Backspace' || event.key === 'Delete') { event.preventDefault(); if (buffer.active()) buffer.clear(); else if (selected) options.change(enterToken(plan, options.answer(), selected, '')); return; }
    if (prefs.vocabulary === 'syllables' && event.key === 't') { event.preventDefault(); buffer.key('t'); status.textContent = 'Type i, e or a to complete ti, te or ta.'; return; }
    const token = buffer.active() ? buffer.key(event.key) : countKey(event.key);
    if (token !== null) { event.preventDefault(); if (!event.repeat) commit(token); }
  }
  const status = el('p', 'sr-only'); status.setAttribute('role', 'status');
  function palette() {
    if (!active || !selected) return;
    const count = plan.counts.find(c => c.id === selected)!;
    const unit = plan.units.find(u => u.id === count.unitId)!;
    const state = options.answer().units[unit.id]!;
    // Vocabulary choices are entry tools, never inferred requirements.
    const title = el('p', 'palette-context', positionLabel(count));
    title.append(el('span', 'palette-keyboard-hint', options.classroom ? ' · arrows move' : ' · arrows move · Enter checks'));
    const problems = countingProblems(plan, options.result(), options.checked?.() ?? null, options.answer()).filter(p => p.item.countIds.includes(selected!));
    const left = leftAt(problems, selected), question = left.length ? options.clue?.(selected, left) ?? null : null;
    const explanation = el('p', 'count-correction-context');
    const full = el('span', 'correction-full', question ?? problems.map(p => p.message).join(' '));
    const remaining = problems.filter(p => p.state !== 'edited').map(p => p.name);
    const brief = el('span', 'correction-brief', remaining.length ? 'Check ' + remaining.join(', ') : 'Check again');
    brief.setAttribute('aria-hidden','true');
    explanation.append(full, brief);
    explanation.id = `count-correction-${measureIndex}`; explanation.setAttribute('role', 'status');
    explanation.hidden = !problems.length;
    // The question is beside the count already. Here it is only read aloud.
    explanation.classList.toggle('is-question', Boolean(question));
    const row = el('div', 'plan-token-palette');
    tokens.forEach(token => { const b = button(displayCount(token, prefs.offbeat), () => commit(token)); b.setAttribute('aria-label', `Enter ${displayCount(token, prefs.offbeat)}`); row.append(b); });
    const controls = el('div', 'plan-unit-controls');
    for (const [control, name, shortcut] of [['restMarked', 'Rest', 'r'], ['durationIndicated', 'Connect', 'c']] as const) {
      const b = button('', () => { toggle(control); buttons.get(selected!)?.focus({ preventScroll: true }); });
      const label = el('span', '', name); label.append(el('span', 'unit-shortcut', ` (${shortcut.toUpperCase()})`));
      b.append(markPicture(control, prefs), label);
      b.title = `${name} for the selected unit`;
      b.dataset.unitControl = control; b.setAttribute('aria-pressed', String(state[control])); b.setAttribute('aria-keyshortcuts', shortcut); b.setAttribute('aria-label', `${name} for entire unit at ${positionLabel(unit.counts[0]!)}`); controls.append(b);
    }
    const next = problems.length && !left.length ? options.correct?.(selected) : null;
    if (next && next !== 'stay' && next !== 'check') { const b = button('Next Spot', () => options.navigate(next, 0)); b.classList.add('next-spot'); controls.append(b); }
    const restoreFocus = options.palette.contains(options.palette.ownerDocument.activeElement);
    options.palette.replaceChildren(title, explanation, row, controls, el('p', 'setting-hint', 'Rest (R) and Connect (C) affect the whole written unit, including tied notes.'));
    // Refresh removes palette buttons. Keep keyboard entry alive, including at
    // the last count where commit has no next position to focus.
    if (restoreFocus) buttons.get(selected)?.focus({ preventScroll: true });
    options.palette.onkeydown = event => {
      // Space/Enter activate the focused palette button normally.
      if (event.key !== 'Enter' && event.key !== ' ') key(event);
    };
  }
  function focusPosition(id: CountId) {
    if (!buttons.has(id) || options.hidden()) return;
    buffer.clear(); selected = id; active = true; options.activated(); refresh();
    const b = buttons.get(id)!; b.focus({ preventScroll: true }); options.reveal(b);
  }
  function erase() {
    if (!selected || options.hidden()) return;
    options.change(enterToken(plan, options.answer(), selected, ''));
    focusPosition(selected);
  }
  function suspend() {
    active = false;
    buffer.clear();
    ask.remove();
    if (selected) buttons.get(selected)?.setAttribute('aria-pressed', 'false');
  }
  counts.forEach(count => {
    const b = button('', () => focusPosition(count.id)); b.className = 'count-slot'; b.dataset.countId = count.id; b.dataset.unitId = count.unitId;
    b.style.left = `${x(count.localPosition)}%`; b.setAttribute('aria-keyshortcuts', 'r c');
    b.addEventListener('focus', () => { if (!active || selected !== count.id) { selected = count.id; active = true; options.activated(); refresh(); } options.reveal(b); });
    b.addEventListener('keydown', key); buttons.set(count.id, b); positions.append(b);
  });
  if (!counts.length) positions.append(el('p', 'no-counts', 'No count inputs in this measure.'));
  notation.querySelectorAll<SVGGElement>('g[data-event]').forEach(glyph => {
    const symbol = plan.symbols.find(s => s.measure === measureIndex && s.event === Number(glyph.dataset.event));
    const unit = plan.units.find(u => u.id === symbol?.unitId);
    const target = symbol?.counts[0] ?? unit?.counts.find(c => c.measure === measureIndex) ?? unit?.counts[0];
    if (!target) return;
    glyph.dataset.entryLabel = `Enter ${positionLabel(target)}`; glyph.setAttribute('aria-label', glyph.dataset.entryLabel); glyph.setAttribute('role', 'button'); glyph.setAttribute('tabindex', '0');
    glyph.addEventListener('click', () => { if (!options.hidden()) options.navigate(target.id, 0); }); glyph.addEventListener('keydown', e => { if (e.key === 'Enter' || e.key === ' ') { e.preventDefault(); if (!options.hidden()) options.navigate(target.id, 0); } });
  });
  area.append(marks, positions); measure.append(notation, area); score.append(measure); card.append(heading, score, status);
  function refresh() {
    const answer = options.answer(), result = options.result();
    const problems = countingProblems(plan, result, options.checked?.() ?? null, answer);
    counts.forEach(count => {
      const b = buttons.get(count.id)!, unit = plan.units.find(u => u.id === count.unitId)!, state = answer.units[unit.id]!;
      const token = displayCount(answer.counts[count.id]!, prefs.offbeat);
      b.textContent = token || '·'; b.setAttribute('aria-label', `${positionLabel(count)}, ${token || 'empty'}${state.restMarked ? ', marked as rest' : ''}${state.durationIndicated ? ', counts connected' : ''}`);
      b.setAttribute('aria-pressed', String(active && selected === count.id));
      b.classList.toggle('sustained', state.durationIndicated && count.id !== unit.counts[0]!.id);
      b.classList.toggle('rest-slashed', state.restMarked && prefs.restAppearance === 'slashes');
      const relevant = problems.filter(p => p.item.countIds.includes(count.id));
      delete b.dataset.verdict;
      for (const dimension of ['tokens', 'rests', 'duration'] as const) {
        const problem = relevant.find(p => p.dimension === dimension);
        if (problem) b.dataset[dimension] = problem.state; else delete b.dataset[dimension];
      }
      b.toggleAttribute('data-correction', relevant.some(p => p.state !== 'edited'));
      b.toggleAttribute('data-awaiting-check', relevant.some(p => p.state === 'edited'));
      if (relevant.length) {
        const message = relevant.some(p => p.state !== 'edited') && options.clue?.(count.id, leftAt(relevant, count.id)) || relevant.map(p => p.message).join(' ');
        b.setAttribute('aria-label', `${b.getAttribute('aria-label')}. ${message}`);
        b.title = message;
      } else b.removeAttribute('title');
    });
    const asked = active && selected && leftAt(problems, selected).length ? options.clue?.(selected, leftAt(problems, selected)) : active && selected && options.invite?.(selected);
    if (asked) { ask.textContent = asked; const at = x(counts.find(c => c.id === selected)!.localPosition); ask.style.left = `clamp(126px, ${at}%, calc(100% - 126px))`; area.append(ask); } else ask.remove();
    marks.replaceChildren();
    unitPieces(plan, measureIndex).forEach(piece => {
      if (piece.unit.counts.at(-1)!.measure < measureIndex) return;
      const continuesAfter = piece.unit.counts.at(-1)!.measure > measureIndex;
      const state = answer.units[piece.unit.id]!;
      const members = counts.filter(c => c.unitId === piece.unit.id);
      const first = members[0], last = members.at(-1);
      const left = piece.continuesBefore ? 0 : x(first?.localPosition ?? piece.start);
      const right = continuesAfter ? 100 : x(last?.localPosition ?? piece.start);
      if (state.durationIndicated && prefs.showDurationLine) {
        const line = el('div', 'inferred-duration'); line.dataset.unitId = piece.unit.id;
        // It runs to the barline on both sides, so the two pieces meet as one line.
        line.style.left = `${left}%`; line.style.width = `${Math.max(1, right - left)}%`; marks.append(line);
      }
      if (state.restMarked && prefs.restAppearance === 'parentheses') {
        const rest = el('div', 'inferred-rest'); rest.dataset.unitId = piece.unit.id;
        rest.style.left = piece.continuesBefore || !first ? '0%' : `calc(${x(first.localPosition)}% - var(--rest-extent, 40px))`;
        rest.style.right = continuesAfter || !last ? '0%' : `calc(${100 - x(last.localPosition)}% - var(--rest-extent, 40px))`;
        rest.append(el('span', '', piece.continuesBefore ? '⋯' : '('), el('span', '', continuesAfter ? '⋯' : ')')); marks.append(rest);
      }
    });
    // Mark all written members of an unresolved unit, including cross-bar ties.
    notation.querySelectorAll<SVGGElement>('g[data-event]').forEach(glyph => {
      const symbol = plan.symbols.find(s => s.measure === measureIndex && s.event === Number(glyph.dataset.event));
      const relevant = problems.filter(p => symbol && p.item.symbolIds.includes(symbol.source.id));
      if (relevant.length) glyph.dataset.countingFeedback = relevant.every(p => p.state === 'edited') ? 'edited' : 'attention';
      else delete glyph.dataset.countingFeedback;
    });
    palette();
  }
  const layoutNotation = responsiveNotation(notation);
  const gaps = counts.slice(1).map((c, i) => (x(c.localPosition) - x(counts[i]!.localPosition)) / 100);
  const closest = Math.min(1, ...gaps);
  const layout = () => {
    const width = measure.getBoundingClientRect().width;
    if (!width) return;
    const desktop = window.matchMedia('(min-width: 1000px)').matches;
    // Compact mouse/keyboard targets share the available subdivision spacing.
    // Touch layouts retain 44px targets and passage-level scrolling.
    const target = desktop ? Math.min(36, width * closest - 1) : 44;
    card.style.setProperty('--count-target-width', `${target}px`);
    card.style.setProperty('--count-font-size', `${Math.min(22, Math.max(10, target * .65))}px`);
    card.style.setProperty('--rest-extent', `${target / 2}px`);
    card.style.setProperty('--rest-bracket-width', `${target * .22}px`);
    const scale = Number(getComputedStyle(measure).getPropertyValue('--practice-note-scale')) || .6;
    layoutNotation(width, card.closest('[data-role=projector]') && desktop ? 1 : scale);
  };
  const layoutObserver = new ResizeObserver(layout);
  card.addEventListener('music-size', layout);
  layoutObserver.observe(measure);
  // A fixed-width bar may survive orientation changes without resizing.
  if (!options.classroom) layoutObserver.observe(document.documentElement);
  refresh();
  return { card, refresh, focusPosition, refocus: () => { if (selected) focusPosition(selected); }, erase, focus: (last = false) => { const c = last ? counts.at(-1) : counts[0]; if (c) focusPosition(c.id); }, suspend, resume: refresh, destroy: () => { layoutObserver.disconnect(); card.remove(); } };
}
