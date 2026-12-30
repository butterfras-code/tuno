import './ticket.css';
import { answerControls } from '../apps/tunotes/ui/answers.ts';
import { instrumentIcon } from '../apps/tunotes/ui/catalog-icons.ts';
import { renderStaff, staffY } from '../apps/tunotes/ui/staff.ts';
import { acceptsSpelling } from '../apps/tunotes/domain/enharmonic.ts';
import {
  diatonic,
  ledgerPositions,
  sameAnswer,
  spelling,
  staffPosition,
  type Clef,
  type SpelledPitch,
  type Spelling,
} from '../apps/tunotes/domain/notation.ts';
import type { Preset } from '../apps/tunotes/domain/presets.ts';
import { animatedUno } from '../official/shared/ui/expectant-uno.ts';
import { community } from '../shared/brand/names.ts';
import { getBuddy, subscribeBuddy, type Buddy } from '../shared/theme/buddy.ts';
import { faces } from './faces.ts';
import type { Of } from './model.ts';
import { tapPrompt, ticketPreset } from './ticket-parts.ts';
import { partFaces, partName, ticketSetup } from './ticket-setup.ts';
import { el, sym, type View } from './ui.ts';

/** The welcome holds long enough to read, then clears while the next student can already start. */
const hold = 1100,
  fade = 1500,
  // The same finger's second tap must not dismiss the welcome or start the next turn.
  guard = 350,
  // Only a student who started and walked away. An untouched ticket waits all day.
  idle = 20000;
let tickets = 0;

/** One note to read at the door. Nothing about a student is kept: a turn lives in this closure and ends with it. */
export function ticket(d: Of<'ticket'>, view: View) {
  const { body, controls, changed, dispose } = view;
  const presets = new Map<string, Preset>(),
    last = new Map<string, string>();
  let playing = '',
    pitch: SpelledPitch | undefined,
    tries = 0,
    prompt = 0,
    away = 0;

  const desk = el('div', 'ticket-desk'),
    card = el('section', 'ticket-card'),
    friend = el('div', 'ticket-friend'),
    said = el('p', 'ticket-said'),
    // Marks where setup ends. It is never saved, and the first student to start clears it.
    ready = el('p', 'ticket-ready');
  card.ariaLabel = 'Ticket';
  said.role = 'status';
  ready.role = 'status';
  desk.append(card, friend);
  const setup = ticketSetup((parts) => {
    d.parts = parts;
    changed();
    editing(false);
    begin(true);
    ready.textContent = 'Setup is done. Students start here.';
  });
  body.append(setup.node, ready, desk);

  const edit = sym('Change parts and range', 'list', () => {
    if (!setup.node.hidden) {
      editing(false);
      return begin();
    }
    end();
    editing(true);
    setup.open(d.parts);
  }, 'Setup');
  controls.append(edit);
  function editing(on: boolean) {
    ready.textContent = '';
    setup.node.hidden = !on;
    desk.hidden = on;
    // A new ticket is already in its setup, with nothing to go back to.
    edit.hidden = !d.parts.length;
    edit.ariaPressed = String(on);
  }

  // Each drawing names its own parts, so two tickets on one board stay apart.
  const pet = () => animatedUno('ticket-' + ++tickets + '-', false, companion());
  const companion = (): Buddy => (community ? 'Uno' : (d.buddy ?? getBuddy()));
  let buddy = pet();
  function recast() {
    if (buddy.node.dataset.buddy === companion()) return;
    buddy.dispose();
    buddy = pet();
    seat();
  }
  function seat() {
    buddy.pose('rest', true);
    friend.replaceChildren(buddy.node);
  }
  seat();
  faces(view, 'Entry Ticket', companion, (id) => {
    if (id !== 'off') d.buddy = id;
    recast();
    changed();
  });
  const stopBuddy = subscribeBuddy(recast);

  const answers = answerControls(
    (answer, token) => {
      if (token.prompt === prompt) judge(answer);
    },
    { question: () => (pitch ? [pitch] : []), everyAnswer: true },
  );
  answers.node.classList.add('ticket-answers');

  function top(title: string) {
    const node = el('header', 'ticket-top');
    node.append(el('strong', '', 'Entry Ticket'), el('span', '', title));
    return node;
  }
  /** A fresh ticket for whoever is next. */
  function begin(focus = card.contains(document.activeElement)) {
    end();
    presets.clear();
    for (const part of d.parts) presets.set(part.id, ticketPreset(part));
    if (d.parts.length === 1) ask(d.parts[0]!.id, focus);
    else {
      const band = el('div', 'ticket-band');
      for (const { id, name, art } of partFaces) {
        if (!presets.has(id)) continue;
        const b = el('button', 'ticket-player');
        b.type = 'button';
        b.dataset.part = id;
        b.append(instrumentIcon(art), el('span', '', name));
        b.onclick = () => {
          ready.textContent = '';
          ask(id, true);
        };
        band.append(b);
      }
      const title = el('h3', '', tapPrompt([...presets.keys()]));
      title.tabIndex = -1;
      card.dataset.state = 'choosing';
      card.replaceChildren(top('One note to get in'), title, el('p', 'ticket-then', 'Then name the note you see.'), band);
      if (focus) title.focus({ preventScroll: true });
    }
  }
  function ask(id: string, focus = false) {
    const preset = presets.get(id)!;
    playing = id;
    tries = 0;
    const fresh = preset.pool.filter((p) => spelling(p) + p.octave !== last.get(id));
    const pool = fresh.length ? fresh : preset.pool;
    pitch = pool[Math.floor(Math.random() * pool.length)]!;
    last.set(id, spelling(pitch) + pitch.octave);
    say('What note is this? Tap its name.');
    const paper = el('div', 'ticket-staff');
    const staff = renderStaff(pitch, preset.clef, preset.key, preset.keyless, true, undefined, undefined, 'turn');
    // Room past the staff lines for the name of a wrong answer, kept from the start so the staff never shifts sideways.
    staff.viewBox.baseVal.width += 28;
    paper.append(staff);
    card.dataset.state = 'asking';
    card.replaceChildren(top(partName(id)), paper, said, answers.node);
    answers.update(preset, { session: 1, prompt: ++prompt }, false);
    for (const b of answers.buttons) {
      // The page has no answer keys here, so do not announce any.
      b.removeAttribute('aria-keyshortcuts');
      // A wide ticket uses the staggered board. Its stylesheet decides, so a resize never rebuilds the question.
      b.style.setProperty('--answer-wide-column', b.style.gridColumnStart);
    }
    if (focus) answers.focus();
    rest();
  }
  function say(text: string, tryAgain = false) {
    said.textContent = text;
    said.classList.toggle('again', tryAgain);
  }

  function rest() {
    clearTimeout(away);
    if (!pitch || (d.parts.length === 1 && !tries)) return;
    away = window.setTimeout(() => {
      ready.textContent = '';
      begin();
    }, idle);
  }
  card.addEventListener('pointerdown', rest);
  card.addEventListener('keydown', rest);

  function judge(answer: Spelling) {
    if (!pitch) return;
    if (acceptsSpelling(pitch, answer)) return welcome(answer);
    tries++;
    const staff = card.querySelector<SVGSVGElement>('.staff')!;
    staff.querySelector('.ticket-theirs')?.remove();
    if (answer.letter === pitch.letter) say('Right letter. Now check the key signature.', true);
    else {
      // The student compares two places on the staff. Theirs is the answer to nothing but their own guess.
      const goal = diatonic(pitch);
      const near = [-1, 0, 1]
        .map((octave) => ({ ...answer, octave: pitch!.octave + octave }))
        .sort((a, b) => Math.abs(diatonic(a) - goal) - Math.abs(diatonic(b) - goal))[0]!;
      theirs(staff, near, presets.get(playing)!.clef);
      say(spelling(answer) + ' sits here. Where is your note?', true);
    }
    rest();
  }

  let clearing: (() => void) | undefined;
  function welcome(answer: Spelling) {
    const written = pitch!,
      name = spelling(written);
    end();
    ready.textContent = '';
    const pass = el('div', 'ticket-card ticket-pass'),
      words = el('div', 'ticket-welcome');
    pass.role = 'status';
    const twin = sameAnswer(written, answer) ? '' : ' It sounds like ' + spelling(answer) + '.';
    words.append(el('p', '', 'Yes, ' + name + '!' + twin), el('h3', '', 'Come on in!'));
    // The bite out of the ticket goes here once its drawing is approved.
    pass.append(top('Admit one'), words);
    const focused = card.contains(document.activeElement);
    desk.append(pass);
    buddy.pose('happy');
    // The next turn is ready behind the welcome, and opens as it starts to clear.
    begin(false);
    card.inert = true;
    const shown = performance.now();
    let timer = window.setTimeout(clear, hold);
    function clear() {
      if (pass.classList.contains('clearing')) return; // Its removal is already on the way.
      clearTimeout(timer);
      pass.classList.add('clearing');
      card.inert = false;
      if (focused) card.querySelector<HTMLElement>('h3,.answer:not(:disabled)')?.focus({ preventScroll: true });
      timer = window.setTimeout(finish, fade);
    }
    function finish() {
      clearTimeout(timer);
      clearing = undefined;
      card.inert = false;
      pass.remove();
      if (buddy.node.dataset.pose === 'happy') buddy.pose('rest');
    }
    clearing = finish;
    pass.onpointerdown = () => {
      if (performance.now() - shown > guard) clear();
    };
  }
  /** Ends the turn, with its timers. */
  function end() {
    clearTimeout(away);
    clearing?.();
    playing = '';
    pitch = undefined;
    tries = 0;
  }

  editing(!d.parts.length);
  if (d.parts.length) begin();
  view.onHide = () => {
    if (!d.parts.length) return;
    editing(false);
    begin();
  };
  dispose(() => {
    end();
    stopBuddy();
    buddy.dispose();
  });
}

/** Their answer as a dashed notehead on its own line or space, beside the written note. */
function theirs(staff: SVGSVGElement, near: SpelledPitch, clef: Clef) {
  const node = <T extends keyof SVGElementTagNameMap>(tag: T, values: Record<string, string | number>) => {
    const n = document.createElementNS('http://www.w3.org/2000/svg', tag);
    for (const [key, value] of Object.entries(values)) n.setAttribute(key, String(value));
    return n;
  };
  const position = staffPosition(near, clef),
    y = staffY(position);
  const head = staff.querySelector('.notehead')!.getAttribute('transform')!;
  const x = Number(/translate\(([\d.]+)/.exec(head)![1]) + 48;
  const group = node('g', { class: 'ticket-theirs' });
  for (const p of ledgerPositions(position)) group.append(node('path', { d: `M${x - 21} ${staffY(p)}h42` }));
  group.append(node('ellipse', { cx: x, cy: y, rx: 14, ry: 9, transform: `rotate(-15 ${x} ${y})` }));
  // Past the end of the lines, where nothing crosses a sharp or flat.
  const name = node('text', { x: staff.viewBox.baseVal.width - 48, y: y + 10 });
  name.textContent = spelling(near);
  group.append(name);
  staff.append(group);
  const box = staff.viewBox.baseVal,
    upper = Math.min(box.y, y - 24),
    lower = Math.max(box.y + box.height, y + 24);
  staff.setAttribute('viewBox', [box.x, upper, box.width, lower - upper].join(' '));
}
