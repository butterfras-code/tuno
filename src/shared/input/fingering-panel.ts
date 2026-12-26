import { handDock, fitInPanel, device } from './hand-dock.ts';
import { readFit, type Bounds, type Fit } from './hand-geometry.ts';
import { fingeringResize, type FingerPosition, type FingerSize } from './fingering-resize.ts';
import { fingeringInput } from './fingering-input.ts';
import { arrangementDirection } from './valve-arrangement.ts';
import { fingerSpacing, spacingPresets } from './fingering-layout.ts';
import type { FingerSpacing, HandChart } from './fingering-layout.ts';
import { FingeringPolicy, type FingeringTiming, type OpenWait } from './fingering-policy.ts';
import { el } from '../ui/components.ts';
import { fingeringStartTip } from './fingering-start-tip.ts';
import { fingerHeld, type FingeringCode } from './fingering-code.ts';
import type { PromptToken } from './fingering-policy.ts';

/** Hosts supply prompt identity and scoring. No note pool or pitch data enters this surface. */
export function createFingeringPanel(node: HTMLElement, interaction: HTMLElement, options: {
  enabled?: boolean;
  disableFingeringWhenLocked?: boolean;
  active(): boolean;
  paused(): boolean;
  locked(): boolean;
  instrument(): string;
  submit(code: FingeringCode, token: PromptToken): void;
  timing?: FingeringTiming;
  openWait?: OpenWait;
  beforeFit?: () => () => void;
}) {
  function reset() { fingers.reset(); policy.cancel(); }
  const policy = new FingeringPolicy(options.submit, options.timing, options.openWait);
  let configuration: HandChart | undefined;
  let fingers = fingeringInput([], (code, intentional) => policy.change(code, intentional));
  const fingeringPanel = el('div', 'fingering-panel'); fingeringPanel.hidden = true;
  const open = el('button', 'control fingering-open', 'Open (Space)'); open.type = 'button'; open.setAttribute('aria-keyshortcuts','Space');
  open.addEventListener('click', () => policy.open());
  open.addEventListener('keydown', e => { if (e.repeat && (e.key === ' ' || e.key === 'Enter')) e.preventDefault(); });
  const side = el('p','muted horn-side','F side'); side.hidden = true;
  const move = el('button', 'control fingering-move', 'Move Panel'); move.type = 'button';
  const flip = el('button', 'control fingering-flip'); flip.type = 'button';
  const flipIcon = el('span', 'fingering-tool-icon', '⇄');
  flipIcon.setAttribute('aria-hidden', 'true');
  flip.append(flipIcon);
  const resize = el('button', 'control fingering-resize'); resize.type = 'button';
  const resizeLabel = el('span', '', 'Adjust Input'), doneLabel = el('span', '', 'Done');
  doneLabel.hidden = true; resize.append(resizeLabel, doneLabel);
  const hints = el('div','fingering-edit-hints');
  for (const [symbol, label] of [['✥','Drag to move'], ['↘','Drag to resize']] as const) {
    const hint = el('span'), icon = el('b','',symbol);
    icon.setAttribute('aria-hidden','true');
    hint.append(icon,document.createTextNode(label)); hints.append(hint);
  }
  hints.hidden = true;
  let invalidate: (() => void) | undefined;
  let personal: Fit | undefined;
  const dock = handDock(() => {
    reset();
    return options.beforeFit?.() ?? (() => {});
  });
  const tip = fingeringStartTip(interaction,fingeringPanel,active => {
    if (dock.active) {
      if (active) { tip.finish(); dock.control.click(); }
      return;
    }
    hints.hidden = !active;
    doneLabel.textContent = active ? 'Done & play' : 'Done';
    editSize(active);
  });
  const layoutTools = el('div', 'fingering-layout-tools'); layoutTools.append(move, resize);
  const restore = el('button', 'control fingering-restore', '↺'); restore.type = 'button'; restore.hidden = true;
  restore.setAttribute('aria-label', 'Reset arrangement'); restore.title = 'Reset arrangement';
  flip.style.visibility = 'hidden';
  let resizing = false, activeScaleKey = '';
  let selectedScale: FingerSize = { x: 1, y: 1 };
  const scales = new Map<string, FingerSize>();
  let selectedPosition: FingerPosition = { x: 0.5, y: 0.5 };
  const handPositions = new Map<string, FingerPosition>();
  const handPositionKey = () => activeScaleKey.replace('finger-scale:', 'finger-position:');
  const scaleKey = () => `tunotes:finger-scale:${orientation.matches ? 'landscape' : 'portrait'}`;
  function changeScale(value: FingerSize, commit: boolean, position: FingerPosition) {
    selectedPosition = { ...position }; handPositions.set(handPositionKey(), selectedPosition);
    selectedScale = value; scales.set(activeScaleKey, value);
    node.dataset.handScale = String(Math.min(value.x, value.y));
    if (commit) try { localStorage.setItem(activeScaleKey, JSON.stringify(value)); localStorage.setItem(handPositionKey(), JSON.stringify(position)); } catch { /* Session-only size and position. */ }
  }
  let resizer = fingeringResize(fingers.node, changeScale);
  resizer.outline.append(flip, restore);
  function syncFingeringControls() {
    const locked = options.locked();
    const suspended = options.paused() || resizing;
    fingers.enable(options.active() && !suspended && !(locked && options.disableFingeringWhenLocked));
    open.disabled = locked || suspended;
  }
  function editSize(value: boolean) {
    if (value) { personal = undefined; fingers.node.removeAttribute('data-personal'); }
    reset(); resizing = value; restore.hidden = !value;
    flip.style.visibility = value ? 'visible' : 'hidden';
    resizeLabel.hidden = value;
    doneLabel.hidden = !value;
    resize.setAttribute('aria-pressed', String(value));
    resizer.edit(value);
    syncFingeringControls();
  }
  function finishAdjustingInput() { if (resizing) editSize(false); }
  resize.setAttribute('aria-pressed', 'false');
  resize.addEventListener('click', () => tip.adjusting ? tip.finish() : editSize(!resizing));
  type Position = 'left' | 'bottom' | 'right';
  let position: Position = 'bottom', flipped = false;
  let selectedSpacing: FingerSpacing = 'regular';
  const spacingKey = 'tunotes:finger-spacing';
  let spacingLoaded = false;
  const layouts = new Map<string, { position: Position }>();
  const overrides = new Map<string, boolean>();
  const orientation = matchMedia('(orientation: landscape)');
  const layoutKey = () => `tunotes:grip:${orientation.matches ? 'landscape' : 'portrait'}`;
  const legacyKey = (key: string) => key.replace(/:(portrait|landscape)$/, `:${options.instrument()}:$1`);
  const overrideKey = () => `tunotes:arrangement-v2:${options.instrument()}:${position}:${orientation.matches ? 'landscape' : 'portrait'}`;
  function loadFlip() {
    const key = overrideKey();
    if (!overrides.has(key)) {
      let value = false;
      try { value = localStorage.getItem(key) === 'true'; } catch { /* Session-only preference. */ }
      overrides.set(key, value);
    }
    flipped = overrides.get(key)!;
  }
  function saveFlip(value: boolean) {
    flipped = value; overrides.set(overrideKey(), value);
    try {
      if (value) localStorage.setItem(overrideKey(), 'true');
      else localStorage.removeItem(overrideKey());
    } catch { /* Session-only preference. */ }
    applyLayout();
  }
  function applyLayout() {
    node.dataset.gripPosition = position;
    fingers.node.style.setProperty('--direction', String(arrangementDirection(configuration?.control === 'finger' ? 'strings' : configuration?.instrument === 'horn-f' ? 'horn' : 'brass', position)));
    fingers.node.dataset.flipped = String(flipped);
    fingers.node.dataset.spacing = selectedSpacing;
    fingers.node.style.setProperty('--finger-spacing', `${fingerSpacing[selectedSpacing]}px`);
    resizer.update(selectedScale, fingerSpacing[selectedSpacing], selectedPosition);
    node.dataset.handScale = String(Math.min(selectedScale.x, selectedScale.y));
    const next = positions[(positions.indexOf(position) + 1) % positions.length]!;
    move.setAttribute('aria-label', `Move Panel: ${position}. Move to ${next}`);
    move.title = `Input on ${position}; move to ${next}`;
    flip.setAttribute('aria-label', 'Flip finger order');
    flip.setAttribute('aria-pressed', String(flipped));
    flip.title = 'Reverse finger order';
  }
  const positions: readonly Position[] = ['left', 'bottom', 'right'];
  function loadLayout() {
    editSize(false); activeScaleKey = scaleKey();
    selectedPosition = handPositions.get(handPositionKey()) ?? { x: 0.5, y: 0.5 };
    if (!handPositions.has(handPositionKey())) try {
      const value = JSON.parse(localStorage.getItem(handPositionKey()) ?? localStorage.getItem(legacyKey(handPositionKey())) ?? 'null');
      if (value && Number.isFinite(value.x) && Number.isFinite(value.y) && value.x >= 0 && value.x <= 1 && value.y >= 0 && value.y <= 1) selectedPosition = value;
    } catch { /* Session-only position. */ }
    selectedScale = scales.get(scaleKey()) ?? { x: 1, y: 1 };
    if (!scales.has(scaleKey())) try {
      const saved = JSON.parse(localStorage.getItem(scaleKey()) ?? localStorage.getItem(legacyKey(scaleKey())) ?? 'null');
      const value = typeof saved === 'number' ? { x: saved, y: saved } : saved;
      if (value && [value.x, value.y].every(axis => Number.isFinite(axis) && axis >= 0.75 && axis <= 20)) selectedScale = value;
    } catch { /* Session-only size. */ }
    const key = layoutKey();
    let saved = layouts.get(key);
    if (!saved) try {
      const shared = localStorage.getItem(key);
      const value = JSON.parse(shared ?? localStorage.getItem(legacyKey(key)) ?? 'null');
      if (value && positions.includes(value.position)) saved = { position: value.position };
    } catch { /* Session-only layout if storage is unavailable. */ }
    position = saved?.position ?? 'bottom';
    loadFlip();
    // Preserve the baseline of existing saved arrangements after removing the spacing tool.
    if (!spacingLoaded) try {
      const value = localStorage.getItem(spacingKey) ?? localStorage.getItem(`${spacingKey}:${options.instrument()}`);
      if (spacingPresets.includes(value as FingerSpacing)) selectedSpacing = value as FingerSpacing;
    } catch { /* Session-only spacing if storage is unavailable. */ }
    spacingLoaded = true;
    // Adopt the first loaded arrangement, then share it across instrument changes.
    // Cache defaults too, so unavailable storage cannot restore instrument-specific layouts.
    handPositions.set(handPositionKey(), selectedPosition);
    scales.set(activeScaleKey, selectedScale);
    layouts.set(key, { position });
    try {
      localStorage.setItem(handPositionKey(), JSON.stringify(selectedPosition));
      localStorage.setItem(activeScaleKey, JSON.stringify(selectedScale));
      localStorage.setItem(key, JSON.stringify({ position }));
      localStorage.setItem(spacingKey, selectedSpacing);
    } catch { /* Session-only preferences. */ }
    fingers.node.removeAttribute('data-personal');
    personal = configuration && readFit(configuration, device());
    // A spot carried over from the warm-up belongs to Practice's dock. Games keep their own panel.
    if (personal?.from === 'warm-up') personal = undefined;
    if (personal) { position = personal.edge; flipped = personal.flip; }
    applyLayout();
  }
  function saveLayout() {
    const value = { position }; layouts.set(layoutKey(), value);
    try { localStorage.setItem(layoutKey(), JSON.stringify(value)); } catch { /* Session-only preference. */ }
    applyLayout();
  }
  move.addEventListener('click', () => {
    personal = undefined; fingers.node.removeAttribute('data-personal');
    reset(); position = positions[(positions.indexOf(position) + 1) % positions.length]!; loadFlip(); saveLayout();
  });
  flip.addEventListener('click', () => { reset(); saveFlip(!flipped); });
  restore.addEventListener('click', () => { reset(); saveFlip(false); });
  for (const button of [move, flip, resize, restore]) button.addEventListener('pointerdown', () => reset());
  const orientationChanged = () => {
    if (fingeringPanel.hidden || dock.active || fingers.contact) return;
    loadLayout();
    if (tip.adjusting) editSize(true);
  };
  if (options.enabled) orientation.addEventListener('change', orientationChanged);
  const fingeringActions = el('div','fingering-actions'); fingeringActions.append(side,open,hints,layoutTools,dock.control);
  fingeringPanel.append(fingers.node, fingeringActions);

  function configure(config?: HandChart) {
    if (configuration !== config) {
      dock.clear(); editSize(false); resizer.dispose(); configuration = config;
      const previous = fingers.node;
      fingers = fingeringInput(config?.fingers ?? [], (code, intentional) => {
        policy.change(code,intentional);
        side.textContent = fingerHeld(code, 'leftThumb') ? 'B♭ side — trigger held' : 'F side';
      }, config?.thumb, () => {
        invalidate?.();
        if (!dock.active) {
          if (activeScaleKey !== scaleKey()) loadLayout();
          else resizer.update(selectedScale, fingerSpacing[selectedSpacing], selectedPosition);
        }
      });
      previous.replaceWith(fingers.node);
      resizer = fingeringResize(fingers.node, changeScale, rect => {
        if (fingers.contact) return true;
        if (personal && configuration) fitInPanel(fingers.node,configuration,personal,rect);
        return fingers.node.hasAttribute('data-personal');
      });
      resizer.outline.append(flip, restore);
      fingers.node.dataset.instrument = config?.instrument ?? '';
      fingers.node.dataset.hand = config?.hand ?? 'right';
      fingers.node.dataset.control = config?.control ?? 'valve';
      loadLayout();
      side.hidden = config?.instrument !== 'horn-f';
    }
  }
  return {
    dock(bounds?: Bounds, schedule?: () => void) {
      invalidate = schedule;
      if (bounds && schedule && configuration && options.active()) {
        const result = dock.layout(configuration,fingers,bounds,schedule);
        if (result && node.dataset.gripPosition !== result.edge) node.dataset.gripPosition = result.edge;
        return result;
      }
      if (dock.active) { dock.clear(); loadLayout(); }
    },
    node: fingeringPanel, configure, reset, tip, finishAdjustingInput,
    update: policy.update.bind(policy),
    get attackStart() { return policy.attackStart; },
    sync() {
      const active = options.active();
      fingeringPanel.hidden = !active;
      if (!active) finishAdjustingInput();
      else if (!dock.active && !fingers.contact && activeScaleKey !== scaleKey()) loadLayout();
      syncFingeringControls();
    },
    focus() { (options.paused() ? dock.active ? dock.control : resize : fingers.node.querySelector('button'))?.focus(); },
    keydown(event: KeyboardEvent) {
      if (resizing) {
        if (event.key === 'Escape') { event.preventDefault(); editSize(false); resize.focus(); return true; }
        if (event.target === resize || event.target === move || event.target === flip || event.target === restore) return false;
        if (event.key === ' ' || configuration?.fingers.some(f => f.key === event.key.toLowerCase())) { event.preventDefault(); return true; }
        return false;
      }
      // Space is the flashcard Open action even when a valve has focus.
      // Leave unrelated buttons (Pause, Finish, etc.) their native activation.
      const button = event.target instanceof HTMLElement ? event.target.closest('button') : null;
      if (event.key === ' ' && (!button || button === open || fingers.node.contains(button))) {
        event.preventDefault();
        if (!event.repeat) policy.open();
        return true;
      }
      return fingers.keydown(event);
    },
    keyup(event: KeyboardEvent) { fingers.keyup(event); },
    dispose() {
      invalidate = undefined; dock.clear(); tip.close(); reset(); resizer.dispose();
      orientation.removeEventListener('change', orientationChanged);
    },
  };
}
