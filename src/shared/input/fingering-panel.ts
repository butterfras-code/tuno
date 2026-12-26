import { handDock, fitInPanel } from './hand-dock.ts';
import { automatic, readFit, type Bounds, type Fit } from './hand-geometry.ts';
import { moveHand, type Way } from './hand-mover.ts';
import { device } from './hand-stage.ts';
import { fingerArrangement, type FingerPosition, type FingerSize } from './finger-arrangement.ts';
import { fingeringInput } from './fingering-input.ts';
import { arrangementDirection } from './valve-arrangement.ts';
import { fingerSpacing, spacingPresets } from './fingering-layout.ts';
import type { FingerSpacing, HandChart } from './fingering-layout.ts';
import { FingeringPolicy, type FingeringTiming, type OpenWait } from './fingering-policy.ts';
import { button, el } from '../ui/components.ts';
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
  /** Hold the activity while a hand is being placed. Returns the way back. */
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
  let invalidate: (() => void) | undefined;
  let personal: Fit | undefined;
  const dock = handDock();
  let activeScaleKey = '';
  let selectedScale: FingerSize = { x: 1, y: 1 };
  const scales = new Map<string, FingerSize>();
  let selectedPosition: FingerPosition = { x: 0.5, y: 0.5 };
  const handPositions = new Map<string, FingerPosition>();
  const handPositionKey = () => activeScaleKey.replace('finger-scale:', 'finger-position:');
  const scaleKey = () => `tunotes:finger-scale:${orientation.matches ? 'landscape' : 'portrait'}`;
  let arrangement = fingerArrangement(fingers.node, custom);
  function custom(rect: DOMRect) {
    if (fingers.contact) return true;
    if (personal && configuration) return fitInPanel(fingers.node,configuration,personal,rect);
    return fingers.node.hasAttribute('data-personal');
  }

  // ---- Resting a hand. One way in, for every activity.
  let placing: ReturnType<typeof moveHand> | undefined, allowed = true;
  const moveButton = button('Move my hand', () => startPlacing(options.beforeFit?.() ?? (() => {})));
  moveButton.classList.add('move-hand');
  // Reaching for the button must not let a held fingering settle into an answer.
  moveButton.addEventListener('pointerdown', reset);
  const tip = fingeringStartTip(interaction, startPlacing);
  function startPlacing(resume: () => void) {
    if (!configuration || placing || fingers.contact || !allowed) return resume();
    reset();
    placing = moveHand(configuration, {
      home: node.closest<HTMLElement>('#home') ?? document.body, bounds: () => dock.bounds, forget,
      current: b => dock.fit ?? personal ?? readFit(configuration!,b) ?? { ...automatic(configuration!,b), edge: position, flip: flipped },
      finish() {
        placing = undefined;
        if (dock.active) invalidate?.(); else loadLayout();
        resume();
        // The way in may be further down a long game. Show the question again, then as many pads as fit.
        if (!dock.active) { node.parentElement?.scrollIntoView({ block: 'start' }); fingers.node.scrollIntoView({ block: 'nearest' }); }
        // Back to the pads, unless the activity has somewhere better.
        if ([document.body,moveButton].includes(document.activeElement as HTMLButtonElement)) focus();
      },
    });
  }
  /** The activity is going away or needs the screen. A hand already placed is kept. `quiet` leaves the activity held. */
  function stopPlacing(quiet = false) {
    const now = placing; if (!now) return;
    placing = undefined; now.close(true,!quiet);
    if (quiet && !dock.active && configuration) loadLayout();
  }
  // Runs before the activity's own pause, so what it pauses is the activity as the student left it.
  const classPause = () => stopPlacing();
  if (options.enabled) window.addEventListener('class-pause', classPause, true);
  function focus() { (options.paused() ? moveButton : fingers.node.querySelector('button'))?.focus({ preventScroll: true }); }
  function syncFingeringControls() {
    const locked = options.locked();
    const suspended = options.paused();
    fingers.enable(options.active() && !suspended && !(locked && options.disableFingeringWhenLocked));
    open.disabled = locked || suspended;
  }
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
  function applyLayout() {
    node.dataset.gripPosition = position;
    fingers.node.style.setProperty('--direction', String(arrangementDirection(configuration?.control === 'finger' ? 'strings' : configuration?.instrument === 'horn-f' ? 'horn' : 'brass', position)));
    fingers.node.dataset.flipped = String(flipped);
    fingers.node.dataset.spacing = selectedSpacing;
    fingers.node.style.setProperty('--finger-spacing', `${fingerSpacing[selectedSpacing]}px`);
    arrangement.update(selectedScale, fingerSpacing[selectedSpacing], selectedPosition);
    node.dataset.handScale = String(Math.min(selectedScale.x, selectedScale.y));
  }
  const positions: readonly Position[] = ['left', 'bottom', 'right'];
  function loadLayout() {
    activeScaleKey = scaleKey();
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
    if (personal) { position = personal.from ?? personal.edge; flipped = personal.flip; }
    applyLayout();
  }
  /** Automatic again, this way up. Layouts from the earlier panel tools go too. */
  function forget(way: Way) {
    const other = (key: string) => key.replace(/(portrait|landscape)$/, way);
    const grip = other(layoutKey()), scale = other(scaleKey()), place = scale.replace('finger-scale:','finger-position:');
    layouts.set(grip,{ position: 'bottom' }); scales.set(scale,{ x: 1, y: 1 }); handPositions.set(place,{ x: 0.5, y: 0.5 });
    const flips = positions.map(side => `tunotes:arrangement-v2:${options.instrument()}:${side}:${way}`);
    for (const key of flips) overrides.set(key,false);
    try {
      localStorage.setItem(grip,JSON.stringify({ position: 'bottom' })); localStorage.setItem(scale,JSON.stringify({ x: 1, y: 1 })); localStorage.setItem(place,JSON.stringify({ x: 0.5, y: 0.5 }));
      for (const key of flips) localStorage.removeItem(key);
    } catch { /* Session-only preferences. */ }
  }
  const orientationChanged = () => {
    if (fingeringPanel.hidden || dock.active || fingers.contact) return;
    loadLayout();
  };
  if (options.enabled) orientation.addEventListener('change', orientationChanged);
  const fingeringActions = el('div','fingering-actions'); fingeringActions.append(side,open,moveButton);
  fingeringPanel.append(fingers.node, fingeringActions);

  function configure(config?: HandChart) {
    if (configuration !== config) {
      stopPlacing(true); dock.clear(); arrangement.dispose(); configuration = config;
      const previous = fingers.node;
      fingers = fingeringInput(config?.fingers ?? [], (code, intentional) => {
        policy.change(code,intentional);
        side.textContent = fingerHeld(code, 'leftThumb') ? 'B♭ side — trigger held' : 'F side';
      }, config?.thumb, () => {
        invalidate?.();
        if (!dock.active) {
          if (activeScaleKey !== scaleKey()) loadLayout();
          else arrangement.update(selectedScale, fingerSpacing[selectedSpacing], selectedPosition);
        }
      });
      previous.replaceWith(fingers.node);
      arrangement = fingerArrangement(fingers.node, custom);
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
        const result = dock.layout(configuration,fingers,bounds);
        if (result && node.dataset.gripPosition !== result.edge) node.dataset.gripPosition = result.edge;
        placing?.refit();
        return result;
      }
      if (dock.active) { dock.clear(); loadLayout(); }
    },
    node: fingeringPanel, configure, reset,
    showTip: tip.show,
    /** The round behind the tip or the hand screen is gone. */
    closeTip() { tip.close(); stopPlacing(true); },
    /** False while something on this screen must not be covered. */
    allowPlacing(value: boolean) { if (value !== allowed) { allowed = value; moveButton.disabled = !value; if (!value) stopPlacing(); } },
    update: policy.update.bind(policy),
    get attackStart() { return policy.attackStart; },
    sync() {
      const active = options.active();
      fingeringPanel.hidden = !active;
      if (!active) stopPlacing(true);
      else if (!dock.active && !fingers.contact && activeScaleKey !== scaleKey()) loadLayout();
      syncFingeringControls();
    },
    focus,
    keydown(event: KeyboardEvent) {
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
      stopPlacing(true); invalidate = undefined; dock.clear(); tip.close(); reset(); arrangement.dispose();
      window.removeEventListener('class-pause', classPause, true);
      orientation.removeEventListener('change', orientationChanged);
    },
  };
}
