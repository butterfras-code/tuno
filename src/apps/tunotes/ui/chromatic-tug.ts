import { onString } from '../domain/string-practice.ts';
import { slideRestriction, fingeringFor } from '../domain/fingering.ts';
import { onUnmount } from '../../../shared/ui/unmount.ts';
import { subscribeTheme } from '../../../shared/theme/state.ts';
import { el } from '../../../shared/ui/components.ts';
import { control, titleCase } from './preset-picker.ts';
import { spellingGrid } from './tug-spellings.ts';
import { tugScore, miniature } from './tug-score.ts';
import { tugScene, stops } from './tug-scene.ts';
import type { presetSetup } from './setup.ts';
import type { noteEntry } from './note-entry.ts';
import {
  generatedPresetName,
  fitsStorage,
  clefs,
  instruments,
  vocalRanges,
  presets,
  runningPreset,
  unnamed,
  workingRange,
  type PresetSource,
  type Preset,
} from '../domain/presets.ts';
import {
  keyAccidental,
  keySignature,
  keyNames,
  keyName,
  chromatic,
  diatonic,
  parsePitch,
  parseSpelledPitch,
  spelling,
  pitchLabel,
  storable,
  type KeySignature,
  type WrittenPitch,
} from '../domain/notation.ts';
import {
  alias,
  availableMethods,
  bounds,
  changeKey,
  defaultMethod,
  editable,
  move,
  pitchCode,
  rangeSource,
  shift,
  stepKey as nextKey,
  startingPreset, stringRange,
  starts,
  type Span,
} from '../domain/tug-range.ts';
import { storedForm } from '../domain/saved-range.ts';
import { UnknownFormat } from '../domain/unknown-format.ts';
import { customized, EmptyCollection } from '../domain/collection.ts';
import { encodeInput, inputInstruments, instrumentAvailability } from '../domain/input.ts';
import { expansionPlan } from '../engine/adaptive.ts';

const parts = {
  sing: vocalRanges.map((v) => ({ id: 'vocal-' + v.name.toLowerCase(), name: v.name })),
  play: instruments,
  read: clefs.map((id) => ({ id, name: titleCase(id) + ' clef' })),
};
const row = (name: string, ...children: (Node | string)[]) => {
  const r = el('div', 'tug-' + name);
  r.append(...children);
  return r;
};
function select(label: string) {
  const s = el('select', 'control');
  s.setAttribute('aria-label', label);
  return s;
}
function icon(d: string) {
  const s = document.createElementNS('http://www.w3.org/2000/svg', 'svg');
  s.setAttribute('viewBox', '0 0 24 24');
  s.setAttribute('aria-hidden', 'true');
  s.innerHTML =
    '<path stroke="currentColor" fill="none" stroke-linecap="round" stroke-linejoin="round" stroke-width="2" d="' +
    d +
    '"/>';
  return s;
}
type Target = 'pitch' | 'key' | 'size';
function stepper(field: HTMLElement, name: Target, step: (d: number) => void) {
  const arrows = row('arrows');
  for (const d of [1, -1]) {
    const b = control('', () => step(d));
    b.append(icon(d === 1 ? 'M5 16l7-7 7 7' : 'M5 8l7 7 7-7'));
    b.setAttribute('aria-label', (d > 0 ? 'Increase ' : 'Decrease ') + name);
    arrows.append(b);
  }
  const box = row('step', field, arrows);
  box.dataset.wheel = name;
  field.onkeydown = (e) => {
    if (['ArrowUp', 'ArrowDown'].includes(e.key)) {
      e.preventDefault();
      step(e.key === 'ArrowUp' ? 1 : -1);
    }
  };
  return box;
}
type Draft = { focus?: string; source: PresetSource; signature: boolean; method: string; adaptive?: boolean };
export function chromaticTug(
  setup: ReturnType<typeof presetSetup>,
  host: {
    adapt: () => boolean;
    // Only solo modes own an input per range. Multiplayer owns one input for the round.
    answers?: ReturnType<typeof noteEntry>;
    /** One way to answer for everyone in the round, in the same place in the sentence as a solo player's own. */
    shared?: { choices: HTMLElement[]; hint: HTMLElement };
    canPractice?: () => boolean;
    reference?: HTMLButtonElement;
    preview: (preset: Preset | undefined, valid: boolean) => void;
    /** A page that keeps ranges itself, for a part it has already chosen. There is no other part, preset list or saved
     * range here, and every note is read with its key signature. `refuse` says why the page cannot use a range. */
    only?: { start: PresetSource; refuse: (preset: Preset) => string };
  },
) {
  const { answers, adapt, only } = host;
  const dialog = el('dialog', 'chromatic-tug tug-inline');
  const inputMethod = () => {
    if (!answers) return 'names';
    const input = answers.getInputState();
    return encodeInput(input.mode, input.selectedInstrument.value, answers.solfege.system);
  };
  dialog.id = answers ? 'solo-tug' : 'multi-tug';
  dialog.setAttribute('aria-label', 'Choose Notes · Chromatic Tug');
  const fresh = (): Draft => ({
    source: only?.start ?? startingPreset('vocal-soprano'),
    method: 'movable-do',
    signature: true,
  });
  let draft = fresh(),
    opening = draft,
    span = bounds(runningPreset(draft.source)),
    simple = true,
    labels = true;
  const history: Draft[] = [];
  const remember = (prior = draft) => {
    history.push(prior);
    if (history.length > 60) history.shift();
  };
  function load(next: Draft, record = true) {
    const p = runningPreset(next.source);
    closeMenus();
    if (record) remember();
    draft = next;
    span = bounds(p);
    // A plain keyless staff (including the initial treble range) can be pulled
    // without turning it into a keyed collection. Other custom filters stay intact.
    simple = editable(p) || !!p.keyless && !p.instrument && !p.editorVersion &&
      p.content === 'lines-and-spaces' && p.ledgerBelow === undefined && p.ledgerAbove === undefined &&
      p.pool.length >= 3 && p.pool.every(n => n.accidental === 0);
    render();
  }
  /** Phones show the sign alone. The name stays for everyone who hears it. */
  const signed = (sign: string, word: string, act: () => void) => {
    const b = control('', act);
    b.append(sign, el('span', 'tug-long', ' ' + word));
    b.setAttribute('aria-label', `${sign} ${word}`);
    return b;
  };
  const undo = signed('↶', 'Undo', () => {
    const prior = history.pop();
    if (prior) loadDraft(prior);
  });
  function loadDraft(prior: Draft) {
    // A deliberately empty draft is editable but may never leave this editor.
    if (prior.source.collection) {
      const { range, key, collection } = prior.source;
      const first = parsePitch(range[0]);
      span = { first, size: diatonic(parseSpelledPitch(range[1])) - diatonic(first) + 1, key: key!, rule: collection };
      draft = prior;
      simple = true;
      render();
    } else load(prior, false);
  }
  const last = control('Last range', () => load(opening)),
    reset = signed('↻', 'Reset', () => load(fresh()));
  last.classList.add('tug-last');
  const mode = select('Activity'),
    part = select('Part'),
    method = select('Answer method'),
    string = select('String focus');
  string.onchange = () => {
    const focus = string.value || undefined;
    if (!focus) load({ ...draft, focus });
    else load({ ...draft, focus, source: stringRange(draft.method, focus) });
  };
  for (const id of ['play', 'sing', 'read']) mode.add(new Option(id, id));
  const context = () => parts[mode.value as keyof typeof parts];
  const subject = (id: string) => {
    if ((opening.source.instrument ?? opening.source.clef) === id) {
      load(opening);
      return;
    }
    const source = startingPreset(id);
    load({ source, signature: true, method: defaultMethod(source) });
  };
  mode.onchange = () => subject(context()[0]!.id);
  part.onchange = () => subject(part.value);
  method.onchange = () => {
    remember();
    draft = { ...draft, method: method.value, focus: undefined };
    render();
  };
  const toolbox = control('', () => {
    scene.stop();
    setup.browse(toolbox, {
      source: current ? draft.source : opening.source,
      signature: draft.signature,
      choose: (source, signature, save, adaptive) => {
        const custom = save || source.id === 'custom-current';
        if (custom && draft.source.instrument && source.clef === draft.source.clef)
          source = { ...source, instrument: draft.source.instrument };
        if (save) source = setup.saveRange(source, source.name);
        load({
          source,
          signature,
          adaptive: adaptive ?? draft.adaptive,
          // A range choice in Presets does not replace the student’s answer method.
          method: draft.method,
        });
        if (save) void confirmSaved(`Saved “${source.name}” in My Presets.`);
      },
    });
  });
  toolbox.classList.add('tug-presets');
  toolbox.setAttribute('aria-label', 'Presets and Custom');
  toolbox.setAttribute('aria-haspopup', 'dialog');
  toolbox.append(
    icon(
      'M2 5h4m5 0h11M2 12h11m5 0h4M2 19h6m5 0h9M11 5a2.5 2.5 0 1 1-5 0 2.5 2.5 0 1 1 5 0M18 12a2.5 2.5 0 1 1-5 0 2.5 2.5 0 1 1 5 0M13 19a2.5 2.5 0 1 1-5 0 2.5 2.5 0 1 1 5 0',
    ),
    el('span', '', 'Presets\nCustom'),
  );
  toolbox.onfocus = () => {
    if (dialog.open) paint();
  };
  const pitch = select('Starting pitch');
  for (const p of starts.filter(
    (p) => p.octave !== 8 || 'CDEF'.includes(p.letter) || (p.letter === 'G' && p.accidental !== 1),
  ))
    pitch.add(new Option(pitchLabel(p), pitchCode(p)));
  const key = control('', () => toggle(keys));
  key.setAttribute('aria-label', 'Major key');
  const keys = row('keys'),
    sizes = row('sizes');
  const size = el('input', 'control');
  size.inputMode = 'numeric';
  size.maxLength = 2;
  size.setAttribute('aria-label', 'Range size');
  size.autocomplete = 'off';
  function closeMenus() {
    keys.hidden = sizes.hidden = true;
    key.setAttribute('aria-expanded', 'false');
    size.setAttribute('aria-expanded', 'false');
  }
  function placeKeys() {
    if (keys.hidden) return;
    const anchor = key.getBoundingClientRect();
    const box = dialog.getBoundingClientRect();
    const below = box.bottom - anchor.bottom - 8;
    const above = anchor.top - box.top - 8;
    const up = above > below;
    keys.style.maxHeight = Math.max(0, up ? above : below) + 'px';
    keys.style.left = Math.max(5, Math.min(dialog.clientWidth - keys.offsetWidth - 5,
      anchor.left + anchor.width / 2 - box.left - keys.offsetWidth / 2)) + 'px';
    const edge = up ? anchor.top - keys.offsetHeight - 4 : anchor.bottom + 4;
    keys.style.top = dialog.scrollTop + edge - box.top - dialog.clientTop + 'px';
  }
  function toggle(menu: HTMLElement) {
    const open = menu.hidden;
    closeMenus();
    menu.hidden = !open;
    if (open && menu === keys) {
      placeKeys();
      const selected = keys.querySelector<HTMLButtonElement>('[aria-pressed="true"]') ?? keys.querySelector('button')!;
      keys.scrollTop = selected.offsetTop - (keys.clientHeight - selected.offsetHeight) / 2;
      if (key.matches(':focus-visible')) selected.focus({ preventScroll: true });
    }
    (menu === keys ? key : size).setAttribute('aria-expanded', String(open));
  }
  function update(next: Span, effect?: 'alias', record = true, chooseKey = false) {
    if (record) remember();
    closeMenus();
    simple = true;
    const motion = effect ?? (chromatic(next.first) !== chromatic(span.first) ? 'pitch'
      : next.key.fifths !== span.key.fifths ? 'key' : 'notes');
    span = next;
    let source = rangeSource(draft.source, span);
    if ((drag?.prior ?? draft).source.keyless && !chooseKey && !span.first.accidental && !span.rule.linked &&
        !span.key.fifths && !customized(span.rule)) {
      const { collection, ...natural } = source;
      source = { ...natural, keyless: true, name: generatedPresetName({ ...natural, keyless: true }) };
    }
    draft = { ...draft, source };
    render(motion);
  }
  function setPitch(p: WrittenPitch) {
    update(move(span, p), chromatic(p) === chromatic(span.first) ? 'alias' : undefined);
  }
  pitch.onchange = () => setPitch(parsePitch(pitch.value));
  const respell = control('', () => {
    const other = alias(span.first);
    if (other) setPitch(other);
  });
  respell.classList.add('tug-respell');
  const link = control('', () =>
    update(move({ ...span, rule: { ...span.rule, linked: !span.rule.linked } }, span.first)),
  );
  link.classList.add('tug-link');
  link.setAttribute('aria-label', 'Link starting pitch and key');
  function setKey(to: KeySignature, center?: number) {
    const next = changeKey(span, to, center);
    update(next, span.rule.linked && chromatic(next.first) === chromatic(span.first) ? 'alias' : undefined, true, true);
  }
  let keyAt = -Infinity,
    center = 0;
  function stepKey(d: number) {
    const now = performance.now();
    if (now - keyAt > 1400) center = chromatic(span.first);
    keyAt = now;
    const next = nextKey(span.key, d);
    if (next !== span.key) setKey(next, center);
  }
  const resize = (n: number) => update(move(span, span.first, n));
  const steps = {
    key: stepKey,
    pitch: (d: number) => update(shift(span, d)),
    size: (d: number) => resize(span.size + d),
  };
  const sizeBox = stepper(size, 'size', steps.size);
  sizeBox.append(sizes);
  for (const n of stops)
    sizes.append(
      control(String(n), () => {
        resize(n);
        size.focus();
        closeMenus();
      }),
    );
  sizes.onpointerdown = (e) => e.preventDefault();
  size.onclick = size.onfocus = () => {
    if (sizes.hidden) toggle(sizes);
    size.select();
  };
  size.oninput = () => {
    size.value = size.value.replace(/\D/g, '');
    closeMenus();
  };
  const commitSize = () => {
    if (size.value && Number(size.value) !== span.size) resize(Number(size.value));
    else size.value = String(span.size);
    closeMenus();
  };
  size.onblur = (e) => {
    if (!sizes.contains(e.relatedTarget as Node)) commitSize();
  };
  size.addEventListener('keydown', (e) => {
    if (e.key === 'Enter') {
      e.preventDefault();
      commitSize();
      // On a phone this also closes the keyboard and brings Start back.
      if (matchMedia('(pointer: coarse)').matches) size.blur();
      else size.select();
    }
    if (e.key === 'Escape') {
      e.preventDefault();
      e.stopPropagation();
      size.value = String(span.size);
      closeMenus();
      size.blur();
    }
  });
  dialog.addEventListener('keydown', (e) => {
    if (e.key !== 'Escape' || keys.hidden) return;
    e.preventDefault();
    e.stopPropagation();
    closeMenus();
    key.focus({ preventScroll: true });
  });
  dialog.addEventListener('cancel', (e) => {
    if (!keys.hidden || !sizes.hidden) {
      e.preventDefault();
      closeMenus();
      key.focus({ preventScroll: true });
    }
  });
  dialog.addEventListener('focusin', (e) => {
    if (!keys.hidden && e.target !== key && !keys.contains(e.target as Node)) closeMenus();
  });
  dialog.addEventListener('pointerdown', (e) => {
    const n = e.target as Node;
    if (!keys.contains(n) && !sizeBox.contains(n) && !key.contains(n)) closeMenus();
  });
  const phrase = row(
    'phrase',
    row('words', el('span', '', 'Start on'), stepper(pitch, 'pitch', steps.pitch)),
    row('words', link, stepper(key, 'key', stepKey)),
    row('words', el('span', '', 'and go up'), sizeBox, el('span', '', 'notes.')),
  );
  const regular = control('Replace custom selection with a scale', () => {
    const p = runningPreset(draft.source);
    const first = storable(p.pool[0]!);
    update(move({ ...span, rule: { ...span.rule, linked: true } }, first));
  });
  const score = tugScore();
  const swap = (signature: boolean) => {
    if (signature !== draft.signature) {
      remember();
      draft = { ...draft, signature };
      render('swap');
    }
  };
  const sign = control('Key signature', () => swap(true)),
    inline = control('On notes', () => swap(false));
  const labelToggle = control('Labels', () => {
    labels = !labels;
    render();
  });
  const summary = el('span', 'tug-count');
  summary.setAttribute('aria-live', 'polite');
  const grid = spellingGrid((rule) => update({ ...span, rule }));
  const edit = control('Edit notes', () => {
    grid.node.hidden = !grid.node.hidden;
    edit.textContent = grid.node.hidden ? 'Edit notes' : 'Done';
    edit.setAttribute('aria-expanded', String(!grid.node.hidden));
    paint(); // The grip can change size before the next ResizeObserver delivery.
    // On short phones reveal only the part of the scene pushed below the fold.
    if (!grid.node.hidden) yard.scrollIntoView({ block: 'nearest' });
  });
  edit.classList.add('tug-edit');
  const continuation = el('small', 'tug-dots', 'Dots lead to the highest note'),
    prompt = row('hint'),
    message = el('small', 'tug-message');
  prompt.append(
    el('strong', '', 'Pull'),
    row('direction', icon('M2 12h20M8 6l-6 6 6 6M16 6l6 6-6 6'), el('span', 'tug-long', 'Left/right to adjust the range size'), el('span', 'tug-short', 'Size')),
    row('direction', icon('M12 2v20M6 8l6-6 6 6M6 16l6 6 6-6'), el('span', 'tug-long', 'Up/down to move the starting pitch'), el('span', 'tug-short', 'Starting pitch')),
  );
  message.setAttribute('role', 'status');
  const scene = tugScene(resize),
    { handle, yard } = scene;
  handle.dataset.wheel = 'size';
  let allowed = false;
  const store = control('Save…', () => openNaming());
  store.classList.add('tug-save');
  store.setAttribute('aria-haspopup', 'dialog');
  let note: { text: string; draft: Draft } | undefined;
  /** Says what happened, or why it is not on this device. */
  async function confirmSaved(done: string) {
    const { source } = draft;
    const problem = await setup.saved();
    if (draft.source !== source) return;
    note = { text: problem || done, draft };
    if (!dialog.open) return;
    render();
    message.parentElement!.scrollIntoView({ block: 'nearest' }); // The message can push the buttons below a short screen.
  }
  /** Names a new range, or renames and deletes a saved one. */
  const naming = el('dialog', 'key-picker-dialog preset-name-dialog tug-naming');
  function openNaming() {
    const saved = setup.presetById(draft.source.id);
    if (!current) return;
    const title = el('h3', '', saved ? 'Saved range' : 'Save range');
    title.id = answers ? 'tug-naming-title' : 'multi-tug-naming-title';
    naming.setAttribute('aria-labelledby', title.id);
    const name = el('input', 'control');
    name.maxLength = 80;
    name.setAttribute('aria-label', 'Range name');
    name.value = saved?.name ?? storedForm({ ...ownSource(current), id: workingRange }).name;
    const problem = el('p', 'muted');
    problem.setAttribute('role', 'alert');
    const commit = () => {
      try {
        const row = saved ? setup.renameRange(saved.id, name.value) : setup.saveRange(applied(), name.value);
        // A new name is not a change to the notes, so Undo has nothing to take back.
        draft = { ...draft, source: row };
        naming.close();
        void confirmSaved(saved ? `Renamed to “${row.name}”.` : `Saved “${row.name}” in My Presets.`);
      } catch (error) {
        problem.textContent = (error as Error).message;
        name.focus();
      }
    };
    name.onkeydown = (e) => {
      if (e.key !== 'Enter' || e.isComposing) return;
      e.preventDefault();
      commit();
    };
    const confirm = control(saved ? 'Rename' : 'Save', commit);
    confirm.classList.add('control--primary');
    const actions = row('naming-actions', control('Cancel', () => naming.close()), confirm);
    if (saved) {
      const remove = control('Delete…', () => {
        const question = el('p', '', `Delete “${saved.name}”? Its scores and practice history on this device go too. This can’t be undone.`);
        const keep = control('Keep range', () => naming.close());
        const go = control('Delete range', () => {
          setup.deleteRange(saved.id);
          if (draft.source.id === saved.id) draft = { ...draft, source: { ...draft.source, id: workingRange } };
          naming.close();
          void confirmSaved(`Deleted “${saved.name}”.`);
        });
        go.classList.add('control--destructive');
        title.textContent = 'Delete range';
        naming.replaceChildren(title, question, row('naming-actions', keep, go));
        keep.focus();
      });
      remove.classList.add('control--destructive');
      actions.prepend(remove);
    }
    naming.replaceChildren(title, name, problem, actions);
    naming.showModal();
    name.focus();
    name.select();
  }
  naming.onclose = () => {
    if (dialog.open) render(), store.focus({ preventScroll: true });
  };
  const methodRow = host.shared
    ? row('method', 'We’ll answer with', ...host.shared.choices, '.')
    : row('method', 'I’ll answer with', method, string, '.');
  methodRow.hidden = !answers && !host.shared;
  const title = el('strong');
  const who = row('who', row('subject', 'I', mode, part, '.', toolbox), methodRow), notation = row('switch', sign, inline);
  // The notes chosen by the sentence: their name, their number and the ways back. They sit right above the staff.
  const top = row('top', row('name', title, summary), last, undo, reset, store, message);
  who.hidden = toolbox.hidden = notation.hidden = !!only;
  const notesRow = row('notation', notation, respell, labelToggle, continuation, ...(host.reference ? [host.reference] : []), edit);
  dialog.append(
    row('sentence', who, ...(host.shared ? [host.shared.hint] : []), phrase, regular),
    keys,
    top,
    row('paper', notesRow, score.node, grid.node),
    prompt,
    yard,
    naming,
  );
  setup.node.append(dialog);
  setup.node.classList.add('has-tug');
  let published: Draft | undefined;
  let publishedValid = false;
  let syncing = false;
  let selected = setup.selected();
  let lastInput = inputMethod();
  const offInput = answers?.onInputChange(() => {
    if (syncing || !dialog.getClientRects().length) return;
    const next = inputMethod();
    if (lastInput === next) return;
    lastInput = next;
    if (draft.method !== next) {
      remember();
      draft = { ...draft, method: next, focus: undefined };
      render();
    }
  });
  let drag:
    | { id: number; x: number; y: number; step: number; origin: Span; prior: Draft; grip: { x: number; y: number } }
    | undefined;
  handle.onpointerdown = (e) => {
    if (!e.isPrimary || e.button !== 0) return;
    handle.setPointerCapture(e.pointerId);
    drag = {
      id: e.pointerId,
      x: e.clientX,
      y: e.clientY,
      step: scene.step(),
      origin: span,
      prior: draft,
      grip: scene.position(),
    };
    paint();
  };
  handle.onpointermove = (e) => {
    if (!drag || drag.id !== e.pointerId) return;
    const dx = e.clientX - drag.x,
      dy = drag.y - e.clientY;
    scene.pull({ x: drag.grip.x + dx, y: drag.grip.y - dy });
    const count = Math.max(3, Math.min(drag.origin.size > 22 ? 63 : 22, drag.origin.size + Math.round(dx / drag.step)));
    const next = shift(drag.origin, Math.sign(dy) * Math.floor((Math.abs(dy) + 6) / 18), count);
    if (next.size !== span.size || chromatic(next.first) !== chromatic(span.first)) update(next, undefined, false);
  };
  function release(e: PointerEvent) {
    if (!drag || drag.id !== e.pointerId) return;
    const { prior } = drag;
    drag = undefined;
    if (e.type === 'pointercancel') loadDraft(prior);
    else if (prior !== draft) {
      remember(prior);
      undo.disabled = false;
      publish();
    }
    paint();
  }
  handle.onpointercancel = handle.onpointerup = handle.onlostpointercapture = release;
  handle.onkeydown = (e) => {
    const d = ({ ArrowLeft: -1, ArrowRight: 1, ArrowUp: 1, ArrowDown: -1 } as Record<string, number>)[e.key];
    if (d) {
      e.preventDefault();
      if (e.key === 'ArrowUp' || e.key === 'ArrowDown') steps.pitch(d);
      else steps.size(d);
    }
  };
  // On phones Start sits over the bottom of the page. It steps aside while a finger works here.
  let returning: ReturnType<typeof setTimeout> | undefined;
  // Whatever a pull says or offers above the rope, every row there keeps its height until the pull is over.
  const above = [who, phrase, top, notesRow, prompt];
  const fingers = new Set<number>();
  const loosen = () => { delete dialog.dataset.pulling; for (const node of above) node.style.height = ''; };
  const keep = () => {
    for (const [node, height] of above.map(node => [node, node.getBoundingClientRect().height] as const)) if (height) node.style.height = height + 'px';
    dialog.dataset.pulling = '';
  };
  const pulling = (event: PointerEvent) => {
    clearTimeout(returning);
    // The first finger of a new touch means that none are left from the last one.
    if (event.isPrimary) fingers.clear();
    fingers.add(event.pointerId);
    if (!('pulling' in dialog.dataset)) keep();
  };
  // Only the fingers working here count. Another one may come and go elsewhere.
  const letGo = (event: PointerEvent) => {
    if (!fingers.delete(event.pointerId) || fingers.size) return;
    clearTimeout(returning);
    returning = setTimeout(loosen, 700);
  };
  // A button pressed elsewhere means that the pull is over, and what it opens needs its true height.
  dialog.addEventListener('click', event => {
    const target = event.target as Element;
    if (fingers.size || !('pulling' in dialog.dataset) || yard.contains(target) || grid.node.contains(target) || !target.closest('button')) return;
    clearTimeout(returning);
    loosen();
  });
  // A turned phone lays these rows out again, so they are measured again.
  let across = innerWidth;
  const turned = () => {
    if (innerWidth === across) return;
    across = innerWidth;
    if ('pulling' in dialog.dataset) { loosen(); keep(); }
  };
  window.addEventListener('resize', turned);
  for (const area of [yard, grid.node]) area.addEventListener('pointerdown', pulling, true);
  for (const type of ['pointerup', 'pointercancel'] as const) window.addEventListener(type, letGo);
  let wheelTarget: Target | undefined,
    wx = 0,
    wy = 0,
    time = 0,
    sum = 0;
  dialog.addEventListener(
    'wheel',
    (e) => {
      if (
        !simple ||
        drag ||
        e.ctrlKey ||
        e.metaKey ||
        e.altKey ||
        e.shiftKey ||
        !e.deltaY ||
        Math.abs(e.deltaX) > Math.abs(e.deltaY)
      )
        return;
      const target = e.target as Element;
      let id = target.closest<HTMLElement>('[data-wheel]')?.dataset.wheel as Target | undefined;
      if (wheelTarget && Math.hypot(e.clientX - wx, e.clientY - wy) < 5 && score.node.contains(target))
        id = wheelTarget;
      if (!id) return;
      e.preventDefault();
      if (id !== wheelTarget || e.timeStamp - time > 450 || sum * e.deltaY < 0) sum = 0;
      wx = e.clientX;
      wy = e.clientY;
      wheelTarget = id;
      time = e.timeStamp;
      sum += e.deltaY * (e.deltaMode === 1 ? 40 : e.deltaMode === 2 ? 100 : 1);
      if (Math.abs(sum) >= 40) {
        steps[id](-Math.sign(sum));
        sum = 0;
      }
    },
    { passive: false },
  );
  dialog.onpointermove = (e) => {
    if (Math.hypot(e.clientX - wx, e.clientY - wy) > 5) wheelTarget = undefined;
  };
  function paint() {
    if (!simple || !dialog.getClientRects().length) {
      scene.stop();
      return;
    }
    scene.update(
      span.size,
      chromatic(span.first),
      !!drag,
      rainbow,
      move(span, span.first, 63).size,
    );
  }
  let rainbow = false;
  let current: Preset | undefined;
  function render(effect?: 'alias' | 'swap' | 'pitch' | 'key' | 'notes') {
    const { source, signature } = draft;
    let reason = '';
    try {
      current = runningPreset(source);
    } catch (e) {
      if (!(e instanceof EmptyCollection || e instanceof UnknownFormat)) throw e;
      reason = e instanceof UnknownFormat ? e.message + ' Undo or change your selection.' : e.message;
      current = undefined;
    }
    const p = current;
    const id = source.instrument ?? source.clef;
    const kind = source.instrument?.startsWith('vocal-') ? 'sing' : source.instrument ? 'play' : 'read';
    if (part.dataset.kind !== kind) {
      part.dataset.kind = kind;
      mode.value = kind;
      part.replaceChildren(
        ...context().map(
          (v) => new Option(v.name.replace(' (bass clef)', '').replace('Alto saxophone', 'Alto sax'), v.id),
        ),
      );
    }
    part.value = id;
    const methods = p
      ? availableMethods(p, (draft.adaptive ?? adapt()) ? expansionPlan(p) : [])
      : new Map<string, string>();
    if (answers && !answers.allowMic) methods.delete('mic');
    // The split control can choose a chart independently of the written part.
    // Keep that explicit choice without suggesting unrelated instruments here.
    if (p && answers && !methods.has(draft.method)) {
      const chart = inputInstruments.find(item => item.value === draft.method);
      if (chart && !instrumentAvailability(chart, p).disabled) methods.set(chart.value, chart.label);
    }
    if (host.reference) host.reference.hidden = !host.canPractice?.() || kind !== 'sing' || !methods.has('movable-do');
    title.textContent = p?.name ?? source.name;
    title.title = title.textContent;
    const unsupported = !answers && !!p && !fitsStorage(p);
    const refused = p && !unsupported && only?.refuse(p) || '';
    allowed = !!p && !unsupported && !refused && (!answers || methods.has(draft.method));
    const chart = fingeringFor(draft.method);
    string.hidden = !chart?.placements;
    if (chart?.strings) {
      string.replaceChildren(new Option('All strings', ''), ...chart.strings.map(name => new Option(name + ' string', name)));
      string.value = draft.focus ?? '';
    }
    const outside = !!(p && chart?.placements && draft.focus && p.pool.some(note => !onString(chart, note, draft.focus)));
    if (outside) allowed = false;
    if (!allowed)
      methods.set(
        draft.method,
        draft.method === 'movable-do'
          ? 'Movable do'
          : draft.method === 'mic' ? 'Mic'
          : draft.method === 'piano' ? 'Piano keys'
          : draft.method === 'fixed-do'
            ? 'Fixed do'
            : draft.method === 'names'
              ? 'Note names'
              : draft.method === 'trombone' ? 'Slide positions' : 'Fingerings',
      );
    method.replaceChildren(...Array.from(methods, ([id, label]) => new Option(label, id)));
    method.value = draft.method;
    message.textContent = !p ? reason : unsupported ? 'This spelling is available in Practice and Challenge only. Undo or choose another key.'
        : refused ? refused
        : outside ? 'Choose notes on the ' + draft.focus + ' string or select All strings.'
        : note?.draft === draft ? note.text
        : !allowed && draft.method === 'trombone' ? (slideRestriction(p.pool) || 'Choose Trombone to use slide positions.') + ' Or choose another answer method.'
        : allowed ? setup.unrecorded(source.id) ? 'Your list of saved ranges is full. You can play this one, but its score won’t be kept.' : ''
        : draft.method === 'movable-do'
          ? 'Movable do needs a key and a syllable for every spelling. Change the notes or answer method.'
          : 'These fingerings don’t cover every note. Choose another answer method.';
    message.hidden = !message.textContent;
    store.hidden = !!only || presets.some((preset) => preset.id === source.id);
    store.disabled = !p || unsupported;
    store.textContent = setup.presetById(source.id) ? 'Rename…' : 'Save…';
    undo.disabled = !history.length;
    regular.hidden = simple;
    phrase.hidden = yard.hidden = prompt.hidden = !simple;
    edit.hidden = !simple;
    if (edit.hidden) {
      grid.node.hidden = true;
      edit.textContent = 'Edit notes';
      edit.setAttribute('aria-expanded', 'false');
    }
    // A selected tonic can precede support on the answer board. Keep it visible in the draft.
    pitch.querySelector('[data-draft]')?.remove();
    pitch.value = pitchCode(span.first);
    if (!pitch.value) {
      const option = new Option(pitchLabel(span.first), pitchCode(span.first), false, true);
      option.dataset.draft = '';
      pitch.add(option);
    }
    size.value = String(span.size);

    key.textContent = p?.keyless ? 'No key' : spelling(span.key.tonic) + ' major';
    link.replaceChildren(
      el('span', '', 'in'),
      icon('M9 7H7a5 5 0 0 0 0 10h2m6 0h2a5 5 0 0 0 0-10h-2' + (span.rule.linked ? 'M7 12h10' : 'M14 3l-4 18')),
    );
    link.setAttribute('aria-pressed', String(span.rule.linked));
    link.title = span.rule.linked ? 'Unlink the key from the starting pitch' : 'Link the key to the starting pitch';
    const other = alias(span.first);
    const alternate = other && move(span, other);
    respell.disabled = !!alternate && (alternate.first !== other || alternate.size !== span.size);
    respell.style.visibility = other && simple ? 'visible' : 'hidden';
    respell.textContent = other ? '⇄ ' + spelling(other) : '';
    respell.title = span.rule.linked ? 'Respell the range' : 'Respell starting pitch';
    sign.setAttribute('aria-pressed', String(signature));
    inline.setAttribute('aria-pressed', String(!signature));
    labelToggle.setAttribute('aria-pressed', String(labels));
    sign.disabled = inline.disabled = !p || !!p.keyless || !span.key.fifths;
    const pool = p?.pool ?? [],
      sounds = new Set(pool.map(chromatic)).size;
    rainbow = pool.some(note => note.accidental !== keyAccidental(note.letter, span.key));
    const edited = customized(span.rule);
    summary.textContent = reason ? 'Preview unavailable' :
      (simple ? '' : 'Custom · ') +
      (sounds === pool.length
        ? pool.length + ' note' + (pool.length === 1 ? '' : 's') + (simple && edited ? ' selected' : '')
        : pool.length + ' spellings · ' + sounds + ' sounds');
    if (simple) grid.update(span);
    if (keys.dataset.clef !== source.clef) {
      keys.dataset.clef = source.clef;
      keys.replaceChildren();
      for (const i of [7, 6, 8, 5, 9, 4, 10, 3, 11, 2, 12, 1, 13, 0, 14]) {
        const k = keySignature(keyNames[i]!);
        const b = control(spelling(k.tonic) + ' major', () => {
          setKey(k);
          key.focus({ preventScroll: true });
        });
        b.dataset.key = keyName(k);
        b.append(miniature(source.clef, k));
        keys.append(b);
      }
    }
    keys
      .querySelectorAll('button')
      .forEach((b) => b.setAttribute('aria-pressed', String(b.dataset.key === keyName(span.key))));
    const compact = p ? score.update(p, signature, labels, span.size, effect) : false;
    if (!p) {
      score.clear();
      const notice = el('p', 'tug-unavailable', reason);
      notice.setAttribute('role', 'status');
      score.node.append(notice);
    }

    continuation.hidden = !compact;
    placeKeys();
    paint();
    publish();
  }
  const ownSource = ({ pool, version, ...source }: Preset): PresetSource => source;
  /** What leaves this editor: a built-in or saved range as it is, and anything else in its one stored form. */
  function applied() {
    // No Key uses C for playback. The Custom editor keeps the student's
    // last signature in its source for when Key is switched on again.
    const source = draft.source.editorVersion === 2 ? draft.source : ownSource(current!), { id } = source;
    if (presets.some((preset) => preset.id === id)) return source;
    // A preset that was deleted meanwhile is an unsaved range.
    return setup.presetById(id) ?? storedForm(unnamed(id) ? source : { ...source, id: workingRange });
  }
  // Preview through the existing input control without saving a range. Pointer moves and
  // ResizeObserver redraws must not repeatedly reconfigure the input or chart.
  function publish() {
    if (drag || (published === draft && publishedValid === allowed)) return;
    published = draft;
    publishedValid = allowed;
    syncing = true;
    try {
      if (answers && current) {
        answers.setStringFocus(draft.method, draft.focus);
        answers.syncPreset(current);
        if (allowed && inputMethod() !== draft.method) answers.applyInput(draft.method);
        lastInput = inputMethod();
      }
      host.preview(current, allowed);
    } finally { syncing = false; }
  }
  function commit() {
    if (!current || !allowed || drag) return false;
    if (draft === opening && draft.signature === setup.showKeySignature()) return true;
    syncing = true;
    try {
      setup.applyRange(applied(), draft.signature, false, draft.adaptive);
      selected = setup.selected();
      if (answers && selected) {
        answers.syncPreset(selected);
        if (inputMethod() !== draft.method) answers.applyInput(draft.method);
        lastInput = inputMethod();
      }
      opening = draft;
      return true;
    } catch (error) {
      message.hidden = false;
      message.textContent = (error as Error).message;
      return false;
    } finally { syncing = false; }
  }
  const observer = new ResizeObserver(entries => {
    if (!dialog.getClientRects().length) { scene.stop(); return; }
    if (entries.some(entry => entry.target === score.node && entry.contentRect.width)) render();
    else paint();
  });
  function closeGrid() {
    grid.node.hidden = true;
    edit.textContent = 'Edit notes';
    edit.setAttribute('aria-expanded', 'false');
    closeMenus();
  }
  function sync(force = false, initial?: { preset: Preset; signature: boolean }) {
    if (syncing) return;
    const p = setup.selected();
    if (!p) return;
    if (!force && selected === p) { render(); return; }
    // A change of player or profile must never carry an in-flight drag across.
    if (drag && handle.hasPointerCapture(drag.id)) handle.releasePointerCapture(drag.id);
    drag = undefined;
    if (answers) {
      syncing = true;
      try { answers.syncPreset(p); } finally { syncing = false; }
    }
    const sameRange = selected === p;
    selected = p;
    lastInput = inputMethod();
    const chart = fingeringFor(lastInput);
    const focus = sameRange && chart?.placements && answers?.stringFocus && p.pool.every(note => onString(chart, note, answers.stringFocus))
      ? answers.stringFocus : undefined;
    opening = { focus, source: ownSource(p), method: lastInput, signature: setup.showKeySignature() };
    history.length = 0;
    closeGrid();
    load(initial ? { ...opening, source: ownSource(initial.preset), signature: initial.signature } : opening, false);
  }
  dialog.open = true;
  observer.observe(score.node);
  observer.observe(yard);
  const unsubscribe = subscribeTheme(() => { if (dialog.open) render(); });
  onUnmount(dialog, () => {
    offInput?.();
    clearTimeout(returning);
    for (const type of ['pointerup', 'pointercancel'] as const) window.removeEventListener(type, letGo);
    window.removeEventListener('resize', turned);
    scene.stop();
    score.clear();
    observer.disconnect();
    unsubscribe();
  });
  sync(true);
  return {
    sync, commit, top,
    selection: () => current,
    changed: () => draft.source !== opening.source,
    valid: () => allowed && !drag,
    signature: () => draft.signature,
    adaptive: () => draft.adaptive ?? adapt(),
    focus: () => (simple ? handle : only ? regular : toolbox).focus(),
  };
}
