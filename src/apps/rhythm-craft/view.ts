import { names as brandNames } from '../../shared/brand/names.ts';
import { activeRoom, namespace, type RhythmCraftResult, type View } from '../../shared/classroom/connection.ts';
import { buddyForm, buddyName, getBuddy, subscribeBuddy } from '../../shared/theme/buddy.ts';
import { getTheme, subscribeTheme } from '../../shared/theme/state.ts';
import { renderConstructionBuddy, type BuddyMood } from '../../official/apps/rhythm-craft/construction-buddy.ts';
import { craftPlaybackPlan, createCraftPlayer, playbackSeconds, TONE_SOUNDS } from './playback.ts';
import type { ToneSound } from '../../music/tone-sounds.ts';
import { add, compare, divide, fraction, toNumber } from '../../music/fraction.ts';
import type { Fraction } from '../../music/fraction.ts';
import { deriveScore } from '../../music/score.ts';
import type { WrittenType } from '../../music/written.ts';
import { button, el, field, select } from '../../shared/ui/components.ts';
import {
  BAR_GAP,
  BLUEPRINT_LEFT,
  MEASURE_SPAN,
  TOTAL_WIDTH,
  renderBlueprint,
  renderBlueprintKey,
  xForMeasureFraction,
} from './blueprint.ts';
import {
  STAFF_HEIGHT,
  noteheadX,
  eventSpanX,
  markGeometry,
  renderNotationStaff,
  tieGeometry,
  type MarkRect,
} from './staff.ts';
import {
  craftConfigForPreset,
  craftConfigLabel,
  effectiveConfigForBuildGoal,
  loadCraftConfig,
  loadCraftEntryState,
  markWalkthroughDismissed,
  sanitizeCraftConfig,
  sanitizeSoloCraftConfig,
  saveCraftConfig,
  saveCraftEntryState,
  type CraftEntryState,
} from './config.ts';
import {
  createCraftPresetDialog,
  createEntryConfigurator,
  createWalkthroughPanel,
} from './entry.ts';
import { generateCraftPuzzle } from './generator.ts';
import {
  createEmptyWorkspace,
  eventPieceKey,
  formatBeatPosition,
  placedEventDuration,
  remainingPieceCounts,
  snapPositionsForMeasure,
  totalRemainingPieces,
  type ArticulationMark,
  type CraftConfig,
  type CraftPuzzle,
  type DynamicMark,
  type MaterialCounts,
  type PieceKey,
  type WorkspaceState,
  type PlacedEvent,
} from './model.ts';
import {
  addMaterials,
  materialCatalog,
  renderMaterialIcon,
  zeroMaterials,
} from './rewards.ts';
import {
  captureRhythmCraft,
  craftPuzzleTotal,
  hydrateCraftPuzzle,
  totalMaterialCount,
  type RhythmCraftActivity,
} from './sharing.ts';
import {
  canUpgradePath,
  craftPathIds,
  createProgressStore,
  getItemLevel,
  progressKey,
  upgradePath,
  type CraftPathId,
  type CraftProgress,
} from './crafting.ts';
import {
  createBuildGoalBar,
  createUpgradeModal,
  type WorkshopUpgradeNotice,
} from './workshop.ts';
import { pieceMetadata, renderPieceIcon } from './symbols.ts';
import { validatePuzzle, type ValidationResult } from './validator.ts';
import { notePlayer } from '../tunotes/ui/note-player.ts';
import { chromatic, diatonic, spelling, spokenPitch, type SpelledPitch } from '../tunotes/domain/notation.ts';
import { validateMelody } from './melody-check.ts';
import {
  alternatives,
  dragIntent,
  firstAttack,
  nearestPlace,
  rangeDigest,
  rangeSummary,
  samePitch,
  spellingFor,
  startingPitch,
  stepPlace,
  withMelody,
  type DragIntent,
} from './melody.ts';
import { renderMelodicBlueprint, renderMelodicBlueprintKey } from './melody-blueprint.ts';
import { createMelodyNotes, type MelodyNotes } from './melody-range.ts';
import { defaultMelodySettings, loadMelodySettings, saveMelodySettings, type MelodySettings } from './melody-settings.ts';
import { byEar, checkHeadline, describeParts, earBonus, newParts, nextDisclosure, nextStep, rightParts, type Disclosure, type EarPart } from './listen.ts';
import { loadListenFirst, saveListenFirst } from './listen-settings.ts';
import {
  createBlueprintRoll, createListenReport, describeMark, foundMarks, renderBlankSheet, renderFound, renderGoldKey, renderRight, rightMarks, sheetSizer,
  type FoundMark, type ListenReport, type RightMark,
} from './listen-view.ts';
import { bankTake, finishBuilding, freshPerform, knownByEar, takeFacts, type PerformProgress } from './perform.ts';
import { createPerformView, performIcon, type PerformView } from './perform-view.ts';
import { STEP, gutterFor, melodicStaff, pitchY, positionAt, staffFrame } from './melody-staff.ts';
import {
  adjacentTiePairs,
  attachArticulation,
  attachDotResolving,
  attachDynamic,
  attachTie,
  moveArticulation,
  moveDot,
  moveDynamic,
  movePlaced,
  moveTie,
  placeOrReplaceEvent,
  removeArticulation,
  removeDot,
  removeDynamic,
  removeEvent,
  removeTie,
  setPitch,
  tiedChain,
  type WorkspaceMutationResult,
} from './workspace-state.ts';

type EntryStep = 'setup' | 'workspace' | 'perform';

type DragSource =
  | { readonly kind: 'palette'; readonly key: PieceKey }
  | { readonly kind: 'placed-event'; readonly key: PieceKey; readonly eventId: string; readonly grabOffsetPx: number }
  | { readonly kind: 'placed-dot'; readonly key: 'mod:dot'; readonly eventId: string }
  | { readonly kind: 'placed-tie'; readonly key: 'mod:tie'; readonly tieId: string; readonly fromId: string; readonly toId: string }
  | { readonly kind: 'placed-dynamic'; readonly key: PieceKey; readonly eventId: string; readonly dynamic: DynamicMark }
  | { readonly kind: 'placed-articulation'; readonly key: PieceKey; readonly eventId: string; readonly articulation: ArticulationMark };

interface DragSession {
  readonly source: DragSource;
  readonly startX: number;
  readonly startY: number;
  active: boolean;
  ghost: HTMLElement | null;
  /** Melodic mode: how far the piece floats above a fingertip, and which directions the drag has committed to. */
  readonly lift?: number;
  intent?: DragIntent;
}

interface ResolvedDrop {
  readonly result: WorkspaceMutationResult;
  readonly measure?: number;
  readonly start?: Fraction;
  readonly targetEventId?: string;
  readonly targetTieZone?: HTMLElement;
  readonly invalidFootprint?: {
    readonly measure: number;
    readonly start: Fraction;
    readonly duration: Fraction;
  };
}

export interface RhythmCraftClassroomOptions {
  readonly room: NonNullable<ReturnType<typeof activeRoom>>;
  readonly mode?: NonNullable<View['classMode']>;
  readonly onRoomEnded?: () => void;
}

interface CraftRoundDraft {
  readonly round: string;
  readonly workspace: WorkspaceState;
  readonly credited: MaterialCounts;
  readonly attempts: number;
  readonly buildGoal?: CraftPathId;
  readonly submittedDigest?: string;
  readonly pendingResult?: RhythmCraftResult;
}


function workspaceDigest(ws: WorkspaceState): string {
  return JSON.stringify([ws.events, ws.ties]);
}

function sanitizeMaterials(raw: unknown): MaterialCounts {
  const base = zeroMaterials();
  if (!raw || typeof raw !== 'object') return base;
  const obj = raw as Record<string, unknown>;
  return {
    structure: Number.isSafeInteger(obj.structure) && (obj.structure as number) >= 0 ? (obj.structure as number) : 0,
    detail: Number.isSafeInteger(obj.detail) && (obj.detail as number) >= 0 ? (obj.detail as number) : 0,
    connectors: Number.isSafeInteger(obj.connectors) && (obj.connectors as number) >= 0 ? (obj.connectors as number) : 0,
    decor: Number.isSafeInteger(obj.decor) && (obj.decor as number) >= 0 ? (obj.decor as number) : 0,
  };
}

function sanitizeWorkspace(raw: unknown): WorkspaceState {
  if (!raw || typeof raw !== 'object') return createEmptyWorkspace();
  const obj = raw as Record<string, unknown>;
  if (!Array.isArray(obj.events) || !Array.isArray(obj.ties) || !Number.isSafeInteger(obj.nextId) || (obj.nextId as number) < 1) {
    return createEmptyWorkspace();
  }
  return {
    events: obj.events as WorkspaceState['events'],
    ties: obj.ties as WorkspaceState['ties'],
    nextId: obj.nextId as number,
  };
}

function readCraftDraft(key: string, roundId: string): CraftRoundDraft | null {
  try {
    const raw = JSON.parse(sessionStorage.getItem(key) ?? 'null') as Partial<CraftRoundDraft> | null;
    if (!raw || raw.round !== roundId) return null;
    const buildGoal = craftPathIds.includes(raw.buildGoal as CraftPathId) ? raw.buildGoal : undefined;
    return {
      round: roundId,
      workspace: sanitizeWorkspace(raw.workspace),
      credited: sanitizeMaterials(raw.credited),
      attempts: Number.isSafeInteger(raw.attempts) && (raw.attempts as number) >= 0 ? (raw.attempts as number) : 0,
      ...(buildGoal ? { buildGoal } : {}),
      ...(typeof raw.submittedDigest === 'string' ? { submittedDigest: raw.submittedDigest } : {}),
      ...(raw.pendingResult && typeof raw.pendingResult === 'object' ? { pendingResult: raw.pendingResult } : {}),
    };
  } catch {
    return null;
  }
}

export function createRhythmCraftView(classroom?: RhythmCraftClassroomOptions, draft?: RhythmCraftActivity) {
  const room = classroom?.room;
  const classRole = room?.role;
  const initialMode = classroom?.mode ?? room?.state?.classMode;
  const initialCraft = initialMode?.mode === 'rhythm-craft' ? initialMode.rhythmCraft : draft;
  const persistConfig = !draft && (!room || classRole === 'teacher');
  // Melodic mode is solo only. Class rounds, projectors and shared activities keep their rhythm-only format.
  const melodyAvailable = !room && !draft;
  // Performing is solo for now too: a class round has one shared way of scoring.
  const performAvailable = melodyAvailable;
  const hideRewards = classRole === 'teacher' || classRole === 'projector';
  const craftStorageKey = room ? namespace(room.code) + 'craft' : null;
  const roundId = room?.state?.round ?? '';
  let synchronizedRound = Boolean(
    room && (classRole === 'student' || classRole === 'projector') && initialMode?.collective && initialCraft?.puzzle,
  );
  let roomEnded = false;

  const isClassroomPresetLocked = () => Boolean(room && classRole === 'student' && initialCraft && !roomEnded);

  const prevScrollRestoration =
    typeof history !== 'undefined' && 'scrollRestoration' in history
      ? history.scrollRestoration
      : null;
  if (prevScrollRestoration !== null) {
    history.scrollRestoration = 'manual';
  }

  let entryState: CraftEntryState = loadCraftEntryState();
  const savedConfig = loadCraftConfig();
  let config: CraftConfig = initialCraft && classRole !== 'teacher'
    ? sanitizeCraftConfig(initialCraft.config)
    : classRole === 'teacher'
      ? savedConfig
      : !savedConfig.generation && !savedConfig.scope && entryState.presetId && entryState.presetId !== savedConfig.presetId
        ? craftConfigForPreset(entryState.presetId)
        : sanitizeSoloCraftConfig(savedConfig);

  const progressStore = createProgressStore();
  let progress = progressStore.read();

  const restoredDraft =
    synchronizedRound && classRole === 'student' && craftStorageKey
      ? readCraftDraft(craftStorageKey, roundId)
      : null;
  const serverResponse =
    synchronizedRound && classRole === 'student'
      ? (room?.state?.response as RhythmCraftResult | undefined)
      : undefined;

  let activeGoalPath: CraftPathId = restoredDraft?.buildGoal ?? entryState.buildGoal ?? 'house';
  let step: EntryStep =
    classRole === 'teacher' || classRole === 'projector'
      ? 'workspace'
      : classRole === 'student' && initialCraft
        ? restoredDraft?.buildGoal
          ? 'workspace'
          : 'setup'
        : 'setup';
  let hasEnteredWorkspace = step === 'workspace';
  let lastRenderedStep: EntryStep | null = null;
  let walkthroughOpen = false;
  let justBuilt: WorkshopUpgradeNotice | undefined;
  let pendingReveal: {
    pathId: CraftPathId;
    builtLevel: number;
    previousProgress: CraftProgress;
  } | null = null;

  function visibleProgress(): CraftProgress {
    return pendingReveal ? pendingReveal.previousProgress : progress;
  }

  function commitPendingReveal() {
    if (!pendingReveal) return;
    const { pathId, builtLevel } = pendingReveal;
    pendingReveal = null;
    justBuilt = { pathId, level: builtLevel };
    lastAward = null;
    const builtItem = getItemLevel(pathId, builtLevel);
    setStatus(`Built ${builtItem.name}! (Level ${builtItem.level} of 5)`, 'success');
    renderAll();
  }

  function getEffectiveConfig() {
    if (draft || hideRewards || synchronizedRound) {
      return { config, addedMaterials: [] as const, addedFeatures: [] as const };
    }
    return effectiveConfigForBuildGoal(config, progress, activeGoalPath);
  }

  let melody: MelodySettings = melodyAvailable ? loadMelodySettings() : defaultMelodySettings;
  // Listen First is solo only too: class rounds share one blueprint and one way of scoring.
  let listenFirst = melodyAvailable && loadListenFirst();
  /** This puzzle began rolled up. Changing the setting only affects the next puzzle. */
  let listening = false;
  /** What is on show now. */
  let disclosure: Disclosure = 'full';
  /** The most this puzzle has shown. Rolling the blueprint back up hides it for practice, but cannot unsee it. */
  let opened: Disclosure = 'full';
  /** What the student has found by ear in this puzzle. Edits, undo and reset never take any of it away. */
  let secured: readonly EarPart[] = [];
  /** Proofs of everything that was right at a check. Gold shows only on work that still matches one. */
  let checked = new Set<string>();
  /** The last check, in words. Edits, playback and selection leave it alone. */
  let report: ListenReport | null = null;
  let found: { readonly marks: ReadonlyMap<string, FoundMark>; readonly since: number } | null = null;
  let foundTimer: ReturnType<typeof setTimeout> | undefined;
  let unrollTimer: ReturnType<typeof setTimeout> | undefined;
  let revealedAt = -Infinity;
  /** What this puzzle's takes have proved, and the materials that wait for the building to be finished. */
  let performed: PerformProgress = freshPerform();
  let performView: PerformView | undefined;
  /** Where the page stood when the student went to play. */
  let benchScroll = 0;
  let notes: MelodyNotes | undefined;
  let notesReady = false;
  /** The placed piece that the note controls act on. */
  let activeId: string | null = null;
  const voice = notePlayer();
  const roomy = matchMedia('(min-width: 1600px) and (min-height: 900px)');
  const resizeBlueprint = () => { if (step === 'workspace' && puzzle.melody) renderBlueprintArea(); };
  roomy.addEventListener('change', resizeBlueprint);

  let puzzle: CraftPuzzle =
    (draft || synchronizedRound) && initialCraft?.puzzle
      ? hydrateCraftPuzzle('rc-round-' + roundId, config, initialCraft.puzzle)
      : generateCraftPuzzle(getEffectiveConfig().config);
  let puzzleConfigDigest = JSON.stringify(puzzle.config);

  /** What a new puzzle would be made from. A different value means the current puzzle is out of date. */
  function wantedDigest(): string {
    const range = melody.enabled ? notes?.range() : undefined;
    return JSON.stringify(getEffectiveConfig().config) + (range ? rangeDigest(range) : '') + (listenFirst ? 'listen' : '');
  }
  function makePuzzle(): CraftPuzzle {
    const rhythm = generateCraftPuzzle(getEffectiveConfig().config, Math.random, { clearDynamics: listenFirst });
    const range = melody.enabled ? notes?.range() : undefined;
    return range ? withMelody(rhythm, range) : rhythm;
  }

  // A key signature needs room before the first beat. The blueprint, ruler, staff and playhead all shift together.
  const gutterWidth = () => gutterFor(puzzle);
  const pct = (x: number) => `${((x + gutterWidth()) / (TOTAL_WIDTH + gutterWidth())) * 100}%`;
  const pctWidth = (width: number) => `${(width / (TOTAL_WIDTH + gutterWidth())) * 100}%`;

  let workspace: WorkspaceState = restoredDraft ? restoredDraft.workspace : createEmptyWorkspace();
  const MAX_HISTORY = 50;
  let undoStack: WorkspaceState[] = [];
  let redoStack: WorkspaceState[] = [];
  let validation: ValidationResult | null =
    restoredDraft && restoredDraft.submittedDigest === workspaceDigest(workspace)
      ? validatePuzzle(puzzle, workspace, 'exact')
      : null;
  let selectedPiece: PieceKey | null = null;
  let credited = restoredDraft ? restoredDraft.credited : zeroMaterials();
  let lastAward: MaterialCounts | null = null;
  let attempts = Math.max(restoredDraft?.attempts ?? 0, serverResponse?.attempts ?? 0);
  let submittedDigest: string | undefined = restoredDraft?.submittedDigest;
  let pendingResult: RhythmCraftResult | undefined =
    restoredDraft?.pendingResult && (!serverResponse || serverResponse.attempts < restoredDraft.pendingResult.attempts)
      ? restoredDraft.pendingResult
      : undefined;
  let lastSentAttempt = 0;
  let lastSentAt = 0;
  let drag: DragSession | null = null;
  let suppressDragClick = false;

  let playing: 'blueprint' | 'response' | null = null;
  let playRafId = 0;
  let playStartedAt = 0;
  let playDurationSec = 0;
  let bpm = initialCraft && classRole !== 'teacher' ? initialCraft.bpm : 80;
  let sound: ToneSound = initialCraft && classRole !== 'teacher' ? initialCraft.sound : 'triangle';

  function updatePlayheadPosition(progressRatio: number | null) {
    if (progressRatio === null) {
      playheadLine.hidden = true;
      return;
    }
    const clamped = Math.max(0, Math.min(1, progressRatio));
    const svgX = clamped < 0.5
      ? BLUEPRINT_LEFT + clamped * 2 * MEASURE_SPAN
      : BLUEPRINT_LEFT + MEASURE_SPAN + BAR_GAP + (clamped - 0.5) * 2 * MEASURE_SPAN;
    playheadLine.hidden = false;
    playheadLine.style.left = pct(svgX);
    if (listening) blueprintHost.style.setProperty('--rc-heard', pct(svgX));
  }

  const player = createCraftPlayer(() => {
    // Yours follows Target only when Target was heard to the end.
    if (compareTimer && performance.now() - playStartedAt < playDurationSec * 1000 - 50) stopComparing();
    playing = null;
    cancelAnimationFrame(playRafId);
    updatePlayheadPosition(null);
    syncPlayback();
  });
  const blueprintPlay = button('▶', () => { void togglePlayback('blueprint'); });
  const responsePlay = button('▶', () => { void togglePlayback('response'); });
  for (const control of [blueprintPlay, responsePlay]) control.classList.add('rc-play');

  function syncPlayback() {
    for (const [target, control] of [['blueprint', blueprintPlay], ['response', responsePlay]] as const) {
      const active = playing === target;
      control.textContent = active ? '■' : '▶';
      control.setAttribute('aria-label', `${active ? 'Stop' : 'Play'} ${target}`);
      control.title = `${active ? 'Stop' : 'Play'} ${target}`;
      control.setAttribute('aria-pressed', String(active));
    }
    blueprintHost.classList.toggle('is-heard', listening && playing === 'blueprint');
    responsePlay.disabled = !workspace.events.some(event => event.kind === 'note');
  }

  let compareTimer: ReturnType<typeof setTimeout> | undefined;
  function stopComparing() { clearTimeout(compareTimer); compareTimer = undefined; }
  /** Target, a breath, then Yours. */
  function compareByEar() {
    stopComparing();
    if (playing) player.stop();
    void togglePlayback('blueprint');
    if (!workspace.events.some(event => event.kind === 'note')) return;
    compareTimer = setTimeout(() => {
      compareTimer = undefined;
      if (!playing && step === 'workspace') void togglePlayback('response');
    }, playDurationSec * 1000 + 600);
  }
  let autoplayTimer: ReturnType<typeof setTimeout> | undefined;
  /** A new puzzle speaks first. A quiet student, one who turned note sounds off, starts it themselves. */
  function playNewTarget() {
    clearTimeout(autoplayTimer);
    if (disclosure !== 'sound' || walkthroughOpen || !melody.sounds) return;
    const waiting = puzzle;
    autoplayTimer = setTimeout(() => {
      if (puzzle === waiting && step === 'workspace' && !playing && !document.hidden) void togglePlayback('blueprint', true);
    }, 500);
  }

  async function togglePlayback(target: 'blueprint' | 'response', automatic = false) {
    if (playing === target) { player.stop(); return; }
    voice.stop();
    const plan = craftPlaybackPlan(puzzle, target === 'response' ? workspace : undefined);
    playDurationSec = playbackSeconds(plan.length, puzzle.meter, bpm);
    const pending = player.play(plan, puzzle.meter, bpm, sound);
    playing = target;
    syncPlayback();
    playStartedAt = performance.now();
    const reducedMotion = typeof matchMedia === 'function' && matchMedia('(prefers-reduced-motion: reduce)').matches;
    if (!reducedMotion && playDurationSec > 0) {
      const tick = () => {
        if (!playing) return;
        const elapsed = (performance.now() - playStartedAt) / 1000;
        if (elapsed >= playDurationSec) {
          updatePlayheadPosition(null);
          return;
        }
        updatePlayheadPosition(elapsed / playDurationSec);
        playRafId = requestAnimationFrame(tick);
      };
      cancelAnimationFrame(playRafId);
      playRafId = requestAnimationFrame(tick);
    }
    try { await pending; } catch (error) { if (!automatic) setStatus(error instanceof Error ? error.message : 'Unable to play audio.', 'error'); }
  }

  function stopWhenHidden() { if (document.hidden) { player.stop(); voice.stop(); } }
  document.addEventListener('visibilitychange', stopWhenHidden);
  window.addEventListener('pagehide', player.stop);

  const node = el('section', 'rc-app');
  node.setAttribute('aria-label', brandNames.craft);

  // --- HUD: Expressive Construction Buddy + Contextual Guidance ---
  const hud = el('section', 'card rc-hud');
  const foremanWrap = el('div', 'rc-foreman');
  const buddyHost = el('div', 'rc-foreman-art');
  const foremanCopy = el('div', 'rc-foreman-copy');
  const foremanName = el('span', 'rc-foreman-name', `${buddyForm('Foreman', 'Foremen')} ${buddyName()}`);
  const foremanStatus = el('p', 'rc-foreman-speech');
  foremanStatus.setAttribute('role', 'status');
  const classReceipt = el('p', 'rc-class-receipt');
  classReceipt.setAttribute('role', 'status');
  classReceipt.hidden = true;
  const draftWarning = el('p', 'rc-class-receipt rc-draft-warning');
  draftWarning.setAttribute('role', 'status');
  foremanCopy.append(foremanName, foremanStatus, classReceipt, draftWarning);
  foremanWrap.append(buddyHost, foremanCopy);

  let lastBuddyRenderKey = '';
  function computeBuddyMood(): BuddyMood {
    if (justBuilt) return 'celebrate';
    if (!hideRewards && canUpgradePath(visibleProgress(), activeGoalPath)) return 'excited';
    if (validation?.ok) return 'happy';
    if (validation && !validation.ok) return 'encourage';
    if (playing !== null) return 'anticipate';
    if (selectedPiece !== null) return 'focused';
    return 'idle';
  }
  function renderBuddyArt(force = false) {
    const buddy = getBuddy();
    const theme = getTheme();
    const mood = computeBuddyMood();
    const key = `${buddy}:${activeGoalPath}:${theme}:${mood}`;
    foremanName.textContent = `${buddyForm('Foreman', 'Foremen')} ${buddyName()}`;
    if (!force && key === lastBuddyRenderKey) return;
    lastBuddyRenderKey = key;
    const present = buddyHost.firstElementChild;
    const foreman = renderConstructionBuddy(buddy, activeGoalPath, theme, mood, present);
    if (foreman !== present) buddyHost.replaceChildren(foreman);
  }
  const unsubscribeBuddy = subscribeBuddy(() => renderBuddyArt(true));
  const unsubscribeTheme = subscribeTheme(() => renderBuddyArt(true));

  const materialsGrid = el('div', 'rc-materials');
  materialsGrid.setAttribute('aria-label', 'Construction materials');
  const materialValueEls = new Map<keyof MaterialCounts, { count: HTMLElement; delta: HTMLElement }>();
  for (const meta of materialCatalog) {
    const item = el('div', 'rc-material-pill');
    item.dataset.material = meta.id;
    item.title = `${meta.label} (${meta.sourceLabel})`;
    const icon = renderMaterialIcon(meta.id);
    const label = el('span', 'rc-material-label', meta.label);
    const count = el('strong', 'rc-material-count', String(progress.materials[meta.id]));
    const delta = el('span', 'rc-material-delta');
    delta.hidden = true;
    item.append(icon, label, count, delta);
    materialsGrid.append(item);
    materialValueEls.set(meta.id, { count, delta });
  }
  hud.append(foremanWrap, materialsGrid);

  // --- Active Build Goal Bar (near Blueprint) ---
  const goalBar = createBuildGoalBar({
    onBuild: async (pathId, expectedLevel) => {
      const previousProgress = progress;
      let built = false;
      progress = await progressStore.update(previous => {
        const next = upgradePath(previous, pathId, expectedLevel);
        built = next !== previous;
        return next;
      });
      if (built) {
        const builtLevel = progress.levels[pathId];
        pendingReveal = { pathId, builtLevel, previousProgress };
        justBuilt = undefined;
        lastAward = null;
        upgradeModal.open({ pathId, builtLevel });
        return;
      }
      renderAll();
    },
    onChangeBuild: () => {
      player.stop();
      step = 'setup';
      renderAll();
      entryConfigurator.node.querySelector<HTMLButtonElement>(`.rc-build-card[data-path="${activeGoalPath}"]`)?.focus();
    },
  });

  // --- Stage: Aligned Target Blueprint + Student Notation Workspace ---
  const stage = el('section', 'card rc-stage');
  const stageHeader = el('div', 'rc-stage-header');
  const stageTitleWrap = el('div', 'rc-stage-title-wrap');
  const stageTitle = el('h2', 'rc-stage-title', 'Rhythm Blueprint & Workspace');
  const stageMeta = el('p', 'rc-stage-meta');
  stageTitleWrap.append(stageTitle, stageMeta);

  const stageTools = el('div', 'rc-stage-tools');
  const jumpM1 = button('M1', () => { boardScroll.scrollTo({ left: 0, behavior: 'smooth' }); });
  jumpM1.classList.add('rc-jump-btn');
  jumpM1.setAttribute('aria-label', 'Scroll to Measure 1');
  const jumpM2 = button('M2', () => {
    boardScroll.scrollTo({ left: Math.max(0, boardScroll.scrollWidth - boardScroll.clientWidth), behavior: 'smooth' });
  });
  jumpM2.classList.add('rc-jump-btn');
  jumpM2.setAttribute('aria-label', 'Scroll to Measure 2');

  const changeLevelBtn = button('Change level', () => {
    if (isClassroomPresetLocked()) return;
    player.stop();
    presetDialog.open(config);
  });
  changeLevelBtn.classList.add('rc-change-level-btn');

  const howToPlayBtn = button('How to play', () => {
    walkthroughOpen = !walkthroughOpen;
    renderAll();
    if (walkthroughOpen) {
      walkthroughPanel.startBtn.focus();
    }
  });
  howToPlayBtn.classList.add('rc-howto-btn');

  const keyTrigger = button('Blueprint Key', () => keyDialog.showModal());
  keyTrigger.classList.add('rc-key-trigger');
  const labelsBtn = button('Pitch labels', () => setMelody({ labels: !melody.labels }));
  labelsBtn.classList.add('rc-labels-btn');
  const rollUpBtn = button('Roll up', rollUp);
  rollUpBtn.classList.add('rc-roll-up');
  rollUpBtn.title = 'Hide the blueprint again and practice by ear';
  labelsBtn.title = 'Show or hide note names on the blueprint';
  const changeNotesBtn = button('Change notes', () => notes?.open(() => changeNotesBtn));
  changeNotesBtn.classList.add('rc-change-notes-btn');
  stageTools.append(jumpM1, jumpM2, rollUpBtn, labelsBtn, changeNotesBtn, changeLevelBtn, howToPlayBtn, keyTrigger);
  stageHeader.append(stageTitleWrap, stageTools);

  // Listening controls near playback (Tempo + Playback tone)
  const toneSelect = select([...TONE_SOUNDS], value => { player.stop(); sound = value as ToneSound; });
  toneSelect.value = sound;
  const tempoInput = el('input', 'control');
  tempoInput.type = 'number';
  tempoInput.min = '40';
  tempoInput.max = '200';
  tempoInput.value = String(bpm);
  tempoInput.addEventListener('change', () => {
    player.stop();
    bpm = Math.min(200, Math.max(40, Number(tempoInput.value) || 80));
    tempoInput.value = String(bpm);
  });
  const listeningBar = el('div', 'rc-listening-bar');
  const soundsBtn = button('Note sounds', () => setMelody({ sounds: !melody.sounds }));
  soundsBtn.classList.add('rc-sounds-btn');
  soundsBtn.title = 'Hear each note as you place or move it';
  const compareBtn = button('Target, then Yours', compareByEar);
  compareBtn.classList.add('rc-compare-btn');
  compareBtn.title = 'Hear the target, then what you built';
  listeningBar.append(field('Tempo (BPM)', tempoInput), field('Playback tone', toneSelect), soundsBtn);
  const listenReport = createListenReport(compareBtn);

  const boardScroll = el('div', 'rc-board-scroll');
  const board = el('div', 'rc-board');

  const blueprintSection = el('section', 'rc-blueprint-section');
  blueprintSection.setAttribute('aria-label', 'Target rhythm blueprint');
  const blueprintPlayCol = el('div', 'rc-play-col');
  blueprintPlayCol.append(blueprintPlay, el('span', 'rc-play-caption', 'Target'));
  const blueprintHost = el('div', 'rc-blueprint-host');
  blueprintSection.append(blueprintPlayCol, blueprintHost);
  const roll = createBlueprintRoll(revealNext);

  const rulerRow = el('div', 'rc-ruler-row');
  rulerRow.setAttribute('aria-hidden', 'true');
  const beatRuler = el('div', 'rc-beat-ruler');
  rulerRow.append(el('span', 'rc-ruler-spacer'), beatRuler);

  const workspaceSection = el('section', 'rc-workspace-section');
  workspaceSection.setAttribute('aria-label', 'Student notation workspace');
  const workspacePlayCol = el('div', 'rc-play-col');
  workspacePlayCol.append(responsePlay, el('span', 'rc-play-caption', 'Yours'));
  const workspaceTrack = el('div', 'rc-workspace-track');
  workspaceSection.append(workspacePlayCol, workspaceTrack);

  const playheadHost = el('div', 'rc-playhead-host');
  playheadHost.setAttribute('aria-hidden', 'true');
  const playheadLine = el('div', 'rc-playhead');
  playheadLine.hidden = true;
  playheadLine.append(el('span', 'rc-playhead-cap'));
  playheadHost.append(playheadLine);

  board.append(blueprintSection, rulerRow, workspaceSection, playheadHost);
  boardScroll.append(board);

  const blueprintValue = el('div', 'rc-blueprint-value');
  blueprintValue.title = 'Materials earned for completing this blueprint';
  const rewardValues = materialCatalog.map(meta => {
    const item = el('span', 'rc-blueprint-material');
    const count = el('strong');
    item.title = `${meta.label} (${meta.sourceLabel})`;
    item.append(renderMaterialIcon(meta.id), count);
    blueprintValue.append(item);
    return { id: meta.id, item, count };
  });

  const remainingStatus = el('p', 'rc-selection-banner rc-remaining-inline');
  remainingStatus.setAttribute('role', 'status');
  const waitingValue = el('span', 'rc-waiting');
  waitingValue.title = 'Earned by performing. Finish building to collect them.';
  stageTitleWrap.append(remainingStatus, blueprintValue, waitingValue);

  // --- Workspace actions and notation palette ---
  const dock = el('section', 'card rc-dock');
  const dockTop = el('div', 'rc-dock-top');
  const selectionBanner = el('p', 'rc-selection-banner', '');
  selectionBanner.setAttribute('aria-live', 'polite');
  const cancelSelectBtn = button('Clear', () => {
    selectedPiece = null;
    renderAll();
  });
  cancelSelectBtn.classList.add('rc-cancel-select');
  cancelSelectBtn.hidden = true;
  const paletteHeading = el('h2', 'rc-stage-title', 'Notation Tools');
  dockTop.append(paletteHeading, cancelSelectBtn);

  const paletteHost = el('div', 'rc-palette');
  paletteHost.setAttribute('role', 'group');
  paletteHost.setAttribute('aria-label', 'Required notation pieces');

  const actionsBar = el('div', 'rc-actions');
  const submitBtn = button('Submit', handleSubmit, true);
  submitBtn.classList.add('rc-submit-btn');
  const undoBtn = button('Undo', handleUndo);
  undoBtn.classList.add('rc-undo-btn');
  undoBtn.title = 'Undo (Ctrl+Z)';
  undoBtn.setAttribute('aria-label', 'Undo');
  const resetBtn = button('Reset', handleReset);
  const newPuzzleBtn = button('Next puzzle', handleNewPuzzle);
  newPuzzleBtn.classList.add('rc-next-btn');
  const performBtn = button('Perform', openPerform);
  performBtn.classList.add('rc-perform-btn');
  performBtn.prepend(performIcon());
  performBtn.title = 'Play this rhythm yourself';
  performBtn.hidden = !performAvailable;
  actionsBar.append(undoBtn, resetBtn, newPuzzleBtn, performBtn, submitBtn);
  const workspaceFooter = el('div', 'rc-workspace-footer');
  workspaceFooter.append(listeningBar, actionsBar);

  // --- One steady row for the selected piece, so nothing covers the music ---
  const noteBar = el('div', 'rc-note-bar');
  noteBar.setAttribute('role', 'group');
  noteBar.setAttribute('aria-label', 'Selected piece');
  const noteHint = el('p', 'rc-note-hint');
  const noteSpoken = el('p', 'sr-only');
  noteSpoken.setAttribute('aria-live', 'polite');
  const noteUp = button('▲', () => stepActive(1));
  noteUp.setAttribute('aria-label', 'Higher');
  noteUp.title = 'Higher (Up arrow)';
  const noteDown = button('▼', () => stepActive(-1));
  noteDown.setAttribute('aria-label', 'Lower');
  noteDown.title = 'Lower (Down arrow)';
  const noteSigns = el('div', 'rc-note-signs');
  noteSigns.setAttribute('role', 'group');
  noteSigns.setAttribute('aria-label', 'Accidental');
  const noteRemove = button('Remove', () => { if (activeId) applyMutation(removeEvent(workspace, activeId), 'Piece returned to palette.'); });
  noteBar.append(noteHint, noteDown, noteUp, noteSigns, noteRemove, noteSpoken);

  stage.append(stageHeader, boardScroll, noteBar, listenReport.node, workspaceFooter);
  dock.append(dockTop, paletteHost, selectionBanner);

  // --- Blueprint Key Modal Dialog ---
  const keyDialog = el('dialog', 'rc-key-dialog');
  keyDialog.setAttribute('aria-labelledby', 'rc-key-dialog-title');
  const keyHeader = el('div', 'rc-key-dialog-header');
  const keyTitle = el('h2', '', 'Blueprint Key');
  keyTitle.id = 'rc-key-dialog-title';
  const closeKeyBtn = button('Close', () => keyDialog.close());
  keyHeader.append(keyTitle, closeKeyBtn);
  const keyBody = el('div', 'rc-key-dialog-body');
  keyDialog.append(keyHeader, keyBody);
  keyDialog.addEventListener('click', e => {
    if (e.target === keyDialog) keyDialog.close();
  });
  keyDialog.addEventListener('close', () => {
    if (node.isConnected) keyTrigger.focus();
  });

  // --- Single-Screen Configurator, Preset Dialog & Walkthrough Panel ---
  const dismissWalkthrough = () => {
    walkthroughOpen = false;
    entryState = markWalkthroughDismissed();
    renderAll();
    blueprintPlay.focus();
  };

  const walkthroughPanel = createWalkthroughPanel({
    onStart: dismissWalkthrough,
    onSkip: dismissWalkthrough,
  });

  function commitSetupAndEnter(withTutorial: boolean) {
    player.stop();
    if (melody.enabled && !notesReady) {
      void openNotes().then(() => { if (notesReady && step === 'setup') commitSetupAndEnter(withTutorial); });
      return;
    }
    if (!room) {
      entryState = {
        ...entryState,
        presetId: config.presetId,
        buildGoal: activeGoalPath,
        walkthroughDismissed: entryState.walkthroughDismissed || !withTutorial,
      };
      saveCraftEntryState(entryState);
      saveCraftConfig(config);
    }
    saveRoundDraft();
    if (!synchronizedRound && wantedDigest() !== puzzleConfigDigest) {
      if (askAboutWaiting(() => commitSetupAndEnter(withTutorial), () => { step = 'workspace'; renderAll(); })) return;
      regeneratePuzzle();
    }
    const fresh = listening && workspace.events.length === 0;
    hasEnteredWorkspace = true;
    step = 'workspace';
    walkthroughOpen = !hideRewards && withTutorial;
    renderAll();
    if (fresh) playNewTarget();
    if (walkthroughOpen) walkthroughPanel.startBtn.focus();
    else blueprintPlay.focus();
  }

  const presetDialog = createCraftPresetDialog({
    onApply: function apply(nextConfig) {
      player.stop();
      // Ask before anything changes, so keeping the puzzle keeps its level too.
      if (step === 'workspace' && askAboutWaiting(() => apply(nextConfig))) return;
      config = nextConfig;
      if (persistConfig) {
        saveCraftConfig(config);
        if (!room) {
          entryState = { ...entryState, presetId: config.presetId };
          saveCraftEntryState(entryState);
        }
      }
      if (step === 'workspace' && !synchronizedRound) {
        if (wantedDigest() !== puzzleConfigDigest) {
          regeneratePuzzle();
        }
      }
      renderAll();
      if (step === 'setup') {
        entryConfigurator.node.querySelector<HTMLElement>('.rc-level-preview-card')?.focus();
      } else {
        blueprintPlay.focus();
      }
    },
  });

  const entryConfigurator = createEntryConfigurator({
    onSelectBuild: pathId => {
      if (activeGoalPath === pathId) return;
      activeGoalPath = pathId;
      justBuilt = undefined;
      if (!room) {
        entryState = { ...entryState, presetId: config.presetId, buildGoal: pathId };
        saveCraftEntryState(entryState);
      }
      renderAll();
      entryConfigurator.node.querySelector<HTMLButtonElement>(`.rc-build-card[data-path="${pathId}"]`)?.focus();
    },
    onOpenLevelChooser: () => {
      if (isClassroomPresetLocked()) return;
      player.stop();
      presetDialog.open(config);
    },
    onStartBuilding: () => {
      commitSetupAndEnter(false);
    },
    onStartTutorial: () => {
      commitSetupAndEnter(true);
    },
    onBackToPuzzle: () => {
      step = 'workspace';
      renderAll();
      blueprintPlay.focus();
    },
    onToggleMelody: () => {
      setMelody({ enabled: !melody.enabled });
      entryConfigurator.node.querySelector<HTMLElement>('.rc-melody-toggle')?.focus();
    },
    onToggleListen: () => {
      listenFirst = !listenFirst;
      saveListenFirst(listenFirst);
      renderAll();
      entryConfigurator.node.querySelector<HTMLElement>('.rc-listen-toggle')?.focus();
    },
    onChangeNotes: () => notes?.open(() => entryConfigurator.node.querySelector<HTMLElement>('.rc-melody-change')),
  });

  const upgradeModal = createUpgradeModal({
    onReveal: commitPendingReveal,
    onClose: commitPendingReveal,
    onSwitchBuild: () => {
      commitPendingReveal();
      player.stop();
      step = 'setup';
      renderAll();
      entryConfigurator.node.querySelector<HTMLButtonElement>(`.rc-build-card[data-path="${activeGoalPath}"]`)?.focus();
    },
  });

  const leftRail = el('div', 'rc-c2-left');
  const leftTop = el('div', 'rc-top-band');
  leftTop.append(hud, goalBar.node);
  leftRail.append(leftTop, dock);

  const workspaceMain = el('div', 'rc-workspace-main');
  workspaceMain.append(leftRail, stage);

  const workspaceShell = el('div', 'rc-workspace-shell');
  workspaceShell.append(workspaceMain, walkthroughPanel.node);

  if (hideRewards) {
    materialsGrid.hidden = true;
    blueprintValue.hidden = true;
    goalBar.node.hidden = true;
    howToPlayBtn.hidden = true;
    walkthroughPanel.node.hidden = true;
  }

  node.append(entryConfigurator.node, workspaceShell, keyDialog, presetDialog.dialog, upgradeModal.dialog);

  // --- Melodic mode ---
  /** Open the student's own note range the first time it is needed. Rhythm-only play never touches it. */
  function openNotes(): Promise<void> {
    if (!notes) {
      notes = createMelodyNotes(notesChanged);
      node.append(notes.node);
      void notes.ready.then(() => {
        notesReady = Boolean(notes?.range());
        if (step === 'setup') renderAll();
      }, () => {
        notes?.dispose();
        notes = undefined;
        setMelody({ enabled: false });
      });
    }
    return notes.ready;
  }
  function notesChanged() {
    notesReady = Boolean(notes?.range());
    if (step === 'workspace' && notesReady && wantedDigest() !== puzzleConfigDigest) {
      if (askAboutWaiting(notesChanged)) { renderAll(); return; }
      regeneratePuzzle();
      setStatus(listening ? 'New notes, new melody. Play Target when you’re ready.' : 'New notes, new blueprint. Match it on the staff.');
    }
    renderAll();
  }
  function setMelody(change: Partial<MelodySettings>) {
    melody = { ...melody, ...change };
    saveMelodySettings(melody);
    if (melody.enabled) void openNotes();
    if (step === 'setup') { renderAll(); return; }
    // Labels and note sounds are views of the same puzzle. Nothing is made again and the construction stays.
    syncMelodyControls();
    if (change.labels !== undefined) renderBlueprintArea();
    if (change.sounds === false) voice.stop();
  }
  function syncMelodyControls() {
    const on = Boolean(puzzle.melody);
    stage.dataset.melody = on ? 'on' : 'off';
    for (const control of [changeNotesBtn, soundsBtn]) control.hidden = !on;
    // Names and the key to the drawing arrive with the drawing.
    labelsBtn.hidden = !on || disclosure !== 'full';
    rollUpBtn.hidden = !listening || disclosure === 'sound';
    listenReport.node.hidden = !listening;
    if (listening) stage.dataset.listen = disclosure; else delete stage.dataset.listen;
    labelsBtn.setAttribute('aria-pressed', String(melody.labels));
    soundsBtn.setAttribute('aria-pressed', String(melody.sounds));
    stageTitle.textContent = on ? 'Melody Blueprint & Workspace' : 'Rhythm Blueprint & Workspace';
    const melodyShown = on && disclosure === 'full';
    blueprintSection.setAttribute('aria-label', disclosure === 'sound' ? 'Target, by ear' : melodyShown ? 'Target melody blueprint' : 'Target rhythm blueprint');
    const keyKind = `${disclosure === 'sound' ? 'none' : melodyShown ? 'melody' : 'rhythm'}${listening ? ' gold' : ''}`;
    if (keyBody.dataset.kind !== keyKind) {
      keyBody.dataset.kind = keyKind;
      keyBody.replaceChildren(
        ...(disclosure === 'sound' ? [] : [melodyShown ? renderMelodicBlueprintKey() : renderBlueprintKey()]),
        ...(listening ? [renderGoldKey(on)] : []),
      );
    }
  }

  let lastHeard: { sound: number; at: number } | undefined;
  /** Sound one written pitch at concert pitch, in the chosen playback tone. */
  function hear(pitch: SpelledPitch) {
    if (!puzzle.melody) return;
    player.stop();
    lastHeard = { sound: chromatic(pitch), at: performance.now() };
    voice.play(pitch, puzzle.melody.range.transpose, 0.5, sound);
  }
  function hearEdit(pitch: SpelledPitch | undefined) {
    if (!pitch || !melody.sounds) return;
    // A held drag has already sounded this pitch. Do not repeat it on release.
    if (lastHeard?.sound === chromatic(pitch) && performance.now() - lastHeard.at < 700) return;
    hear(pitch);
  }

  const activeEvent = () => workspace.events.find(event => event.id === activeId);
  function selectPlaced(eventId: string) {
    activeId = eventId;
    const event = activeEvent();
    if (event?.pitch && melody.sounds) hear(event.pitch);
    renderWorkspaceArea(computeDemoTarget());
    renderNoteBar();
    focusPlaced(eventId);
  }
  function focusPlaced(eventId: string) {
    workspaceTrack.querySelector<HTMLElement>(`[data-placed-drag="${eventId}"]`)?.focus({ preventScroll: true });
  }
  /** Apply an edit, select what it touched, and sound a new or changed pitch. */
  function applyNoteEdit(result: WorkspaceMutationResult, eventId?: string, successNote?: string): boolean {
    const before = eventId ? workspace.events.find(event => event.id === eventId) : undefined;
    const known = new Set(workspace.events.map(event => event.id));
    const next = result.ok ? result.state.events.find(event => event.id === eventId) ?? result.state.events.find(event => !known.has(event.id)) : undefined;
    const previousActive = activeId;
    if (next) activeId = next.id;
    if (!applyMutation(result, successNote ?? (result.ok && result.mode === 'pitch' ? 'New pitch!' : undefined))) {
      activeId = previousActive;
      return false;
    }
    if (next?.pitch) {
      noteSpoken.textContent = spokenPitch(next.pitch);
      if (!before || !samePitch(before.pitch, next.pitch) || before.type !== next.type) hearEdit(next.pitch);
    }
    return true;
  }
  function stepActive(direction: 1 | -1) {
    const event = activeEvent();
    if (!event?.pitch || !puzzle.melody) return;
    const place = stepPlace(puzzle.melody, event.pitch, direction);
    if (place === undefined) {
      setStatus(`That’s the ${direction > 0 ? 'highest' : 'lowest'} note in your range.`);
      return;
    }
    applyNoteEdit(setPitch(workspace, event.id, spellingFor(puzzle, workspace, place, { ...event, ignoreId: event.id })), event.id);
  }
  function signActive(direction: 1 | -1) {
    const event = activeEvent();
    if (!event?.pitch || !puzzle.melody) return;
    const choices = alternatives(puzzle.melody, event.pitch);
    const next = choices[choices.findIndex(pitch => samePitch(pitch, event.pitch)) + direction];
    if (next) applyNoteEdit(setPitch(workspace, event.id, next), event.id);
    else setStatus(`Your notes have no ${direction > 0 ? 'sharper' : 'flatter'} choice on this line or space.`);
  }
  /** Slide a placed piece to the nearest beat position that needs nothing removed. */
  function nudgeActive(direction: 1 | -1) {
    const event = activeEvent();
    if (!event) return;
    const positions = puzzle.score.measures.flatMap((_, measure) =>
      snapPositionsForMeasure(puzzle.meter, puzzle.snapStep).map(start => ({ measure, start })));
    const here = positions.findIndex(at => at.measure === event.measure && compare(at.start, event.start) === 0);
    for (let i = here + direction; i >= 0 && i < positions.length; i += direction) {
      const result = movePlaced(workspace, puzzle, event.id, positions[i]!.measure, positions[i]!.start);
      if (result.ok && result.changed && !result.detail?.removedEventIds.length) { applyNoteEdit(result, event.id); return; }
    }
    setStatus(`No open space to the ${direction > 0 ? 'right' : 'left'}.`);
  }

  const signText = (pitch: SpelledPitch) => ({ [-2]: '𝄫', [-1]: '♭', 0: '♮', 1: '♯', 2: '𝄪' })[pitch.accidental];
  const signName = (pitch: SpelledPitch) => ({ [-2]: 'Double flat', [-1]: 'Flat', 0: 'Natural', 1: 'Sharp', 2: 'Double sharp' })[pitch.accidental];
  function renderNoteBar() {
    const notes = puzzle.melody;
    const event = activeEvent();
    const focusedSign = (document.activeElement as HTMLElement | null)?.dataset?.sign;
    noteBar.dataset.state = event ? 'note' : 'idle';
    const choices = notes && event?.pitch ? alternatives(notes, event.pitch) : [];
    const name = melody.labels && event?.pitch ? ` · ${spelling(event.pitch)}` : '';
    noteHint.dataset.short = event ? `M${event.measure + 1} · ${formatBeatPosition(event.measure, event.start, puzzle.meter).split(/Beat |Count /)[1]}${name}` : notes ? showsStart() ? 'Start on the dashed note' : 'Drag notes up or down' : 'Tap a piece to select it';
    noteHint.textContent = !event
      ? !notes
        ? workspace.events.length ? 'Drag a piece to move it, or tap it to select it.' : 'Drag pieces onto the beats.'
        : showsStart()
          ? 'The dashed notehead shows the first pitch. Higher on the staff sounds higher.'
          : 'Drag a note up or down to change its pitch, or tap it to hear it.'
      : `${formatBeatPosition(event.measure, event.start, puzzle.meter)}${name}`;
    for (const control of [noteUp, noteDown]) control.hidden = !event?.pitch;
    noteUp.disabled = !notes || !event?.pitch || stepPlace(notes, event.pitch, 1) === undefined;
    noteDown.disabled = !notes || !event?.pitch || stepPlace(notes, event.pitch, -1) === undefined;
    noteRemove.hidden = !event;
    // Accidentals appear only where the student's own notes give this line or space more than one.
    noteSigns.hidden = choices.length < 2;
    noteSigns.replaceChildren(...choices.map(pitch => {
      const choice = button(signText(pitch), () => {
        const current = activeEvent();
        if (current) applyNoteEdit(setPitch(workspace, current.id, pitch), current.id);
      });
      choice.dataset.sign = String(pitch.accidental);
      choice.setAttribute('aria-label', signName(pitch));
      choice.title = signName(pitch);
      choice.setAttribute('aria-pressed', String(samePitch(pitch, event?.pitch)));
      return choice;
    }));
    if (focusedSign) noteSigns.querySelector<HTMLElement>(`[data-sign="${focusedSign}"]`)?.focus({ preventScroll: true });
  }

  /** The first pitch is marked until something stands there. The tutorial's example covers it too. */
  function showsStart(): boolean {
    const first = puzzle.melody && firstAttack(puzzle);
    if (!first || computeDemoTarget()?.symbol.source.id === first.source.id) return false;
    return !workspace.events.some(event => event.measure === first.measure &&
      compare(event.start, first.localStart) <= 0 && compare(first.localStart, add(event.start, placedEventDuration(event))) < 0);
  }
  /** The staff drawn now, or as it would look after an edit that is still under the pointer. */
  function drawStaff(state: WorkspaceState, active: string | null, preview = false) {
    const lit = active && state.events.some(event => event.id === active) ? tiedChain(state, active) : new Set<string>();
    const staff = melodicStaff(puzzle, state, lit, showsStart());
    staff.svg.classList.toggle('is-preview', preview);
    // While a piece is held, gold can only go away. Coming back is for the release.
    const gold = goldMarks(state), settled = preview ? goldMarks(workspace) : gold;
    for (const [id, mark] of gold) if ((mark.pitch || mark.given) && settled.get(id)?.pitch === mark.pitch) staff.svg.querySelector(`[data-event-id="${id}"]`)?.classList.add('is-right');
    return staff;
  }
  let previewDigest = '';
  function showStaffPreview(next: WorkspaceState | null, eventId: string | null = null) {
    if (!puzzle.melody) return;
    const digest = next ? workspaceDigest(next) + eventId : '';
    if (digest === previewDigest) return;
    previewDigest = digest;
    workspaceTrack.querySelector('.rc-notation-svg')?.replaceWith(
      drawStaff(next ?? workspace, next ? eventId : activeId, Boolean(next)).svg);
    workspaceTrack.classList.toggle('is-previewing', Boolean(next));
  }
  /** Staff steps above the bottom line for a height on the screen. */
  function staffPlaceAt(clientY: number): number {
    const rect = workspaceTrack.querySelector('.rc-notation-svg')!.getBoundingClientRect();
    return positionAt(puzzle, (clientY - rect.top) / rect.height * staffFrame(puzzle).height);
  }
  function stepPixels(): number {
    const rect = workspaceTrack.querySelector('.rc-notation-svg')!.getBoundingClientRect();
    return STEP * rect.height / staffFrame(puzzle).height;
  }
  /** The pitch a note takes at this height. Replacing a note's length keeps its pitch unless the drop clearly points elsewhere. */
  function pitchAt(clientY: number, type: WrittenType, measure: number, start: Fraction): SpelledPitch {
    const place = nearestPlace(puzzle.melody!, staffPlaceAt(clientY));
    const there = workspace.events.find(event => event.pitch && event.measure === measure && compare(event.start, start) === 0);
    const distance = there?.pitch ? Math.abs(diatonic(there.pitch) - place) : Infinity;
    if (there?.pitch && distance <= (there.type === type ? 0 : 1)) return there.pitch;
    return spellingFor(puzzle, workspace, place, { measure, start, ...(there ? { ignoreId: there.id } : {}) });
  }
  function placeAt(key: PieceKey, measure: number, start: Fraction, clientY?: number): WorkspaceMutationResult {
    const [kind, type] = key.split(':') as ['note' | 'rest', WrittenType];
    const there = workspace.events.find(event => event.pitch && event.measure === measure && compare(event.start, start) === 0);
    const pitch = kind !== 'note' || !puzzle.melody ? undefined
      : clientY !== undefined ? pitchAt(clientY, type, measure, start)
      : there?.pitch ?? startingPitch(puzzle, workspace, measure, start);
    return placeOrReplaceEvent(workspace, puzzle, kind, type, measure, start, pitch);
  }
  /** Which piece an edit's preview should light up. */
  function touchedId(result: WorkspaceMutationResult, eventId?: string): string | null {
    if (!result.ok) return null;
    if (eventId) return eventId;
    const fp = result.detail?.footprint;
    const known = new Set(workspace.events.map(event => event.id));
    return result.state.events.find(event => !known.has(event.id))?.id ??
      result.state.events.find(event => event.kind === 'note' && !workspace.events.includes(event))?.id ??
      (fp ? result.state.events.find(event => event.measure === fp.measure && compare(event.start, fp.start) === 0)?.id : undefined) ?? null;
  }

  // Tap a blueprint block to hear it. Looking and listening come before placing.
  let blueprintFlash: ReturnType<typeof setTimeout> | undefined;
  function hearBlock(block: Element) {
    const pitch = puzzle.melody?.pitches[block.getAttribute('data-bp-id') ?? ''];
    if (!pitch) return;
    hear(pitch);
    blueprintHost.querySelectorAll('.is-sounding').forEach(other => other.classList.remove('is-sounding'));
    block.classList.add('is-sounding');
    clearTimeout(blueprintFlash);
    blueprintFlash = setTimeout(() => block.classList.remove('is-sounding'), 420);
  }
  blueprintHost.addEventListener('click', event => {
    const block = (event.target as Element).closest('[data-bp-id]');
    if (block) hearBlock(block);
  });
  blueprintHost.addEventListener('keydown', event => {
    const block = (event.target as Element).closest<SVGElement>('[data-bp-id]');
    if (!block) return;
    if (event.key === 'Enter' || event.key === ' ') { event.preventDefault(); hearBlock(block); return; }
    if (event.key !== 'ArrowLeft' && event.key !== 'ArrowRight') return;
    event.preventDefault();
    const blocks = [...blueprintHost.querySelectorAll<SVGElement>('[data-bp-id]')];
    const next = blocks[blocks.indexOf(block) + (event.key === 'ArrowRight' ? 1 : -1)];
    if (!next) return;
    block.setAttribute('tabindex', '-1'); next.setAttribute('tabindex', '0'); next.focus();
  });

  // With a note chosen from the palette, a mouse shows where it would land before the click.
  workspaceTrack.addEventListener('pointermove', event => {
    if (!puzzle.melody || drag || event.pointerType === 'touch') return;
    const at = selectedPiece?.startsWith('note:') || selectedPiece?.startsWith('rest:') ? armedPlace(event.target as Element) : null;
    const result = at && placeAt(selectedPiece!, at.measure, at.start, event.clientY);
    if (result && result.ok && result.changed !== false) showStaffPreview(result.state, touchedId(result));
    else showStaffPreview(null);
  });
  workspaceTrack.addEventListener('pointerleave', () => { if (!drag) showStaffPreview(null); });
  function armedPlace(target: Element): { measure: number; start: Fraction } | null {
    const placed = workspace.events.find(event => event.id === target.closest<HTMLElement>('[data-placed-drag]')?.dataset.placedDrag);
    if (placed) return placed;
    const slot = target.closest<HTMLElement>('[data-drop-slot]');
    return slot && { measure: Number(slot.dataset.measure), start: fraction(Number(slot.dataset.startNum), Number(slot.dataset.startDen)) };
  }

  function saveRoundDraft() {
    if (!synchronizedRound || classRole !== 'student' || !craftStorageKey) return;
    try {
      const draft: CraftRoundDraft = {
        round: roundId,
        workspace,
        credited,
        attempts,
        buildGoal: activeGoalPath,
        ...(submittedDigest !== undefined ? { submittedDigest } : {}),
        ...(pendingResult ? { pendingResult } : {}),
      };
      sessionStorage.setItem(craftStorageKey, JSON.stringify(draft));
      if (draftWarning.textContent) draftWarning.textContent = '';
    } catch {
      if (!draftWarning.textContent) draftWarning.textContent = 'Draft not saved. Refreshing may lose your work.';
    }
  }

  function clearRoundDraft() {
    if (!craftStorageKey) return;
    draftWarning.textContent = '';
    try { sessionStorage.removeItem(craftStorageKey); } catch {
      // The round has ended. readCraftDraft rejects this draft on the next round.
    }
  }

  function computeActiveMs(): number {
    const state = room?.state;
    const cm = state?.classMode;
    if (!room || !cm) return 0;
    const raw = cm.activeMs + (cm.paused ? 0 : Math.max(0, Date.now() - room.receivedAt));
    return Math.min(8 * 3600_000, Math.max(0, Math.round(raw)));
  }

  function syncClassReceipt() {
    if (!synchronizedRound || classRole !== 'student' || roomEnded) {
      classReceipt.hidden = true;
      classReceipt.textContent = '';
      return;
    }
    classReceipt.hidden = false;
    const state = room?.state;
    const serverRes = state?.response as RhythmCraftResult | undefined;
    if (pendingResult) {
      if (!room?.connected) {
        classReceipt.textContent = craftStorageKey && !draftWarning.textContent
          ? 'Draft saved in this tab. Reconnecting to submit score…'
          : 'Reconnecting to submit score…';
      } else if (state?.classMode?.paused) {
        classReceipt.textContent = 'Paused for Eyes up. Your score will submit when class resumes.';
      } else {
        classReceipt.textContent = 'Submitting score…';
      }
      return;
    }
    if (serverRes && typeof serverRes === 'object') {
      const pctScore = serverRes.total > 0 ? Math.round((serverRes.correct / serverRes.total) * 100) : 0;
      classReceipt.textContent = serverRes.solved
        ? `Score submitted · 100% (${serverRes.correct}/${serverRes.total})`
        : `Score submitted · ${pctScore}% (${serverRes.correct}/${serverRes.total}) — keep refining or wait for the next round.`;
      return;
    }
    classReceipt.textContent = draftWarning.textContent ? '' : 'Round open · Build the rhythm and press Submit to send your score.';
  }

  function flushPendingResult() {
    if (!synchronizedRound || classRole !== 'student' || !room || !pendingResult || roomEnded) return;
    const state = room.state;
    if (!room.connected || !state || state.round !== roundId || state.classMode?.paused) return;
    if (lastSentAttempt === pendingResult.attempts && Date.now() - lastSentAt < 1500) return;
    if (room.send('craftResult', { round: roundId, result: pendingResult })) {
      lastSentAttempt = pendingResult.attempts;
      lastSentAt = Date.now();
    }
  }

  function syncClassControls() {
    const locked = synchronizedRound && !roomEnded;
    const presetLocked = isClassroomPresetLocked();
    newPuzzleBtn.hidden = locked;
    changeLevelBtn.hidden = presetLocked || classRole === 'projector';
    if (classRole === 'projector') {
      listeningBar.hidden = locked;
      workspaceSection.hidden = locked;
      paletteHost.inert = locked;
    }
    syncClassReceipt();
  }

  function syncProgress(event: StorageEvent) {
    if (hideRewards || (event.key !== progressKey && event.key !== null)) return;
    progress = progressStore.read();
    lastAward = null;
    justBuilt = undefined;
    renderAll();
  }
  window.addEventListener('storage', syncProgress);

  function setStatus(message: string, tone: 'neutral' | 'error' | 'success' = 'neutral') {
    foremanStatus.textContent = message;
    hud.dataset.tone = tone;
  }

  function clearHistory() {
    undoStack = [];
    redoStack = [];
  }

  function pushHistory(previous: WorkspaceState) {
    undoStack = [...undoStack.slice(-(MAX_HISTORY - 1)), previous];
    redoStack = [];
  }

  function applyHistorySnapshot(next: WorkspaceState, statusText: string) {
    player.stop();
    workspace = next;
    validation = null;
    lastAward = null;
    justBuilt = undefined;
    if (selectedPiece) {
      const rem = remainingPieceCounts(puzzle, workspace)[selectedPiece] ?? 0;
      if (rem <= 0) selectedPiece = null;
    }
    saveRoundDraft();
    setStatus(statusText);
    renderAll();
  }

  function handleUndo() {
    if (undoStack.length === 0) return;
    const previous = undoStack[undoStack.length - 1]!;
    undoStack = undoStack.slice(0, -1);
    redoStack = [...redoStack.slice(-(MAX_HISTORY - 1)), workspace];
    applyHistorySnapshot(previous, 'Undid last change.');
  }

  function handleRedo() {
    if (redoStack.length === 0) return;
    const next = redoStack[redoStack.length - 1]!;
    redoStack = redoStack.slice(0, -1);
    undoStack = [...undoStack.slice(-(MAX_HISTORY - 1)), workspace];
    applyHistorySnapshot(next, 'Redid change.');
  }

  // --- Listen First ---
  const paidSoFar = () => totalMaterialCount(credited) + totalMaterialCount(earBonus(secured));
  /** Compare the whole construction with the target, once, because the student asked or moved on. Whatever is new is paid
   * and lit. Everything right gets its proof, so gold can follow it through later edits. */
  function checkByEar() {
    const before = secured, right = rightParts(puzzle, workspace);
    const fresh = newParts(before, byEar(right, opened));
    secured = [...before, ...fresh];
    for (const part of right) checked.add(part.proof);
    const result = checkWork(), gained = addMaterials(creditPieces(result), earBonus(fresh));
    const delivered = deliverPerformance(result);
    deposit(addMaterials(gained, delivered));
    celebrate(fresh);
    return { before, right, fresh, gained, delivered };
  }
  function writeReport({ right, fresh, gained }: ReturnType<typeof checkByEar>, next?: string) {
    const more = disclosure === 'full' || next ? undefined : !puzzle.melody ? 'the blueprint' : disclosure === 'sound' ? 'the rhythm' : 'the melody';
    report = {
      right: right.filter(part => !part.given), gained, gainedByEar: totalMaterialCount(earBonus(fresh)), total: paidSoFar(),
      next: next ?? nextStep(puzzle, workspace, right, totalRemainingPieces(puzzle, workspace), disclosure),
      help: more && `Need help? Reveal ${more}.${paidSoFar() ? ' You keep it all.' : ''}`,
    };
    noteSpoken.textContent = [report.next, report.help].filter(Boolean).join(' ');
  }
  /** What the gold may show for a construction: only what a check has already told the student. */
  function goldMarks(state: WorkspaceState): ReadonlyMap<string, RightMark> {
    return listening && checked.size ? rightMarks(rightParts(puzzle, state).filter(part => checked.has(part.proof))) : new Map();
  }
  /** Light the pieces that were found by ear, then let go. Nothing waits for it. */
  function celebrate(parts: readonly EarPart[]) {
    clearTimeout(foundTimer);
    found = null;
    if (!parts.length) return;
    const inOrder = [...workspace.events].sort((a, b) => a.measure - b.measure || compare(a.start, b.start)).map(event => event.id);
    const marks = foundMarks(parts, inOrder);
    found = { marks, since: performance.now() };
    foundTimer = setTimeout(() => {
      found = null;
      workspaceTrack.querySelectorAll('.rc-found').forEach(node => node.remove());
    }, 1700 + marks.size * 70);
  }
  function openTo(next: Disclosure) {
    disclosure = next;
    blueprintHost.classList.add('is-unrolling');
    clearTimeout(unrollTimer);
    unrollTimer = setTimeout(() => blueprintHost.classList.remove('is-unrolling'), 700);
  }
  function revealNext() {
    // The next label can appear under a double click. One press opens one layer.
    if (disclosure === 'full' || performance.now() - revealedAt < 700) return;
    revealedAt = performance.now();
    clearTimeout(autoplayTimer);
    const hadFocus = roll.node.contains(document.activeElement);
    const top = blueprintSection.getBoundingClientRect().top;
    const next = nextDisclosure(disclosure, Boolean(puzzle.melody));
    // Opening a layer for the first time is a stopping place: what was built until now was built without it.
    const check = disclosure === opened && workspace.events.length ? checkByEar() : undefined;
    if (disclosure === opened) opened = next;
    validation = null;
    justBuilt = undefined;
    openTo(next);
    if (check) writeReport(check);
    const here = disclosure === 'rhythm' ? 'Here’s the rhythm. The melody is still yours to find.'
      : puzzle.melody ? 'Here’s the melody. Tap a block to hear it.' : 'Here’s the blueprint. Your pieces stay where you put them.';
    setStatus(check?.fresh.length ? `${checkHeadline(check.fresh, check.right, check.before)} ${here}` : here, check?.fresh.length ? 'success' : 'neutral');
    renderAll();
    // On a phone the buttons above can take another line. The board stays under the student's finger.
    window.scrollBy(0, blueprintSection.getBoundingClientRect().top - top);
    if (hadFocus) blueprintPlay.focus({ preventScroll: true });
  }
  /** Hide everything again and trust the ear. It changes nothing about what the puzzle can still pay. */
  function rollUp() {
    if (disclosure === 'sound') return;
    disclosure = 'sound';
    validation = null;
    // The way back is on the roll itself, and the words about the next layer no longer fit.
    if (report) report = { ...report, help: undefined };
    justBuilt = undefined;
    setStatus('Rolled up! Listen, then see how much you remember.');
    renderAll();
    blueprintPlay.focus({ preventScroll: true });
  }
  /** Every Submit is checked and paid, finished or not. The words say what is new, the report what it earned and what to try. */
  function submitListening() {
    if (!workspace.events.length) {
      setStatus('Place what you hear, then Submit.');
      renderAll();
      return;
    }
    const result = checkWork(), check = checkByEar();
    // A match opens the rest of the blueprint as the proof.
    if (result.ok && disclosure !== 'full') openTo('full');
    if (result.ok) opened = 'full';
    validation = disclosure === 'full' ? result : null;
    writeReport(check, result.ok ? 'Play Yours, then press Next puzzle.' : undefined);
    setStatus(result.ok ? result.summary + (secured.length ? ` You found ${describeParts(secured)} by ear!` : '') + performInvitation(check.delivered) : checkHeadline(check.fresh, check.right, check.before),
      result.ok || check.fresh.length ? 'success' : 'neutral');
    renderAll();
  }

  const openingStatus = () => !listening ? 'Match the blueprint. Submit anytime to earn materials for correct pieces.'
    : 'Listen, then build what you hear. Replay it anytime.';

  function regeneratePuzzle() {
    player.stop();
    voice.stop();
    // Moving on is a stopping place too. What the student heard so far is theirs.
    const fresh = opened !== 'full' && workspace.events.length ? checkByEar().fresh : [];
    const award = fresh.length ? lastAward : null;
    puzzle = makePuzzle();
    listening = listenFirst;
    disclosure = opened = listening ? 'sound' : 'full';
    secured = [];
    performed = freshPerform();
    performView?.forget();
    checked = new Set();
    report = null;
    celebrate([]);
    puzzleConfigDigest = wantedDigest();
    activeId = null;
    workspace = createEmptyWorkspace();
    clearHistory();
    validation = null;
    selectedPiece = null;
    credited = zeroMaterials();
    lastAward = award;
    justBuilt = undefined;
    if (fresh.length) setStatus(`You found ${describeParts(fresh)} by ear! Here’s a new one.`, 'success');
    else setStatus(openingStatus());
  }

  function handleNewPuzzle() {
    if (synchronizedRound || askAboutWaiting(handleNewPuzzle)) return;
    step = 'workspace';
    regeneratePuzzle();
    renderAll();
    playNewTarget();
  }

  function handleReset() {
    player.stop();
    if (workspace.events.length === 0 && workspace.ties.length === 0) return;
    pushHistory(workspace);
    workspace = createEmptyWorkspace();
    validation = null;
    selectedPiece = null;
    lastAward = null;
    justBuilt = undefined;
    saveRoundDraft();
    setStatus('Workspace cleared — all pieces returned to the palette.');
    renderAll();
  }

  const checkWork = () => puzzle.melody ? validateMelody(puzzle, workspace) : validatePuzzle(puzzle, workspace, 'exact');
  /** Materials for correct pieces that this puzzle has not paid for yet. */
  function creditPieces(result: ValidationResult): MaterialCounts {
    const gained = { ...zeroMaterials() };
    for (const { id } of materialCatalog) gained[id] = Math.max(0, result.earned[id] - credited[id]);
    credited = addMaterials(credited, gained);
    return gained;
  }
  function deposit(gained: MaterialCounts) {
    lastAward = gained;
    if (!totalMaterialCount(gained)) return;
    void progressStore.update(previous => ({
      ...previous, materials: addMaterials(previous.materials, gained),
    })).then(updated => {
      progress = updated;
      renderMaterials();
      goalBar.update({
        progress: visibleProgress(),
        pathId: activeGoalPath,
        config,
        synchronizedRound,
        lastAward,
        justBuilt,
      });
    });
  }

  // --- Perform ---
  /** The first Submit that matches delivers what the student earned by playing. */
  function deliverPerformance(result: ValidationResult): MaterialCounts {
    if (!performAvailable || !result.ok) return zeroMaterials();
    const { progress: next, deposit: waiting } = finishBuilding(performed);
    performed = next;
    return waiting;
  }
  function performInvitation(delivered: MaterialCounts): string {
    if (!performAvailable) return '';
    const count = totalMaterialCount(delivered);
    return (count ? ` ${count} from performing ${count === 1 ? 'is' : 'are'} here too.` : '') + (performed.facts.has('take:notes') ? '' : ' Can you play it?');
  }
  function openPerform() {
    player.stop(); voice.stop(); stopComparing();
    clearTimeout(autoplayTimer);
    if (!performView) {
      performView = createPerformView({
        now: () => ({ puzzle, workspace, disclosure, opened, showStart: showsStart(), labels: melody.labels }),
        progress: () => performed,
        tempo: () => bpm,
        setTempo: value => { bpm = value; tempoInput.value = String(value); },
        sound: () => sound,
        foreman: (mood, present) => renderConstructionBuddy(getBuddy(), activeGoalPath, getTheme(), mood, present),
        finished: reading => {
          const played = performed.facts.has('take:notes');
          const { progress: next, fresh, earned, deposit: ready } = bankTake(performed, takeFacts(reading, id => knownByEar(id, listening, opened, secured)));
          performed = next;
          if (totalMaterialCount(ready)) deposit(ready);
          return { fresh, earned, played };
        },
        back: closePerform,
        next: handleNewPuzzle,
      });
      node.append(performView.node);
    }
    benchScroll = window.scrollY;
    step = 'perform';
    renderAll();
    performView.open();
  }
  /** Everything on the bench is as it was: this only shows it again. */
  function closePerform() {
    step = 'workspace';
    renderAll();
    const top = benchScroll;
    requestAnimationFrame(() => window.scrollTo?.({ top, behavior: 'auto' }));
    performBtn.focus({ preventScroll: true });
  }

  const waitingDialog = el('dialog', 'rc-waiting-dialog');
  waitingDialog.setAttribute('aria-labelledby', 'rc-waiting-title');
  let whenStaying: (() => void) | undefined, leaving = false;
  /** Before a puzzle goes, say what would go with it. True means the student is being asked. */
  function askAboutWaiting(leave: () => void, stay?: () => void): boolean {
    const count = totalMaterialCount(performed.pending);
    if (!count || leaving) return false;
    whenStaying = stay;
    const title = el('h2', '', `${count === 1 ? '1 material is' : `${count} materials are`} waiting for you`), actions = el('div', 'rc-waiting-actions');
    title.id = 'rc-waiting-title';
    const close = (then?: () => void) => { waitingDialog.close(); then?.(); };
    actions.append(
      button('Keep building', () => close(whenStaying), true),
      button('Leave them and start fresh', () => close(() => { leaving = true; leave(); leaving = false; })),
    );
    waitingDialog.replaceChildren(title, el('p', '', 'You earned them by performing. Finish building this one and press Submit to collect them.'), actions);
    waitingDialog.showModal();
    return true;
  }
  waitingDialog.addEventListener('cancel', () => whenStaying?.());
  node.append(waitingDialog);
  function warnBeforeLeaving(event: BeforeUnloadEvent) { if (totalMaterialCount(performed.pending)) event.preventDefault(); }
  window.addEventListener('beforeunload', warnBeforeLeaving);

  function handleSubmit() {
    activeId = null;
    selectedPiece = null;
    justBuilt = undefined;
    if (listening) { submitListening(); return; }
    const result = checkWork();
    validation = result;

    if (hideRewards) {
      lastAward = null;
      setStatus(result.summary, result.ok ? 'success' : 'error');
      renderAll();
      return;
    }

    const paid = creditPieces(result), delivered = deliverPerformance(result), gained = addMaterials(paid, delivered);
    const gains = materialCatalog.filter(({ id }) => gained[id]).map(({ id, label }) => `+${gained[id]} ${label}`);
    deposit(gained);
    if (synchronizedRound && classRole === 'student' && !roomEnded) {
      const digest = workspaceDigest(workspace);
      if (attempts === 0 || digest !== submittedDigest) {
        attempts += 1;
        submittedDigest = digest;
        const total = craftPuzzleTotal(puzzle);
        const correct = Math.min(total, totalMaterialCount(result.earned));
        pendingResult = {
          correct,
          total,
          solved: result.ok,
          attempts,
          activeMs: computeActiveMs(),
        };
      }
      saveRoundDraft();
      flushPendingResult();
      syncClassReceipt();
    }
    const feedback = gains.length ? gains.join(', ') + '. ' : '';
    setStatus(feedback + result.summary + (result.ok ? performInvitation(delivered) : ''), result.ok ? 'success' : gains.length ? 'neutral' : 'error');
    renderAll();
  }

  function applyMutation(result: WorkspaceMutationResult, successNote?: string) {
    if (!result.ok) {
      setStatus(result.reason, 'error');
      return false;
    }
    if (result.changed === false) {
      return false;
    }
    player.stop();
    pushHistory(workspace);
    workspace = result.state;
    validation = null;
    lastAward = null;
    justBuilt = undefined;
    saveRoundDraft();
    const message =
      result.summary ??
      successNote ??
      `Placed! ${totalRemainingPieces(puzzle, workspace)} pieces remaining.`;
    setStatus(message);

    if (selectedPiece) {
      const rem = remainingPieceCounts(puzzle, workspace)[selectedPiece] ?? 0;
      if (rem <= 0) selectedPiece = null;
    }
    renderAll();
    return true;
  }

  /** `clientY` is where a pointer chose the height. The keyboard leaves it out. */
  function applyPieceToSlot(key: PieceKey, measure: number, start: Fraction, clientY?: number) {
    if (!key.startsWith('note:') && !key.startsWith('rest:')) return false;
    const result = placeAt(key, measure, start, clientY);
    const touched = touchedId(result);
    const applied = applyNoteEdit(result, touched ?? undefined);
    if (applied && clientY === undefined && activeId) focusPlaced(activeId);
    return applied;
  }

  function applyPieceToEvent(key: PieceKey, eventId: string) {
    if (key === 'mod:dot') return applyMutation(attachDotResolving(workspace, puzzle, eventId));
    if (key.startsWith('art:')) {
      return applyMutation(
        attachArticulation(workspace, puzzle, eventId, key.slice(4) as ArticulationMark),
      );
    }
    if (key.startsWith('dyn:')) {
      return applyMutation(
        attachDynamic(workspace, puzzle, eventId, key.slice(4) as DynamicMark),
      );
    }
    return false;
  }

  function computeDemoTarget() {
    // The example is a piece of the answer, so it waits until the whole blueprint is open.
    if (!walkthroughOpen || hideRewards || step !== 'workspace' || disclosure !== 'full') return null;
    const derived = deriveScore(puzzle.score);
    const openSymbol = derived.symbols.find(sym => {
      const symEnd = add(sym.localStart, sym.duration);
      return !workspace.events.some(
        ev =>
          ev.measure === sym.measure &&
          compare(ev.start, symEnd) < 0 &&
          compare(sym.localStart, add(ev.start, placedEventDuration(ev))) < 0,
      );
    }) ?? derived.symbols[0];
    if (!openSymbol) return null;
    return {
      symbol: openSymbol,
      key: eventPieceKey(openSymbol.source.kind, openSymbol.source.type),
    };
  }

  function renderMaterials() {
    const shown = visibleProgress();
    for (const meta of materialCatalog) {
      const entry = materialValueEls.get(meta.id)!;
      entry.count.textContent = String(shown.materials[meta.id]);
      const gained = lastAward ? lastAward[meta.id] : 0;
      entry.delta.hidden = !gained;
      if (gained) entry.delta.textContent = `+${gained}`;
    }
  }

  function renderBlueprintArea() {
    const presetName = craftConfigLabel(config);
    stageMeta.textContent = `${puzzle.meter} · ${presetName}`;
    for (const { id, item, count } of rewardValues) {
      const val = puzzle.reward[id];
      item.hidden = val <= 0;
      count.textContent = `+${val}`;
    }
    const extra = gutterWidth();
    if (disclosure !== 'full') roll.update(disclosure, Boolean(puzzle.melody), disclosure === opened);
    blueprintHost.replaceChildren(
      disclosure === 'sound' ? renderBlankSheet(puzzle, extra, roomy.matches)
        : disclosure === 'rhythm' ? renderBlueprint(puzzle, validation, { extra, trim: true, described: true, playable: true })
        : puzzle.melody ? renderMelodicBlueprint(puzzle, validation, { labels: melody.labels, extra, roomy: roomy.matches })
        : renderBlueprint(puzzle, validation, { described: listening }),
      ...(listening && puzzle.melody ? [sheetSizer(puzzle, extra, roomy.matches)] : []),
      ...(disclosure === 'full' ? [] : [roll.node]),
    );

    // Shared Beat Ruler aligned to blueprint & notation coordinates
    beatRuler.replaceChildren();
    const gutter = el('span', 'rc-ruler-gutter', 'BEAT');
    gutter.style.width = pct(BLUEPRINT_LEFT);
    beatRuler.append(gutter);
    const beatsPerBar = puzzle.meter === '6/8' ? 6 : Number(puzzle.meter.split('/')[0]);
    for (let m = 0; m < 2; m++) {
      const barLen = fraction(puzzle.score.measures[m]!.meter[0], puzzle.score.measures[m]!.meter[1]);
      const step = puzzle.meter === '6/8' ? fraction(1, 8) : fraction(1, 4);
      for (let b = 0; b < beatsPerBar; b++) {
        const pos = fraction(b * step[0], step[1]);
        const tick = el('span', 'rc-ruler-tick', String(b + 1));
        tick.style.left = pct(xForMeasureFraction(m, pos, barLen));
        if (b === 0) tick.classList.add('is-downbeat');
        beatRuler.append(tick);
      }
    }
    const barSplit = el('span', 'rc-ruler-barline');
    barSplit.style.left = pct(BLUEPRINT_LEFT + MEASURE_SPAN + BAR_GAP / 2);
    beatRuler.append(barSplit);
  }

  function renderWorkspaceArea(demo: ReturnType<typeof computeDemoTarget>) {
    workspaceTrack.replaceChildren();
    workspaceTrack.dataset.selectedCategory = selectedPiece ? pieceMetadata(selectedPiece).category : '';
    workspaceTrack.dataset.selectedPiece = selectedPiece ?? '';

    previewDigest = '';
    workspaceTrack.classList.remove('is-previewing');
    if (activeId && !activeEvent()) activeId = null;
    const melodic = puzzle.melody ? drawStaff(workspace, activeId) : undefined;
    const gold = goldMarks(workspace);
    if (listening) listenReport.update(report, Boolean(puzzle.melody));
    const staffHeight = melodic?.height ?? STAFF_HEIGHT;
    workspaceTrack.append(melodic?.svg ?? renderNotationStaff(puzzle, workspace));
    const overlay = el('div', 'rc-ws-overlay');

    for (let m = 0; m < 2; m++) {
      const bar = puzzle.score.measures[m]!;
      const barLen = fraction(bar.meter[0], bar.meter[1]);
      const mBox = el('div', 'rc-ws-measure');
      mBox.dataset.measure = String(m);
      mBox.style.left = pct(BLUEPRINT_LEFT + m * (MEASURE_SPAN + BAR_GAP));
      mBox.style.width = pctWidth(MEASURE_SPAN);

      // Mismatch highlight overlays for this measure
      if (validation && !validation.ok) {
        for (const mis of validation.mismatches.filter(item => item.measure === m)) {
          const highlight = el('div', 'rc-ws-mismatch');
          highlight.dataset.mismatch = 'true';
          highlight.dataset.mismatchKind = mis.kind;
          const leftFrac = toNumber(divide(mis.start, barLen));
          const spanFrac = toNumber(divide(add(mis.end, [-mis.start[0], mis.start[1]]), barLen));
          highlight.style.left = `${leftFrac * 100}%`;
          highlight.style.width = `${spanFrac * 100}%`;
          highlight.title = mis.message;
          mBox.append(highlight);
        }
      }

      // Snap drop slots
      const positions = snapPositionsForMeasure(puzzle.meter, puzzle.snapStep);
      const stepRatio = toNumber(divide(puzzle.snapStep, barLen));
      for (const pos of positions) {
        const covered = workspace.events.some(
          e =>
            e.measure === m &&
            compare(e.start, pos) <= 0 &&
            compare(pos, add(e.start, placedEventDuration(e))) < 0,
        );
        const slot = el('button', 'rc-slot');
        slot.type = 'button';
        slot.dataset.dropSlot = 'true';
        slot.dataset.measure = String(m);
        slot.dataset.startNum = String(pos[0]);
        slot.dataset.startDen = String(pos[1]);
        slot.style.left = `${toNumber(divide(pos, barLen)) * 100}%`;
        slot.style.width = `${stepRatio * 100}%`;
        const isBeat = puzzle.meter === '6/8'
          ? divide(pos, fraction(1, 8))[1] === 1
          : divide(pos, fraction(1, 4))[1] === 1;
        if (isBeat) slot.classList.add('is-beat');
        if (covered) {
          slot.classList.add('is-covered');
          slot.tabIndex = -1;
          slot.setAttribute('aria-hidden', 'true');
        } else {
          const posLabel = formatBeatPosition(m, pos, puzzle.meter);
          slot.setAttribute('aria-label', `${posLabel} empty slot`);
          slot.addEventListener('click', event => {
            if (suppressDragClick) return;
            if (!selectedPiece) {
              setStatus(`Choose a note or rest from the palette to place at ${posLabel}.`);
              return;
            }
            if (selectedPiece.startsWith('note:') || selectedPiece.startsWith('rest:')) {
              applyPieceToSlot(selectedPiece, m, pos, event.detail > 0 ? event.clientY : undefined);
            } else {
              setStatus(pieceMetadata(selectedPiece).hint, 'error');
            }
          });
        }
        mBox.append(slot);
      }

      // Non-destructive walkthrough demo ghost (kept completely outside workspace.events)
      if (demo && demo.symbol.measure === m) {
        const sym = demo.symbol;
        const symEnd = add(sym.localStart, sym.duration);
        const slotFree = !workspace.events.some(
          ev =>
            ev.measure === m &&
            compare(ev.start, symEnd) < 0 &&
            compare(sym.localStart, add(ev.start, placedEventDuration(ev))) < 0,
        );
        if (slotFree) {
          const demoGhost = el('div', 'rc-demo-ghost');
          demoGhost.setAttribute('aria-hidden', 'true');
          demoGhost.dataset.demoKey = demo.key;
          demoGhost.style.left = `${toNumber(divide(sym.localStart, barLen)) * 100}%`;
          demoGhost.style.width = `${toNumber(divide(sym.duration, barLen)) * 100}%`;
          const demoPitch = puzzle.melody?.pitches[sym.source.id];
          const badge = el('span', 'rc-demo-tag', 'Example');
          if (puzzle.melody) {
            // The example is written on the staff itself, at its pitch, and never joins the student's work.
            const example: PlacedEvent = {
              id: 'demo', measure: m, start: sym.localStart, kind: sym.source.kind, type: sym.source.type, dots: 0,
              ...(demoPitch ? { pitch: demoPitch } : {}),
            };
            const drawn = melodicStaff(puzzle, { events: [example], ties: [], nextId: 1 }).svg.querySelector('[data-event-id="demo"]');
            if (drawn) {
              drawn.classList.add('is-demo');
              workspaceTrack.querySelector('.rc-notation-svg')?.append(drawn);
            }
            demoGhost.append(badge);
          } else demoGhost.append(renderPieceIcon(demo.key), badge);
          mBox.append(demoGhost);
        }
      }

      // Placed events in this measure
      const placed = workspace.events
        .filter(e => e.measure === m)
        .sort((a, b) => compare(a.start, b.start));

      for (const ev of placed) {
        const evDur = placedEventDuration(ev);
        const leftPct = toNumber(divide(ev.start, barLen)) * 100;
        const widthPct = toNumber(divide(evDur, barLen)) * 100;
        const posLabel = formatBeatPosition(m, ev.start, puzzle.meter);

        const card = el('div', 'rc-placed');
        card.dataset.placedEventId = ev.id;
        card.dataset.kind = ev.kind;
        card.dataset.dropEvent = ev.id;
        card.style.left = `${leftPct}%`;
        card.style.width = `${widthPct}%`;

        const bodyBtn = el('button', 'rc-placed-body');
        bodyBtn.type = 'button';
        if (selectedPiece === 'mod:tie') bodyBtn.tabIndex = -1;
        bodyBtn.dataset.placedDrag = ev.id;
        bodyBtn.setAttribute(
          'aria-label',
          `${ev.dots ? 'Dotted ' : ''}${ev.type} ${ev.kind}${ev.pitch ? ` ${spokenPitch(ev.pitch)}` : ''} at ${posLabel}${ev.dynamic ? `, ${ev.dynamic}` : ''}${ev.articulation ? `, ${ev.articulation}` : ''}${describeMark(gold.get(ev.id))} — ${ev.pitch
            ? 'arrow keys move it, Shift with up or down changes its accidental, Delete removes it'
            : 'left and right arrow keys move it, Delete removes it'}`,
        );
        if (ev.id === activeId) card.classList.add('is-active');

        bodyBtn.addEventListener('click', event => {
          if (suppressDragClick) return;
          if (selectedPiece) {
            if (selectedPiece.startsWith('note:') || selectedPiece.startsWith('rest:')) {
              applyPieceToSlot(selectedPiece, ev.measure, ev.start, event.detail > 0 ? event.clientY : undefined);
              return;
            }
            if (selectedPiece === 'mod:dot') {
              if (ev.dots === 1) {
                applyMutation(removeDot(workspace, puzzle, ev.id), 'Dot returned to palette.');
              } else {
                applyPieceToEvent(selectedPiece, ev.id);
              }
              return;
            }
            if (selectedPiece.startsWith('art:')) {
              const art = selectedPiece.slice(4) as ArticulationMark;
              if (ev.articulation === art) {
                applyMutation(removeArticulation(workspace, ev.id), 'Articulation returned to palette.');
              } else {
                applyPieceToEvent(selectedPiece, ev.id);
              }
              return;
            }
            if (selectedPiece.startsWith('dyn:')) {
              const dyn = selectedPiece.slice(4) as DynamicMark;
              if (ev.dynamic === dyn) {
                applyMutation(removeDynamic(workspace, ev.id), 'Dynamic returned to palette.');
              } else {
                applyPieceToEvent(selectedPiece, ev.id);
              }
              return;
            }
            if (selectedPiece === 'mod:tie') {
              setStatus('Choose two adjacent notes to tie.', 'error');
              return;
            }
          }
          // A tap means "this one". Delete, Remove or dragging it off takes it away.
          selectPlaced(ev.id);
        });

        bodyBtn.addEventListener('keydown', e => {
          if ((e.key === 'ArrowLeft' || e.key === 'ArrowRight' || melodic && e.key.startsWith('Arrow')) && !e.ctrlKey && !e.metaKey && !e.altKey) {
            e.preventDefault();
            activeId = ev.id;
            if (e.key === 'ArrowUp' || e.key === 'ArrowDown') {
              const direction = e.key === 'ArrowUp' ? 1 : -1;
              if (e.shiftKey) signActive(direction); else stepActive(direction);
            } else nudgeActive(e.key === 'ArrowRight' ? 1 : -1);
            focusPlaced(ev.id);
            return;
          }
          if (e.key === 'Backspace' || e.key === 'Delete') {
            e.preventDefault();
            applyMutation(removeEvent(workspace, ev.id), 'Piece returned to palette.');
          }
        });

        card.append(bodyBtn);

        const { rawX, rawW } = eventSpanX(puzzle, ev);
        const marks = melodic ? melodic.markGeometry(ev) : markGeometry(puzzle, workspace, ev);
        const appendMarkHit = (
          className: string,
          rect: MarkRect,
          label: string,
          titleText: string,
          markKind: 'dot' | 'articulation' | 'dynamic',
          markValue: string | undefined,
          onRemove: () => void,
        ) => {
          const hit = el('button', `rc-mark-hit ${className}`);
          hit.type = 'button';
          hit.style.left = `${((rect.x - rawX) / rawW) * 100}%`;
          hit.style.top = `${(rect.y / staffHeight) * 100}%`;
          hit.style.width = `${(rect.w / rawW) * 100}%`;
          hit.style.height = `${(rect.h / staffHeight) * 100}%`;
          hit.dataset.placedMarkDrag = markKind;
          hit.dataset.eventId = ev.id;
          hit.dataset.markKind = markKind;
          if (markValue) hit.dataset.markValue = markValue;
          hit.setAttribute('aria-label', label);
          hit.title = titleText;
          hit.addEventListener('click', e => {
            e.stopPropagation();
            if (suppressDragClick) return;
            onRemove();
          });
          card.append(hit);
        };

        if (marks.dot) {
          appendMarkHit(
            'rc-chip-dot',
            marks.dot,
            `Remove dot from ${posLabel}`,
            'Drag to move dot, click to remove',
            'dot',
            undefined,
            () => {
              applyMutation(removeDot(workspace, puzzle, ev.id), 'Dot returned to palette.');
            },
          );
        }

        if (marks.articulation && ev.articulation) {
          const artKind = ev.articulation;
          appendMarkHit(
            'rc-chip-art',
            marks.articulation,
            `Remove ${artKind} from ${posLabel}`,
            `Drag to move ${artKind}, click to remove`,
            'articulation',
            artKind,
            () => {
              applyMutation(removeArticulation(workspace, ev.id), 'Articulation returned to palette.');
            },
          );
        }

        if (marks.dynamic && ev.dynamic) {
          const dynMark = ev.dynamic;
          appendMarkHit(
            'rc-chip-dyn',
            marks.dynamic,
            `Remove dynamic ${dynMark} from ${posLabel}`,
            `Drag to move ${dynMark}, click to remove`,
            'dynamic',
            dynMark,
            () => {
              applyMutation(removeDynamic(workspace, ev.id), 'Dynamic returned to palette.');
            },
          );
        }

        const lit = found?.marks.get(ev.id), right = gold.get(ev.id);
        const head = lit || right ? melodic?.noteCenter(ev.id) ?? { x: ev.kind === 'note' ? noteheadX(puzzle, ev) : rawX + rawW / 2, y: staffHeight / 2 } : undefined;
        if (right && head) {
          const box = (rect: MarkRect | undefined) => rect && { x: (rect.x - rawX) / rawW, y: rect.y / staffHeight, w: rect.w / rawW, h: rect.h / staffHeight };
          card.append(renderRight(right, (head.x - rawX) / rawW, { dynamic: box(marks.dynamic), articulation: box(marks.articulation) }));
        }
        if (lit && head) card.append(renderFound(lit, { x: (head.x - rawX) / rawW, y: head.y / staffHeight }, performance.now() - found!.since));
        mBox.append(card);
      }

      overlay.append(mBox);
    }

    const pairs = adjacentTiePairs(workspace, puzzle);
    const hasPrevPair = new Set(pairs.map(pair => pair.to.id));
    const hasNextPair = new Set(pairs.map(pair => pair.from.id));
    for (const pair of pairs) {
      if (pair.alreadyTied && pair.existingTieId) {
        const tg = melodic ? melodic.tieGeometry(pair.from, pair.to) : tieGeometry(puzzle, pair.from, pair.to);
        const tieBtn = el('button', 'rc-mark-hit rc-chip-tie');
        tieBtn.type = 'button';
        tieBtn.style.left = pct(tg.midX);
        tieBtn.style.top = `${(tg.bellyY / staffHeight) * 100}%`;
        tieBtn.style.width = pctWidth(tg.hitW);
        tieBtn.style.height = `${(tg.hitH / staffHeight) * 100}%`;
        tieBtn.dataset.placedMarkDrag = 'tie';
        tieBtn.dataset.tieId = pair.existingTieId;
        tieBtn.dataset.fromId = pair.from.id;
        tieBtn.dataset.toId = pair.to.id;
        tieBtn.setAttribute(
          'aria-label',
          `Remove tie from ${formatBeatPosition(pair.from.measure, pair.from.start, puzzle.meter)}`,
        );
        tieBtn.title = 'Drag to move tie, click to remove';
        const tieId = pair.existingTieId;
        tieBtn.addEventListener('click', () => {
          if (suppressDragClick) return;
          applyMutation(removeTie(workspace, tieId), 'Tie returned to palette.');
        });
        overlay.append(tieBtn);
      } else {
        const from = eventSpanX(puzzle, pair.from);
        const to = eventSpanX(puzzle, pair.to);
        const left = hasPrevPair.has(pair.from.id) ? noteheadX(puzzle, pair.from) : from.rawX;
        const right = hasNextPair.has(pair.to.id) ? noteheadX(puzzle, pair.to) : to.rawX + to.rawW;
        const tieZone = el('button', 'rc-tie-zone');
        tieZone.type = 'button';
        tieZone.dataset.dropTie = `${pair.from.id}:${pair.to.id}`;
        tieZone.dataset.fromId = pair.from.id;
        tieZone.dataset.toId = pair.to.id;
        tieZone.style.left = pct(left);
        tieZone.style.width = pctWidth(right - left);
        if (melodic) tieZone.style.setProperty('--tie-y', `${melodic.tieGeometry(pair.from, pair.to).bellyY / staffHeight * 100}%`);
        tieZone.addEventListener('pointerenter', () => {
          if (!drag?.active) showDropHover(tieZone);
        });
        tieZone.addEventListener('pointerleave', () => {
          if (!drag?.active) clearDropHover();
        });
        tieZone.addEventListener('focus', () => {
          if (!drag?.active) showDropHover(tieZone);
        });
        tieZone.addEventListener('blur', () => {
          if (!drag?.active) clearDropHover();
        });
        tieZone.setAttribute(
          'aria-label',
          `Tie ${formatBeatPosition(pair.from.measure, pair.from.start, puzzle.meter)} to ${formatBeatPosition(pair.to.measure, pair.to.start, puzzle.meter)}`,
        );
        tieZone.addEventListener('click', () => {
          if (suppressDragClick) return;
          applyMutation(attachTie(workspace, puzzle, pair.from.id, pair.to.id), 'Notes tied!');
        });
        overlay.append(tieZone);
      }
    }

    workspaceTrack.append(overlay);
  }

  function positionOpenHelp() {
    const popup = paletteHost.querySelector<HTMLElement>('.rc-piece-definition:popover-open');
    if (!popup) return;
    const anchor = popup.previousElementSibling!.getBoundingClientRect();
    if (anchor.bottom <= 0 || anchor.top >= innerHeight) {
      popup.hidePopover();
      return;
    }
    const margin = 8;
    const below = anchor.bottom + 4;
    const above = anchor.top - 4 - popup.offsetHeight;
    popup.style.left = `${Math.max(margin, Math.min(anchor.right - popup.offsetWidth, document.documentElement.clientWidth - popup.offsetWidth - margin))}px`;
    const top = below + popup.offsetHeight <= innerHeight - margin ? below : above;
    popup.style.top = `${Math.max(margin, Math.min(top, innerHeight - popup.offsetHeight - margin))}px`;
  }

  function renderPaletteArea(demo: ReturnType<typeof computeDemoTarget>) {
    const remaining = remainingPieceCounts(puzzle, workspace);
    const totalLeft = totalRemainingPieces(puzzle, workspace);

    remainingStatus.textContent = totalLeft > 0
      ? `${totalLeft} ${totalLeft === 1 ? 'piece' : 'pieces'} remaining`
      : validation?.ok ? 'Puzzle solved!' : 'All pieces placed — ready to submit.';
    selectionBanner.hidden = !selectedPiece;
    cancelSelectBtn.hidden = !selectedPiece;
    if (selectedPiece) {
      const meta = pieceMetadata(selectedPiece);
      selectionBanner.textContent = `Selected: ${meta.label} — ${meta.hint}`;
    }

    paletteHost.replaceChildren();
    for (const spec of puzzle.pieces) {
      const left = Math.max(0, remaining[spec.key] ?? 0);
      const meta = pieceMetadata(spec.key);
      const card = el('div', 'rc-piece-card');
      const btn = el('button', 'rc-piece');
      btn.type = 'button';
      btn.dataset.pieceKey = spec.key;
      btn.dataset.category = spec.category;
      btn.disabled = left === 0;
      if (demo && demo.key === spec.key) {
        btn.classList.add('is-walkthrough-demo-source');
      }
      btn.setAttribute('aria-pressed', String(selectedPiece === spec.key));
      btn.setAttribute('aria-label', `${meta.label}, ${left} of ${spec.count} remaining`);
      btn.title = `${meta.label} — ${meta.hint}`;

      const iconWrap = el('span', 'rc-piece-icon');
      iconWrap.append(renderPieceIcon(spec.key));
      const labelEl = el('span', 'rc-piece-label', meta.label);
      const row = el('span', 'rc-piece-row');
      const countEl = el('span', 'rc-piece-count', `×${left}`);
      row.append(iconWrap, countEl);
      btn.append(labelEl, row);

      const help = el('button', 'rc-piece-help', '?');
      help.type = 'button';
      help.setAttribute('aria-label', `About ${meta.label}`);
      const popup = el('div', 'rc-piece-definition');
      popup.popover = 'auto';
      popup.id = `rc-help-${spec.key.replace(':', '-')}`;
      popup.append(el('strong', '', meta.label), el('p', '', meta.definition));
      help.popoverTargetElement = popup;
      help.setAttribute('aria-describedby', popup.id);
      popup.addEventListener('beforetoggle', event => {
        if (event.newState === 'open') requestAnimationFrame(positionOpenHelp);
      });

      btn.addEventListener('click', e => {
        if (suppressDragClick && e.detail > 0) return;
        const wasFocused = document.activeElement === btn;
        selectedPiece = selectedPiece === spec.key ? null : spec.key;
        const activeDemo = computeDemoTarget();
        renderWorkspaceArea(activeDemo);
        renderPaletteArea(activeDemo);
        if (wasFocused) {
          paletteHost.querySelector<HTMLButtonElement>(`[data-piece-key="${spec.key}"]`)?.focus();
        }
      });

      btn.addEventListener('pointerdown', e => {
        if (e.button !== 0 || btn.disabled) return;
        startDragSession({
          source: { kind: 'palette', key: spec.key },
          startX: e.clientX,
          startY: e.clientY,
          active: false,
          ghost: null,
          // A fingertip would cover the note, so it rides just above.
          ...(puzzle.melody && e.pointerType === 'touch' && spec.category === 'note' ? { lift: 40 } : {}),
        });
      });

      card.append(btn, help, popup);
      paletteHost.append(card);
    }

    const solved = Boolean(validation?.ok);
    paletteHost.dataset.density = puzzle.pieces.length > 5 ? 'dense' : 'simple';
    if (solved) {
      remainingStatus.textContent = 'Complete!';
    }
    submitBtn.textContent = solved ? 'Solved ✓' : 'Submit';
    submitBtn.classList.toggle('control--primary', !solved);
    submitBtn.classList.toggle('is-solved', solved);
    newPuzzleBtn.classList.toggle('control--primary', solved && !synchronizedRound);
    undoBtn.disabled = undoStack.length === 0;
    resetBtn.disabled = workspace.events.length === 0 && workspace.ties.length === 0;
  }

  function renderWalkthroughUI(demo: ReturnType<typeof computeDemoTarget>) {
    const active = walkthroughOpen && !hideRewards && step === 'workspace';
    workspaceShell.dataset.walkthrough = active ? 'open' : 'closed';
    walkthroughPanel.node.hidden = !active;
    howToPlayBtn.setAttribute('aria-pressed', String(active));
    blueprintPlay.classList.toggle('is-walkthrough-highlight', active);
    if (active && demo) {
      const meta = pieceMetadata(demo.key);
      const posLabel = formatBeatPosition(demo.symbol.measure, demo.symbol.localStart, puzzle.meter);
      walkthroughPanel.updateDemo(
        `Demo: showing a ${meta.label.toLowerCase()} at ${posLabel} — your answer stays empty until you place pieces.`,
      );
    } else if (active) {
      walkthroughPanel.updateDemo(listening
        ? 'Play Target as often as you like, then place what you hear. Reveal a clue whenever you want one.'
        : 'Tap or drag pieces from the palette onto the beats above.');
    }
  }

  function renderAll() {
    const stepChanged = lastRenderedStep !== step;
    lastRenderedStep = step;
    node.dataset.step = step;
    entryConfigurator.node.hidden = step !== 'setup';
    workspaceShell.hidden = step !== 'workspace';
    if (performView) performView.node.hidden = step !== 'perform';
    if (stepChanged && step === 'setup' && notesReady) notes?.refresh();
    if (stepChanged) {
      window.scrollTo?.({ top: 0, behavior: 'auto' });
      requestAnimationFrame(() => window.scrollTo?.({ top: 0, behavior: 'auto' }));
    }

    if (step === 'setup') {
      entryConfigurator.update({
        progress,
        entry: entryState,
        config,
        activeGoalPath,
        assignedByTeacher: isClassroomPresetLocked(),
        synchronizedRound,
        canReturnToPuzzle: hasEnteredWorkspace,
        ...(melodyAvailable ? { melody: melodyForSetup(), listenFirst } : {}),
      });
      return;
    }

    if (step === 'perform') return;

    syncClassControls();
    syncMelodyControls();
    syncPlayback();
    syncPerform();
    renderBuddyArt();
    renderMaterials();
    if (!hideRewards) {
      goalBar.update({
        progress: visibleProgress(),
        pathId: activeGoalPath,
        config,
        synchronizedRound,
        lastAward,
        justBuilt,
      });
    }
    const demo = computeDemoTarget();
    renderWalkthroughUI(demo);
    renderBlueprintArea();
    renderWorkspaceArea(demo);
    renderPaletteArea(demo);
    renderNoteBar();
  }
  function syncPerform() {
    const waiting = totalMaterialCount(performed.pending);
    waitingValue.hidden = !waiting;
    waitingValue.textContent = `+${waiting} when you finish`;
    // Once it is built, playing it is the next good thing to do. Next puzzle stays right beside it.
    performBtn.classList.toggle('is-invited', Boolean(validation?.ok) && !performed.facts.has('take:notes'));
  }
  function melodyForSetup() {
    const range = melody.enabled ? notes?.range() : undefined;
    return { enabled: melody.enabled, ready: Boolean(notes) && (notesReady || Boolean(range)), summary: range ? rangeSummary(range) : 'Opening your notes…' };
  }

  // --- Pointer Drag & Drop Support ---
  function clearDropHover() {
    board.querySelectorAll('.rc-drop-footprint').forEach(node => node.remove());
    board
      .querySelectorAll('.is-drop-hover, .is-drop-swap, .is-drop-invalid, .is-conflict-remove, .is-drag-source')
      .forEach(node =>
        node.classList.remove(
          'is-drop-hover',
          'is-drop-swap',
          'is-drop-invalid',
          'is-conflict-remove',
          'is-drag-source',
        ),
      );
  }

  function showDropHover(target: HTMLElement | null) {
    clearDropHover();
    if (!target) return;
    if (target.dataset.dropTie) {
      for (const id of [target.dataset.fromId, target.dataset.toId]) {
        workspaceTrack.querySelector(`[data-placed-event-id="${id}"]`)?.classList.add('is-drop-hover');
      }
      target.classList.add('is-drop-hover');
    } else {
      target.classList.add('is-drop-hover');
    }
  }

  function isOverWorkspaceTrack(x: number, y: number): boolean {
    if (puzzle.melody) {
      // Ledger lines sit near the edge, so a note has to leave by a clear margin before it counts as put back.
      const rect = workspaceTrack.getBoundingClientRect();
      return x >= rect.left && x <= rect.right && y >= rect.top - 44 && y <= rect.bottom + 34;
    }
    return document
      .elementsFromPoint(x, y)
      .some(elUnder => elUnder.closest('.rc-workspace-track'));
  }

  /** A placed note follows the distance dragged, not the pointer's own height, so picking it up never changes it. */
  function draggedPitch(y: number, eventId: string, measure: number, start: Fraction): SpelledPitch | undefined {
    const event = workspace.events.find(item => item.id === eventId);
    if (!drag?.intent?.pitch || !event?.pitch || !puzzle.melody) return undefined;
    const bottom = staffPlaceAt(0) - staffPlaceAt(1); // Staff steps in one pixel.
    const from = positionAt(puzzle, pitchY(puzzle, event.pitch));
    const place = nearestPlace(puzzle.melody, from + (drag.startY - y) * bottom);
    return place === diatonic(event.pitch) ? event.pitch : spellingFor(puzzle, workspace, place, { measure, start, ignoreId: eventId });
  }

  function resolveDropAt(x: number, y: number, source: DragSource): ResolvedDrop | null {
    if (source.key.startsWith('note:') || source.key.startsWith('rest:')) {
      if (source.kind !== 'palette' && source.kind !== 'placed-event') return null;
      const trackRect = workspaceTrack.getBoundingClientRect();
      const melodic = Boolean(puzzle.melody);
      if (melodic ? !isOverWorkspaceTrack(x, y) : y < trackRect.top - 10 || y > trackRect.bottom + 10) return null;
      if (melodic && source.kind === 'placed-event') {
        const moving = workspace.events.find(event => event.id === source.eventId);
        // Until the pointer clearly travels sideways, the beat stays put.
        if (moving && !drag?.intent?.time) {
          return { result: movePlaced(workspace, puzzle, moving.id, moving.measure, moving.start, draggedPitch(y, moving.id, moving.measure, moving.start)), measure: moving.measure, start: moving.start };
        }
      }
      const measureBoxes = [...workspaceTrack.querySelectorAll<HTMLElement>('.rc-ws-measure')];
      let m = -1;
      let mRect: DOMRect | null = null;
      for (const box of measureBoxes) {
        const rect = box.getBoundingClientRect();
        if (x >= rect.left - 4 && x <= rect.right + 4) {
          m = Number(box.dataset.measure);
          mRect = rect;
          break;
        }
      }
      if (m < 0 || !mRect || mRect.width <= 0) return null;
      const positions = snapPositionsForMeasure(puzzle.meter, puzzle.snapStep);
      if (positions.length === 0) return null;
      const [kind, type] = source.key.split(':') as ['note' | 'rest', WrittenType];
      const idx =
        source.kind === 'palette'
          ? Math.max(0, Math.min(positions.length - 1, Math.floor(((x - mRect.left) / mRect.width) * positions.length)))
          : Math.max(
              0,
              Math.min(
                positions.length - 1,
                Math.round(((x - source.grabOffsetPx - mRect.left) / mRect.width) * positions.length),
              ),
            );
      const start = positions[idx]!;
      let hoveredEventId: string | undefined;
      if (source.kind === 'placed-event') {
        for (const elUnder of document.elementsFromPoint(x, y)) {
          const card = elUnder.closest<HTMLElement>('[data-placed-event-id]');
          const id = card?.dataset.placedEventId;
          if (id && id !== source.eventId) {
            hoveredEventId = id;
            break;
          }
        }
      }
      const result =
        source.kind === 'palette'
          ? melodic ? placeAt(source.key, m, start, y) : placeOrReplaceEvent(workspace, puzzle, kind, type, m, start)
          : movePlaced(workspace, puzzle, source.eventId, m, start, draggedPitch(y, source.eventId, m, start), hoveredEventId);
      if (!result.ok) {
        const movingEvent =
          source.kind === 'placed-event'
            ? workspace.events.find(e => e.id === source.eventId)
            : undefined;
        const duration = movingEvent ? placedEventDuration(movingEvent) : placedEventDuration({ type, dots: 0 });
        return { result, measure: m, start, invalidFootprint: { measure: m, start, duration } };
      }
      return { result, measure: m, start };
    }

    if (source.key === 'mod:tie') {
      for (const elUnder of document.elementsFromPoint(x, y)) {
        const tieZone = elUnder.closest<HTMLElement>('[data-drop-tie]');
        if (tieZone) {
          const fromId = tieZone.dataset.fromId!;
          const toId = tieZone.dataset.toId!;
          const result =
            source.kind === 'palette'
              ? attachTie(workspace, puzzle, fromId, toId)
              : moveTie(
                  workspace,
                  puzzle,
                  (source as Extract<DragSource, { kind: 'placed-tie' }>).tieId,
                  fromId,
                  toId,
                );
          return { result, targetTieZone: tieZone };
        }
      }
      return null;
    }

    for (const elUnder of document.elementsFromPoint(x, y)) {
      const evEl = elUnder.closest<HTMLElement>('[data-drop-event]');
      if (!evEl) continue;
      const targetEventId = evEl.dataset.dropEvent!;
      let result: WorkspaceMutationResult;
      if (source.kind === 'palette') {
        if (source.key === 'mod:dot') {
          result = attachDotResolving(workspace, puzzle, targetEventId);
        } else if (source.key.startsWith('dyn:')) {
          result = attachDynamic(workspace, puzzle, targetEventId, source.key.slice(4) as DynamicMark);
        } else if (source.key.startsWith('art:')) {
          result = attachArticulation(workspace, puzzle, targetEventId, source.key.slice(4) as ArticulationMark);
        } else {
          return null;
        }
      } else if (source.kind === 'placed-dot') {
        result = moveDot(workspace, puzzle, source.eventId, targetEventId);
      } else if (source.kind === 'placed-dynamic') {
        result = moveDynamic(workspace, puzzle, source.eventId, targetEventId);
      } else if (source.kind === 'placed-articulation') {
        result = moveArticulation(workspace, puzzle, source.eventId, targetEventId);
      } else {
        return null;
      }
      return { result, targetEventId };
    }
    return null;
  }

  function markDragSource(source: DragSource) {
    if (source.kind === 'placed-event') {
      workspaceTrack
        .querySelector(`[data-placed-event-id="${source.eventId}"]`)
        ?.classList.add('is-drag-source');
    } else if (source.kind === 'placed-dot') {
      workspaceTrack
        .querySelector(`[data-placed-event-id="${source.eventId}"] [data-mark-kind="dot"]`)
        ?.classList.add('is-drag-source');
    } else if (source.kind === 'placed-dynamic') {
      workspaceTrack
        .querySelector(`[data-placed-event-id="${source.eventId}"] [data-mark-kind="dynamic"]`)
        ?.classList.add('is-drag-source');
    } else if (source.kind === 'placed-articulation') {
      workspaceTrack
        .querySelector(`[data-placed-event-id="${source.eventId}"] [data-mark-kind="articulation"]`)
        ?.classList.add('is-drag-source');
    } else if (source.kind === 'placed-tie') {
      workspaceTrack
        .querySelector(`[data-tie-id="${source.tieId}"]`)
        ?.classList.add('is-drag-source');
    }
  }

  function appendFootprintPreview(
    measure: number,
    start: Fraction,
    duration: Fraction,
    kindClass: string,
  ) {
    const mBox = workspaceTrack.querySelector<HTMLElement>(`.rc-ws-measure[data-measure="${measure}"]`);
    const bar = puzzle.score.measures[measure];
    if (!mBox || !bar) return;
    const barLen = fraction(bar.meter[0], bar.meter[1]);
    const rawLeft = toNumber(divide(start, barLen)) * 100;
    const rawWidth = toNumber(divide(duration, barLen)) * 100;
    const leftPct = Math.max(0, Math.min(94, rawLeft));
    const widthPct = Math.max(4, Math.min(rawWidth, 100 - leftPct));
    const fp = el('div', `rc-drop-footprint ${kindClass}`);
    fp.setAttribute('aria-hidden', 'true');
    fp.style.left = `${leftPct}%`;
    fp.style.width = `${widthPct}%`;
    mBox.append(fp);
  }

  let dwell: ReturnType<typeof setTimeout> | undefined;
  let dwellPitch: SpelledPitch | undefined;
  /** Draw the real notation of the result, and let a note that pauses at a new height sound once. */
  function previewDrop(resolved: ResolvedDrop | null, session: DragSession) {
    if (!puzzle.melody) return;
    const result = resolved?.result;
    const eventId = session.source.kind === 'placed-event' ? session.source.eventId : undefined;
    const lit = result?.ok ? touchedId(result, eventId) : null;
    showStaffPreview(result?.ok && result.changed !== false ? result.state : null, lit);
    session.ghost?.classList.toggle('is-on-staff', Boolean(result?.ok && session.source.key.startsWith('note:')));
    const pitch = result?.ok && eventId && session.intent?.pitch ? result.state.events.find(event => event.id === eventId)?.pitch : undefined;
    if (samePitch(pitch, dwellPitch)) return;
    clearTimeout(dwell);
    const first = dwellPitch === undefined;
    dwellPitch = pitch;
    if (pitch && melody.sounds && !(first && samePitch(pitch, workspace.events.find(event => event.id === eventId)?.pitch))) {
      dwell = setTimeout(() => hear(pitch), 170);
    }
  }

  function renderDragPreview(x: number, y: number, session: DragSession) {
    clearDropHover();
    markDragSource(session.source);

    const overWorkspace = isOverWorkspaceTrack(x, y);
    if (session.ghost && session.source.kind !== 'palette') {
      const showReturn = !overWorkspace;
      session.ghost.classList.toggle('is-drag-remove', showReturn);
      let tag = session.ghost.querySelector<HTMLElement>('.rc-drag-remove-tag');
      if (showReturn && !tag) {
        tag = el('span', 'rc-drag-remove-tag', 'Return');
        session.ghost.append(tag);
      } else if (!showReturn && tag) {
        tag.remove();
      }
    }

    const resolved = resolveDropAt(x, y, session.source);
    previewDrop(resolved, session);
    if (!resolved) return;

    const { result } = resolved;
    if (resolved.targetTieZone) {
      if (result.ok && result.changed !== false) {
        for (const id of [resolved.targetTieZone.dataset.fromId, resolved.targetTieZone.dataset.toId]) {
          workspaceTrack.querySelector(`[data-placed-event-id="${id}"]`)?.classList.add('is-drop-hover');
        }
        resolved.targetTieZone.classList.add('is-drop-hover');
      }
      return;
    }

    if (resolved.targetEventId) {
      const card = workspaceTrack.querySelector<HTMLElement>(
        `[data-placed-event-id="${resolved.targetEventId}"]`,
      );
      if (!result.ok) {
        card?.classList.add('is-drop-invalid');
        return;
      }
      if (result.changed === false) return;
      if (result.mode === 'swap' && result.detail?.swappedEventIds) {
        for (const id of result.detail.swappedEventIds) {
          workspaceTrack.querySelector(`[data-placed-event-id="${id}"]`)?.classList.add('is-drop-swap');
        }
      } else {
        card?.classList.add('is-drop-hover');
      }
      for (const id of result.detail?.removedEventIds ?? []) {
        workspaceTrack.querySelector(`[data-placed-event-id="${id}"]`)?.classList.add('is-conflict-remove');
      }
      for (const rm of result.detail?.removedMarks ?? []) {
        workspaceTrack
          .querySelector(`[data-placed-event-id="${rm.eventId}"] [data-mark-kind="${rm.mark}"]`)
          ?.classList.add('is-conflict-remove');
      }
      return;
    }

    if (!result.ok) {
      if (resolved.invalidFootprint) {
        const fp = resolved.invalidFootprint;
        appendFootprintPreview(fp.measure, fp.start, fp.duration, 'is-invalid');
      }
      return;
    }

    if (result.changed === false) return;

    const fp = result.detail?.footprint;
    if (fp) {
      const modeClass =
        result.mode === 'swap' ? 'is-swap' : result.mode === 'replace' ? 'is-replace' : 'is-valid';
      appendFootprintPreview(fp.measure, fp.start, fp.duration, modeClass);
    }
    if (result.mode === 'swap' && result.detail?.swappedEventIds) {
      for (const id of result.detail.swappedEventIds) {
        workspaceTrack.querySelector(`[data-placed-event-id="${id}"]`)?.classList.add('is-drop-swap');
      }
    }
    for (const id of result.detail?.removedEventIds ?? []) {
      workspaceTrack.querySelector(`[data-placed-event-id="${id}"]`)?.classList.add('is-conflict-remove');
    }
  }

  function endDragSession() {
    if (!drag) return;
    drag.ghost?.remove();
    drag = null;
    clearTimeout(dwell);
    dwellPitch = undefined;
    showStaffPreview(null);
    clearDropHover();
    delete board.dataset.dragCategory;
    delete board.dataset.dragPiece;
    document.body.classList.remove('rc-dragging');
  }

  function onWindowPointerMove(e: PointerEvent) {
    if (!drag) return;
    if (!drag.active) {
      if (Math.hypot(e.clientX - drag.startX, e.clientY - drag.startY) < 6) return;
      drag.active = true;
      const ghost = el('div', 'rc-drag-ghost');
      ghost.append(
        renderPieceIcon(drag.source.key),
        el('span', '', pieceMetadata(drag.source.key).shortLabel),
      );
      document.body.append(ghost);
      drag.ghost = ghost;
      document.body.classList.add('rc-dragging');
      board.dataset.dragCategory = pieceMetadata(drag.source.key).category;
      board.dataset.dragPiece = drag.source.key;
    }

    if (puzzle.melody && drag.source.kind === 'placed-event') {
      drag.intent = dragIntent(drag.intent ?? { time: false, pitch: false }, e.clientX - drag.startX, e.clientY - drag.startY, stepPixels());
    }
    const y = e.clientY - (drag.lift ?? 0);
    if (drag.ghost) {
      drag.ghost.style.left = `${e.clientX}px`;
      drag.ghost.style.top = `${y}px`;
    }
    renderDragPreview(e.clientX, y, drag);
  }

  function onWindowPointerUp(e: PointerEvent) {
    if (!drag) return;
    const current = drag;
    const wasActive = current.active;
    const y = e.clientY - (current.lift ?? 0);
    const resolved = wasActive ? resolveDropAt(e.clientX, y, current.source) : null;
    const overWorkspace = wasActive ? isOverWorkspaceTrack(e.clientX, y) : true;
    endDragSession();
    if (!wasActive) return;

    suppressDragClick = true;
    setTimeout(() => {
      suppressDragClick = false;
    }, 0);

    if (resolved) {
      if (!resolved.result.ok) {
        setStatus(resolved.result.reason, 'error');
        return;
      }
      const tieAttachNote =
        resolved.targetTieZone && current.source.kind === 'palette' ? 'Notes tied!' : undefined;
      if (/^(note|rest):/.test(current.source.key)) {
        const eventId = current.source.kind === 'placed-event' ? current.source.eventId : touchedId(resolved.result) ?? undefined;
        applyNoteEdit(resolved.result, eventId);
        return;
      }
      applyMutation(resolved.result, tieAttachNote);
      return;
    }

    if (current.source.kind !== 'palette' && !overWorkspace) {
      if (current.source.kind === 'placed-event') {
        applyMutation(removeEvent(workspace, current.source.eventId), 'Piece returned to palette.');
      } else if (current.source.kind === 'placed-dot') {
        applyMutation(removeDot(workspace, puzzle, current.source.eventId), 'Dot returned to palette.');
      } else if (current.source.kind === 'placed-tie') {
        applyMutation(removeTie(workspace, current.source.tieId), 'Tie returned to palette.');
      } else if (current.source.kind === 'placed-dynamic') {
        applyMutation(removeDynamic(workspace, current.source.eventId), 'Dynamic returned to palette.');
      } else if (current.source.kind === 'placed-articulation') {
        applyMutation(removeArticulation(workspace, current.source.eventId), 'Articulation returned to palette.');
      }
    }
  }

  function startDragSession(session: DragSession) {
    endDragSession();
    drag = session;
  }

  workspaceTrack.addEventListener('pointerdown', e => {
    if (e.button !== 0) return;
    const elTarget = e.target as Element | null;
    const markTarget = elTarget?.closest<HTMLElement>('[data-placed-mark-drag]');
    if (markTarget) {
      const kind = markTarget.dataset.placedMarkDrag;
      if (kind === 'dot') {
        const eventId = markTarget.dataset.eventId;
        if (!eventId) return;
        startDragSession({
          source: { kind: 'placed-dot', key: 'mod:dot', eventId },
          startX: e.clientX,
          startY: e.clientY,
          active: false,
          ghost: null,
        });
        return;
      }
      if (kind === 'tie') {
        const tieId = markTarget.dataset.tieId;
        const fromId = markTarget.dataset.fromId;
        const toId = markTarget.dataset.toId;
        if (!tieId || !fromId || !toId) return;
        startDragSession({
          source: { kind: 'placed-tie', key: 'mod:tie', tieId, fromId, toId },
          startX: e.clientX,
          startY: e.clientY,
          active: false,
          ghost: null,
        });
        return;
      }
      if (kind === 'dynamic') {
        const eventId = markTarget.dataset.eventId;
        const dynamic = markTarget.dataset.markValue as DynamicMark | undefined;
        if (!eventId || !dynamic) return;
        startDragSession({
          source: {
            kind: 'placed-dynamic',
            key: `dyn:${dynamic}` as PieceKey,
            eventId,
            dynamic,
          },
          startX: e.clientX,
          startY: e.clientY,
          active: false,
          ghost: null,
        });
        return;
      }
      if (kind === 'articulation') {
        const eventId = markTarget.dataset.eventId;
        const articulation = markTarget.dataset.markValue as ArticulationMark | undefined;
        if (!eventId || !articulation) return;
        startDragSession({
          source: {
            kind: 'placed-articulation',
            key: `art:${articulation}` as PieceKey,
            eventId,
            articulation,
          },
          startX: e.clientX,
          startY: e.clientY,
          active: false,
          ghost: null,
        });
        return;
      }
    }

    const target = elTarget?.closest<HTMLElement>('[data-placed-drag]');
    if (!target) return;
    const eventId = target.dataset.placedDrag!;
    const placed = workspace.events.find(ev => ev.id === eventId);
    if (!placed) return;
    const card = target.closest<HTMLElement>('[data-placed-event-id]') ?? target;
    const rect = card.getBoundingClientRect();
    const grabOffsetPx = Math.max(0, Math.min(rect.width, e.clientX - rect.left));
    startDragSession({
      source: {
        kind: 'placed-event',
        key: `${placed.kind}:${placed.type}` as PieceKey,
        eventId,
        grabOffsetPx,
      },
      startX: e.clientX,
      startY: e.clientY,
      active: false,
      ghost: null,
    });
  });

  function onWindowKeyDown(e: KeyboardEvent) {
    if (e.key === 'Escape') player.stop();
    if (e.key === 'Escape' && !keyDialog.open && !notes?.node.querySelector('dialog:modal') && !paletteHost.querySelector(':popover-open')) {
      if (drag) {
        endDragSession();
      } else if (activeId && !selectedPiece) {
        activeId = null;
        renderWorkspaceArea(computeDemoTarget());
        renderNoteBar();
      } else if (selectedPiece) {
        selectedPiece = null;
        const demo = computeDemoTarget();
        renderWorkspaceArea(demo);
        renderPaletteArea(demo);
      }
      return;
    }

    if (
      step !== 'workspace' ||
      (synchronizedRound && classRole === 'projector') ||
      keyDialog.open ||
      presetDialog.dialog.open ||
      upgradeModal.dialog.open ||
      notes?.node.querySelector('dialog:modal')
    ) {
      return;
    }
    const target = e.target as HTMLElement | null;
    if (
      target &&
      (target.tagName === 'INPUT' ||
        target.tagName === 'TEXTAREA' ||
        target.tagName === 'SELECT' ||
        target.isContentEditable)
    ) {
      return;
    }
    if ((e.ctrlKey || e.metaKey) && !e.altKey) {
      const lower = e.key.toLowerCase();
      if (lower === 'z' && !e.shiftKey) {
        e.preventDefault();
        handleUndo();
      } else if ((lower === 'z' && e.shiftKey) || (lower === 'y' && !e.shiftKey)) {
        e.preventDefault();
        handleRedo();
      }
    }
  }

  function onClassPause() {
    player.stop();
    upgradeModal.close();
  }

  function onClassLiveChange(event: Event) {
    const detail = (event as CustomEvent<{ live: boolean }>).detail;
    if (detail?.live) player.stop();
  }

  window.addEventListener('resize', positionOpenHelp);
  window.addEventListener('scroll', positionOpenHelp, true);
  window.addEventListener('pointermove', onWindowPointerMove);
  window.addEventListener('pointerup', onWindowPointerUp);
  window.addEventListener('pointercancel', endDragSession);
  window.addEventListener('keydown', onWindowKeyDown);
  window.addEventListener('class-pause', onClassPause);
  window.addEventListener('class-live-change', onClassLiveChange);

  const unsubscribeRoom = room?.subscribe(event => {
    if (event.kind === 'ended') {
      roomEnded = true;
      synchronizedRound = false;
      pendingResult = undefined;
      lastSentAttempt = 0;
      clearRoundDraft();
      renderAll();
      classroom?.onRoomEnded?.();
      return;
    }
    if (event.kind === 'notice') {
      lastSentAttempt = 0;
      syncClassReceipt();
      return;
    }
    const serverRes = event.state.response as RhythmCraftResult | undefined;
    if (pendingResult && serverRes && serverRes.attempts >= pendingResult.attempts) {
      pendingResult = undefined;
      lastSentAttempt = 0;
      saveRoundDraft();
    }
    flushPendingResult();
    syncClassReceipt();
  });

  if (classRole === 'teacher') {
    setStatus('Choose rhythm level or listening settings, then Send to class or Start round with class.');
  } else if (classRole === 'projector') {
    setStatus(
      synchronizedRound
        ? 'Match the blueprint on your device.'
        : 'Independent practice with the teacher’s settings.',
    );
  } else if (synchronizedRound && validation) {
    setStatus(validation.summary, validation.ok ? 'success' : 'error');
  } else {
    setStatus(openingStatus());
  }
  if (melody.enabled) void openNotes();
  renderAll();

  return {
    node,
    capture(collective = false): RhythmCraftActivity {
      return captureRhythmCraft(config, bpm, sound, collective ? puzzle : undefined);
    },
    dispose() {
      unsubscribeRoom?.();
      unsubscribeBuddy();
      unsubscribeTheme();
      cancelAnimationFrame(playRafId);
      player.stop();
      for (const timer of [blueprintFlash, foundTimer, unrollTimer, autoplayTimer, compareTimer]) clearTimeout(timer);
      roomy.removeEventListener('change', resizeBlueprint);
      voice.stop();
      voice.dispose();
      notes?.dispose();
      entryConfigurator.dispose();
      upgradeModal.dispose();
      if (prevScrollRestoration !== null) {
        history.scrollRestoration = prevScrollRestoration;
      }
      document.removeEventListener('visibilitychange', stopWhenHidden);
      window.removeEventListener('pagehide', player.stop);
      endDragSession();
      window.removeEventListener('storage', syncProgress);
      window.removeEventListener('resize', positionOpenHelp);
      window.removeEventListener('scroll', positionOpenHelp, true);
      window.removeEventListener('pointermove', onWindowPointerMove);
      window.removeEventListener('pointerup', onWindowPointerUp);
      window.removeEventListener('pointercancel', endDragSession);
      window.removeEventListener('keydown', onWindowKeyDown);
      window.removeEventListener('class-pause', onClassPause);
      window.removeEventListener('class-live-change', onClassLiveChange);
      window.removeEventListener('beforeunload', warnBeforeLeaving);
      performView?.dispose();
      if (waitingDialog.open) waitingDialog.close();
      if (keyDialog.open) keyDialog.close();
      if (presetDialog.dialog.open) presetDialog.dialog.close();
    },
  };
}
