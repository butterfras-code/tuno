import { instrumentIcon } from '../apps/tunotes/ui/catalog-icons.ts';
import { renderRangeStaff } from '../apps/tunotes/ui/staff.ts';
import { keySignature, parsePitch, pitchLabel } from '../apps/tunotes/domain/notation.ts';
import { select } from '../shared/ui/components.ts';
import flute from '../assets/icons/flute.svg';
import oboe from '../assets/icons/oboe.svg';
import clarinet from '../assets/icons/clarinet.svg';
import bassoon from '../assets/icons/bassoon.svg';
import sax from '../assets/icons/saxophone.svg';
import trumpet from '../assets/icons/trumpet.svg';
import horn from '../assets/icons/french-horn.svg';
import trombone from '../assets/icons/trombone.svg';
import euphonium from '../assets/icons/euphonium.svg';
import tuba from '../assets/icons/tuba.svg';
import xylophone from '../assets/icons/xylophone.svg';
import violin from '../assets/icons/violin.svg';
import cello from '../assets/icons/cello.svg';
import voice from '../assets/icons/choir-score.svg';
import {
  concertKeys,
  findPart,
  fromTonic,
  placePart,
  printed,
  recallChoices,
  shapes,
  type Placed,
  type TicketPart,
} from './ticket-parts.ts';
import { actionButton, btn, el } from './ui.ts';

const families: readonly (readonly [string, readonly (readonly [id: string, name: string, art: string])[]])[] = [
  ['Woodwinds', [
    ['piccolo', 'Piccolo', flute], ['flute', 'Flute', flute], ['oboe', 'Oboe', oboe], ['bassoon', 'Bassoon', bassoon],
    ['clarinet-bb', 'Clarinet', clarinet], ['alto-sax', 'Alto sax', sax], ['tenor-sax', 'Tenor sax', sax],
  ]],
  ['Brass', [
    ['trumpet-bb', 'Trumpet', trumpet], ['horn-f', 'Horn', horn], ['trombone', 'Trombone', trombone],
    ['euphonium', 'Euphonium', euphonium], ['tuba', 'Tuba', tuba],
  ]],
  ['Percussion', [['keyboards', 'Mallets', xylophone]]],
  ['Strings', [['violin', 'Violin', violin], ['viola', 'Viola', violin], ['cello', 'Cello', cello], ['double-bass', 'Double bass', cello]]],
  ['Voices', [['soprano', 'Soprano', voice], ['alto', 'Alto', voice], ['tenor', 'Tenor', voice], ['bass', 'Bass', voice]]],
];
export const partFaces = families.flatMap(([, list]) => list.map(([id, name, art]) => ({ id, name, art })));
export const partName = (id: string) => partFaces.find((part) => part.id === id)!.name;
const strings = ['violin', 'viola', 'cello', 'double-bass'];
const groups: Record<string, readonly string[]> = {
  'Whole band': [
    'flute', 'oboe', 'bassoon', 'clarinet-bb', 'alto-sax', 'tenor-sax', 'trumpet-bb', 'horn-f', 'trombone', 'euphonium',
    'tuba', 'keyboards',
  ],
  Strings: strings,
  Choir: ['soprano', 'alto', 'tenor', 'bass'],
};
const steps = ['Parts', 'Range', 'Check'];

/** Parts, a range for the first one, then a look at how it was written for the others. It stays inside the widget,
 * and only `done` changes the ticket. */
export function ticketSetup(done: (parts: TicketPart[]) => void) {
  const node = el('div', 'ticket-setup');
  node.role = 'group';
  node.ariaLabel = 'Entry Ticket setup';
  let step = 0,
    lead = '',
    size = 1,
    concert: string = 'Bb',
    // Until the teacher chooses a range, it follows the parts.
    touched = false;
  const on = new Set<string>(),
    octaves = new Map<string, number>(),
    own = new Set<string>();
  const chosen = () => partFaces.filter((part) => on.has(part.id));
  const sizes = () => shapes(findPart(lead)!);
  const now = () => Math.min(size, sizes().length - 1);
  const placed = (id: string) => placePart(findPart(lead)!, sizes()[now()]!, concert, findPart(id)!);
  const choice = (id: string, { options }: Placed) => options.find((o) => o.shift === octaves.get(id)) ?? options[0];

  function staff({ id, range, key }: TicketPart) {
    return renderRangeStaff(parsePitch(range[0]), parsePitch(range[1]), findPart(id)!.clef, keySignature(key), false, true);
  }
  const span = ({ range }: TicketPart) => range.map((pitch) => pitchLabel(parsePitch(pitch))).join('–');
  function chip(text: string, pressed: boolean, run: () => void) {
    const b = btn(text, () => {
      run();
      draw(text);
    });
    b.classList.add('ticket-chip');
    b.dataset.at = text;
    b.ariaPressed = String(pressed);
    return b;
  }
  /** Rebuilds the step. `at` names the control to return to, and `true` starts a new step at its title. */
  function draw(at?: string | true) {
    const scroll = at === true ? 0 : (node.querySelector('.ticket-setup-main')?.scrollTop ?? 0);
    const trail = el('ol', 'ticket-trail'),
      main = el('div', 'ticket-setup-main'),
      foot = el('div', 'ticket-setup-foot'),
      title = el('h3');
    title.tabIndex = -1;
    main.append(title);
    steps.forEach((name, i) => {
      if (i === 2 && on.size === 1) return;
      const item = el('li', '', name);
      if (i === step) item.setAttribute('aria-current', 'step');
      trail.append(item);
    });
    const next = (text: string, run: () => void, off = false) => {
      const b = actionButton('primary', text, run);
      b.classList.add('ticket-next');
      b.disabled = off;
      return b;
    };
    const back = btn('Back', () => {
      step--;
      draw(true);
    });
    const count = el('span', 'ticket-count');
    if (step === 0) chooseParts();
    else if (step === 1) chooseRange();
    else checkParts();
    node.replaceChildren(trail, main, foot);
    main.scrollTop = scroll;
    if (at === true) title.focus({ preventScroll: true });
    else if (at) [...node.querySelectorAll<HTMLElement>('[data-at]')].find((n) => n.dataset.at === at)?.focus({ preventScroll: true });

    function chooseParts() {
      title.textContent = 'Who comes through this door?';
      const quick = el('div', 'ticket-chips');
      for (const [name, ids] of Object.entries(groups))
        quick.append(
          chip(name, ids.length === on.size && ids.every((id) => on.has(id)), () => {
            on.clear();
            octaves.clear();
            own.clear();
            for (const id of ids) on.add(id);
          }),
        );
      const all = el('div', 'ticket-families');
      for (const [family, list] of families) {
        const set = el('fieldset');
        set.append(el('legend', '', family));
        for (const [id, name, art] of list) {
          const b = el('button', 'ticket-part');
          b.type = 'button';
          b.dataset.at = id;
          b.ariaPressed = String(on.has(id));
          b.append(instrumentIcon(art), el('span', '', name));
          b.onclick = () => {
            if (!on.delete(id)) on.add(id);
            draw(id);
          };
          set.append(b);
        }
        all.append(set);
      }
      main.append(quick, all);
      count.textContent = on.size ? on.size + (on.size === 1 ? ' part' : ' parts') : 'Choose at least one';
      foot.append(
        count,
        next(
          'Set the range',
          () => {
            if (!on.has(lead)) {
              lead = chosen()[0]!.id;
              octaves.clear();
              own.clear();
            }
            if (!touched) {
              const only = [...on].every((id) => strings.includes(id));
              concert = only ? 'D' : 'Bb';
              size = only ? 0 : 1;
            }
            step = 1;
            draw(true);
          },
          !on.size,
        ),
      );
    }

    function chooseRange() {
      const alone = on.size === 1;
      title.textContent = alone ? 'Set the range' : 'Set it for one part. The rest will match.';
      const line = (label: string, ...items: HTMLElement[]) => {
        const field = el('div', 'ticket-line'),
          list = el('div', 'ticket-chips');
        field.role = 'group';
        field.ariaLabel = label;
        list.append(...items);
        field.append(el('span', 'ticket-line-name', label), list);
        return field;
      };
      if (!alone) {
        const who = select(chosen().map((part) => ({ value: part.id, label: part.name })));
        who.className = 'ui-control';
        who.dataset.at = 'lead';
        who.ariaLabel = 'Part to set first';
        who.value = lead;
        who.onchange = () => {
          lead = who.value;
          reset();
          draw('lead');
        };
        main.append(line('Start with', who));
      }
      function reset() {
        octaves.clear();
        own.clear();
      }
      const change = (run: () => void) => () => {
        run();
        touched = true;
        reset();
      };
      const mine = placed(lead),
        pick = choice(lead, mine);
      main.append(
        line('How much', ...sizes().map(({ name }, i) => chip(name, i === now(), change(() => (size = i))))),
        line('Concert key', ...concertKeys.map((key) => chip(printed(key), key === concert, change(() => (concert = key))))),
      );
      const see = el('div', 'ticket-see'),
        text = el('p');
      if (pick) {
        see.append(staff(pick.part));
        text.append(el('strong', '', partName(lead) + ' reads ' + span(pick.part) + '.'));
        if (mine.key !== concert) text.append(' That is ' + printed(mine.key) + ' major in their part.');
      } else text.append(el('strong', '', partName(lead) + ' can’t fit this. Try a smaller range or another key.'));
      text.role = 'status';
      see.append(text);
      main.append(see);
      foot.append(
        back,
        next(
          alone ? 'Good to go' : 'Match the others',
          () => {
            if (alone) return finish();
            step = 2;
            draw(true);
          },
          !pick,
        ),
      );
    }

    function checkParts() {
      const shape = sizes()[now()]!;
      title.textContent = shape.name + (fromTonic(shape) && shape.name !== 'Big 5' ? ' from' : ' in') + ' concert ' + printed(concert);
      const cards = el('div', 'ticket-cards');
      let waiting = 0;
      for (const { id, name } of chosen()) {
        const place = placed(id),
          pick = choice(id, place),
          card = el('section', 'ticket-match'),
          head = el('header');
        card.ariaLabel = name;
        card.dataset.part = id;
        head.append(el('strong', '', name), el('span', '', printed(place.key) + ' major'));
        card.append(head);
        if (pick) {
          card.append(staff(pick.part));
          if (place.options.length > 1) {
            const best = place.options[0]!.shift;
            const octave = select(
              place.options.map((o) => ({
                value: o.shift,
                label: span(o.part) + (o.shift > best ? ' · higher' : o.shift < best ? ' · lower' : ''),
              })),
            );
            octave.className = 'ui-control';
            octave.dataset.at = 'octave ' + id;
            octave.ariaLabel = name + ' octave';
            octave.value = String(pick.shift);
            octave.onchange = () => {
              octaves.set(id, Number(octave.value));
              draw('octave ' + id);
            };
            card.append(octave);
          } else card.append(el('p', 'ticket-only', span(pick.part)));
          if (pick.warning) card.append(el('p', 'ticket-warn', pick.warning));
        } else if (own.has(id)) {
          card.append(staff(place.own!), el('p', 'ticket-only', span(place.own!)), el('p', 'ticket-warn', 'Same key, their own range'));
        } else {
          // Nothing is changed for a part that cannot fit until the teacher decides.
          waiting++;
          card.classList.add('stuck');
          const use = btn('Use ' + span(place.own!), () => {
            own.add(id);
            draw(true);
          });
          const leave = btn('Leave out', () => {
            on.delete(id);
            draw(true);
          });
          card.append(el('p', '', 'No octave of this fits.'), use, leave);
        }
        cards.append(card);
      }
      main.append(cards);
      count.textContent = waiting ? waiting + (waiting === 1 ? ' part needs' : ' parts need') + ' a choice' : '';
      foot.append(back, count, next('Good to go', finish, !!waiting));
    }
  }
  function finish() {
    done(
      chosen().map(({ id }) => {
        const place = placed(id);
        return choice(id, place)?.part ?? place.own!;
      }),
    );
  }
  draw();
  return {
    node,
    /** Starts from the ticket's saved parts, or from nothing. */
    open(parts: readonly TicketPart[]) {
      on.clear();
      octaves.clear();
      own.clear();
      for (const { id } of parts) on.add(id);
      const saved = recallChoices(parts);
      touched = !!saved;
      if (saved) {
        ({ lead, size, concert } = saved);
        for (const [id, shift] of saved.octaves) octaves.set(id, shift);
        for (const id of saved.own) own.add(id);
      } else lead = chosen()[0]?.id ?? '';
      step = saved ? 1 : 0;
      draw(true);
    },
  };
}
