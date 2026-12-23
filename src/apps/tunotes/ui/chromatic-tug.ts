import { onUnmount } from '../../../shared/ui/unmount.ts';
import { subscribeTheme } from '../../../shared/theme/state.ts';
import { spellingGrid } from './tug-spellings.ts';
import { tugScene } from './tug-scene.ts';
import { el } from '../../../shared/ui/components.ts';
import { control, titleCase } from './preset-picker.ts';
import type { soloSetup } from './setup.ts';
import type { noteEntry } from './note-entry.ts';
import {
  defaultPreset,
  clefs,
  clefForPitch,
  instruments,
  vocalRanges,
  normalizePreset,
  type PresetSource,
} from '../domain/presets.ts';
import {
  keySignature,
  keyNames,
  keyName,
  keyAccidental,
  letters,
  diatonic,
  chromatic,
  spelling,
  pitchLabel,
  type WrittenPitch,
} from '../domain/notation.ts';
import { movableReady } from '../domain/solfege.ts';
import { renderStaffQueue } from './staff.ts';
import './chromatic-tug.css';

const keys = keyNames.slice(1);
const parts = {
  sing: vocalRanges.map((v) => ({ id: 'vocal-' + v.name.toLowerCase(), name: v.name, clef: v.clef })),
  play: instruments,
  read: clefs.map((clef) => ({ id: clef, name: titleCase(clef) + ' clef', clef })),
};
const label = (p: WrittenPitch) => pitchLabel(p).replace('♭', 'b').replace('♯', '#');
const pitches = Array.from({ length: 63 }, (_, i) => ({
  letter: letters[i % 7]!,
  octave: Math.floor(i / 7),
  accidental: 0 as const,
}));
const starts = pitches
  .flatMap((p) =>
    keys
      .map(keySignature)
      .filter((k) => k.tonic.letter === p.letter)
      .map((k) => ({ ...p, accidental: k.tonic.accidental })),
  )
  .sort((a, b) => chromatic(a) - chromatic(b));
function select(name: string) {
  const field = el('select', 'control');
  field.setAttribute('aria-label', name);
  return field;
}
function wheel(node: Element, step: (direction: number) => void) {
  node.addEventListener(
    'wheel',
    (event) => {
      if (!(event instanceof WheelEvent) || event.ctrlKey || event.metaKey || !event.deltaY) return;
      event.preventDefault();
      step(-Math.sign(event.deltaY));
    },
    { passive: false },
  );
}
function stepper(field: HTMLElement, name: string, step: (delta: number) => void) {
  const box = el('span', 'tug-step'),
    arrows = el('span');
  for (const d of [1, -1]) {
    const b = control(d > 0 ? '⌃' : '⌄', () => step(d));
    b.setAttribute('aria-label', (d > 0 ? 'Increase ' : 'Decrease ') + name);
    arrows.append(b);
  }
  box.append(field, arrows);
  wheel(box, step);
  return box;
}

export function chromaticTug(
  setup: ReturnType<typeof soloSetup>,
  answers: ReturnType<typeof noteEntry>,
  start: () => void,
  available: () => boolean,
) {
  const dialog = el('dialog', 'chromatic-tug');
  dialog.setAttribute('aria-label', 'Choose Notes · Chromatic Tug');
  const row = (...items: (Node | string)[]) => {
    const r = el('div', 'tug-row');
    r.append(...items);
    return r;
  };
  const mode = select('Activity'),
    part = select('Part'),
    method = select('Answer method');
  for (const id of ['play', 'sing', 'read']) mode.add(new Option(id, id));
  for (const [id, name] of [
    ['movable', 'Movable do'],
    ['fixed', 'Fixed do'],
    ['names', 'Note names'],
    ['instrument', 'Instrument'],
    ['mic', 'Mic'],
  ] as const)
    method.add(new Option(name, id));
  const pitch = select('Starting pitch'),
    key = select('Major key'),
    size = el('input', 'control');
  size.type = 'number';
  size.min = '3';
  size.max = '63';
  size.setAttribute('aria-label', 'Range size');
  for (const p of starts) pitch.add(new Option(pitchLabel(p), label(p)));
  for (const k of keys) key.add(new Option(spelling(keySignature(k).tonic) + ' major', k));
  let preferredMethod = 'movable';
  method.onchange = () => {
    preferredMethod = method.value;
  };
  const initial: PresetSource = {
    id: 'custom-current',
    name: 'Soprano · F major',
    instrument: 'vocal-soprano',
    clef: 'treble',
    key: keySignature('F'),
    range: ['F4', 'C5'],
    content: 'lines-and-spaces',
  };
  let source = initial,
    signature = true,
    linked = true,
    save = false,
    adaptive: boolean | undefined;
  let low: WrittenPitch,
    count = 5;
  const context = () => parts[mode.value as keyof typeof parts];
  function load(next: PresetSource, show: boolean, persist = false, adapt?: boolean) {
    const p = normalizePreset(next);
    notice.textContent = '';
    source = next;
    signature = show;
    save = persist;
    adaptive = adapt;
    mode.value = p.instrument?.startsWith('vocal-') ? 'sing' : p.instrument ? 'play' : 'read';
    part.replaceChildren(...context().map((v) => new Option(v.name, v.id)));
    part.value = p.instrument ?? p.clef;
    linked = !p.keyless && spelling(p.pool[0]!) === spelling(p.key.tonic);
    render();
  }
  function browse(all: boolean) {
    setup.browse(
      all ? catalog : presets,
      {
        source,
        signature,
        choose: (next, show, persist, adapt) => {
          const retain =
            next.editorVersion === 2 &&
            !next.instrument &&
            next.clef === source.clef &&
            (persist || next.id === 'custom-current');
          load(retain && source.instrument ? { ...next, instrument: source.instrument } : next, show, persist, adapt);
        },
      },
      all,
    );
  }
  const presets = control('☷ Presets\nCustom', () => browse(false)),
    catalog = control('All ranges', () => browse(true));
  presets.classList.add('tug-presets');
  const link = control('in 🔗', () => {
    linked = !linked;
    if (linked) change(low, count);
    else render();
  });
  link.setAttribute('aria-label', 'Link starting pitch and key');
  const grid = spellingGrid((next) => load(next, signature, false, adaptive));
  grid.node.hidden = true;
  const edit = control('Edit notes', () => {
    grid.node.hidden = !grid.node.hidden;
    edit.setAttribute('aria-expanded', String(!grid.node.hidden));
    render();
  });
  const score = el('div', 'tug-score'),
    summary = el('strong'),
    yard = el('div', 'tug-yard');
  summary.setAttribute('aria-live', 'polite');
  const sign = control('Key signature', () => {
      signature = true;
      render();
    }),
    inline = control('On notes', () => {
      signature = false;
      render();
    });
  const handle = control('', () => size.focus());
  handle.classList.add('tug-handle', 'control--primary');
  handle.setAttribute('aria-label', 'Tug range. Left and right change size, up and down transpose.');
  yard.append(handle);
  const paint = tugScene(yard, handle);
  function change(first: WrittenPitch, n: number, k = key.value) {
    if (linked) k = label(first).slice(0, -1);
    if (!keys.some((v) => v === k)) return render();
    const major = keySignature(k);

    if (n > 63 - diatonic(first)) {
      notice.textContent = 'This range extends past B8. Choose a lower starting note.';
      return render();
    }
    n = Math.max(3, n);
    const last = pitches[diatonic(first) + n - 1];
    if (!last) return render();
    const current = context().find((v) => v.id === part.value) ?? context()[0]!;
    const next: PresetSource = {
      id: 'custom-current',
      name: current.name + ' · ' + spelling(major.tonic) + ' major',
      clef: current.clef,
      ...(mode.value === 'read' ? {} : { instrument: current.id }),
      content: 'lines-and-spaces',
      key: major,
      range: [first.letter + first.octave, last.letter + last.octave],
    };
    const normalized = normalizePreset(next);
    if (normalized.pool.length !== n || (!linked && label(normalized.pool[0]!) !== label(first))) {
      notice.textContent = 'This spelling is unavailable in that key. Link the key or choose another note.';
      return render();
    }
    notice.textContent = '';

    if (
      source.range[0] === next.range[0] &&
      source.range[1] === next.range[1] &&
      source.clef === next.clef &&
      source.instrument === next.instrument &&
      source.key?.fifths === major.fifths &&
      regular.hidden &&
      drag
    )
      return;
    source = next;
    save = false;
    render();
  }
  function shift(p: WrittenPitch, d: number) {
    if (!d) return p;
    if (!linked) {
      const major = keySignature(key.value);
      return (
        starts.find((v) => chromatic(v) === chromatic(p) + d && keyAccidental(v.letter, major) === v.accidental) ?? p
      );
    }
    return starts.find((v) => chromatic(v) === chromatic(p) + d && v.accidental !== (d > 0 ? -1 : 1)) ?? p;
  }
  function chooseKey(k: string) {
    change(linked ? { ...keySignature(k).tonic, octave: low.octave } : low, count, k);
  }
  const more = (d: number) => change(low, count + d);
  const transpose = (d: number) => change(shift(low, d), count);
  const notice = el('small');
  notice.setAttribute('role', 'status');
  const phrase = row(
    'Start on',
    stepper(pitch, 'pitch', transpose),
    link,
    stepper(key, 'key', (d) => chooseKey(keys[(key.selectedIndex + d + keys.length) % keys.length]!)),
    'and go up',
    stepper(size, 'size', more),
    'notes.',
  );
  const marks = row(...[5, 8, 12, 15, 22].map((n) => control(String(n), () => change(low, n))));
  const regular = control('Replace with a regular range', () => {
    if (!part.value) part.selectedIndex = 0;
    linked = true;
    const first = starts.find((v) => chromatic(v) === chromatic(low)) ?? low;
    change(first, count);
  });
  mode.onchange = () => {
    part.replaceChildren(...context().map((v) => new Option(v.name, v.id)));
    part.onchange!(new Event('change'));
  };
  part.onchange = () => change(low, count);
  pitch.onchange = () => change(starts.find((p) => label(p) === pitch.value)!, count);
  key.onchange = () => chooseKey(key.value);
  size.onchange = () => (Number.isInteger(size.valueAsNumber) ? change(low, size.valueAsNumber) : render());
  handle.onkeydown = (e) => {
    if (!['ArrowLeft', 'ArrowRight', 'ArrowUp', 'ArrowDown'].includes(e.key)) return;
    e.preventDefault();
    if (e.key === 'ArrowUp' || e.key === 'ArrowDown') transpose(e.key === 'ArrowUp' ? 1 : -1);
    else more(e.key === 'ArrowRight' ? 1 : -1);
  };
  let drag: { x: number; y: number; n: number; p: WrittenPitch } | undefined;
  handle.onpointerdown = (e) => {
    if (!e.isPrimary || e.button !== 0) return;
    handle.setPointerCapture(e.pointerId);
    drag = { x: e.clientX, y: e.clientY, n: count, p: low };
  };
  handle.onpointermove = (e) => {
    if (!drag || !handle.hasPointerCapture(e.pointerId)) return;
    change(
      shift(drag.p, Math.round((drag.y - e.clientY) / 18)),
      drag.n + Math.round(((e.clientX - drag.x) * 19) / (yard.clientWidth * 0.53)),
    );
  };
  handle.onlostpointercapture = () => {
    drag = undefined;
    render();
  };
  wheel(handle, more);
  // Retain the original wheel target across staff reflow until the pointer moves.
  let wheelTarget: ((d: number) => void) | undefined;
  score.onpointermove = score.onpointerleave = () => {
    wheelTarget = undefined;
  };
  score.addEventListener(
    'wheel',
    (e) => {
      if (!regular.hidden || e.ctrlKey || e.metaKey || !e.deltaY) return;
      const target = e.target instanceof Element ? e.target.closest('.queue-note') : null;
      if (!wheelTarget && target) {
        const notes = score.querySelectorAll('.queue-note');
        if (target === notes[0]) wheelTarget = transpose;
        if (target === notes[notes.length - 1]) wheelTarget = more;
      }
      if (!wheelTarget) return;
      e.preventDefault();
      wheelTarget(-Math.sign(e.deltaY));
    },
    { passive: false },
  );
  function render() {
    const p = normalizePreset(source),
      pool = p.pool;
    low = pool[0]!;
    const high = pool.at(-1)!;
    count = diatonic(high) - diatonic(low) + 1;
    const editable =
      !p.keyless &&
      p.content === 'lines-and-spaces' &&
      (p.availableClefs?.length ?? 1) === 1 &&
      p.ledgerAbove === undefined &&
      p.ledgerBelow === undefined &&
      !p.expansion &&
      count >= 3;
    const simple = editable && pool.length === count && movableReady(p) && !!part.value;
    edit.hidden = !editable || p.clef === 'treble-8';
    if (edit.hidden) grid.node.hidden = true;
    if (!grid.node.hidden) grid.update(p);
    phrase.hidden = marks.hidden = !simple;
    yard.hidden = !editable;
    handle.disabled = !simple;
    regular.hidden = simple;
    mode.disabled = part.disabled = !simple;
    pitch.value = label(low);
    key.value = keyName(p.key);
    size.value = String(count);
    link.setAttribute('aria-pressed', String(linked));
    sign.setAttribute('aria-pressed', String(signature));
    inline.setAttribute('aria-pressed', String(!signature));
    method.options[0]!.disabled = !movableReady(p);
    method.value = preferredMethod === 'movable' && !movableReady(p) ? 'fixed' : preferredMethod;
    summary.textContent =
      (simple ? '' : 'Custom · ') +
      pitchLabel(low) +
      ' – ' +
      pitchLabel(high) +
      ' · ' +
      new Set(pool.map(chromatic)).size +
      ' sounds · ' +
      pool.length +
      ' spellings';
    const compact = pool.length > 15 || (pool.length > 9 && score.clientWidth < 600);
    const shown = compact ? [...pool.slice(0, 8), high] : pool;
    const svg = renderStaffQueue(
      shown.map((pitch) => ({ pitch, clef: clefForPitch(p, pitch) })),
      p.key,
      p.keyless,
      signature,
    );
    svg.setAttribute('aria-label', pool.map(pitchLabel).join(' '));
    svg.querySelectorAll('.queue-active-halo,.staff-barline:not(.queue-clef-barline)').forEach((v) => v.remove());
    if (compact) {
      const dots = document.createElementNS(svg.namespaceURI, 'text');
      dots.setAttribute('x', String(svg.viewBox.baseVal.width - 135));
      dots.setAttribute('y', '105');
      dots.setAttribute('font-size', '32');
      dots.setAttribute('fill', 'currentColor');
      dots.textContent = '…';
      svg.append(dots);
    }
    const groups = ['.note-accidental,.key-accidental', '.notehead'];
    const boxes = groups.map((selector) =>
      Array.from(score.querySelectorAll(selector), (n) => n.getBoundingClientRect()),
    );
    score.replaceChildren(svg);
    const scale = svg.getScreenCTM()?.a;
    if (scale && !matchMedia('(prefers-reduced-motion: reduce)').matches && !drag) {
      groups.forEach((selector, index) =>
        svg.querySelectorAll(selector).forEach((n, i) => {
          const old = boxes[index]?.[i],
            box = n.getBoundingClientRect();
          if (old && box.width)
            n.animate(
              [{ translate: (old.x - box.x) / scale + 'px ' + (old.y - box.y) / scale + 'px' }, { translate: '0 0' }],
              { duration: 190, easing: 'ease-out' },
            );
        }),
      );
    }
    handle.textContent = String(simple ? count : pool.length);
    handle.title = 'Pull right for more notes. Lift to transpose.';
    paint(count, chromatic(low), !!drag, !simple);
    for (const b of marks.children) b.setAttribute('aria-pressed', String(Number(b.textContent) === count));
  }
  function apply(play: boolean) {
    const { pool, version, ...draft } = normalizePreset(source);
    try {
      setup.applyRange(draft, signature, save, adaptive);
    } catch (error) {
      notice.textContent = (error as Error).message;
      return;
    }
    answers.syncPreset(setup.selected()!);
    const value = method.value;
    if (value === 'movable' || value === 'fixed') {
      answers.setMethod('solfege');
      answers.solfege.setSystem(value);
    } else if (value === 'names' || value === 'instrument' || value === 'mic') answers.setMethod(value);
    dialog.close();
    if (play) start();
  }
  const practice = control('Practice', () => apply(true));
  practice.classList.add('control--primary');
  dialog.append(
    row(el('strong', '', 'Choose Notes · Chromatic Tug'), catalog),
    row('I', mode, part, presets, row('I’ll answer with', method)),
    phrase,
    notice,
    regular,
    row(sign, inline),
    score,
    row(summary, edit),
    grid.node,
    marks,
    yard,
    row(
      control('Cancel', () => dialog.close()),
      control('Apply', () => apply(false)),
      practice,
    ),
  );
  setup.node.append(dialog);
  let unsubscribe = () => {};
  const observer = new ResizeObserver(() => {
    if (dialog.open) render();
  });
  const dispose = () => {
    observer.disconnect();
    unsubscribe();
  };
  onUnmount(dialog, dispose);
  dialog.onclose = () => {
    dispose();
    if (!setup.rangeTrigger.closest('[hidden]')) setup.rangeTrigger.focus();
  };
  setup.rangeEntry(() => {
    if (!available()) return false;
    wheelTarget = undefined;
    const existing = setup.selected();
    const previous = setup.established() || existing?.id !== defaultPreset.id ? existing : undefined;
    const input = answers.getInputState().mode;
    preferredMethod = previous ? (input === 'solfege' ? answers.solfege.system : input) : 'movable';
    grid.node.hidden = true;
    edit.setAttribute('aria-expanded', 'false');
    notice.textContent = '';
    dialog.showModal();
    dialog.scrollTop = 0;
    load(previous ?? initial, previous ? setup.showKeySignature() : true);
    observer.observe(dialog);
    unsubscribe = subscribeTheme(() => {
      if (dialog.open) render();
    });
    return true;
  });
}
