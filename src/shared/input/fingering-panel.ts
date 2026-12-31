import { discoverStop } from './string-discovery.ts';
import type { StringAction } from './string-input.ts';
import { fitStrings, stringSurface } from './string-surface.ts';
import { markHandControl } from './hand-icon.ts';
import { handDock } from './hand-dock.ts';
import { automatic, handStepDone, readFit, type Bounds, type Fit } from './hand-geometry.ts';
import { moveHand, type Way } from './hand-mover.ts';
import { device } from './hand-stage.ts';
import { fingerArrangement, type FingerPosition, type FingerSize } from './finger-arrangement.ts';
import { fingeringInput } from './fingering-input.ts';
import { arrangementDirection } from './valve-arrangement.ts';
import { fingerSpacing, spacingPresets } from './fingering-layout.ts';
import type { FingerSpacing, HandChart } from './fingering-layout.ts';
import { FingeringPolicy, type FingeringTiming, type OpenWait } from './fingering-policy.ts';
import { button, el } from '../ui/components.ts';
import { fingerHeld, type FingeringCode } from './fingering-code.ts';
import type { PromptToken } from './fingering-policy.ts';

/** Hosts supply prompt identity and scoring. No note pool or pitch data enters this surface. */
export function createFingeringPanel(node: HTMLElement, options: {
  enabled?: boolean;
  disableFingeringWhenLocked?: boolean;
  active(): boolean;
  paused(): boolean;
  locked(): boolean;
  instrument(): string;
  submit(code: FingeringCode, token: PromptToken, action?: StringAction): void;
  /** Unscored hosts can follow the physical hand without arming a prompt. */
  live?: (code: FingeringCode, intentional: boolean) => void;
  timing?: FingeringTiming;
  openWait?: OpenWait;
  /** Hold the activity while a hand is being placed. Returns the way back. */
  beforeFit?: () => () => void;
  /** For hosts whose other hand plays too. Fit my hand goes on to it, and it calls `resume` when it is placed. */
  otherHand?: (resume: () => void) => void;
}) {
  let strings: ReturnType<typeof stringSurface> | undefined;
  function reset() {
    if (strings) strings.input.reset();
    else { fingers.reset(); policy.cancel(); }
  }
  const policy = new FingeringPolicy(options.submit, options.timing, options.openWait);
  let configuration: HandChart | undefined;
  let fingers = fingeringInput([], (code, intentional) => policy.change(code, intentional));
  const fingeringPanel = el('div', 'fingering-panel'); fingeringPanel.hidden = true;
  const open = el('button', 'control fingering-open', 'Open (Space)'); open.type = 'button'; open.setAttribute('aria-keyshortcuts','Space');
  open.setAttribute('aria-label','Open (Space)');
  open.replaceChildren('Open',el('small','','Space'));
  function playOpen() {
    if (!options.live) return policy.open();
    fingers.reset();
    options.live(fingers.code,true);
  }
  open.addEventListener('click', playOpen);
  open.addEventListener('keydown', e => { if (e.repeat && (e.key === ' ' || e.key === 'Enter')) e.preventDefault(); });
  const side = el('p','muted horn-side','F side'); side.hidden = true;
  let invalidate: (() => void) | undefined;
  const dock = handDock();
  let activeScaleKey = '';
  let selectedScale: FingerSize = { x: 1, y: 1 };
  const scales = new Map<string, FingerSize>();
  let selectedPosition: FingerPosition = { x: 0.5, y: 0.5 };
  const handPositions = new Map<string, FingerPosition>();
  const handPositionKey = () => activeScaleKey.replace('finger-scale:', 'finger-position:');
  const scaleKey = () => `tunotes:finger-scale:${orientation.matches ? 'landscape' : 'portrait'}`;
  const held = () => fingers.contact;
  let arrangement = fingerArrangement(fingers.node, held);

  // ---- Resting a hand. One way in, for every activity.
  let placing: ReturnType<typeof moveHand> | undefined;
  const moveButton = button('Fit my hand', () => startPlacing(options.beforeFit?.() ?? (() => {})));
  moveButton.classList.add('move-hand');
  markHandControl(moveButton);
  // Reaching for the button must not let a held fingering settle into an answer.
  moveButton.addEventListener('pointerdown', reset);
  function startPlacing(resume: () => void, first = false) {
    if (!configuration || placing || (strings?.input.contact ?? fingers.contact)) return resume();
    reset();
    if (strings) {
      placing = fitStrings(configuration, {
        home: node.closest<HTMLElement>('dialog[open], #home') ?? document.body,
        first, bounds: () => strings?.bounds,
        finish() {
          placing = undefined;
          invalidate?.(); resume();
          if ([document.body, strings?.move].includes(document.activeElement as HTMLButtonElement)) focus();
        },
      });
      return;
    }
    placing = moveHand(configuration, {
      home: node.closest<HTMLElement>('#home') ?? document.body, first, bounds: () => dock.bounds, forget, more: !!options.otherHand,
      current: b => dock.fit ?? readFit(configuration!,b) ?? earlier(b) ?? automatic(configuration!,b),
      finish(kept) {
        placing = undefined;
        loadLayout(); if (dock.active) invalidate?.();
        if (kept && options.otherHand && !interrupting) return options.otherHand(resume);
        resume();
        // The way in may be further down a long game. Show the question again, then as many pads as fit.
        if (!dock.active) { node.parentElement?.scrollIntoView({ block: 'start' }); fingers.node.scrollIntoView({ block: 'nearest' }); }
        // Back to the pads, unless the activity has somewhere better.
        if ([document.body,moveButton].includes(document.activeElement as HTMLButtonElement)) focus();
      },
    });
  }
  /**
   * The first time an instrument is played this way up, before any clock starts. False when a hand was already placed,
   * skipped or set up with the earlier tools. The activity underneath should already be laid out, so the pads shown are
   * the pads played.
   */
  let interrupting = false;
  function placeFirst(begin: () => void, placement?: string) {
    function tryStop() {
      if (interrupting || !placement || !configuration || !strings) return false;
      placing = discoverStop(configuration, placement, node.closest('#home') ?? document.body,
        () => strings?.bounds, () => { placing = undefined; begin(); });
      return !!placing;
    }
    const b = device();
    if (!configuration || !placing && (handStepDone(configuration,b) || !strings && earlier(b))) return tryStop();
    if (!placing) startPlacing(() => { if (!tryStop()) begin(); },true);
    return true;
  }
  /** A side, order or smaller size from the earlier panel tools. */
  function earlier(b: Pick<Bounds, 'width' | 'height' | 'touch'>): Fit | undefined {
    const scale = Math.min(selectedScale.x,selectedScale.y);
    if (!configuration || position === 'bottom' && !flipped && scale >= 1) return;
    const auto = automatic(configuration,b as Bounds);
    return { ...auto, edge: position, flip: flipped, size: Math.max(48,Math.min(124,auto.size * Math.min(1,scale))) };
  }
  /** The activity is going away or needs the screen. A hand already placed is kept. `quiet` leaves the activity held. */
  function stopPlacing(quiet = false) {
    const now = placing; if (!now) return;
    placing = undefined; interrupting = true;
    try { now.close(true,!quiet); } finally { interrupting = false; }
    if (quiet && !strings && !dock.active && configuration) loadLayout();
  }
  // Runs before the activity's own pause, so what it pauses is the activity as the student left it.
  const classPause = () => stopPlacing();
  if (options.enabled) window.addEventListener('class-pause', classPause, true);
  function focus() {
    const fit = strings?.move ?? moveButton;
    const pads = strings?.input.node ?? fingers.node;
    (options.paused() ? fit : pads.querySelector('button'))?.focus({ preventScroll: true });
  }
  function syncFingeringControls() {
    const locked = options.locked();
    const suspended = options.paused();
    (strings?.input ?? fingers).enable(options.active() && !suspended && !(locked && options.disableFingeringWhenLocked));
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
    if (strings || fingeringPanel.hidden || dock.active || fingers.contact) return;
    loadLayout();
  };
  if (options.enabled) orientation.addEventListener('change', orientationChanged);
  const fingeringActions = el('div','fingering-actions'); fingeringActions.append(side,open,moveButton);
  fingeringPanel.append(fingers.node, fingeringActions);

  function configure(config?: HandChart) {
    if (configuration !== config) {
      stopPlacing(true); dock.clear(); arrangement.dispose(); reset();
      const previous = strings?.input.node ?? fingers.node;
      strings?.input.dispose();
      strings = undefined;
      configuration = config;
      if (config?.placements) fingeringActions.remove();
      else if (!fingeringActions.parentElement) fingeringPanel.append(fingeringActions);
      if (config?.placements) {
        strings = stringSurface(config, options.submit, () => startPlacing(options.beforeFit?.() ?? (() => {})), () => invalidate?.());
        previous.replaceWith(strings.input.node);
        return;
      }
      fingers = fingeringInput(config?.fingers ?? [], (code, intentional) => {
        if (options.live) options.live(code,intentional);
        else policy.change(code,intentional);
        side.textContent = fingerHeld(code, 'leftThumb') ? 'B♭ side — trigger held' : 'F side';
      }, config?.thumb, () => {
        invalidate?.();
        if (!dock.active) {
          if (activeScaleKey !== scaleKey()) loadLayout();
          else arrangement.update(selectedScale, fingerSpacing[selectedSpacing], selectedPosition);
        }
      });
      previous.replaceWith(fingers.node);
      arrangement = fingerArrangement(fingers.node, held);
      fingers.node.dataset.instrument = config?.instrument ?? '';
      fingers.node.dataset.hand = config?.hand ?? 'right';
      fingers.node.dataset.control = config?.control ?? 'valve';
      loadLayout();
      side.hidden = config?.instrument !== 'horn-f';
    }
  }
  return {
    /** `keepEarlier` also honors a side or order from the older panel tools. */
    dock(bounds?: Bounds, schedule?: () => void, keepEarlier = false) {
      invalidate = schedule;
      if (strings) {
        const result = strings.dock(options.active() ? bounds : undefined);
        if (result) node.dataset.gripPosition = result.edge;
        placing?.refit();
        return result;
      }
      if (bounds && schedule && configuration && options.active()) {
        if (!fingers.contact && activeScaleKey !== scaleKey()) loadLayout();
        const result = dock.layout(configuration,fingers,bounds,keepEarlier ? earlier(bounds) : undefined);
        if (result && node.dataset.gripPosition !== result.edge) node.dataset.gripPosition = result.edge;
        placing?.refit();
        return result;
      }
      if (dock.active) { dock.clear(); loadLayout(); }
    },
    node: fingeringPanel, configure, reset,
    placeFirst,
    fit() { startPlacing(() => {}); },
    /** The round behind the hand screen is gone. */
    stopPlacing() { stopPlacing(true); },
    update(...args: Parameters<FingeringPolicy['update']>) {
      if (strings) strings.input.update(args[0], args[1]);
      else policy.update(...args);
    },
    stringPreview(string: string) { return strings?.input.preview(string); },
    observeStrings(callback: () => void) { strings?.input.observe(callback); },
    stringDirection(placement: string) { return strings?.direction(placement); },
    stringExercise(placements: readonly string[]) { strings?.exercise(placements); },
    get stringActions() { return strings?.input.actions; },
    get attackStart() { return strings ? strings.input.attackStart : policy.attackStart; },
    sync() {
      const active = options.active();
      fingeringPanel.hidden = !active;
      if (!active) stopPlacing(true);
      else if (!strings && !dock.active && !fingers.contact && activeScaleKey !== scaleKey()) loadLayout();
      syncFingeringControls();
    },
    focus,
    keydown(event: KeyboardEvent) {
      if (strings) return strings.input.keydown(event);
      // Space is the flashcard Open action even when a valve has focus.
      // Leave unrelated buttons (Pause, Finish, etc.) their native activation.
      const button = event.target instanceof HTMLElement ? event.target.closest('button') : null;
      if (event.key === ' ' && (!button || button === open || fingers.node.contains(button))) {
        event.preventDefault();
        if (!event.repeat) playOpen();
        return true;
      }
      return fingers.keydown(event);
    },
    keyup(event: KeyboardEvent) { (strings?.input ?? fingers).keyup(event); },
    dispose() {
      stopPlacing(true); invalidate = undefined; dock.clear(); reset(); strings?.input.dispose(); arrangement.dispose();
      window.removeEventListener('class-pause', classPause, true);
      orientation.removeEventListener('change', orientationChanged);
    },
  };
}
