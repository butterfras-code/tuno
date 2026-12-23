import { syllableFor } from '../domain/solfege.ts';
import { answerLayout, supportedAnswer } from '../domain/answer-layout.ts';
import { el } from '../../../shared/ui/components.ts';
import { keyAccidental, letters, spelling } from '../domain/notation.ts';
import type { Accidental, AnswerSpelling, Letter } from '../domain/notation.ts';
import type { Preset } from '../domain/presets.ts';
import type { PromptToken } from '../engine/practice.ts';

/** One spelling model for tap targets and keyboard answers. */
export function answerControls(accept: (answer: AnswerSpelling, token: PromptToken) => void, options: { concurrentPointers?: boolean; submitOnPress?: boolean; doLetter?: () => Letter | undefined } = {}) {
  const node = el('div', 'answer-input');
  const rows = el('div', 'answer-rows');
  const hints = el('div', 'answer-key-hints');
  const keycaps = ([['↑', 1, 'Hold Up for sharps'], ['→', 0, 'Hold Right for naturals'], ['↓', -1, 'Hold Down for flats']] as const).map(([arrow, accidental, label]) => {
    const cap = el('kbd', 'answer-keycap', arrow);
    cap.dataset.accidental = String(accidental); cap.title = label;
    cap.setAttribute('aria-label', label); hints.append(cap);
    return cap;
  });
  const scroll = el('div', 'answer-scroll');
  const grid = el('div', 'answers'); grid.setAttribute('role', 'group'); grid.setAttribute('aria-label', 'Answer spelling');
  const preview = el('p', 'answer-preview', 'Tap a note to answer.');
  const buttons: HTMLButtonElement[] = [];
  const values = new Map<HTMLButtonElement, AnswerSpelling>();
  let available = new Set<string>();
  let preset: Preset | undefined;
  let token: PromptToken | undefined;
  let locked = true;
  let since = 0;
  let gesture: { id: number; origin: HTMLButtonElement; token: PromptToken } | undefined;
  let pending: HTMLButtonElement | undefined;
  const enabled = (b: HTMLButtonElement) => !locked && !b.disabled && values.has(b);
  const highlight = (b?: HTMLButtonElement) => {
    pending?.classList.remove('answer-pending'); pending = b;
    pending?.classList.add('answer-pending');
  };
  const reset = () => {
    const old = gesture; gesture = undefined; highlight();
    if (old?.origin.hasPointerCapture(old.id)) old.origin.releasePointerCapture(old.id);
  };
  const at = (event: PointerEvent) => {
    const target = document.elementFromPoint(event.clientX, event.clientY)?.closest('button');
    return target instanceof HTMLButtonElement && values.has(target) && enabled(target) ? target : undefined;
  };
  let doLetter: Letter | undefined;
  const allowsSpelling = (answer: AnswerSpelling) => (!!preset?.collection || supportedAnswer(answer)) && available.has(spelling(answer));
  const submit = (answer: AnswerSpelling, captured = token) => {
    if (!locked && captured && allowsSpelling(answer)) accept(answer, captured);
  };
  const build = (next: Preset) => {
    reset(); grid.replaceChildren(); buttons.length = 0; values.clear();
    const layout = doLetter ? letters.map((_,i) => ({
      answer:{letter:letters[(letters.indexOf(doLetter!) + i) % 7]!, accidental:0 as const},
      column:i*2+1,row:2,repeat:false,
    })) : next.collection ? letters.flatMap((letter,i)=> ([1,0,-1] as const).map(accidental=>({
      answer:{letter,accidental},column:2*((i-letters.indexOf(next.key.tonic.letter)+7)%7)+1,row:2-accidental,repeat:false,
    }))) : answerLayout(next.key);
    hints.hidden = !!doLetter;
    grid.setAttribute('aria-label',doLetter ? 'Solfège answers' : 'Answer spelling');
    for (const target of layout) {
      const value = target.answer;
      const { letter, accidental } = value;
      const b = el('button', `control answer answer-${accidental === 1 ? 'sharp' : accidental === -1 ? 'flat' : 'natural'}`, spelling(value));
      if (doLetter) b.textContent = syllableFor(letter,doLetter);
      b.setAttribute('aria-label', b.textContent!);
      if (accidental) b.replaceChildren(document.createTextNode(letter), el('span', 'answer-accidental', accidental === 1 ? '♯' : '♭'));
      const bone = document.createElementNS('http://www.w3.org/2000/svg', 'svg');
      bone.setAttribute('viewBox', '0 0 100 52'); bone.setAttribute('preserveAspectRatio', 'none');
      bone.setAttribute('class', 'answer-bone'); bone.setAttribute('aria-hidden', 'true'); bone.setAttribute('focusable', 'false');
      const outline = document.createElementNS('http://www.w3.org/2000/svg', 'path');
      outline.setAttribute('d', accidental
        ? 'M10 2 H90 Q98 2 98 10 V42 Q98 50 90 50 H10 Q2 50 2 42 V10 Q2 2 10 2Z'
        : 'M32 7 H68 C80 -5 98 2 98 16 C98 20 96 23 93 26 C96 29 98 32 98 36 C98 50 80 57 68 45 H32 C20 57 2 50 2 36 C2 32 4 29 7 26 C4 23 2 20 2 16 C2 2 20 -5 32 7Z');
      outline.setAttribute('vector-effect', 'non-scaling-stroke'); bone.append(outline); b.prepend(bone);
      b.style.gridColumn = `${target.column} / span 2`; b.style.gridRow = String(target.row);
      // Compact layouts stack spellings by letter, starting at the same tonic.
      b.style.setProperty('--answer-compact-column', String((letters.indexOf(letter) - letters.indexOf(doLetter ?? next.key.tonic.letter) + letters.length) % letters.length + 1));
      b.dataset.repeat = String(target.repeat);
      b.type = 'button'; b.dataset.letter = letter; b.dataset.accidental = String(accidental);
      values.set(b, value); buttons.push(b); grid.append(b);
      // A scored touch can replace the board before release. Suppress its synthetic click.
      b.addEventListener('touchstart', event => event.preventDefault(), { passive: false });
      b.addEventListener('pointerdown', event => {
        if (event.button !== 0 || !enabled(b) || !token || event.timeStamp < since) return;
        if (options.submitOnPress) {
          event.preventDefault();
          submit(value);
          return;
        }
        if (gesture || !options.concurrentPointers && !event.isPrimary) return;
        event.preventDefault();
        gesture = { id: event.pointerId, origin: b, token };
        b.setPointerCapture(event.pointerId); highlight(enabled(b) ? b : undefined);
      });
      // Leaving the pressed target cancels the tap; dragging cannot select another note.
      b.addEventListener('pointermove', event => {
        if (gesture?.id === event.pointerId && at(event) !== gesture.origin) reset();
      });
      b.addEventListener('pointerup', event => {
        if (gesture?.id !== event.pointerId) return;
        const captured = gesture.token, origin = gesture.origin, target = at(event); reset();
        if (target === origin) submit(values.get(origin)!, captured);
      });
      b.addEventListener('pointercancel', event => { if (gesture?.id === event.pointerId) reset(); });
      b.addEventListener('lostpointercapture', event => { if (gesture?.id === event.pointerId) reset(); });
      // Pointer gestures have already been handled. Keep assistive activation available.
      b.addEventListener('click', event => { if (event.detail === 0 && event.timeStamp >= since) submit(value); });
    }
  };
  scroll.append(grid); rows.append(hints, scroll); node.append(rows, preview);
  return {
    node, buttons, reset, allowsSpelling,
    shortcuts(modifiers: readonly [string, string, string], notes?: readonly string[]) {
      keycaps.forEach(cap => {
        const index = Number(cap.dataset.accidental) + 1;
        cap.textContent = modifiers[index]!;
        const label = `Hold ${modifiers[index]} for ${index === 0 ? 'flats' : index === 2 ? 'sharps' : 'naturals'}`;
        cap.title = label; cap.setAttribute('aria-label', label);
      });
      if (notes) buttons.forEach((button,i) => {
        if (button.dataset.accidental !== '0') return;
        const index = doLetter ? i : 'ABCDEFG'.indexOf(button.dataset.letter!);
        button.setAttribute('aria-keyshortcuts',notes[index]!);
      });
    },
    modifier(accidental?: Accidental) {
      for (const b of buttons) b.classList.toggle('answer-modifier', values.get(b)!.accidental === accidental);
      for (const cap of keycaps) cap.classList.toggle('keycap-held', cap.dataset.accidental === String(accidental));
    },
    update(next: Preset, nextToken: PromptToken, nextLocked: boolean, overlap = false) {
      const nextDo = options.doLetter?.();
      if (!preset || !!preset.collection !== !!next.collection || doLetter !== nextDo || preset.key.fifths !== next.key.fifths) {
        doLetter = nextDo; build(next);
      }
      const changed = token?.session !== nextToken.session || token?.prompt !== nextToken.prompt;
      if (changed && !overlap || nextLocked) reset();
      if (changed || locked && !nextLocked) since = performance.now();
      const nextAvailable = new Set(next.pool.map(p => doLetter ? p.letter : spelling(p)));
      const sameSession = token?.session === nextToken.session;
      preset = next; token = nextToken; locked = nextLocked;
      for (const b of buttons) {
        const value = values.get(b)!;
        const active = nextAvailable.has(spelling(value));
        if (sameSession && active && !available.has(spelling(value))) {
          b.classList.remove('answer-added'); void b.offsetWidth; b.classList.add('answer-added');
        } else if (!sameSession) b.classList.remove('answer-added');
        b.classList.toggle('answer-unavailable', !active);
        b.classList.toggle('answer-default', value.accidental === keyAccidental(value.letter, next.key));
        b.disabled = !active;
        b.setAttribute('aria-disabled', String(locked || !active));
        b.tabIndex = locked || !active ? -1 : 0;
        if (value.accidental === 0) b.setAttribute('aria-keyshortcuts', doLetter ? String((letters.indexOf(value.letter)-letters.indexOf(doLetter)+7)%7+1) : value.letter);
        else b.removeAttribute('aria-keyshortcuts');
      }
      available = nextAvailable;
    },
    letter(letter: Letter, accidental: Accidental = 0) {
      if (preset) submit({ letter, accidental });
    },
    hint(text = 'Tap a note to answer.', keyboardTip?: string) {
      preview.replaceChildren(document.createTextNode(text));
      if (keyboardTip) preview.append(el('span', 'keyboard-tip', ' ' + keyboardTip));
    },
    focused(button: HTMLButtonElement) { const value = values.get(button); if (value) submit(value); },
    focus() { buttons.find(enabled)?.focus(); },
  };
}
