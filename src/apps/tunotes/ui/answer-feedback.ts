import { buddyName } from '../../../shared/theme/buddy.ts';
import type { Reinforcement } from '../domain/enharmonic.ts';
import { el } from '../../../shared/ui/components.ts';

export const positivePhrases = ['Correct!', 'Great!', 'Yes!', 'Way to go!', 'You got it!', "That’s right!", "That’s a W!"];

/** One line for a game's own status text. Speech software gets the words. */
export function reinforcementLine({ text, spoken }: Reinforcement) {
  const seen = el('span', '', text); seen.setAttribute('aria-hidden', 'true');
  return [seen, el('span', 'answer-feedback-announcement', spoken)];
}

export function celebrationMessage(reward: { treat: boolean; text: string }, announcement: string, ordinary: string) {
  const messages = [...(reward.treat ? [`A treat for ${buddyName()}!`] : []), ...(announcement ? [announcement] : [])];
  return messages.length ? messages.join('\n') : reward.text || ordinary;
}

function boundsOf(element: SVGGraphicsElement) {
  const box = element.getBBox();
  const transforms = element.transform.baseVal;
  let matrix = new DOMMatrix();
  for (let i = 0; i < transforms.numberOfItems; i++) matrix = matrix.multiply(transforms.getItem(i).matrix);
  const points = [box.x, box.x + box.width].flatMap(x => [box.y, box.y + box.height].map(y => {
    const point = new DOMPoint(x, y);
    return point.matrixTransform(matrix);
  }));
  return { top: Math.min(...points.map(p => p.y)), bottom: Math.max(...points.map(p => p.y)), left: Math.min(...points.map(p => p.x)), right: Math.max(...points.map(p => p.x)) };
}

/** Feedback follows the staff geometry, independently of answer pacing. */
export function answerFeedback() {
  const node = el('span', 'answer-feedback-announcement');
  node.setAttribute('role', 'status');
  node.setAttribute('aria-live', 'polite');
  node.setAttribute('aria-atomic', 'true');
  const text = document.createElementNS('http://www.w3.org/2000/svg', 'text');
  text.classList.add('answer-feedback');
  text.setAttribute('y', '100');
  text.setAttribute('text-anchor', 'middle');
  text.setAttribute('dominant-baseline', 'middle');
  text.setAttribute('aria-hidden', 'true');
  const layer = document.createElementNS(text.namespaceURI, 'g');
  layer.append(text);
  const root = document.createElementNS(text.namespaceURI, 'g');
  root.classList.add('answer-feedback-layer');
  // Keep fading feedback above new prompts without rectangular cutouts.
  root.append(layer);
  let animation: Animation | undefined;
  let staff: SVGSVGElement | undefined;
  let anchor: DOMMatrix | undefined;
  // Keep the activation's coordinates relative to the panel, even when the next
  // prompt has a different viewBox or the controls change the staff's height.
  const printedMarks = (svg: SVGSVGElement) =>
    [...svg.querySelectorAll<SVGGraphicsElement>(':scope > :not(.answer-feedback-layer)')];
  // Practice keeps Pause, Finish and Sound on the same paper as the music.
  const buttonsOnPaper = (svg: SVGSVGElement) => {
    const paper = svg.getBoundingClientRect();
    return [...svg.closest('.practice-play')?.querySelectorAll('.control-row button') ?? []].map(button => button.getBoundingClientRect())
      .filter(b => b.width && b.top < paper.bottom && b.bottom > paper.top && b.left < paper.right && b.right > paper.left);
  };
  const restorePosition = () => {
    const matrix = staff?.getScreenCTM();
    const frame = staff?.parentElement?.getBoundingClientRect();
    if (!staff || !matrix || !frame || !anchor) return;
    const current = new DOMMatrix([matrix.a, matrix.b, matrix.c, matrix.d, matrix.e, matrix.f]);
    const fixed = current.inverse().multiply(new DOMMatrix().translate(frame.left, frame.top)).multiply(anchor);
    layer.setAttribute('transform', `matrix(${fixed.a} ${fixed.b} ${fixed.c} ${fixed.d} ${fixed.e} ${fixed.f})`);
    // A new ledger note can occupy the old praise position. Keep the
    // original anchor only while it is safe on the replacement staff.
    const box = text.getBoundingClientRect();
    const overlaps = [...printedMarks(staff).map(mark => mark.getBoundingClientRect()), ...buttonsOnPaper(staff)]
      .some(b => box.left < b.right+2 && box.right > b.left-2 && box.top < b.bottom+2 && box.bottom > b.top-2);
    // A resize can leave praise at its old screen coordinates, behind the
    // sound controls or beyond the staff. Refit it to the new music area.
    const paper = staff.getBoundingClientRect();
    const outside = staff.parentElement?.querySelector('.staff-audio:not([hidden])') &&
      (box.left < paper.left || box.right > paper.right || box.top < paper.top || box.bottom > paper.bottom);
    if (overlaps || outside) {
      anchor = undefined;
      layer.removeAttribute('transform');
      place(staff);
    }
  };
  const resize = new ResizeObserver(restorePosition);
  let previousPhrase = '';
  let variation = { x: 0, angle: 0 };
  const place = (staff: SVGSVGElement) => {
    const chart = staff.classList.contains('practice-staff');
    if (!text.textContent) return;
    const view = staff.viewBox.baseVal;
    const lines = [...text.querySelectorAll('tspan')];
    const angle = chart || text.dataset.correct === 'false' ? 0 : variation.angle;
    const center = view.width / 2;
    const toStaff = staff.getScreenCTM()?.inverse();
    const buttons = toStaff ? buttonsOnPaper(staff).map(b => {
      const from = new DOMPoint(b.left, b.top).matrixTransform(toStaff), to = new DOMPoint(b.right, b.bottom).matrixTransform(toStaff);
      return { left: from.x, top: from.y, right: to.x, bottom: to.y };
    }) : [];
    const marks = [...printedMarks(staff).map(boundsOf), ...buttons];
    // Try the center first, then the space to the right of the clef. Measure
    // the actual glyphs, including stems, key signatures and read-ahead.
    for (let size = 30; size >= 10; size--) {
      text.style.fontSize = size + 'px';
      lines.forEach((line, index) => {
        line.setAttribute('dy', String(index === 0 ? -(lines.length - 1) * size * 0.6 : size * 1.2));
      });
      for (const x of chart ? [center] : [center + variation.x, center + 48]) {
        text.setAttribute('x', String(x));
        lines.forEach(line => line.setAttribute('x', String(x)));
        text.setAttribute('y', '0');
        text.setAttribute('transform', `rotate(${angle} ${x} 0)`);
        const bounds = boundsOf(text);
        if (bounds.left < 6 || bounds.right > view.width - 6) continue;
        const across = chart ? marks : marks.filter(m => m.left < bounds.right + 6 && m.right > bounds.left - 6);
        const first = view.y + 4, last = view.y + view.height - 4;
        const above = Math.min(60, ...across.map(m => m.top)) - 6;
        const below = Math.max(140, ...across.map(m => m.bottom)) + 6;
        const useTop = chart || above - first >= last - below;
        const start = useTop ? first : below;
        const end = useTop ? above : last;
        if (bounds.bottom - bounds.top > end - start && size > 10) continue;
        const y = (start + end - bounds.top - bounds.bottom) / 2;
        text.setAttribute('y', String(y));
        text.setAttribute('transform', `rotate(${angle} ${x} ${y})`);
        return;
      }
    }
  };
  const clear = () => {
    animation?.cancel(); animation = undefined;
    resize.disconnect(); anchor = undefined; layer.removeAttribute('transform');
    text.style.removeProperty('opacity');
    text.textContent = ''; node.textContent = '';
  };
  const show = (message: string, correct: boolean, duration: number | null = 1000, spoken = message) => {
    if (duration === null && node.textContent === spoken && text.style.opacity === '1') return;
    clear();
    const lines: string[] = [];
    for (const paragraph of message.split('\n')) {
      let line = '';
      for (const word of paragraph.split(' ')) {
        if (line && line.length + word.length + 1 > 25) { lines.push(line); line = ''; }
        line = line ? `${line} ${word}` : word;
      }
      if (line) lines.push(line);
    }
    lines.forEach((line, index) => {
      const span = document.createElementNS(text.namespaceURI, 'tspan');
      span.textContent = line + (index < lines.length - 1 ? ' ' : '');
      text.append(span);
    });
    text.dataset.correct = String(correct);
    node.textContent = spoken;
    const reduced = matchMedia('(prefers-reduced-motion: reduce)').matches;
    variation = { x: correct && !reduced ? (Math.random() - 0.5) * 16 : 0, angle: reduced || !correct ? 0 : (Math.random() - 0.5) * 8 };
    if (staff) {
      place(staff);
    }
    if (duration === null) {
      text.style.opacity = '1';
      return;
    }
    if (correct && staff && !staff.classList.contains('practice-staff')) {
      const matrix = staff.getScreenCTM(), frame = staff.parentElement!.getBoundingClientRect();
      if (matrix) anchor = new DOMMatrix().translate(-frame.left, -frame.top).multiply(matrix);
      resize.observe(staff);
    }
    // Corrections stay at full ink strength until replaced or expired.
    animation = text.animate([
      { opacity: 1, offset: 0 },
      { opacity: 1, offset: correct && !reduced ? 0.88 : 1 },
      { opacity: 0, offset: 1 },
    ], { duration, fill: 'forwards' });
  };
  return {
    node, clear, show,
    guide(message: string) { show(message, false, null); },
    mount(next: SVGSVGElement) {
      staff = next;
      if (root.parentNode !== staff) {
        staff.append(root);
        if (anchor) { resize.disconnect(); restorePosition(); if (anchor) resize.observe(staff); }
        else place(staff);
      }
    },
    /** `taught` names the sound of an uncommon spelling. It comes first and stays a little longer. */
    celebrate(reward: { treat: boolean; text: string }, announcement = '', taught?: Reinforcement) {
      if (taught) {
        const rest = celebrationMessage(reward.text ? { ...reward, text: '' } : reward, announcement, '');
        const lines = (first: string) => rest ? `${first}\n${rest}` : first;
        show(lines(taught.text.replace('! ', '!\n')), true, rest ? 2800 : 2200, lines(taught.spoken));
        return;
      }
      if (!reward.text && !reward.treat && !announcement) {
        const choices = positivePhrases.filter(phrase => phrase !== previousPhrase);
        previousPhrase = choices[Math.floor(Math.random() * choices.length)]!;
      }
      show(celebrationMessage(reward, announcement, previousPhrase), true, announcement ? 2500 : reward.text ? 1800 : 1000);
    },
  };
}
