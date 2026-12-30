import { instrumentIcon } from '../apps/tunotes/ui/catalog-icons.ts';
import { renderRangeStaff } from '../apps/tunotes/ui/staff.ts';
import { keySignature, pitchLabel, spelling, storable } from '../apps/tunotes/domain/notation.ts';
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
  changes,
  concertKey,
  concertKeys,
  ends,
  findPart,
  matchPart,
  placePart,
  printed,
  recallChoices,
  samePart,
  shapes,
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
/** Closed, a build has no Chromatic Tug, and the range comes from a size and a concert key instead. */
const tugOpen = typeof CHROMATIC_TUG_OPEN !== 'undefined' && CHROMATIC_TUG_OPEN;

/** Parts, a range for the first one, then a look at how it was written for the others. It stays inside the widget,
 * and only `done` changes the ticket. */
export function ticketSetup(done: (parts: TicketPart[]) => void) {
  const node = el('div', 'ticket-setup');
  node.role = 'group';
  node.ariaLabel = 'Entry Ticket setup';
  let step = 0,
    lead = '',
    /** The first part's range. Nothing here means that its size and key do not fit it. */
    base: TicketPart | undefined,
    size = 1,
    concert: string = 'Bb',
    // Until the teacher chooses a range, it follows the parts.
    touched = false,
    editor: { close(): void } | undefined,
    opening = 0,
    trouble = '';
  const on = new Set<string>(),
    octaves = new Map<string, number>(),
    /** Parts with a range that does not follow the first one. */
    own = new Map<string, TicketPart>();
  const chosen = () => partFaces.filter((part) => on.has(part.id));
  const sizes = () => shapes(findPart(lead)!);
  const placed = (id: string) => matchPart(base!, findPart(id)!);
  function choice(id: string, place = placed(id)) {
    if (id === lead) return { part: base!, warning: place.options.find((o) => samePart(o.part, base!))?.warning ?? '' };
    const alone = own.get(id);
    if (alone) return { part: alone, warning: place.own && samePart(place.own, alone) ? 'Same key, their own range' : 'Set on its own' };
    return place.options.find((o) => o.shift === octaves.get(id)) ?? place.options[0];
  }
  const sized = () => {
    const part = findPart(lead)!;
    return placePart(part, sizes()[size]!, concert, part).options[0]?.part;
  };
  /** Changes the first part's range. The others match it again, except those a teacher set by hand. */
  function rebase(run: () => void) {
    if (base) for (const [id, part] of own) {
      const { own: full } = placed(id);
      if (id === lead || (full && samePart(full, part))) own.delete(id);
    }
    octaves.clear();
    run();
    own.delete(lead);
  }
  /** Puts another part first. It keeps the range it has. */
  function putFirst(id: string) {
    const range = base && choice(id)?.part;
    rebase(() => {
      lead = id;
      base = range;
      if (base) chips();
      else start();
    });
  }
  /** The size and key that give this range, for the buttons of a build without Tug. */
  function chips() {
    const key = concertKey(base!);
    concert = (concertKeys as readonly string[]).includes(key) ? key : 'Bb';
    const part = findPart(lead)!;
    size = sizes().findIndex((shape) => placePart(part, shape, concert, part).options.some((o) => samePart(o.part, base!)));
  }
  /** One octave from concert B♭, or the Big 5 from D for strings. A part that cannot fit it starts smaller. */
  function start() {
    const only = [...on].every((id) => strings.includes(id));
    if (!touched) concert = only ? 'D' : 'Bb';
    size = only ? 0 : Math.min(1, sizes().length - 1);
    base = sized();
    if (base) return;
    size = 0;
    base = sized();
  }

  function staff(part: TicketPart) {
    const [low, high] = ends(part).map(storable);
    return renderRangeStaff(low!, high!, findPart(part.id)!.clef, keySignature(part.key), false, true);
  }
  const span = (part: TicketPart) => ends(part).map(pitchLabel).join('–');
  /** Single notes, in the part's own names, so the teacher sees how each one was written for them. */
  function single(part: TicketPart) {
    const { added, left } = changes(part);
    return [
      ['Added', added],
      ['Left out', left],
    ]
      .filter(([, list]) => list!.length)
      .map(([word, list]) => word + ' ' + (list as typeof left).map(spelling).join(', ') + '.')
      .join(' ');
  }
  /** Opens Chromatic Tug for one part. Only Apply changes anything. */
  async function edit(part: TicketPart, at: string, keep: (part: TicketPart) => void) {
    if (typeof CHROMATIC_TUG_OPEN !== 'undefined' && CHROMATIC_TUG_OPEN) {
      const turn = ++opening;
      trouble = '';
      const show = async () => (await import('./ticket-tug.ts')).editNotes;
      let open: Awaited<ReturnType<typeof show>>;
      try {
        open = await show();
      } catch {
        if (turn !== opening) return;
        trouble = 'The note editor didn’t load. Check the connection, then try again.';
        return draw(at);
      }
      if (turn !== opening || editor || !node.isConnected) return;
      editor = open(part, partName(part.id), (next) => {
        editor = undefined;
        if (next && !samePart(next, part)) keep(next);
        draw(at);
      });
    }
  }
  function notesButton(part: TicketPart, at: string, keep: (part: TicketPart) => void) {
    const b = btn('Change notes', () => void edit(part, at, keep));
    b.dataset.at = at;
    b.setAttribute('aria-haspopup', 'dialog');
    return b;
  }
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
              if (base) putFirst(chosen()[0]!.id);
              else lead = chosen()[0]!.id;
            }
            if (!touched || !base) rebase(start);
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
      const set =
        tugOpen && base
          ? [
              notesButton(base, 'notes', (next) => {
                touched = true;
                rebase(() => {
                  base = next;
                  chips();
                });
              }),
            ]
          : [];
      if (alone && set.length) main.append(line(partName(lead), ...set));
      if (!alone) {
        const who = select(chosen().map((part) => ({ value: part.id, label: part.name })));
        who.className = 'ui-control';
        who.dataset.at = 'lead';
        who.ariaLabel = 'Part to set first';
        who.value = lead;
        who.onchange = () => {
          putFirst(who.value);
          draw('lead');
        };
        main.append(line('Start with', who, ...set));
      }
      if (!tugOpen) {
        const change = (run: () => void) => () => {
          touched = true;
          rebase(() => {
            run();
            if (size < 0) size = 0;
            base = sized();
          });
        };
        main.append(
          line('How much', ...sizes().map(({ name }, i) => chip(name, i === size, change(() => (size = i))))),
          line('Concert key', ...concertKeys.map((key) => chip(printed(key), key === concert, change(() => (concert = key))))),
        );
      }
      const see = el('div', 'ticket-see'),
        text = el('p');
      text.role = 'status';
      if (base) {
        const { key } = base,
          heard = concertKey(base);
        text.append(
          el('strong', '', partName(lead) + ' reads ' + span(base) + '.'),
          ' ' + [printed(key) + ' major' + (key === heard ? '.' : ', concert ' + printed(heard) + '.'), single(base)].join(' ').trim(),
        );
      } else text.append(el('strong', '', partName(lead) + ' can’t fit this. Try a smaller range or another key.'));
      if (trouble) text.append(el('strong', 'ticket-trouble', trouble));
      see.append(text);
      if (base) see.append(staff(base));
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
          !base,
        ),
      );
    }

    function checkParts() {
      title.textContent = 'Matched to ' + partName(lead) + ' in concert ' + printed(concertKey(base!));
      if (trouble) main.append(el('p', 'ticket-trouble', trouble));
      const cards = el('div', 'ticket-cards');
      let waiting = 0;
      for (const { id, name } of chosen()) {
        const place = placed(id),
          pick = choice(id, place),
          alone = own.has(id),
          card = el('section', 'ticket-match'),
          head = el('header');
        card.ariaLabel = name;
        card.dataset.part = id;
        head.append(el('strong', '', name), el('span', '', printed(pick?.part.key ?? place.key) + ' major'));
        card.append(head);
        if (pick) {
          const at = place.options.find((o) => samePart(o.part, pick.part));
          card.append(staff(pick.part));
          if (!alone && at && place.options.length > 1) {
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
            octave.value = String(at.shift);
            octave.onchange = () => {
              if (id === lead) base = place.options.find((o) => o.shift === Number(octave.value))!.part;
              else octaves.set(id, Number(octave.value));
              touched = true;
              draw('octave ' + id);
            };
            card.append(octave);
          } else card.append(el('p', 'ticket-only', span(pick.part)));
          const extra = single(pick.part);
          if (extra) card.append(el('p', 'ticket-single', extra));
          if (pick.warning) card.append(el('p', 'ticket-warn', pick.warning));
          if (tugOpen) {
            const change = notesButton(pick.part, 'notes ' + id, (next) => {
              touched = true;
              if (id === lead)
                return rebase(() => {
                  base = next;
                  chips();
                });
              const match = place.options.find((o) => samePart(o.part, next));
              if (!match) return own.set(id, next);
              own.delete(id);
              octaves.set(id, match.shift);
            });
            change.ariaLabel = 'Change notes for ' + name;
            card.append(change);
          }
          if (alone && place.options.length) {
            const again = btn('Match again', () => {
              own.delete(id);
              draw('notes ' + id);
            });
            again.ariaLabel = 'Match ' + name + ' again';
            card.append(again);
          }
        } else {
          // Nothing is changed for a part that cannot fit until the teacher decides.
          waiting++;
          card.classList.add('stuck');
          const use = btn('Use ' + span(place.own!), () => {
            own.set(id, place.own!);
            touched = true;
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
    done(chosen().map(({ id }) => choice(id)!.part));
  }
  function close() {
    opening++;
    editor?.close();
  }
  draw();
  return {
    node,
    /** Starts from the ticket's saved parts, or from nothing. */
    open(parts: readonly TicketPart[]) {
      close();
      on.clear();
      octaves.clear();
      own.clear();
      trouble = '';
      for (const { id } of parts) on.add(id);
      const saved = recallChoices(parts);
      touched = !!saved;
      lead = saved?.lead ?? '';
      base = parts.find((part) => part.id === lead);
      if (saved) {
        for (const [id, shift] of saved.octaves) octaves.set(id, shift);
        for (const [id, part] of saved.own) own.set(id, part);
        chips();
      }
      step = saved ? 1 : 0;
      draw(true);
    },
    /** Closes an open range without changing it, when the ticket goes away. */
    close,
  };
}
