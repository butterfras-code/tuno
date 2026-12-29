import { PALM_PX } from './hand-sensor.ts';
import { projectedStop } from './string-direction.ts';
import type { Point } from './hand-geometry.ts';
import { button, el, select } from '../ui/components.ts';
import type { HandChart } from './fingering-layout.ts';
import type { PromptToken } from './fingering-policy.ts';

// One key per placement keeps even an extension + string within two-key rollover.
// Never require a lower finger to stay down. Three-key combinations may ghost:
// https://www.microsoft.com/applied-sciences/projects/anti-ghosting-faq
export const stringKeys = ['j', 'k', 'l', ';'] as const;
export function placementKey(placement: string) {
  const row = placement.endsWith('-') ? 'vcxz' : placement.endsWith('+') ? 'rewq' : 'fdsa';
  return row[Number(placement[0]) - 1]!;
}

// Same settling allowance as the timed arcade fingering controls. Only the
// string starts the clock. A late finger cannot extend it or start another note.
export const STRING_SETTLE_MS = 120;
export type StringAction = 'keys' | 'pads' | 'sticky';
type Submit = (code: string, token: PromptToken, action: StringAction) => void;
type Position = 'half' | 'first';
function stopCode(string: string, stop: string, position?: Position) {
  return string + ':' + stop + (stop !== '0' && position ? '@' + position : '');
}
interface Attack {
  token: PromptToken;
  action: StringAction;
  string: string;
  stop: string;
  position?: Position;
  timer: ReturnType<typeof setTimeout>;
}

export class StringGestures {
  private held = new Map<string, string>();
  private token?: PromptToken;
  private locked = true;
  private pending?: Attack;
  private submit: Submit;
  private selected?: string;
  sticky = false;
  position?: Position;
  attackStart?: number;

  constructor(submit: Submit) { this.submit = submit; }

  private cancel() {
    clearTimeout(this.pending?.timer);
    this.pending = this.attackStart = undefined;
  }
  reset() {
    this.cancel();
    this.held.clear();
    this.selected = undefined;
  }
  update(token: PromptToken, locked: boolean) {
    if (this.token?.session !== token.session) this.reset();
    if (locked || this.token?.prompt !== token.prompt) this.cancel();
    this.token = token;
    this.locked = locked;
  }
  pressed(pad: string) {
    if (this.sticky && /^\d/.test(pad)) return this.selected === pad;
    return [...this.held.values()].includes(pad);
  }
  placement(finger: string) {
    if (this.sticky) return this.selected?.startsWith(finger) ? this.selected : undefined;
    let value: string | undefined;
    for (const pad of this.held.values()) if (pad.startsWith(finger)) value = pad;
    return value;
  }
  move(source: string, pad: string) {
    const old = this.held.get(source);
    if (!old || old === pad || old[0] !== pad[0] || !/^\d/.test(old)) return false;
    this.held.set(source, pad);
    if (this.sticky) {
      if (this.selected === old) this.selected = pad;
    } else if (this.pending) this.pending.stop = this.effective();
    return true;
  }
  private effective() {
    if (this.sticky) return this.selected ?? '0';
    // In these positions a higher finger always stops at least as far up
    // the string. For two placements on one finger prefer the latest contact.
    let stop = '0';
    for (const pad of this.held.values()) {
      if (/^\d/.test(pad) && pad[0]! >= stop[0]!) stop = pad;
    }
    return stop;
  }
  /** Prospective attack, without opening or consuming the settling window. */
  preview(string: string) { return stopCode(string, this.effective(), this.position); }
  /** Show each stop in isolation on the most recently held string. */
  previewFinger(placement: string) {
    let string: string | undefined;
    for (const pad of this.held.values()) if (/^[A-G]$/.test(pad)) string = pad;
    return string && stopCode(string, placement, this.position);
  }
  private commit() {
    const attack = this.pending;
    if (!attack) return;
    clearTimeout(attack.timer);
    this.pending = undefined;
    // Relay games read the physical onset synchronously during submission.
    this.submit(stopCode(attack.string, attack.stop, attack.position), attack.token, attack.action);
    this.attackStart = undefined;
  }
  down(source: string, pad: string) {
    if (this.held.has(source)) return;
    this.held.set(source, pad);
    if (/^\d/.test(pad)) {
      if (this.sticky) this.selected = this.selected === pad ? undefined : pad;
      else if (this.pending) this.pending.stop = this.effective();
      return;
    }
    const token = this.token;
    if (!token || this.locked) return;
    // A second deliberate attack closes the first window. Never transfer
    // that second attack to a question the player hadn't yet seen.
    this.commit();
    if (this.locked || token.session !== this.token?.session || token.prompt !== this.token.prompt || !this.held.has(source)) return;
    this.attackStart = performance.now();
    const action = source.startsWith('key:') ? 'keys' : this.sticky ? 'sticky' : 'pads';
    this.pending = { token, action, string: pad, stop: this.effective(), position: this.position,
      timer: setTimeout(() => this.commit(), STRING_SETTLE_MS) };
    this.selected = undefined;
  }
  // A short tap still sounds, even if both hands lift before settlement.
  up(source: string) { this.held.delete(source); }
}

export function stringInput(chart: HandChart, submit: Submit, released?: () => void) {
  const gestures = new StringGestures(submit);
  const node = el('div', 'string-input');
  const stops = el('div', 'string-stops'), strings = el('div', 'string-attacks');
  const actions = el('div', 'string-actions ui-controls');
  node.append(stops, strings, actions);
  stops.setAttribute('role', 'group');
  stops.setAttribute('aria-label', 'Hold a finger, or leave all up for open');
  strings.setAttribute('role', 'group');
  strings.setAttribute('aria-label', 'Play a string');
  const pads = new Map<HTMLButtonElement, string>();
  const shortcuts = new Map<string, string>();
  const pointers = new Map<number, HTMLButtonElement>();
  let enabled = false;
  let observer: (() => void) | undefined;
  let axis: Point = [0,1];
  let preview: ((button: HTMLButtonElement, code: string | undefined) => void) | undefined;

  function draw() {
    for (const [b, pad] of pads) {
      if (preview && b.parentNode === strings) preview(b, gestures.preview(pad));
      const active = b.classList.contains('string-stop')
        ? gestures.placement(pad) : undefined;
      b.setAttribute('aria-pressed', String(!!active || gestures.pressed(pad)));
      if (b.classList.contains('string-stop')) {
        preview?.(b, gestures.previewFinger(active ?? pad));
        b.firstElementChild!.textContent = (active ?? pad).replace('-', '−');
        // Explorer shows every variant on the pad, so its central key stays fixed.
        b.dataset.active = active ?? '';
        if (!preview) b.lastElementChild!.textContent = placementKey(active ?? pad).toUpperCase();
      }
    }
    observer?.();
  }
  function reset() {
    gestures.reset();
    const held = [...pointers];
    pointers.clear();
    for (const [id, b] of held) if (b.hasPointerCapture(id)) b.releasePointerCapture(id);
    draw();
    if (held.length) released?.();
  }
  function addPad(group: HTMLElement, pad: string, key: string, label: string) {
    const b = button('');
    b.className = group === stops ? 'string-stop' : 'string-attack';
    b.disabled = true;
    b.append(el('span', '', pad.replace('-', '−')), el('kbd', '', key.toUpperCase()));
    b.setAttribute('aria-label', label);
    b.setAttribute('aria-keyshortcuts', key.toUpperCase());
    b.addEventListener('contextmenu', e => e.preventDefault());
    function locate(e: PointerEvent, previous?: string) {
      if (group !== stops || pad.length !== 1) return pad;
      const rect = b.getBoundingClientRect();
      return projectedStop(pad,e.clientX-rect.left-rect.width/2,e.clientY-rect.top-rect.height/2,
        axis,rect.height,chart.placements!,previous);
    }
    b.addEventListener('pointermove', e => {
      if (pointers.get(e.pointerId) !== b || group !== stops) return;
      const value = locate(e, gestures.placement(pad));
      if (gestures.move('pointer:' + e.pointerId,value)) draw();
    });
    b.addEventListener('pointerdown', e => {
      if (!enabled || e.button !== 0 || e.pointerType === 'touch' && Math.max(e.width,e.height) >= PALM_PX) return;
      e.preventDefault();
      b.setPointerCapture(e.pointerId);
      pointers.set(e.pointerId, b);
      gestures.down('pointer:' + e.pointerId, locate(e));
      draw();
    });
    const release = (e: PointerEvent) => {
      if (!pointers.has(e.pointerId)) return;
      if (e.type !== 'pointerup') return reset();
      pointers.delete(e.pointerId);
      gestures.up('pointer:' + e.pointerId);
      draw();
      if (!pointers.size) released?.();
    };
    b.addEventListener('pointerup', release);
    b.addEventListener('pointercancel', release);
    b.addEventListener('lostpointercapture', release);
    // Assistive activation has no pointerdown. Native keyboard activations
    // are already prevented by keydown, including auto-repeat.
    b.addEventListener('click', e => {
      if (!enabled || e.detail) return;
      gestures.down('click', pad);
      gestures.up('click');
      draw();
    });
    pads.set(b, pad);
    shortcuts.set(key, pad);
    group.append(b);
    return b;
  }
  // Focus the ordinary stops first when returning from calibration.
  const ordered = [...chart.placements ?? []].sort((a,b) => a.length-b.length);
  for (const pad of ordered) {
    const shift = pad.endsWith('-') ? 'low' : pad.endsWith('+') ? 'high' : 'normal';
    const b = addPad(stops, pad, placementKey(pad), 'Finger ' + pad[0] + ', ' + shift);
    Object.assign(b.dataset, { placement: pad, finger: pad[0], shift });
    if (shift !== 'normal') b.className = 'string-alternate';
    else {
      const variants = chart.placements!.filter(p => p[0] === pad && p !== pad);
      b.setAttribute('aria-description', variants.map(p => (p.endsWith('-') ? 'Low above' : 'High below') +
        ' (' + placementKey(p).toUpperCase() + ')').join('. '));
    }
  }
  chart.strings?.forEach((pad, i) => {
    addPad(strings, pad, stringKeys[i]!, 'Play ' + pad + ' string').dataset.string = pad;
  });
  const sticky = button('Sticky fingers', () => {
    gestures.sticky = !gestures.sticky;
    sticky.setAttribute('aria-pressed', String(gestures.sticky));
    reset();
  });
  sticky.className = 'ui-control string-sticky';
  sticky.setAttribute('aria-pressed', 'false');
  sticky.setAttribute('aria-description', 'Select a finger, then play one string. Select the same finger again to clear it.');
  actions.append(sticky);
  if (chart.instrument === 'double-bass') {
    gestures.position = 'first';
    const position = select([{value: 'first', label: 'First position'}, {value: 'half', label: 'Half position'}], value => {
      gestures.position = value === 'half' ? 'half' : 'first';
      draw();
      // Letter shortcuts are suppressed on native selects while they have focus.
      stops.querySelector('button')?.focus({ preventScroll: true });
    });
    position.className = 'ui-field string-position';
    position.setAttribute('aria-label', 'Bass hand position');
    actions.append(position);
  }
  draw();
  const visibility = () => { if (document.hidden) reset(); };
  document.addEventListener('visibilitychange', visibility);
  window.addEventListener('blur', reset);
  window.addEventListener('resize', reset);
  return {
    node, stops, strings, actions, reset,
    orient(value: Point) { axis = value; },
    observe(callback: () => void) { observer = callback; },
    preview(string: string) { return gestures.preview(string); },
    showPitches(render: NonNullable<typeof preview>) { preview = render; draw(); },
    get contact() { return pointers.size > 0; },
    get attackStart() { return gestures.attackStart; },
    update(token: PromptToken, locked: boolean) { gestures.update(token, locked); draw(); },
    enable(value: boolean) {
      if (enabled === value) return;
      enabled = value;
      if (!enabled) reset();
      for (const b of pads.keys()) b.disabled = !enabled;
    },
    keydown(e: KeyboardEvent) {
      if (!enabled || e.ctrlKey || e.metaKey || e.altKey || e.target instanceof HTMLSelectElement) return false;
      const pad = e.key === ' ' || e.key === 'Enter' ? pads.get(e.target as HTMLButtonElement) : shortcuts.get(e.key.toLowerCase());
      if (!pad) return false;
      e.preventDefault();
      if (!e.repeat) {
        gestures.down('key:' + (e.code || e.key), pad);
        draw();
      }
      return true;
    },
    keyup(e: KeyboardEvent) { gestures.up('key:' + (e.code || e.key)); draw(); },
    dispose() {
      window.removeEventListener('blur', reset);
      window.removeEventListener('resize', reset);
      observer = undefined;
      document.removeEventListener('visibilitychange', visibility);
      reset();
    },
  };
}
